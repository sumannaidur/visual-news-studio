"""Read-only decoded-media parity and retained rendering measurements.
No rendering, replay execution, artistic approval, or host-token inference.
"""
import argparse
from fractions import Fraction
import hashlib
import json
from pathlib import Path
import platform
import re
from functools import lru_cache
import shutil
import subprocess
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from project import sha, digest, LedgerError
from replay_inputs import verify
from production_telemetry import number


def run(args):
    result = subprocess.run([str(a) for a in args], capture_output=True, text=True,
                            encoding="utf-8", errors="replace", timeout=1800)
    if result.returncode:
        raise LedgerError("media tool failed: " + result.stderr[-1500:])
    return result.stdout


def runtime():
    result = {}
    for tool in ("ffmpeg", "ffprobe"):
        exe = shutil.which(tool)
        if not exe:
            raise LedgerError(tool + " unavailable")
        result[tool] = {"version": run([exe, "-version"]).splitlines()[0],
                        "executable_sha256": sha(exe)}
    return result


def rational(value):
    return str(Fraction(value))


def timing_option(help_text):
    # Prefer the modern output-stream option, but older distributions only
    # expose the legacy global option. Never silently allow default resampling.
    if re.search(r"(?m)^\s*-fps_mode(?:\s|\[|:)", help_text):
        return ("-fps_mode", "passthrough")
    if re.search(r"(?m)^\s*-vsync(?:\s|\[|:)", help_text):
        return ("-vsync", "0")
    raise LedgerError("FFmpeg exposes no supported passthrough timing option")


@lru_cache(maxsize=4)
def decoder_timing_option(executable):
    return timing_option(run([executable, "-hide_banner", "-h", "full"]))


def decoded_video(path):
    # Framehash includes decoded frame bytes and the presentation clock.
    # No resampling, scale, FPS conversion or synthesized timestamps.
    executable = shutil.which("ffmpeg")
    if not executable:
        raise LedgerError("ffmpeg unavailable")
    raw = run([executable, "-hide_banner", "-v", "error", "-xerror", "-threads", "1",
               "-i", path, "-map", "0:v:0", "-an", "-sn", "-dn",
               "-c:v", "rawvideo", "-pix_fmt", "yuv420p", "-threads", "1",
               *decoder_timing_option(executable), "-f", "framehash", "-hash", "sha256", "-"])
    rows, timebase = [], None
    for line in raw.splitlines():
        if line.startswith("#tb 0:"):
            timebase = rational(line.split(":", 1)[1].strip())
        if not line.strip() or line.startswith("#"):
            continue
        parts = [p.strip() for p in line.split(",")]
        if len(parts) != 6 or parts[0] != "0" or len(parts[5]) != 64:
            raise LedgerError("unexpected decoded video framehash format")
        rows.append(dict(pts=int(parts[2]), duration=int(parts[3]), bytes=int(parts[4]), sha256=parts[5]))
    if not rows or timebase is None:
        raise LedgerError("no decoded video frames or timebase")
    clock = [[str(Fraction(r["pts"])*Fraction(timebase)),
              str(Fraction(r["duration"])*Fraction(timebase))] for r in rows]
    return dict(frames=len(rows), timebase=timebase,
                pixels_sha256=digest([r["sha256"] for r in rows]),
                timing_sha256=digest(clock), frame_sha256=[r["sha256"] for r in rows])


def decoded_audio(path):
    # Hash the whole decoded interleaved PCM stream, not codec packet boundaries.
    # No sample-rate conversion, channel remix or loudness normalization.
    # PCM s32le is an explicit fixed comparison format, not a lossless float proof.
    raw = run(["ffmpeg", "-hide_banner", "-v", "error", "-xerror", "-threads", "1",
               "-i", path, "-map", "0:a:0", "-vn", "-sn", "-dn",
               "-c:a", "pcm_s32le", "-f", "hash", "-hash", "sha256", "-"])
    value = raw.strip().removeprefix("SHA256=")
    if len(value) != 64 or any(c not in "0123456789abcdef" for c in value):
        raise LedgerError("invalid decoded audio digest")
    return value


