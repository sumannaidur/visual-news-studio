"""Original narrative score from an editable note/section plan, using standard Python only."""
import argparse
import array
import hashlib
import json
import math
from pathlib import Path
import sys
import wave

RATE = 48000
LICENSE = "Original procedural composition synthesized from the authored score; no third-party samples or recordings."
INSTRUMENTS = {"pad", "bass", "pluck", "pulse"}


def number(value, lo, hi):
    return type(value) in (int, float) and math.isfinite(value) and lo <= value <= hi


def validate(plan):
    if not isinstance(plan, dict) or plan.get("schema") != "video-creator.score" or plan.get("version") != 1:
        raise ValueError("expected video-creator.score v1")
    seconds = plan.get("seconds")
    if not number(seconds, 1, 600):
        raise ValueError("score seconds must be 1..600")
    count = math.ceil(seconds * RATE)
    sections = plan.get("sections")
    if not isinstance(sections, list) or not 1 <= len(sections) <= 64:
        raise ValueError("score requires 1..64 sections")
    previous = 0
    events = []
    for section in sections:
        if not isinstance(section, dict) or not isinstance(section.get("intent"), str) or not section["intent"].strip():
            raise ValueError("section requires narrative intent")
        start, end = section.get("start"), section.get("end")
        if not number(start, 0, seconds) or not number(end, 0, seconds) or start < previous or end <= start:
            raise ValueError("score sections must be ordered, non-overlapping and in range")
        previous = end
        energy = section.get("intensity", 1)
        if not number(energy, 0, 1):
            raise ValueError("section intensity must be 0..1")
        notes = section.get("notes")
        if not isinstance(notes, list):
            raise ValueError("section notes must be a list")
        for note in notes:
            if not isinstance(note, dict) or note.get("instrument") not in INSTRUMENTS:
                raise ValueError("unknown score instrument")
            at, length, pitch = note.get("at"), note.get("duration"), note.get("midi")
            gain, pan = note.get("velocity", .5), note.get("pan", 0)
            if not number(at, 0, end-start) or not number(length, .02, 30) or at+length > end-start+1e-9:
                raise ValueError("note outside section")
            if type(pitch) is not int or not 24 <= pitch <= 96 or not number(gain, 0, 1) or not number(pan, -1, 1):
                raise ValueError("invalid note pitch, velocity or pan")
            lo = round((start+at)*RATE)
            hi = min(count, round((start+at+length)*RATE))
            events.append((lo, hi, note["instrument"], pitch, gain*energy, pan))
    if not events or len(events) > 4096:
        raise ValueError("score requires 1..4096 notes")
    # Bound CPU independently of duration and note count.
    if sum(hi-lo for lo, hi, *_ in events) > 2400*RATE:
        raise ValueError("score exceeds 2400 note-seconds")
    return count, sorted(events)


def synthesize(plan, path):
    count, events = validate(plan)
    # Render in one-second blocks: memory independent of film length.
    attack_release = {"pad": (.12, .25), "bass": (.012, .08), "pluck": (.004, .12), "pulse": (.006, .06)}
    peak, clipped = 0, 0
    with wave.open(str(path), "wb") as out:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(RATE)
        active, cursor = [], 0
        for base in range(0, count, RATE):
            stop = min(count, base+RATE)
            active = [e for e in active if e[1] > base]
            while cursor < len(events) and events[cursor][0] < stop:
                active.append(events[cursor])
                cursor += 1
            buf = array.array("d", [0]) * (2*(stop-base))
            for lo, hi, kind, midi, gain, pan in active:
                omega = 2*math.pi*440*2**((midi-69)/12)/RATE
                attack, release = attack_release[kind]
                a = max(1, min(attack*RATE, (hi-lo)/2))
                b = max(1, min(release*RATE, (hi-lo)/2))
                left, right = .12*gain*math.sqrt((1-pan)/2), .12*gain*math.sqrt((1+pan)/2)
                for i in range(max(base, lo), min(stop, hi)):
                    n = i-lo
                    env = min(1, n/a, (hi-1-i)/b)
                    phase = omega*n
                    if kind == "pad":
                        signal = (.78*math.sin(phase)+.15*math.sin(2*phase)+.07*math.sin(3*phase))*(.9+.1*math.sin(n/RATE*2*math.pi*.3))
                    elif kind == "bass":
                        signal = .9*math.sin(phase)+.1*math.sin(2*phase)
                    elif kind == "pluck":
                        signal = (.7*math.sin(phase)+.2*math.sin(2*phase)+.1*math.sin(3*phase))*math.exp(-3*n/RATE)
                    else:
                        signal = math.sin(phase)*math.exp(-14*n/RATE)
                    j = 2*(i-base)
                    buf[j] += signal*env*left
                    buf[j+1] += signal*env*right
            pcm = array.array("h")
            for x in buf:
                peak = max(peak, abs(x))
                clipped += int(abs(x)>1)
                pcm.append(round(max(-1, min(1, x))*32767))
            if sys.byteorder != "little":
                pcm.byteswap()
            out.writeframesraw(pcm.tobytes())
    return dict(sample_rate=RATE, sample_count=count, notes=len(events), peak=peak, clipped_samples=clipped)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("score", type=Path)
    ap.add_argument("out_dir", type=Path, help="new dedicated asset directory")
    args = ap.parse_args()
    plan_bytes = args.score.read_bytes()
    plan = json.loads(plan_bytes)
    validate(plan)
    folder = args.out_dir.resolve()
    if folder.is_relative_to(Path(__file__).resolve().parents[2]):
        raise ValueError("score outputs must live outside the Skill package")
    path, manifest = folder/"cinematic-score.wav", folder/"assets-manifest.json"
    source = folder/"score.json"
    if any(p.exists() for p in (path, manifest, source)):
        raise FileExistsError("score outputs already exist; choose a new asset directory")
    folder.mkdir(parents=True, exist_ok=True)
    metrics = synthesize(plan, path)
    if metrics["clipped_samples"] or not metrics["peak"]:
        raise ValueError("score is clipped or silent; revise note layers")
    source.write_bytes(plan_bytes)
    digest = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
    entry = dict(file=path.name, kind="music", seconds=metrics["sample_count"]/RATE,
                 license=LICENSE, sha256=digest(path), score_sha256=digest(source),
                 generator="compose_music.py v1", **metrics)
    manifest.write_text(json.dumps({"assets": {"cinematic-score": entry}}, indent=2)+"\n", encoding="utf-8")
    print(json.dumps(entry))


if __name__ == "__main__":
    main()
