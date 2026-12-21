"""Spec-driven narration / music / SFX mixer using only FFmpeg.

Packaged from experiments/E10/audio-mix/mix_audio.py (P014.3C); behaviour and thresholds unchanged.
Topic-, language- and style-independent. Music and SFX are optional (narration-only mixes are supported).

    python mix_audio.py <spec.json> [--overwrite]
    python mix_audio.py --check-sync <narration.wav> <mix.wav> [<bed.wav>]

Spec (paths relative to the spec file):
{
  "narration": "narration.wav",                       # required; never altered, only mixed
  "manifest": "assets/assets-manifest.json",          # provenance; every music/SFX file must be listed with a license
  "music": {"file": "assets/music-pad.wav", "gain_db": 0, "fade_in": 1.5, "fade_out": 2.5,
            "duck": {"threshold": 0.03, "ratio": 8, "attack_ms": 30, "release_ms": 600}},   # optional
  "sfx": [{"file": "assets/pop.wav", "at": 4.375, "gain_db": -18, "why": "ticket"}],   # optional
  "loudness": {"integrated_lufs": -16, "true_peak_db": -1.5},
  "intelligibility_min_lu": 12,                       # narration must be this many LU louder than music+SFX
  "output": "mix.wav",
  "video": {"input": "preview.mp4", "output": "preview-mixed.mp4"}          # optional: copy video stream, add AAC
}
Writes <output> (48 kHz stereo PCM16), <output>.evidence.json and, if requested, the muxed MP4.
"""
import array
from functools import lru_cache
import hashlib
import json
import math
import re
import subprocess
import sys
from pathlib import Path


def run(args):
    result = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if result.returncode:
        raise RuntimeError(f"{args[0]} failed: {result.stderr[-1500:]}")
    return result.stdout + result.stderr


def duration(path):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)]).strip())


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def asset_provenance(entry):
    """Retain declared recording provenance, not a license or listening attestation."""
    result = dict(sha256=entry["sha256"], license=entry["license"], kind=entry["kind"])
    if "recording" in entry:
        row=entry["recording"]
        fields=("title","creator","source_url","license_url","rights_basis","original_sha256","edits")
        if not isinstance(row,dict) or any(not isinstance(row.get(k),str) or not row[k].strip() or len(row[k])>2000 or any(c in row[k] for c in "\r\n") for k in fields):
            raise ValueError("recording needs complete source, creator, rights and edit provenance")
        if not all(re.fullmatch(r"https?://[^\s]+",row[k]) for k in ("source_url","license_url")) or not re.fullmatch(r"[a-f0-9]{64}",row["original_sha256"]):
            raise ValueError("recording needs source/license URLs and original SHA-256")
        result["recording"]={k:row[k] for k in fields}
    return result