def media(path):
    path = Path(path).resolve()
    before = sha(path)
    start = time.perf_counter()
    doc = json.loads(run(["ffprobe", "-v", "error", "-show_streams", "-of", "json", path]))
    streams = doc["streams"]
    video = [s for s in streams if s.get("codec_type") == "video"]
    audio = [s for s in streams if s.get("codec_type") == "audio"]
    if len(video) != 1 or len(audio) != 1:
        raise LedgerError("benchmark requires exactly one video and one audio stream")
    v, a = video[0], audio[0]
    if v.get("pix_fmt") != "yuv420p":
        raise LedgerError("benchmark requires native yuv420p delivery/preview")
    vp = {k:v.get(k) for k in ("width","height","pix_fmt","color_range","color_space","color_transfer","color_primaries","sample_aspect_ratio")}
    ap = {k:a.get(k) for k in ("sample_rate","channels","channel_layout")}
    def timing(s):
        tb = Fraction(s["time_base"])
        return {k:str(int(s[k])*tb) if s.get(k) not in (None, "N/A") else None
                for k in ("start_pts", "duration_ts")}
    vt, at = timing(v), timing(a)
    decoded = decoded_video(path)
    pcm = decoded_audio(path)
    if sha(path) != before:
        raise LedgerError("media changed during benchmark")
    return dict(container_sha256=before, video_properties=vp, audio_properties=ap,
                video_timing=vt, audio_timing=at, video=decoded, pcm_s32le_sha256=pcm,
                benchmark_decode_seconds=time.perf_counter()-start)


def compare(a, b):
    av,bv = a["video"],b["video"]
    same_pixels = av["pixels_sha256"] == bv["pixels_sha256"] and a["video_properties"] == b["video_properties"]
    same_pcm = a["pcm_s32le_sha256"] == b["pcm_s32le_sha256"] and a["audio_properties"] == b["audio_properties"]
    same_clock = (av["timing_sha256"] == bv["timing_sha256"] and a["video_timing"] == b["video_timing"]
                  and a["audio_timing"] == b["audio_timing"])
    first = next((i for i,(x,y) in enumerate(zip(av["frame_sha256"],bv["frame_sha256"])) if x!=y),None)
    if first is None and av["frames"] != bv["frames"]:
        first = min(av["frames"],bv["frames"])
    return dict(same_container=a["container_sha256"]==b["container_sha256"],
                same_decoded_video=same_pixels, same_decoded_pcm=same_pcm,
                same_timing=same_clock, same_decoded_av=same_pixels and same_pcm and same_clock,
                first_different_frame=first)


def render_metrics(evidence, video):
    ev_path = Path(evidence).resolve()
    before = sha(ev_path)
    ev = json.loads(ev_path.read_text(encoding="utf-8"))
    if (ev.get("failures") != [] or ev.get("window") is not None or ev.get("batch") is not None
            or ev.get("media",{}).get("sha256") != video["container_sha256"]
            or ev.get("frames") != video["video"]["frames"]):
        raise LedgerError("render evidence does not identify this complete rendered video")
    cp, clean = ev.get("checkpoint") or {}, ev.get("cleanCapture") or {}
    seconds, frames = number(ev.get("renderWallSeconds")),number(ev.get("frames"))
    if not seconds or not frames:
        raise LedgerError("missing positive render duration or frame count")
    if sha(ev_path)!=before:
        raise LedgerError("render evidence changed during benchmark")
    return dict(evidence_sha256=before, browser=ev.get("browser"), settings=ev.get("settings"),
                input_hashes={k:v["sha256"] for k,v in (ev.get("inputs") or {}).items()},
                wall_seconds=seconds, output_frames_per_wall_second=frames/seconds,
                rendered=number(cp.get("rendered")), reused=number(cp.get("reused")),
                clean_rendered=number(clean.get("rendered")), clean_reused=number(clean.get("reused")),
                resources=ev.get("resources"), performance=ev.get("performance"), host_tokens=None, host_active_seconds=None,
                limitation="retained producer evidence; wall time includes checks and encoding, not just frame capture")


