"""Opt-in native human-action diagnostic using installed eSpeak, not production TTS.

Run outside the skill package. No network calls or model downloads. A successful
diagnostic is not a production or aesthetic approval. English is intentional
for this small runtime smoke test; it does not qualify Kannada narration.
"""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import wave
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]
RATE = 24000
UTTERANCES = [
    "He reaches toward the crate.",
    "Holding both sides, he lifts the crate.",
    "He carries it across.",
    "He lowers it onto the higher bench.",
    "He releases his grip.",
    "The crate stays on the bench.",
]


def run(*args):
    subprocess.run(list(map(str,args)), check=True, timeout=480)


def write(path, doc):
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("out", type=Path)
    p.add_argument("--refined", action="store_true", help="waist-level side grip and closer camera, 1080x720 at 30fps")
    p.add_argument("--angled", action="store_true", help="oblique 25-degree character view, 1080x720 at 30fps")
    p.add_argument("--braced", action="store_true", help="optional weight-cue performance; requires --angled")
    a=p.parse_args()
    if a.braced and not a.angled:
        p.error("--braced requires --angled")
    if a.refined and a.angled:
        p.error("select one variant")
    out=a.out.resolve()
    if out.is_relative_to(SCRIPTS.parent):
        p.error("benchmark output must be outside the skill package")
    espeak=shutil.which("espeak-ng") or shutil.which("espeak")
    if not espeak or any(not shutil.which(exe) for exe in ("node","ffmpeg","ffprobe")):
        p.error("installed eSpeak, Node 22+, FFmpeg and FFprobe required; no auto-install")
    out.mkdir(parents=True,exist_ok=False)
    speech=out/"narration.wav"
    records=[]
    offset=0
    with wave.open(str(speech),"wb") as w:
        w.setparams((1,2,RATE,0,"NONE","not compressed"))
        for i,text in enumerate(UTTERANCES):
            raw=out/"utterance.wav"
            pcm=out/"utterance-pcm.wav"
            run(espeak,"-v","en","-s","160","-w",raw,text)
            run("ffmpeg","-nostdin","-v","error","-i",raw,"-ar",RATE,"-ac","1","-c:a","pcm_s16le",pcm)
            with wave.open(str(pcm),"rb") as u:
                n=u.getnframes()
                data=u.readframes(n)
            if n<=0:
                raise RuntimeError("empty spoken utterance")
            w.writeframes(data)
            records.append({"kind":"phrase","start":offset,"end":offset+n,"label":text,"source":"measured-utterance-boundary"})
            offset+=n
            raw.unlink()
            pcm.unlink()
    timeline={"version":1,"unit":"sample","audio":{"path":"narration.wav","sample_rate":RATE,"sample_count":offset,"sha256":sha(speech)},"records":records}
    write(out/"timeline.json",timeline)
    write(out/"diagnostic.json",{"status":"in-progress","scope":"native diagnostic only","narration":"local eSpeak English; utterance boundaries, not word or phoneme alignment","text":UTTERANCES})
    run("node",SCRIPTS/"benchmarks/capture-transfer.mjs",out,*(["--angled"] if a.angled else ["--refined"] if a.refined else []), *(["--braced"] if a.braced else []))
    run(sys.executable,SCRIPTS/"preview-storyboard.py",out/"preview.mp4","--evidence",out/"preview-evidence.json","--out",out/"storyboard")
    run(sys.executable,SCRIPTS/"audio/make_procedural_assets.py",out/"assets","--music-seconds","1","--foley")
    write(out/"material-policy.json",{"version":1,"rules":[{"shot":"transfer","verb":"transfer","kind":"set-down","material":"wood","gain_db":-24}]})
    write(out/"mix-base.json",{"narration":"narration.wav","manifest":"assets/assets-manifest.json","output":"mix.wav","video":{"input":"preview.mp4","output":"benchmark-mixed.mp4"},"loudness":{"integrated_lufs":-16,"true_peak_db":-1.5},"intelligibility_min_lu":12})
    run(sys.executable,SCRIPTS/"audio/action_foley.py","--video",out/"preview.mp4","--evidence",out/"preview-evidence.json","--timeline",out/"timeline.json","--mix-spec",out/"mix-base.json","--policy",out/"material-policy.json","--out",out/"mix-compiled.json")
    run(sys.executable,SCRIPTS/"audio/mix_audio.py",out/"mix-compiled.json")
    mix=json.loads((out/"mix.evidence.json").read_text(encoding="utf-8"))
    if not mix["passed"] or not mix["foley"]["events"]:
        raise RuntimeError("diagnostic mix failed")
    final=out/"benchmark-mixed.mp4"
    write(out/"diagnostic.json",{"status":"technical-diagnostic-passed-not-reviewed","variant":"angled-braced" if a.braced else "angled" if a.angled else "refined" if a.refined else "baseline","scope":"native diagnostic only","narration":"local eSpeak English; measured utterance boundaries, not word alignment","text":UTTERANCES,"seconds":offset/RATE,"video":final.name,"sha256":sha(final),"mix_checks":mix["checks"],"limitations":["No production ledger or production review","No listening or aesthetic acceptance","No Kannada runtime qualification"]})
    print("Playable diagnostic:",final)


if __name__=="__main__":
    main()
