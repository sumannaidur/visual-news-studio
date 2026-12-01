"""Synthetic media and exact clock regression; not a production benchmark."""
import importlib.util
import json
import subprocess
import tempfile
import wave
from pathlib import Path

source = Path(__file__).resolve().parents[1]/"audio"/"action_foley.py"
s = importlib.util.spec_from_file_location("action_foley",source)
m = importlib.util.module_from_spec(s)
s.loader.exec_module(m)


def save(path,data):
    path.write_text(json.dumps(data),encoding="utf-8")


def tone(path,frequency,seconds):
    subprocess.run(["ffmpeg","-nostdin","-v","error","-f","lavfi","-i",
                    "sine=frequency=%d:sample_rate=24000:duration=%s"%(frequency,seconds),
                    "-c:a","pcm_s16le",str(path)],check=True,timeout=30)


with tempfile.TemporaryDirectory() as directory:
    p=Path(directory)
    video,evidence,timeline,spec,policy=[p/n for n in ("preview.mp4","evidence.json","timeline.json","mix.json","policy.json")]
    narration=p/"narration.wav"
    tone(narration,440,6)
    subprocess.run(["ffmpeg","-nostdin","-v","error","-f","lavfi","-i","testsrc2=size=160x90:rate=30:duration=6",
                    "-i",str(narration),"-c:v","libx264","-threads","1","-c:a","aac","-shortest",str(video)],check=True,timeout=60)
    tone(p/"step.wav",230,.22)
    tone(p/"impact.wav",180,.24)
    save(p/"manifest.json",{"assets":{name:{"file":file,"kind":"foley","license":"original synthetic test tone","sha256":m.sha(p/file)}
                                  for name,file in (("step-wood","step.wav"),("wood-impact","impact.wav"))}})
    clock={"audio":{"sample_rate":24000,"sample_count":144000,"sha256":m.sha(narration)}}
    save(timeline,clock)
    ev={"duration":6,"failures":[],"media":{"sha256":m.sha(video)},
        "inputs":{"audio":{"sha256":m.sha(narration)},"timeline":{"sha256":m.sha(timeline)}},
        "shots":[{"id":"w","start":0,"end":3},{"id":"t","start":3,"end":6}],
        "constructionActions":[{"shot":"w","verb":"walk","start":0,"end":2.8,"status":"passed","scope":"generated-state-only",
                                "events":[{"kind":"footstep","at":1.00004},{"kind":"footstep","at":2.5}]},
                               {"shot":"t","verb":"transfer","start":3,"end":5.9,"status":"passed","scope":"generated-state-only",
                                "events":[{"kind":"grasp","at":3.2},{"kind":"set-down","at":5.1}]}]}
    save(evidence,ev)
    base={"narration":"narration.wav","manifest":"manifest.json","output":"mix.wav","video":{"input":"preview.mp4","output":"mixed.mp4"}}
    save(spec,base)
    rules={"version":1,"rules":[{"shot":"w","verb":"walk","kind":"footstep","material":"wood"},
                                {"shot":"t","verb":"transfer","kind":"set-down","material":"wood","pan":.2}]}
    save(policy,rules)
    result,report=m.compile_mix(video,evidence,timeline,spec,policy)
    assert report["status"]=="compiled-not-listened"
    assert [e["sample"] for e in result["foley"]["events"]]==[24001,60000,122400]
    assert len(report["omitted"])==1 and report["omitted"][0]["kind"]=="grasp"
    assert result["foley"]["source_sha256"]==m.sha(evidence)
    assert result["foley"]["events"][-1]["pan"]==.2
    assert m.read(spec)==base
    def reject(message):
        try:m.compile_mix(video,evidence,timeline,spec,policy)
        except ValueError as err:assert message in str(err),str(err)
        else:raise AssertionError("expected rejection: "+message)
    save(spec,base|{"foley":{}})
    reject("replace existing")
    save(spec,base|{"video":{"input":"narration.wav"}})
    reject("mix video differs")
    save(spec,base)
    save(evidence,ev|{"media":{"sha256":"0"*64}})
    reject("matching successful")
    save(evidence,ev)
    save(policy,{"version":1,"rules":[rules["rules"][0]|{"material":"unsupported"}]})
    reject("unsupported contact")
    save(policy,{"version":1,"rules":[rules["rules"][0]|{"shot":"unknown"}]})
    reject("matches no")
    save(policy,rules)
    (p/"step.wav").write_bytes(b"tampered")
    reject("mismatched licensed")
print("Action Foley: actual synthetic media, exact sample conversion, explicit omissions and six rejection cases passed")
