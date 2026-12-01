"""Bridge verified production narration speaker turns to reusable PCM jaw activity.
No synthesis, media creation, network access or changes to the narration ledger.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
from vocal_activity import extract

PACKAGE = Path(__file__).resolve().parents[2]
MAX_JSON = 8 * 1024 * 1024
ID = re.compile(r"[A-Za-z][A-Za-z0-9_-]{0,63}")


def require(ok, message):
    if not ok:
        raise ValueError(message)


def local(root, relative):
    require(isinstance(relative, str) and relative and not Path(relative).is_absolute(),
            "project-relative path required")
    path = (root / relative).resolve()
    require(path.is_relative_to(root) and path != root, "path outside project")
    return path


def load(path):
    require(path.is_file() and path.stat().st_size <= MAX_JSON, "missing or oversized JSON")
    raw = path.read_bytes()
    data = json.loads(raw.decode("utf-8"))
    require(isinstance(data, dict), "expected JSON object")
    return data, hashlib.sha256(raw).hexdigest()


def compile_activity(project, evidence_rel):
    root = Path(project).resolve(strict=True)
    require(root.is_dir() and not root.is_relative_to(PACKAGE) and not PACKAGE.is_relative_to(root),
            "project must be separate from skill")
    marker, _ = load(root / "project.json")
    require(marker.get("schema") == "video-creator.project" and marker.get("version") == 1,
            "initialized production project required")
    evidence, evidence_hash = load(local(root, evidence_rel))
    require(evidence.get("stage") == "narration" and evidence.get("passed") is True
            and evidence.get("integrity") is True, "successful narration evidence required")
    combined = evidence["combined"]
    timeline_path = local(root, combined["timeline"])
    timeline, timeline_hash = load(timeline_path)
    audio = timeline["audio"]
    wav = local(root, audio["path"])
    rate, count = audio["sample_rate"], audio["sample_count"]
    require(timeline.get("version") == 1 and timeline.get("unit") == "sample"
            and type(rate) is int and 8000 <= rate <= 192000 and type(count) is int
            and 0 < count <= rate * 300, "invalid narration clock")
    require(wav == local(root, combined["wav"]) and audio["sha256"] == combined["sha256"]
            and timeline.get("run_id") == combined.get("run_id")
            and isinstance(timeline.get("run_id"), str) and timeline["run_id"],
            "narration evidence and timeline differ")
    turns, segments, reported = evidence.get("speaker_turns"), timeline.get("segments"), evidence.get("segments")
    speakers = evidence.get("speakers")
    require(isinstance(speakers, dict) and 1 <= len(speakers) <= 16
            and isinstance(turns, list) and isinstance(segments, list) and isinstance(reported, list)
            and 1 <= len(turns) == len(segments) == len(reported) <= 1024
            and evidence.get("speaker_turn_sample_rate") == rate, "explicit measured speaker turns required")
    rows, seen = [], set()
    previous = 0
    for turn, seg, report in zip(turns, segments, reported):
        sid, speaker = turn["segment"], turn["speaker"]
        a, b = turn["start"], turn["end"]
        require(isinstance(sid, str) and ID.fullmatch(sid) and sid not in seen
                and sid == seg["id"] == report["id"], "segment identity mismatch")
        seen.add(sid)
        require(isinstance(speaker, str) and ID.fullmatch(speaker) and speaker in speakers
                and speaker == report.get("speaker"), "speaker identity mismatch")
        route = speakers[speaker]
        require(all(isinstance(route.get(k), str) and route[k]
                    and turn.get(k) == report.get(k) == route[k] for k in ("provider", "voice", "locale"))
                and route["locale"] == timeline.get("locale"), "speaker route mismatch")
        require(type(a) is int and type(b) is int and previous <= a < b <= count
                and type(seg["offset_samples"]) is int and type(seg["sample_count"]) is int
                and a == seg["offset_samples"] and b-a == seg["sample_count"], "speaker boundary mismatch")
        require(report.get("sha256") == seg["audio"]["sha256"]
                and report.get("run_id") == seg["run_id"], "segment audio evidence mismatch")
        rows.append(dict(kind="phrase", speaker=speaker, start=a, end=b))
        previous = b
    activity = extract(wav, {"audio": audio, "records": rows})
    activity.update(timelineSha256=timeline_hash, narrationEvidenceSha256=evidence_hash,
                    timingBasis="measured-combined-segment-boundaries", runId=timeline["run_id"])
    for track, turn in zip(activity["tracks"], turns):
        track["segment"] = turn["segment"]
    return activity


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--project", required=True, type=Path)
    p.add_argument("--evidence", default="narration/narration-evidence.json")
    p.add_argument("--out", required=True, help="new project-relative JSON path")
    a = p.parse_args()
    root = a.project.resolve(strict=True)
    activity = compile_activity(root, a.evidence)
    output = local(root, a.out)
    require(output.suffix == ".json" and output.parent.is_dir(), "existing project output folder required")
    with output.open("x", encoding="utf-8") as f:
        json.dump(activity, f, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        f.write("\n")
    print(json.dumps({"tracks": len(activity["tracks"]), "output": a.out, "limitation": activity["limitation"]}))


if __name__ == "__main__":
    main()
