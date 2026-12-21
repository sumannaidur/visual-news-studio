"""P014.3C focused audio tests (system Python + FFmpeg). Self-contained since P026.4: a deterministic synthetic speech-like
narration (band-limited pink noise with a 4.3 Hz syllable envelope and two pauses, 24 kHz mono) replaces the P013 recordings.

python -I skills/video-creator/scripts/tests/test_audio.py [--repo <root>] [--work <scratch>]
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

PKG = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("--repo", default=str(PKG.parents[1]))
ap.add_argument("--work", default=str(Path(tempfile.gettempdir()) / "vc-p014c-tests"))
a = ap.parse_args()
repo, work = Path(a.repo).resolve(), Path(a.work).resolve()
shutil.rmtree(work, ignore_errors=True); work.mkdir(parents=True)
results = []
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()


def check(name, ok, **detail):
    results.append(dict(name=name, **detail, status="passed" if ok else "failed"))
    print(("PASS " if ok else "FAIL ") + name + " " + json.dumps(detail, ensure_ascii=False)[:400])


def skip(name, reason):
    results.append(dict(name=name, status="skipped", reason=reason))
    print(f"SKIP {name} ({reason})")


# 1. No experiments/ references (provenance lines excluded); run everything from an installed copy outside the repo.
refs = [f"{f.name}:{n}" for f in (PKG / "scripts" / "audio").glob("*.py")
        for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1) if "experiments" in line and "Packaged from" not in line]
check("no experiments/ references in packaged audio code", not refs, refs=refs)
installed = work / "installed" / "video-creator"
shutil.copytree(PKG, installed)
audio = installed / "scripts" / "audio"
py = lambda *args: subprocess.run([sys.executable, "-I", *map(str, args)], capture_output=True, text=True, encoding="utf-8")

# 2. Thresholds unchanged from P013.5.2.
src = (audio / "mix_audio.py").read_text(encoding="utf-8")
check("sync thresholds and limiter latency preserved", "SYNC_MAX_LAG_MS = 2" in src and "SYNC_MIN_CORR = 0.95" in src and "latency=1" in src)

sys.dont_write_bytecode = True
sys.path.insert(0, str(audio))
from mix_audio import masking_windows, SYNC_RATE
n = SYNC_RATE // 4
risk = masking_windows([0]*n + [4000]*2*n, [7000]*n + [100]*n + [3500]*n)
check("local speech competition excludes pauses and finds the loud effect", risk["count"]==1 and risk["inspect_first"][0]["start"]==.5)

# 3. Assets: generated outside the package, refused inside it, never silently overwritten.
project = work / "project"; assets = project / "audio" / "assets"
r = py(audio / "make_procedural_assets.py", assets, "--music-seconds", "12", "--ambience-seconds", "12", "--foley")
r2 = py(audio / "make_procedural_assets.py", assets, "--music-seconds", "12")
r3 = py(audio / "make_procedural_assets.py", installed / "assets-here")
check("asset generator: manifest written, overwrite refused, package path refused",
      r.returncode == 0 and (assets / "assets-manifest.json").exists() and r2.returncode != 0 and "--overwrite" in r2.stderr and r3.returncode != 0,
      first=r.returncode, second=r2.stderr.strip()[-120:], inside=r3.stderr.strip()[-80:])

# Synthetic speech-like narration fixture (deterministic seed), used by the sync and mix tests below.
speech = work / "synthetic-narration.wav"
subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.6:sample_rate=24000:seed=7:duration=8.925",
                "-af", "bandpass=f=900:width_type=h:w=1600,volume='0.15+0.85*abs(sin(PI*4.3*t))':eval=frame,volume=enable='between(t,2.6,3.2)+between(t,5.7,6.3)':volume=0,loudnorm=I=-18:TP=-2:LRA=11",
                "-ac", "1", "-ar", "24000", "-c:a", "pcm_s16le", str(speech)], check=True)

# 4. The eight P013.5.1 synchronization tests, from the installed copy.
r = py(installed / "scripts" / "tests" / "test_sync.py", speech, assets / "music-pad.wav")
check("eight synchronization regression tests", r.returncode == 0 and r.stdout.count("PASS") == 8, out=r.stdout.strip().splitlines()[-1:] if r.stdout else r.stderr[-200:])

# 5. Short mix + video mux smoke test (music, two effects, ducking, loudness, peak, sync, stream copy).
narration = project / "narration.wav"
shutil.copy(speech, narration)
seconds = 8.925
subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", f"color=c=0x427361:s=270x480:r=30:d={seconds}",
                "-i", str(narration), "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
                str(project / "preview.mp4")], check=True)
spec = {"narration": "narration.wav", "manifest": "audio/assets/assets-manifest.json",
        "music": {"file": "audio/assets/music-pad.wav", "gain_db": 2, "fade_in": 1.0, "fade_out": 1.5, "duck": {"threshold": 0.03, "ratio": 8, "attack_ms": 30, "release_ms": 600}},
        "sfx": [{"file": "audio/assets/whoosh.wav", "at": 1.6, "gain_db": -16, "why": "test transition"},
                {"file": "audio/assets/pop.wav", "at": 4.375, "gain_db": -22, "why": "test reveal"}],
        "loudness": {"integrated_lufs": -16, "true_peak_db": -1.5}, "intelligibility_min_lu": 12,
        "output": "audio/mix.wav", "video": {"input": "preview.mp4", "output": "preview-mixed.mp4"}}
(project / "mix-spec.json").write_text(json.dumps(spec, indent=2), encoding="utf-8")
r = py(audio / "mix_audio.py", project / "mix-spec.json")
ev = json.loads((project / "audio/mix.evidence.json").read_text(encoding="utf-8")) if r.returncode == 0 else {}
check("mix + mux smoke: all checks pass, video stream copied", r.returncode == 0 and ev.get("passed") and ev["checks"].get("video_stream_copied_unchanged"),
      checks=ev.get("checks"), lufs=ev.get("output", {}).get("integrated"), peak=ev.get("output", {}).get("true_peak"), sync=ev.get("sync"), err=r.stderr[-200:])
soft = dict(spec, duck_effects=True, output="audio/soft.wav")
soft.pop("video")
(project / "soft.json").write_text(json.dumps(soft),encoding="utf-8")
soft_run = py(audio / "mix_audio.py", project / "soft.json")
soft_ev = json.loads((project / "audio/soft.evidence.json").read_text()) if soft_run.returncode==0 else {}
check("ducked effects preserve sync and report local masking", soft_ev.get("passed") and
      soft_ev["sync"]["masking"]["count"]>=0, err=soft_run.stderr[-240:])
check("mux has bounded audio duration", ev.get("checks", {}).get("mux_duration_aligned") is True,
      streams=ev.get("video", {}).get("streams"))
r = py(audio / "mix_audio.py", project / "mix-spec.json")
check("rerun refuses to overwrite existing mix outputs", r.returncode != 0 and "--overwrite" in r.stderr, err=r.stderr.strip()[-150:])

# 6. Narration-only mix (no music, no effects).
only = {k: v for k, v in spec.items() if k not in ("music", "sfx", "video")} | {"output": "audio/narration-only.wav"}
(project / "only-spec.json").write_text(json.dumps(only, indent=2), encoding="utf-8")
r = py(audio / "mix_audio.py", project / "only-spec.json")
ev = json.loads((project / "audio/narration-only.evidence.json").read_text(encoding="utf-8")) if r.returncode == 0 else {}
check("narration-only mix passes loudness, peak and sync", r.returncode == 0 and ev.get("passed") and not ev.get("provenance"),
      checks=ev.get("checks"), sync=ev.get("sync"), err=r.stderr[-200:])
only_mux = {**only, "output": "audio/narration-only-mux.wav",
            "video": {"input": "preview.mp4", "output": "narration-only.mp4"}}
(project / "only-mux-spec.json").write_text(json.dumps(only_mux), encoding="utf-8")
r = py(audio / "mix_audio.py", project / "only-mux-spec.json")
mx = json.loads((project / "audio/narration-only-mux.evidence.json").read_text(encoding="utf-8")) if r.returncode == 0 else {}
check("narration-only video mux keeps the original video stream and narration alignment",
      r.returncode == 0 and mx["checks"]["video_stream_copied_unchanged"] and mx["sync"]["passed"],
      checks=mx.get("checks"), err=r.stderr[-200:])

# 7. Provenance: a hash-mismatched file and an unlicensed manifest entry are both refused.
bad = project / "audio/assets/pop-edited.wav"
data = bytearray((assets / "pop.wav").read_bytes()); data[-2] ^= 1; bad.write_bytes(bytes(data))
mis = only | {"sfx": [{"file": "audio/assets/pop-edited.wav", "at": 2.0, "gain_db": -22}], "output": "audio/bad1.wav"}
(project / "bad1.json").write_text(json.dumps(mis), encoding="utf-8")
r = py(audio / "mix_audio.py", project / "bad1.json")
check("rejects asset whose hash is not in the manifest", r.returncode != 0 and "provenance" in r.stderr, err=r.stderr.strip()[-120:])
manifest = json.loads((assets / "assets-manifest.json").read_text(encoding="utf-8"))
manifest["assets"]["pop"]["license"] = ""
(project / "audio/assets/unlicensed-manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
unl = only | {"manifest": "audio/assets/unlicensed-manifest.json", "sfx": [{"file": "audio/assets/pop.wav", "at": 2.0, "gain_db": -22}], "output": "audio/bad2.wav"}
(project / "bad2.json").write_text(json.dumps(unl), encoding="utf-8")
r = py(audio / "mix_audio.py", project / "bad2.json")
check("rejects asset whose manifest entry has no license", r.returncode != 0 and "license" in r.stderr, err=r.stderr.strip()[-120:])

# P035.3: original ambience and listener-relative spatial motion.
import array
import wave
manifest = json.loads((assets / "assets-manifest.json").read_text(encoding="utf-8"))
check("four original ambience assets with matching provenance",
      all(manifest["assets"].get(n, {}).get("kind") == "ambience" and
          manifest["assets"][n]["sha256"] == sha(assets / (n + ".wav"))
          for n in ("room-tone", "wind", "rain", "machine-hum")))
amb = only | {"ambience": [{"file": "audio/assets/machine-hum.wav", "start": 1, "end": 7,
                            "gain_db": -12, "positions": [[0, -1, 1], [2, -1, 1], [3, 1, 1], [4, 1, 1], [5, 1, 3], [6, 1, 3]]}],
              "output": "audio/spatial.wav"}
(project / "spatial.json").write_text(json.dumps(amb), encoding="utf-8")
r = py(audio / "mix_audio.py", project / "spatial.json")
ev = json.loads((project / "audio/spatial.evidence.json").read_text(encoding="utf-8")) if r.returncode == 0 else {}
check("spatial ambience mix passes existing gates and records sample interval",
      r.returncode == 0 and ev.get("passed") and ev["ambience"][0]["start_sample"] == 48000
      and ev["ambience"][0]["end_sample"] == 336000, err=r.stderr[-400:])
if ev:
    with wave.open(str(project / "audio/spatial.bed.wav"), "rb") as w:
        samples = array.array("h", w.readframes(w.getnframes()))
    if sys.byteorder != "little":
        samples.byteswap()
    def rms(lo, hi, ch):
        v = samples[2*round(lo*48000)+ch:2*round(hi*48000):2]
        return (sum(x*x for x in v)/len(v))**.5
    left, right = rms(1.5, 2.5, 0), rms(4.2, 4.8, 1)
    far = rms(6.2, 6.6, 1)
    check("actual stereo movement, distance attenuation and silence outside interval",
          left > 5*rms(1.5, 2.5, 1) and right > 5*rms(4.2, 4.8, 0)
          and right > 2*far > 0 and rms(.2,.8,0) < 2 and rms(7.3,8,1) < 2,
          left=left, right=right, far=far)
else:
    check("actual stereo movement, distance attenuation and silence outside interval", False)
bad_amb = amb | {"output": "audio/bad-amb.wav", "ambience": [amb["ambience"][0] | {"positions": [[0, 2, 1]]}]}
(project / "bad-amb.json").write_text(json.dumps(bad_amb), encoding="utf-8")
r = py(audio / "mix_audio.py", project / "bad-amb.json")
check("invalid spatial position rejected before rendering", r.returncode != 0 and "ambience position" in r.stderr
      and not (project / "audio/bad-amb.wav").exists())

# P035.4: repeat a source at fractional-millisecond sample offsets.
check("six original Foley assets with provenance",
      all(manifest["assets"].get(n, {}).get("kind") == "foley" and
          manifest["assets"][n]["sha256"] == sha(assets / (n + ".wav"))
          for n in ("step-wood", "step-stone", "cloth-rustle", "wood-impact", "metal-contact", "gear-click")))
event = {"id": "step-a", "sample": 24001, "file": "audio/assets/step-wood.wav",
         "action": "foot plant", "material": "wood", "gain_db": -24, "pan": -1}
foley = only | {"output": "audio/foley.wav", "foley": {
    "schema": "video-creator.foley", "version": 1, "sample_rate": 24000,
    "source_sha256": "a" * 64, "events": [event, event | {"id": "step-b", "sample": 96003, "pan": 1}]}}
(project / "foley.json").write_text(json.dumps(foley), encoding="utf-8")
r = py(audio / "mix_audio.py", project / "foley.json")
ev = json.loads((project / "audio/foley.evidence.json").read_text(encoding="utf-8")) if r.returncode == 0 else {}
check("Foley mix gates and exact sample offsets", r.returncode == 0 and ev.get("passed")
      and [e["start_sample"] for e in ev["foley"]["events"]] == [48002, 192006], err=r.stderr[-400:])
if ev:
    with wave.open(str(project / "audio/foley.bed.wav"), "rb") as w:
        samples = array.array("h", w.readframes(w.getnframes()))
    if sys.byteorder != "little":
        samples.byteswap()
    def energy(lo, hi, ch):
        v = samples[2*lo+ch:2*hi:2]
        return (sum(x*x for x in v)/len(v))**.5
    check("Foley bed contains correctly timed stereo events and intervening silence",
          energy(48002, 54002, 0) > 5 and energy(48002, 54002, 1) < 2
          and energy(192006, 198006, 1) > 5 and energy(192006, 198006, 0) < 2
          and energy(0, 47900, 0) < 2 and energy(70000, 180000, 1) < 2)
else:
    check("Foley bed contains correctly timed stereo events and intervening silence", False)
bad_f = foley | {"output": "audio/bad-foley.wav", "foley": foley["foley"] | {"events": [event, event]}}
(project / "bad-foley.json").write_text(json.dumps(bad_f), encoding="utf-8")
r = py(audio / "mix_audio.py", project / "bad-foley.json")
check("duplicate action event rejected before rendering", r.returncode != 0 and "unique" in r.stderr
      and not (project / "audio/bad-foley.wav").exists())

# P0.9: compiler -> existing mixer, synthetic media only.
with wave.open(str(narration), "rb") as source:
    action_clock = {"audio": {"sample_rate": source.getframerate(), "sample_count": source.getnframes(), "sha256": sha(narration)}}
action_timeline = project / "action-clock.json"
action_timeline.write_text(json.dumps(action_clock), encoding="utf-8")
action_evidence = project / "action-render.json"
action_evidence.write_text(json.dumps({
    "duration": action_clock["audio"]["sample_count"]/action_clock["audio"]["sample_rate"],
    "failures": [], "media": {"sha256": sha(project/"preview.mp4")},
    "inputs": {"timeline": {"sha256": sha(action_timeline)}, "audio": {"sha256": sha(narration)}},
    "shots": [{"id": "walk", "start": 0, "end": seconds}],
    "constructionActions": [{"shot": "walk", "verb": "walk", "status": "passed", "scope": "generated-state-only",
        "start": 0, "end": 5, "events": [{"kind": "footstep", "at": 24001/24000}, {"kind": "footstep", "at": 96003/24000}]}]
}), encoding="utf-8")
action_policy = project / "action-sound.json"
action_policy.write_text(json.dumps({"version": 1, "rules": [{"shot": "walk", "verb": "walk", "kind": "footstep", "material": "wood", "gain_db": -24}]}), encoding="utf-8")
action_base = project / "action-base.json"
action_base.write_text(json.dumps(only | {"output": "audio/action-mix.wav", "video": {"input": "preview.mp4", "output": "action-mixed.mp4"}}), encoding="utf-8")
action_spec = project / "action-compiled.json"
r = py(audio / "action_foley.py", "--video", project/"preview.mp4", "--evidence", action_evidence,
       "--timeline", action_timeline, "--mix-spec", action_base, "--policy", action_policy, "--out", action_spec)
check("generated action clock compiles to existing Foley contract", r.returncode == 0, err=r.stderr[-300:])
if r.returncode == 0:
    r = py(audio / "mix_audio.py", action_spec)
    action_mix = json.loads((project/"audio/action-mix.evidence.json").read_text(encoding="utf-8")) if r.returncode == 0 else {}
    check("compiled Foley passes native mix and mux with exact sample offsets",
          r.returncode == 0 and action_mix.get("passed") and action_mix["checks"].get("video_stream_copied_unchanged")
          and [e["start_sample"] for e in action_mix["foley"]["events"]] == [48002,192006], err=r.stderr[-300:])
else:
    check("compiled Foley passes native mix and mux with exact sample offsets", False)

# P035.5: editable narrative score, deterministic synthesis and legacy mixer integration.
score = {"schema": "video-creator.score", "version": 1, "seconds": 9, "sections": [
    {"start": 0, "end": 3, "intent": "curiosity", "intensity": .35, "notes": [
        {"at": 0, "duration": 3, "instrument": "pad", "midi": 60}]},
    {"start": 3, "end": 6, "intent": "build", "intensity": .8, "notes": [
        {"at": 0, "duration": 3, "instrument": "pad", "midi": 64},
        {"at": 0, "duration": 3, "instrument": "bass", "midi": 48},
        {"at": .5, "duration": .4, "instrument": "pulse", "midi": 48}]},
    {"start": 6, "end": 9, "intent": "resolution", "intensity": .4, "notes": [
        {"at": 0, "duration": 3, "instrument": "pad", "midi": 60},
        {"at": 1, "duration": 1, "instrument": "pluck", "midi": 72}]}]}
(project / "score.json").write_text(json.dumps(score), encoding="utf-8")
score_dir = project / "audio/score"
r = py(audio / "compose_music.py", project / "score.json", score_dir)
r2 = py(audio / "compose_music.py", project / "score.json", project / "audio/score-repeat")
entry = json.loads((score_dir / "assets-manifest.json").read_text(encoding="utf-8"))["assets"]["cinematic-score"] if r.returncode == 0 else {}
check("original score exact duration and deterministic asset provenance", r.returncode == r2.returncode == 0
      and entry.get("sample_count") == 432000 and entry.get("clipped_samples") == 0
      and entry.get("score_sha256") == sha(project / "score.json")
      and entry.get("sha256") == sha(score_dir / "cinematic-score.wav") == sha(project / "audio/score-repeat/cinematic-score.wav"), err=r.stderr[-300:])
if entry:
    with wave.open(str(score_dir / "cinematic-score.wav"), "rb") as w:
        samples = array.array("h", w.readframes(w.getnframes()))
    if sys.byteorder != "little":
        samples.byteswap()
    def section_rms(lo, hi):
        v = samples[lo*96000:hi*96000]
        return (sum(x*x for x in v)/len(v))**.5
    check("score intensity follows authored narrative and ends at zero",
          section_rms(3,6) > 1.5*section_rms(0,3) > 0 and section_rms(6,9) < section_rms(3,6)
          and samples[0] == samples[1] == samples[-1] == samples[-2] == 0)
else:
    check("score intensity follows authored narrative and ends at zero", False)
music_spec = only | {"manifest": "audio/score/assets-manifest.json", "music": {
    "file": "audio/score/cinematic-score.wav", "gain_db": -12, "fade_in": .2, "fade_out": .3,
    "duck": {"threshold": .03, "ratio": 8, "attack_ms": 30, "release_ms": 600}},
    "output": "audio/score-mix.wav"}
(project / "score-mix.json").write_text(json.dumps(music_spec), encoding="utf-8")
r = py(audio / "mix_audio.py", project / "score-mix.json")
check("narrative score passes existing mix gates", r.returncode == 0, err=r.stderr[-300:], out=r.stdout[-300:])
score["sections"][1]["notes"][0]["duration"] = 4
(project / "bad-score.json").write_text(json.dumps(score), encoding="utf-8")
r = py(audio / "compose_music.py", project / "bad-score.json", project / "audio/bad-score")
check("invalid out-of-section note rejected before synthesis", r.returncode != 0 and "note outside section" in r.stderr
      and not (project / "audio/bad-score").exists())

# 8. Regression: the packaged mixer reproduces the accepted P013 flight mix byte for byte (audio only, no video). Repository only.
flights = repo / "experiments/E10/p013-flights"
def p013_missing():
    """Every input the regression needs; several are git-ignored media absent from clones and CI (P026.6B)."""
    spec_file = flights / "audio/mix-spec.json"
    if not spec_file.is_file():
        return [str(spec_file)]
    spec = json.loads(spec_file.read_text(encoding="utf-8"))
    need = [spec.get("narration"), spec.get("manifest"), (spec.get("music") or {}).get("file"), *[s.get("file") for s in spec.get("sfx", [])],
            "flights-mix.wav", "flights-mix.evidence.json"]
    return sorted({str(flights / "audio" / n) for n in need if n and not (flights / "audio" / n).is_file()} | ({"mix-spec.json: missing entries"} if None in need[:3] else set()))


missing = p013_missing()
if missing:
    skip("flight mix regression: same measurements as P013.5.2, residual <= -70 dBFS RMS", "fixtures unavailable: " + ", ".join(missing[:4]))
else:
    fspec = json.loads((flights / "audio/mix-spec.json").read_text(encoding="utf-8"))
    reg = work / "regression"; reg.mkdir()
    fspec["narration"] = str((flights / "audio" / fspec["narration"]).resolve())
    fspec["manifest"] = str((flights / "audio" / fspec["manifest"]).resolve())
    fspec["music"]["file"] = str((flights / "audio" / fspec["music"]["file"]).resolve())
    for s in fspec["sfx"]:
        s["file"] = str((flights / "audio" / s["file"]).resolve())
    fspec.pop("video"); fspec["output"] = "flights-mix.wav"
    (reg / "spec.json").write_text(json.dumps(fspec, ensure_ascii=False), encoding="utf-8")
    r = py(audio / "mix_audio.py", reg / "spec.json")
    # The FFmpeg graph is not bit-reproducible run to run (the unchanged experimental mixer also differs between runs), so compare
    # measurements and the residual against the accepted mix instead of bytes.
    new = json.loads((reg / "flights-mix.evidence.json").read_text(encoding="utf-8")) if r.returncode == 0 else {}
    old = json.loads((flights / "audio/flights-mix.evidence.json").read_text(encoding="utf-8"))
    stats = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(reg / "flights-mix.wav"), "-i", str(flights / "audio/flights-mix.wav"), "-filter_complex",
                            "[0][1]amerge=inputs=2,pan=mono|c0=c0-c2,astats=reset=0", "-f", "null", "-"], capture_output=True, text=True).stderr
    residual = float(stats.split("Overall")[-1].split("RMS level dB:")[1].split()[0]) if "Overall" in stats else 0.0
    same = r.returncode == 0 and new["loudnorm_first_pass"] == old["loudnorm_first_pass"] and new["applied_gain_db"] == old["applied_gain_db"] and     (new["output"]["integrated"], new["output"]["true_peak"]) == (old["output"]["integrated"], old["output"]["true_peak"]) and new["passed"]
    check("flight mix regression: same measurements as P013.5.2, residual <= -70 dBFS RMS", same and residual <= -70,
          residual_rms_db=residual, lufs=new.get("output", {}).get("integrated"), peak=new.get("output", {}).get("true_peak"), err=r.stderr[-200:])

(work / "test-audio-results.json").write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
count = lambda st: sum(x["status"] == st for x in results)
print(f"{count('passed')} passed, {count('failed')} failed, {count('skipped')} skipped")
sys.exit(1 if count("failed") else 0)
