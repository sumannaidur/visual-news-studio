"""Integrated audiovisual regression, not production qualification or aesthetic acceptance.

Uses the existing native seat performance test, espeak-ng test speech, procedural
assets and the real action_foley/mix_audio tools. No model or runtime is installed
in the skill. Output must be a new directory outside the source checkout.
"""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import wave
from pathlib import Path

S = Path(__file__).resolve().parents[1]
RATE = 24000

def run(*args):
    subprocess.run([str(x) for x in args], check=True, timeout=240)

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def save(path, obj):
    path.write_text(json.dumps(obj, indent=2) + "\n", encoding="utf-8")

def read(path):
    return json.loads(path.read_text(encoding="utf-8"))

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("output", type=Path)
    args = ap.parse_args()
    out = args.output.resolve()
    if out.is_relative_to(S.parent):
        ap.error("output must be outside the skill")
    out.mkdir(parents=True, exist_ok=False)
    narration = out / "narration.wav"
    # Phrase windows deliberately include the trailing pause. Actual speech is
    # synthesized per window; no guessed word or phoneme alignments are claimed.
    phrases = ["Bend your knees and sit down.", "Push through your feet and stand up."]
    parts, records = [], []
    for i, phrase in enumerate(phrases):
        raw, converted = out / f"speech-{i}.wav", out / f"pcm-{i}.wav"
        run("espeak-ng", "-v", "en", "-s", "165", "-w", raw, phrase)
        run("ffmpeg", "-nostdin", "-v", "error", "-i", raw, "-ar", RATE, "-ac", "1", "-c:a", "pcm_s16le", converted)
        with wave.open(str(converted), "rb") as w:
            assert w.getframerate() == RATE and w.getsampwidth() == 2 and w.getnchannels() == 1
            pcm = w.readframes(w.getnframes())
        assert 0 < len(pcm) <= RATE * 3 * 2, "spoken test phrase exceeds its window"
        parts.append(pcm.ljust(RATE * 3 * 2, b"\0"))
        records.append(dict(kind="phrase", label=phrase, start=i*3*RATE, end=(i+1)*3*RATE, source="manual", segment=f"test-{i+1}"))
        raw.unlink()
        converted.unlink()
    with wave.open(str(narration), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b"".join(parts))
    timeline = out / "timeline.json"
    save(timeline, dict(audio=dict(path="narration.wav", sample_rate=RATE, sample_count=6*RATE, sha256=digest(narration)), records=records,
                        scope="test speech with manually assigned three-second performance windows; not word alignment"))
    frames = out / "frames"
    run("node", S / "tests/test-shared-performance-browser.mjs", frames, timeline)
    run(sys.executable, "-I", S / "audio/make_procedural_assets.py", out / "assets", "--ambience-seconds", "7", "--foley", "--only", "room-tone", "wood-impact", "cloth-rustle")
    results = []
    for style in ("paper-explainer", "tech-explainer"):
        native = read(frames / style / "native-evidence.json")
        assert native["scope"] == "native-render-test-only"
        assert native["frames"] == 144 and native["duration"] == 6
        assert len(native["sceneSoundEvents"]) == 2
        preview, final = out / f"{style}-preview.mp4", out / f"{style}-narrated.mp4"
        run("ffmpeg", "-nostdin", "-v", "error", "-framerate", "24", "-i", frames / style / "frame-%04d.png", "-i", narration,
            "-c:v", "libx264", "-threads", "2", "-pix_fmt", "yuv420p", "-c:a", "aac", "-t", "6", preview)
        run("ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", preview, "-f", "null", "-")
        # Evidence is built from the actual installed native result and encoded
        # test media. This is NOT a render.mjs production-stage evidence record.
        evidence = out / f"{style}-native-test-evidence.json"
        save(evidence, native | dict(failures=[], media={"sha256":digest(preview)}, inputs={"audio":{"sha256":digest(narration)},"timeline":{"sha256":digest(timeline)}}))
        spec, policy, compiled = (out / f"{style}-{suffix}.json" for suffix in ("base-mix","sound-policy","mix-spec"))
        save(spec, dict(narration=narration.name, manifest="assets/assets-manifest.json", output=f"{style}-mix.wav",
                        loudness={"integrated_lufs":-16,"true_peak_db":-1.5}, intelligibility_min_lu=12,
                        video={"input":preview.name,"output":final.name}))
        # Explicit synthetic fixture selection, not a claim of natural recorded sound.
        fixture_assets = {("seat-contact", "wood"): "wood-impact", ("seat-release", "cloth"): "cloth-rustle"}
        event_assets = [dict(id=e["id"], action=e["action"], material=e["material"],
                             asset=fixture_assets[(e["action"], e["material"])]) for e in native["sceneSoundEvents"]]
        save(policy, dict(version=1,scene_events=True,use_legacy_defaults=False,event_assets=event_assets,
                          listener={"position":[450,400],"pan_width":450,"reference_distance":300},
                          gain_db=-30,ambience=[{"shot":"seat","asset":"room-tone","why":"synthetic test ambience","gain_db":-36}]))
        run(sys.executable, "-I", S / "audio/action_foley.py", "--video", preview, "--evidence", evidence, "--timeline", timeline,
            "--mix-spec", spec, "--policy", policy, "--out", compiled)
        report = read(compiled.with_suffix(".action-foley.json"))
        assert report["use_legacy_defaults"] is False
        assert len(report["events"]) == 2 and not report["omitted"]
        assert [e["sample"] for e in report["events"]] == sorted(e["sample"] for e in native["sceneSoundEvents"])
        run(sys.executable, "-I", S / "audio/mix_audio.py", compiled)
        mix = read(out / f"{style}-mix.evidence.json")
        assert mix["passed"] and mix["narration"]["sha256"] == digest(narration)
        run("ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", final, "-f", "null", "-")
        probe = json.loads(subprocess.check_output(["ffprobe","-v","error","-count_frames","-show_streams","-of","json",str(final)], text=True, timeout=30))
        streams = {s["codec_type"]:s for s in probe["streams"]}
        assert streams["video"]["codec_name"] == "h264" and streams["audio"]["codec_name"] == "aac"
        assert int(streams["video"]["nb_read_frames"]) == 144
        assert abs(float(streams["audio"]["duration"])-6) < .1
        save(out / f"{style}-media.json", probe)
        for n in (0,36,72,108,143):
            shutil.copyfile(frames / style / f"frame-{n:04d}.png", out / f"{style}-frame-{n:04d}.png")
        results.append(dict(style=style, video=final.name, sha256=digest(final),frames=144,events=report["events"],mix_checks=mix["checks"]))
    shutil.rmtree(frames)
    save(out / "integration-results.json", dict(scope="technical audiovisual test only; actual visual and listening review pending; not the normal production workflow",speech="espeak-ng offline test voice",results=results))
    print("Integrated audiovisual regression passed in Paper and Tech; listening and visual review remain required.")

if __name__ == "__main__":
    main()