def frozen_compare(manifest, entries):
    """Verify frozen bytes before/after decoding each independent output."""
    from replay_inputs import ROLES, locate
    if not isinstance(entries,list) or len(entries)!=3 or {r.get("host") for r in entries}!={"claude","codex","antigravity"}:
        raise LedgerError("one replay entry per host required")
    roots=[Path(r["project"]).resolve() for r in entries]
    if len(set(roots))!=3 or any(a.is_relative_to(b) for a in roots for b in roots if a!=b):
        raise LedgerError("independent replay roots required")
    tools=runtime()
    docs=[]
    for entry,root in zip(entries,roots):
        frozen=verify(root,manifest)
        if set(frozen["roles_present"])!=ROLES:
            raise LedgerError("replay inventory must cover all declared input roles")
        output=locate(root,entry["video"])
        if entry["video"] in {x["path"] for x in manifest["files"]}:
            raise LedgerError("replay output must not be a frozen input")
        result=media(output)
        if verify(root,manifest)!=frozen:
            raise LedgerError("frozen inputs changed during comparison")
        docs.append(dict(host=entry["host"],media=result,frozen_inputs=frozen))
    comparisons=[dict(host=d["host"],**compare(docs[0]["media"],d["media"])) for d in docs[1:]]
    if runtime()!=tools:
        raise LedgerError("decoder runtime changed")
    return dict(schema="video-creator.tp2-frozen-comparison",version=1,input_sha256=manifest["input_sha256"],
                decoder_runtime=tools,runs=docs,comparisons=comparisons,
                all_decoded_av_equal=all(x["same_decoded_av"] for x in comparisons),
                replay_execution_verified=False,qualified=False,
                limitation="Frozen inventory and decoded output equality only; does not prove actual runtime use, independent execution or complete dependency selection.")


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    sub=ap.add_subparsers(dest="command",required=True)
    r=sub.add_parser("report")
    r.add_argument("video")
    r.add_argument("--render-evidence")
    r.add_argument("--project")
    r.add_argument("--frozen-inputs")
    c=sub.add_parser("compare")
    c.add_argument("videos",nargs="+")
    f=sub.add_parser("frozen-compare");f.add_argument("manifest");f.add_argument("entries")
    args=ap.parse_args()
    try:
        tools=runtime()
        if args.command=="report":
            if bool(args.project)!=bool(args.frozen_inputs):
                raise LedgerError("provide both project and frozen-inputs or neither")
            frozen=None
            if args.project:
                manifest=json.loads(Path(args.frozen_inputs).read_text(encoding="utf-8-sig"))
                frozen=verify(args.project,manifest)
            doc=media(args.video)
            metrics=render_metrics(args.render_evidence,doc) if args.render_evidence else None
            if frozen is not None and verify(args.project,manifest)!=frozen:
                raise LedgerError("frozen input verification changed")
            result=dict(schema="video-creator.render-benchmark",version=1,media=doc,
                        decoder_runtime=tools, host={"system":platform.system(),"machine":platform.machine()},
                        frozen_inputs=frozen,render_metrics=metrics)
            code=0
        elif args.command=="frozen-compare":
            result=frozen_compare(json.loads(Path(args.manifest).read_text(encoding="utf-8-sig")),json.loads(Path(args.entries).read_text(encoding="utf-8-sig")))
            code=0 if result["all_decoded_av_equal"] else 1
        else:
            if len(args.videos)<2:
                raise LedgerError("compare needs at least two videos")
            docs=[media(p) for p in args.videos]
            comparisons=[compare(docs[0],d) for d in docs[1:]]
            result=dict(schema="video-creator.render-benchmark-comparison",version=1,
                        decoder_runtime=tools,comparisons=comparisons,media=docs,
                        all_decoded_av_equal=all(c["same_decoded_av"] for c in comparisons))
            code=0 if result["all_decoded_av_equal"] else 1
        result["limitation"]="Decoded comparison under this FFmpeg build; not production runtime attestation, artistic review, or proof the frozen inventory was used. No render speed or token equality inferred."
        print(json.dumps(result,ensure_ascii=True,indent=2))
        return code
    except (LedgerError,OSError,ValueError,KeyError,TypeError,AttributeError,subprocess.TimeoutExpired) as exc:
        print("[render-benchmark] "+str(exc),file=sys.stderr)
        return 1


if __name__=="__main__":
    sys.exit(main())