def r128(path):
    text = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"])
    summary = text[text.rfind("Summary:"):]
    return dict(integrated=float(re.search(r"I:\s+(-?[\d.]+|-inf) LUFS", summary).group(1).replace("-inf", "-120")),
                true_peak=float(re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", summary).group(1).replace("-inf", "-120")))


SYNC_RATE = 8000          # analysis sample rate (Hz)
SYNC_MAX_LAG_MS = 2       # narration in the mix must be within this lag of the source
SYNC_MIN_CORR = 0.95      # and its envelope must match the source this closely


def pcm_mono(path, extra=None):
    """Decode to mono 8 kHz PCM16 (optionally through an extra filter) and return a list of samples."""
    data = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(path), *(["-af", extra] if extra else []),
                           "-ac", "1", "-ar", str(SYNC_RATE), "-f", "s16le", "-"], capture_output=True, check=True).stdout
    samples = array.array("h"); samples.frombytes(data[: len(data) // 2 * 2])
    if sys.byteorder != "little":
        samples.byteswap()
    return samples


def envelope(samples, frame):
    return [sum(abs(v) for v in samples[i:i + frame]) / frame for i in range(0, len(samples) - frame + 1, frame)]


def corr_at(a, b, lag):
    """Pearson correlation of a[i] with b[i + lag] over the overlap."""
    if lag >= 0:
        x, y = a[: len(a) - lag] if lag else a, b[lag:]
    else:
        x, y = a[-lag:], b[: len(b) + lag]
    n = min(len(x), len(y)); x, y = x[:n], y[:n]
    mx, my = sum(x) / n, sum(y) / n
    sxy = sum((p - mx) * (q - my) for p, q in zip(x, y))
    sxx = sum((p - mx) ** 2 for p in x); syy = sum((q - my) ** 2 for q in y)
    return sxy / (sxx * syy) ** .5 if sxx and syy else 0.0


def masking_windows(voice, bed):
    """Advisory mono RMS comparison using the bed-subtracted signal on the mix clock."""
    width = SYNC_RATE // 4
    windows = []
    stop = min(len(voice), len(bed))
    for start in range(0, stop, width):
        end = min(start + width, stop)
        speech = sum(v*v for v in voice[start:end])
        background = sum(v*v for v in bed[start:end])
        # Ignore silence, short tails and quiet breaths below -40 dBFS.
        if end-start >= width//2 and speech >= (end-start)*(32768*.01)**2 and background:
            margin = 10*math.log10(speech/background)
            if margin < 6:
                windows.append(dict(start=start/SYNC_RATE, end=end/SYNC_RATE, margin_db=round(margin, 2)))
    return dict(count=len(windows), inspect_first=sorted(windows, key=lambda w:w["margin_db"])[:5],
                scope="Mono 250 ms RMS under 6 dB separation. Listen before changing music or effect levels.")


def sync_check(narration, mix, bed=None):
    """Lag of the narration inside the mix, from amplitude-envelope cross-correlation.

    The music+SFX bed stem (rendered through the identical graph, gain and limiter with the narration muted) is subtracted
    from the mix first, isolating the narration as it was actually mixed. Gain, normalization and limiting change the
    amplitude, not the timing, so the envelope correlation peak gives the offset. Coarse search: 10 ms frames over ±500 ms;
    fine search: 1 ms frames within ±20 ms of the coarse peak.
    """
    source = pcm_mono(narration)
    if bed:
        isolated = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(mix), "-i", str(bed), "-filter_complex",
                                   "[0][1]amerge=inputs=2,pan=mono|c0=0.5*c0+0.5*c1-0.5*c2-0.5*c3", "-ar", str(SYNC_RATE), "-f", "s16le", "-"],
                                  capture_output=True, check=True).stdout
        target = array.array("h"); target.frombytes(isolated[: len(isolated) // 2 * 2])
        if sys.byteorder != "little":
            target.byteswap()
    else:
        target = pcm_mono(mix)
    coarse_frame, fine_frame = SYNC_RATE // 100, SYNC_RATE // 1000
    ca, cb = envelope(source, coarse_frame), envelope(target, coarse_frame)
    coarse = max(range(-50, 51), key=lambda lag: corr_at(ca, cb, lag))
    fa, fb = envelope(source, fine_frame), envelope(target, fine_frame)
    lags = range(coarse * 10 - 20, coarse * 10 + 21)
    scores = {lag: corr_at(fa, fb, lag) for lag in lags}
    best = max(scores, key=scores.get)
    return dict(method="bed-subtracted envelope cross-correlation" if bed else "envelope cross-correlation",
                masking=masking_windows(target, pcm_mono(bed)) if bed else None,
                lag_ms=best, correlation=round(scores[best], 5), max_lag_ms=SYNC_MAX_LAG_MS, min_correlation=SYNC_MIN_CORR,
                passed=abs(best) <= SYNC_MAX_LAG_MS and scores[best] >= SYNC_MIN_CORR)



def ambience_tracks(spec, total):
    """Validate authored constant or linearly interpolated listener-relative positions."""
    tracks = spec.get("ambience", [])
    if not isinstance(tracks, list) or len(tracks) > 16:
        raise ValueError("ambience must be a list of at most 16 tracks")
    def number(x, lo, hi):
        return type(x) in (int, float) and math.isfinite(x) and lo <= x <= hi
    for track in tracks:
        if not isinstance(track, dict) or not isinstance(track.get("file"), str) or not track["file"]:
            raise ValueError("ambience needs a file")
        start, end = track.get("start", 0), track.get("end", total)
        if not number(start, 0, total) or not number(end, 0, total + 1e-9) or end <= start:
            raise ValueError("ambience interval outside narration")
        # Use whole 48 kHz samples, so onset is not rounded to milliseconds.
        start, end = round(start * 48000), round(end * 48000)
        if end <= start:
            raise ValueError("ambience interval shorter than a sample")
        length = (end - start) / 48000
        gain = track.get("gain_db", -24)
        fi, fo = track.get("fade_in", min(.2, length / 2)), track.get("fade_out", min(.2, length / 2))
        if not number(gain, -80, 0) or not number(fi, 0, length) or not number(fo, 0, length) or fi + fo > length + 1e-9:
            raise ValueError("ambience invalid gain or fades")
        keys = track.get("positions", [[0, 0, 1]])
        if not isinstance(keys, list) or not 1 <= len(keys) <= 32:
            raise ValueError("ambience needs 1..32 position keys")
        last = -1
        for key in keys:
            if not isinstance(key, list) or len(key) != 3 or not number(key[0], 0, length) or key[0] <= last or not number(key[1], -1, 1) or not number(key[2], 1, 100):
                raise ValueError("ambience position is [local seconds, pan -1..1, distance 1..100]")
            last = key[0]
        if keys[0][0] != 0:
            raise ValueError("ambience first position must start at zero")
        duck = track.get("duck")
        if duck is not None:
            if not isinstance(duck,dict) or set(duck)!={"threshold","ratio","attack_ms","release_ms"} or not (
                number(duck["threshold"],.001,1) and number(duck["ratio"],1,20) and
                number(duck["attack_ms"],.01,2000) and number(duck["release_ms"],.01,9000)):
                raise ValueError("invalid ambience ducking parameters")
        yield track, start, end, gain, fi, fo, keys


def spatial_expr(keys, index):
    """FFmpeg expression, held at endpoints, linear between keys."""
    expr = str(keys[-1][index])
    for a, b in reversed(list(zip(keys, keys[1:]))):
        line = f"({a[index]}+({b[index]}-({a[index]}))*(t-{a[0]})/{b[0]-a[0]})"
        expr = f"if(lt(t,{b[0]}),{line},{expr})"
    return expr



def foley_events(spec, total):
    """Consume authored action events on the narration clock, without guessing contacts."""
    block = spec.get("foley")
    if block is None:
        return []
    if not isinstance(block, dict) or block.get("schema") != "video-creator.foley" or block.get("version") != 1:
        raise ValueError("invalid foley event contract")
    rate, events = block.get("sample_rate"), block.get("events")
    source = block.get("source_sha256")
    if type(rate) is not int or not 1 <= rate <= 192000 or not isinstance(source, str) or not re.fullmatch(r"[0-9a-f]{64}", source):
        raise ValueError("foley requires sample rate and action source SHA-256")
    if not isinstance(events, list) or len(events) > 64:
        raise ValueError("foley allows at most 64 events per mix")
    def number(x, lo, hi):
        return type(x) in (int, float) and math.isfinite(x) and lo <= x <= hi
    seen, out = set(), []
    for event in events:
        if not isinstance(event, dict):
            raise ValueError("invalid foley event")
        eid, sample = event.get("id"), event.get("sample")
        if not isinstance(eid, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}", eid) or eid in seen:
            raise ValueError("foley event ids must be unique")
        seen.add(eid)
        if type(sample) is not int or not 0 <= sample < total * rate:
            raise ValueError("foley sample outside narration")
        start = round(sample * 48000 / rate)
        if start >= round(total * 48000):
            raise ValueError("foley onset outside output")
        if any(not isinstance(event.get(k), str) or not event[k].strip() for k in ("file", "action", "material")):
            raise ValueError("foley requires file, action and material")
        gain, pan, dist = event.get("gain_db", -24), event.get("pan", 0), event.get("distance", 1)
        if not number(gain, -80, 0) or not number(pan, -1, 1) or not number(dist, 1, 100):
            raise ValueError("invalid foley gain or position")
        out.append(dict(id=eid, sample=sample, start_sample=start, file=event["file"],
                        action=event["action"], material=event["material"], gain_db=gain, pan=pan, distance=dist))
    return sorted(out, key=lambda e: (e["start_sample"], e["id"]))


def build_graph(spec, base, total, narration_gain=1.0):
    """Return (inputs, filter_complex) mixing narration, ducked music and delayed SFX into [mix]."""
    inputs, chains, mix = [str(base / spec["narration"])], [], []
    ambient = list(ambience_tracks(spec,total))
    duck_effects = spec.get("duck_effects", False)
    if not isinstance(duck_effects, bool):
        raise ValueError("duck_effects must be boolean")
    events = foley_events(spec, total)
    if not (spec.get("music") or spec.get("sfx") or ambient or events):
        # One stream needs no sidechain split or summing. FFmpeg 7 can abort
        # when a lone input is routed through both amix and a discarded key.
        return inputs, (
            f"[0:a]aresample=48000,aformat=channel_layouts=stereo,"
            f"volume={narration_gain},atrim=0:{total}[mix]"
        )
    duck_indices = [k for k,row in enumerate(ambient) if row[0].get("duck") is not None]
    # Split only for active sidechains. An unused anullsink branch can
    # trigger a scheduling assertion in FFmpeg 7 on narration-only mixes.
    outputs = ["[nar]"]
    if duck_effects and (spec.get("sfx") or events):
        outputs.append("[effectkey]")
    if (spec.get("music") or {}).get("duck"):
        outputs.append("[key]")
    outputs.extend(f"[ambkey{k}]" for k in duck_indices)
    split = f",asplit={len(outputs)}" if len(outputs) > 1 else ""
    chains.append("[0:a]aresample=48000,aformat=channel_layouts=stereo" + split + "".join(outputs))
    mix.append(f"[nar]volume={narration_gain}[narv]")
    if spec.get("music"):
        m = spec["music"]; inputs.append(str(base / m["file"])); i = len(inputs) - 1
        fade_out = m.get("fade_out", 2.0)
        chains.append(f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{total},volume={m.get('gain_db', 0)}dB,"
                      f"afade=t=in:d={m.get('fade_in', 1.5)},afade=t=out:st={max(0, total - fade_out)}:d={fade_out}[mus]")
        d = m.get("duck")
        if d:
            chains.append(f"[mus][key]sidechaincompress=threshold={d['threshold']}:ratio={d['ratio']}:attack={d['attack_ms']}:release={d['release_ms']}[musd]")
            music_label = "[musd]"
        else:
            music_label = "[mus]"
    else:
        music_label = None
    sfx_labels = []
    for k, sfx in enumerate(spec.get("sfx", [])):
        inputs.append(str(base / sfx["file"])); i = len(inputs) - 1
        delay = max(0, round(sfx["at"] * 1000))
        chains.append(f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo,volume={sfx.get('gain_db', -18)}dB,adelay={delay}|{delay}[s{k}]")
        sfx_labels.append(f"[s{k}]")
    ambient_labels = []
    for k, (track, start, end, gain, fi, fo, keys) in enumerate(ambient):
        inputs.append(str(base / track["file"])); i = len(inputs) - 1
        length = (end - start) / 48000
        pan, dist = spatial_expr(keys, 1), spatial_expr(keys, 2)
        # Equal-power stereo pan, inverse-distance amplitude (reference distance 1).
        left = f"val(0)*sqrt((1-({pan}))/2)/({dist})"
        right = f"val(0)*sqrt((1+({pan}))/2)/({dist})"
        chain = (f"[{i}:a]aresample=48000,aformat=channel_layouts=mono,atrim=end_sample={end-start},"
                 f"asetpts=PTS-STARTPTS,volume={gain}dB,aeval=exprs='{left}|{right}':channel_layout=stereo")
        if fi:
            chain += f",afade=t=in:d={fi}"
        if fo:
            chain += f",afade=t=out:st={length-fo}:d={fo}"
        if track.get("duck") is not None:
            d=track["duck"]
            # Pad the delayed layer to the full narration interval so the
            # compressor key uses the absolute clock, not source-local time.
            chains.append(chain + f",adelay={start}S:all=1,apad,atrim=end_sample={round(total*48000)}[ambraw{k}]")
            chains.append(f"[ambraw{k}][ambkey{k}]sidechaincompress=threshold={d['threshold']}:ratio={d['ratio']}:attack={d['attack_ms']}:release={d['release_ms']}[amb{k}]")
        else:
            chains.append(chain + f",adelay={start}S:all=1[amb{k}]")
        ambient_labels.append(f"[amb{k}]")
    foley_labels = []
    # Reuse a single decoded source per asset, then split for repeated events.
    groups = {}
    for k, event in enumerate(events):
        groups.setdefault(event["file"], []).append((k, event))
    for file, group in groups.items():
        inputs.append(str(base / file)); i = len(inputs) - 1
        source = f"[{i}:a]aresample=48000,aformat=channel_layouts=mono,asetpts=PTS-STARTPTS"
        names = [f"[fs{k}]" for k, _ in group]
        chains.append(source + (f",asplit={len(group)}" if len(group) > 1 else "") + "".join(names))
        for k, event in group:
            l = math.sqrt((1-event["pan"])/2)/event["distance"]
            r = math.sqrt((1+event["pan"])/2)/event["distance"]
            chains.append(f"[fs{k}]volume={event['gain_db']}dB,pan=stereo|c0={l:.12f}*c0|c1={r:.12f}*c0,"
                          f"adelay={event['start_sample']}S:all=1[f{k}]")
            foley_labels.append(f"[f{k}]")
    effects = sfx_labels + foley_labels
    if duck_effects and effects:
        chains.append(f"{''.join(effects)}amix=inputs={len(effects)}:duration=longest:normalize=0,"
                      f"apad,atrim=end_sample={round(total*48000)}[effects]")
        chains.append("[effects][effectkey]sidechaincompress=threshold=0.025:ratio=4:attack=8:release=180[softfx]")
        effects = ["[softfx]"]
    labels = ["[narv]"] + ([music_label] if music_label else []) + (
        effects + ambient_labels if duck_effects else sfx_labels + ambient_labels + foley_labels)
    graph = ";".join(chains + mix) + f";{''.join(labels)}amix=inputs={len(labels)}:duration=first:dropout_transition=0:normalize=0,atrim=0:{total}[mix]"
    return inputs, graph


@lru_cache(maxsize=1)
def native_limiter_latency():
    return bool(re.search(r"(?m)^\s+latency\s+<boolean>", run(["ffmpeg", "-hide_banner", "-h", "filter=alimiter"])))


@lru_cache(maxsize=1)
def limiter_delay_samples():
    """Measure the installed FFmpeg's fixed lookahead, without shifting narration."""
    probe = subprocess.check_output(
        ["ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i",
         r"aevalsrc=if(eq(n\,1000)\,0.5\,0):s=48000:d=0.1",
         "-af", "alimiter=limit=0.8:level=disabled:attack=5",
         "-f", "f32le", "-"], timeout=15)
    samples = array.array("f")
    samples.frombytes(probe)
    if sys.byteorder != "little":
        samples.byteswap()
    if len(samples) != 4800:
        raise RuntimeError("unexpected FFmpeg limiter probe length")
    peak = max(range(len(samples)), key=lambda i: abs(samples[i]))
    delay = peak - 1000
    if not 1 <= delay <= 480 or abs(samples[peak] - .5) > .001:
        raise RuntimeError("cannot establish safe FFmpeg limiter delay")
    return delay


def limiter_filter(tp, native_latency=None):
    """Input must already be 48 kHz. Preserve length, alignment and final samples."""
    limit = 10 ** (tp / 20)
    base = f"alimiter=limit={limit:.4f}:level=disabled"
    if native_latency is None:
        native_latency = native_limiter_latency()
    if native_latency:
        return base + ":latency=1"
    # Older FFmpeg lacks latency=1. Flush the measured lookahead with zero
    # padding, remove exactly its leading delayed samples and reset timestamps.
    delay = limiter_delay_samples()
    return f"apad=pad_len={delay},{base}:attack=5,atrim=start_sample={delay},asetpts=PTS-STARTPTS"


def render(spec, base, total, out, narration_gain, loud=None):
    inputs, graph = build_graph(spec, base, total, narration_gain)
    tail = "[mix]"
    if loud:
        graph += (f";[mix]loudnorm=I={loud['target']}:TP={loud['tp']}:LRA=11:measured_I={loud['m']['input_i']}:measured_TP={loud['m']['input_tp']}:"
                  f"measured_LRA={loud['m']['input_lra']}:measured_thresh={loud['m']['input_thresh']}:offset={loud['m']['target_offset']}:linear=true,"
                  f"aresample=48000,{limiter_filter(loud['tp'])}[out]")
        tail = "[out]"
    args = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y"]
    for path in inputs:
        args += ["-i", path]
    run(args + ["-filter_complex", graph, "-map", tail, "-ar", "48000", "-c:a", "pcm_s16le", str(out)])


def main():
    if sys.argv[1] == "--check-sync":
        # python mix_audio.py --check-sync <narration.wav> <mix.wav> [<bed.wav>]  (validate an existing mix; writes nothing)
        result = sync_check(*sys.argv[2:5])
        print(json.dumps(result))
        sys.exit(0 if result["passed"] else 1)
    spec_path = Path(sys.argv[1]).resolve(); base = spec_path.parent
    overwrite = "--overwrite" in sys.argv[2:]
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    narration = base / spec["narration"]
    out = base / spec["output"]
    targets = [out, out.with_suffix(".bed.wav"), out.with_suffix(".evidence.json")] + ([base / spec["video"]["output"]] if spec.get("video") else [])
    package = Path(__file__).resolve().parents[2]
    for target in targets:
        if target.resolve().is_relative_to(package):
            raise ValueError(f"Outputs must live outside the Skill package: {target}")
        if target.exists() and not overwrite:
            raise FileExistsError(f"{target} exists; pass --overwrite to replace mix outputs deliberately")
    manifest = json.loads((base / spec["manifest"]).read_text(encoding="utf-8")) if spec.get("manifest") else {"assets": {}}
    known = {a["sha256"]: a for a in manifest["assets"].values()}
    used = [spec["music"]["file"]] if spec.get("music") else []
    used += [s["file"] for s in spec.get("sfx", [])]
    total = duration(narration)
    ambient = list(ambience_tracks(spec, total))
    used += [t[0]["file"] for t in ambient]
    foley = foley_events(spec, total)
    used += [e["file"] for e in foley]
    provenance = {}
    for rel in sorted(set(used)):
        entry = known.get(sha256(base / rel))
        if not entry or not entry.get("license"):
            raise ValueError(f"Asset without verified provenance/license: {rel}")
        provenance[rel] = asset_provenance(entry)
    for event in foley:
        if provenance[event["file"]]["kind"] != "foley":
            raise ValueError("foley event requires a manifest asset of kind foley")
    for track, start, end, *_ in ambient:
        if duration(base / track["file"]) + 1 / 48000 < (end - start) / 48000:
            raise ValueError("Ambience shorter than its authored interval")
    if spec.get("music") and duration(base / spec["music"]["file"]) < total:
        raise ValueError("Music shorter than narration")
    for s in spec.get("sfx", []):
        if not 0 <= s["at"] < total:
            raise ValueError(f"SFX time outside narration: {s}")
    target, tp = spec["loudness"]["integrated_lufs"], spec["loudness"]["true_peak_db"]
    inputs, graph = build_graph(spec, base, total, 1.0)
    args = ["ffmpeg", "-hide_banner", "-nostats", "-y"] + sum((["-i", p] for p in inputs), [])
    text = run(args + ["-filter_complex", graph + f";[mix]loudnorm=I={target}:TP={tp}:LRA=11:print_format=json[o]", "-map", "[o]", "-f", "null", "-"])
    measured = json.loads(text[text.rfind("{"):text.rfind("}") + 1])
    render(spec, base, total, out, 1.0, dict(target=target, tp=tp, m=measured))
    # Bed-only stem (same graph and ducking, narration muted) to measure speech-to-bed separation.
    bed = out.with_suffix(".bed.wav")
    render(spec, base, total, bed, 0.0, dict(target=target, tp=tp, m=measured))
    gain = target - float(measured["input_i"])
    nar_level = r128(narration)["integrated"] + gain
    mixed, bed_level = r128(out), r128(bed)["integrated"]
    sync = sync_check(narration, out, bed)
    checks = {
        "duration_matches_narration": abs(duration(out) - total) < 0.005,
        "integrated_lufs_within_1lu": abs(mixed["integrated"] - target) <= 1.0,
        "true_peak_below_limit": mixed["true_peak"] <= tp + 0.1,
        "narration_aligned": sync["passed"],
        "speech_over_bed_lu": (nar_level - bed_level) >= spec.get("intelligibility_min_lu", 12),
    }
    evidence = dict(spec=spec_path.name, narration=dict(path=spec["narration"], sha256=sha256(narration), seconds=total),
                    output=dict(path=spec["output"], sha256=sha256(out), seconds=duration(out), **mixed),
                    loudnorm_first_pass=measured, applied_gain_db=gain, narration_lufs_in_mix=nar_level, bed_lufs=bed_level,
                    speech_over_bed_lu=nar_level - bed_level, sync=sync, provenance=provenance, checks=checks)
    if spec.get("foley") is not None:
        evidence["foley"] = dict(source_sha256=spec["foley"]["source_sha256"],
                                 input_sample_rate=spec["foley"]["sample_rate"], output_sample_rate=48000, events=foley)
    if ambient:
        evidence["ambience"] = [dict(file=t["file"], start_sample=start, end_sample=end, gain_db=gain,
                                     fade_in=fi, fade_out=fo, positions=keys, sample_rate=48000, duck=t.get("duck"))
                                for t, start, end, gain, fi, fo, keys in ambient]
    if spec.get("video"):
        v = spec["video"]; src, dst = base / v["input"], base / v["output"]
        # Bound the audio filter to the actual video stream duration. Older
        # FFmpeg versions can buffer past the video end with infinite apad and
        # -shortest. Do not truncate or re-encode the copied video stream.
        source_video = json.loads(run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                                      "-show_entries", "stream=duration,r_frame_rate", "-of", "json", str(src)]))["streams"][0]
        video_seconds = float(source_video["duration"])
        rate_num, rate_den = map(int, source_video["r_frame_rate"].split("/"))
        if not math.isfinite(video_seconds) or video_seconds <= 0 or rate_num <= 0 or rate_den <= 0:
            raise ValueError("mux needs a finite positive video duration and frame rate")
        run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(src), "-i", str(out), "-map", "0:v", "-map", "1:a",
             "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
             "-af", f"apad,atrim=duration={video_seconds:.9f}", "-movflags", "+faststart", str(dst)])
        md5 = lambda p: run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(p), "-map", "0:v", "-c", "copy", "-f", "md5", "-"]).strip()
        probe = json.loads(run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,duration,sample_rate,channels,nb_frames", "-of", "json", str(dst)]))
        decode = run(["ffmpeg", "-hide_banner", "-v", "error", "-i", str(dst), "-f", "null", "-"]).strip()
        checks["video_stream_copied_unchanged"] = md5(src) == md5(dst)
        video_stream = next(row for row in probe["streams"] if row["codec_type"] == "video")
        audio_stream = next(row for row in probe["streams"] if row["codec_type"] == "audio")
        checks["mux_duration_aligned"] = abs(float(video_stream["duration"]) - float(audio_stream["duration"])) <= rate_den / rate_num + .03
        checks["mp4_decodes"] = not decode
        evidence["video"] = dict(input=v["input"], output=v["output"], sha256=sha256(dst), streams=probe["streams"])
    evidence["passed"] = all(checks.values())
    out.with_suffix(".evidence.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(dict(passed=evidence["passed"], checks=checks, lufs=mixed, speech_over_bed_lu=round(nar_level - bed_level, 1),
                          sync=sync)))
    if not evidence["passed"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
