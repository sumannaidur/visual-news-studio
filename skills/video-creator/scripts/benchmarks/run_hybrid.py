"""Bounded mixed-style diagnostic; local eSpeak variants, no lip-sync claim."""
import argparse
import json
import shutil
import sys
import wave
from pathlib import Path
from run_transfer import SCRIPTS, RATE, run, write, sha

TURNS = [
    ("traveller", "en+m1", "Why can Friday flights cost more?"),
    ("adviser", "en+f2", "More demand can raise fares when seats are limited."),
    ("companion", "en+m3", "Then let's compare several dates before booking."),
    ("adviser", "en+f2", "For example, six travellers competing for four seats means two cannot get a seat."),
]

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("out",type=Path)
    p.add_argument('--cabin',type=Path,help='directory containing reviewed original, acquisition and manifest')
    a=p.parse_args()
    out=a.out.resolve()
    if out.is_relative_to(SCRIPTS.parent):
        p.error("benchmark output must be outside the skill package")
    espeak=shutil.which("espeak-ng") or shutil.which("espeak")
    if not espeak or any(not shutil.which(e) for e in ("node","ffmpeg","ffprobe")):
        p.error("installed eSpeak, Node 22+, FFmpeg and FFprobe required")
    out.mkdir(parents=True,exist_ok=False)
    if a.cabin:
        from approve_cabin_evidence import build
        review=SCRIPTS/'tests/fixtures/cabin-context-review.json'
        manifest=build(a.cabin,review)
        (out/'evidence').mkdir()
        for name in ('cabin-original.jpg','acquisition.json'):
            shutil.copyfile(a.cabin/name,out/'evidence'/name)
        shutil.copyfile(review,out/'evidence'/'review.json')
        write(out/'evidence'/'assets-manifest.json',manifest)
    turns=TURNS+([('adviser','en+f2','This is a Finnair cabin photographed in 2016, for historical context only.')] if a.cabin else [])
    speech=out/"narration.wav"
    records=[]
    offset=0
    with wave.open(str(speech),"wb") as w:
        w.setparams((1,2,RATE,0,"NONE","not compressed"))
        for speaker,voice,text in turns:
            raw=out/"utterance.wav"
            pcm=out/"utterance-pcm.wav"
            run(espeak,"-v",voice,"-s","160","-w",raw,text)
            run("ffmpeg","-nostdin","-v","error","-i",raw,"-ar",RATE,"-ac","1","-c:a","pcm_s16le",pcm)
            with wave.open(str(pcm),"rb") as u:
                n=u.getnframes()
                data=u.readframes(n)
            if n<=0:
                raise RuntimeError("empty speaker utterance")
            w.writeframes(data)
            records.append({"kind":"phrase","start":offset,"end":offset+n,"label":text,"speaker":speaker,"voice":voice,"source":"measured-utterance-boundary"})
            offset+=n
            raw.unlink()
            pcm.unlink()
    timeline={"version":1,"unit":"sample","audio":{"path":"narration.wav","sample_rate":RATE,"sample_count":offset,"sha256":sha(speech)},"records":records}
    write(out/"timeline.json",timeline)
    sys.path.insert(0,str(SCRIPTS/"audio"))
    from vocal_activity import extract
    write(out/"vocal-activity.json",extract(speech,timeline))
    run("node",SCRIPTS/"benchmarks/capture-hybrid.mjs",out,*(["--cabin"] if a.cabin else []))
    run(sys.executable,SCRIPTS/"preview-storyboard.py",out/"preview.mp4","--evidence",out/"preview-evidence.json","--out",out/"storyboard")
    run(sys.executable,SCRIPTS/"audio/make_procedural_assets.py",out/"assets","--music-seconds","1","--ambience-seconds",str(offset/RATE+.1))
    write(out/"mix-discussion.json",{"narration":"narration.wav","manifest":"assets/assets-manifest.json","output":"mix.wav","video":{"input":"preview.mp4","output":"benchmark-mixed.mp4"},"loudness":{"integrated_lufs":-16,"true_peak_db":-1.5},"intelligibility_min_lu":12,"ambience":[{"file":"assets/room-tone.wav","gain_db":-28}]})
    run(sys.executable,SCRIPTS/"audio/mix_audio.py",out/"mix-discussion.json")
    mix=json.loads((out/"mix.evidence.json").read_text(encoding="utf-8"))
    if not mix["passed"]:
        raise RuntimeError("diagnostic mix failed")
    final=out/"benchmark-mixed.mp4"
    write(out/"diagnostic.json",{"status":"technical-diagnostic-passed-not-reviewed","variant":"hybrid-discussion-scarcity-cabin" if a.cabin else "hybrid-discussion-scarcity","scope":"native diagnostic only","narration":"three local eSpeak English voice variants; measured utterance boundaries","seconds":offset/RATE,"turns":records,"video":final.name,"sha256":sha(final),"mix_checks":mix["checks"],"limitations":["No production ledger or production review","Amplitude-only jaw movement; no phoneme alignment or lip-sync","No listening or aesthetic acceptance","No Kannada runtime qualification"]})
    print("Playable hybrid diagnostic:",final)

if __name__=="__main__":
    main()
