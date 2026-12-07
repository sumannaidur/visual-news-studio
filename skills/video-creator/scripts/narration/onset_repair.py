"""Conservative sample-preserving repair of isolated leading transient candidates.
Read-only unless --out-dir is explicitly supplied. Never edits source audio or ledger.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import struct
import sys
import wave

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from timeline import pcm, validate


def digest(data):
    return hashlib.sha256(data).hexdigest()


def inspect(samples, rate, first_speech):
    """Detect a strong short burst followed by quiet before measured speech.
    Deliberately conservative: no general denoising or phoneme removal.
    """
    if type(rate) is not int or rate < 8000 or type(first_speech) is not int or not 0 <= first_speech <= len(samples):
        raise ValueError("invalid onset clock")
    scan = round(rate * .0125)
    guard = round(rate * .025)
    if first_speech < scan + guard or len(samples) < scan + guard:
        return {"candidate": False, "reason": "insufficient measured pre-speech guard"}
    peak = max(abs(x) for x in samples[:scan])
    quiet = samples[scan:scan+guard]
    rms = math.sqrt(sum(x*x for x in quiet)/len(quiet))
    quiet_peak = max(abs(x) for x in quiet)
    # Strong isolated burst, followed by a substantially quieter interval.
    if peak < 8192 or quiet_peak > 512 or rms > 128:
        return {"candidate": False, "reason": "no isolated strong onset", "peak": peak, "quiet_rms": rms}
    # Require a quiet endpoint for a short raised-cosine recovery.
    if abs(samples[scan-1]) > 256:
        return {"candidate": False, "reason": "burst extends past bounded repair interval"}
    return {"candidate": True, "start": 0, "end": scan, "first_speech": first_speech,
            "peak": peak, "quiet_rms": rms, "quiet_peak": quiet_peak}


def repair(samples, rate, first_speech):
    finding = inspect(samples, rate, first_speech)
    out = list(samples)
    if finding["candidate"]:
        end = finding["end"]
        fade = max(2, round(rate*.002))
        # Suppress only the isolated pre-speech burst; restore unity in the
        # quiet end of this interval, with no change to following samples.
        for i in range(end):
            gain = 0 if i < end-fade else .5-.5*math.cos(math.pi*(i-(end-fade))/(fade-1))
            out[i] = round(out[i]*gain)
        finding["changed_samples"] = sum(a != b for a,b in zip(samples[:end],out[:end]))
    return out, finding


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--project", required=True, type=Path)
    p.add_argument("--timeline", required=True, type=Path)
    p.add_argument("--out-dir", type=Path)
    a = p.parse_args()
    root = a.project.resolve()
    source = (root / a.timeline).resolve()
    if not source.is_relative_to(root):
        raise ValueError("timeline must be project-local")
    item = json.loads(source.read_text(encoding="utf-8"))
    validate(item, root)
    wav = root / item["audio"]["path"]
    rate, frames = pcm(wav)
    samples = list(struct.unpack("<"+"h"*(len(frames)//2),frames))
    # Process a single native segment, not arbitrary combined dialogue.
    if item.get("segments") or item.get("timing",{}).get("provider") != "mithi":
        raise ValueError("onset repair requires a single mapped Mithi segment")
    speech = [r for r in item["records"] if r["kind"] in ("word","phoneme")]
    if not speech or any(r["source"] != "native_model" for r in speech):
        raise ValueError("complete native speech timing required")
    first = min(r["start"] for r in speech)
    out, finding = repair(samples, rate, first)
    report = {"schema":"video-creator.onset-repair","version":1,"source_audio_sha256":item["audio"]["sha256"],
              "source_timeline_sha256":digest(source.read_bytes()),"sample_rate":rate,"sample_count":len(samples),
              "finding":finding,"status":"diagnostic","limitation":"isolated leading transient heuristic; listening required; native speech times are model-predicted"}
    if a.out_dir and finding["candidate"]:
        folder=(root/a.out_dir).resolve()
        if not folder.is_relative_to(root) or folder==root:
            raise ValueError("candidate folder must be project-local")
        folder.mkdir(parents=True,exist_ok=False)
        target=folder/"conditioned.wav"
        with wave.open(str(target),"wb") as w:
            w.setparams((1,2,rate,0,"NONE","not compressed"))
            w.writeframes(struct.pack("<"+"h"*len(out),*out))
        item["audio"]={**item["audio"],"path":target.relative_to(root).as_posix(),"sha256":digest(target.read_bytes())}
        item["validation"]="unreviewed"
        validate(item,root)
        (folder/"conditioned.timeline.json").write_text(json.dumps(item,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        report.update(status="repair-candidate",output_audio_sha256=item["audio"]["sha256"])
        (folder/"repair.json").write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report,indent=2))


if __name__=="__main__":
    main()
