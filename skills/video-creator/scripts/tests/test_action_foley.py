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
    # Carrying and relocation use the same measured step events.
    for verb in ('carry','relocate'):
        save(evidence,ev|{'constructionActions':[ev['constructionActions'][0]|{'verb':verb},ev['constructionActions'][1]]})
        save(policy,{'version':1,'rules':[rules['rules'][0]|{'verb':verb},rules['rules'][1]]})
        assert len(m.compile_mix(video,evidence,timeline,spec,policy)[1]['events'])==3
    save(evidence,ev|{"sceneSoundEvents":[{"id":"one","sample":24000,"action":"footstep","material":"wood","position":[50,0]},
        {"id":"silent","sample":30000,"action":"touch","material":"glass","position":[0,0]}]})
    tone(p/"room.wav",125,3.1)
    manifest=m.read(p/"manifest.json")
    manifest["assets"]["room-tone"]={"file":"room.wav","kind":"ambience","seconds":3.1,"license":"original synthetic test","sha256":m.sha(p/"room.wav")}
    save(p/"manifest.json",manifest)
    scene_policy={"version":1,"scene_events":True,"listener":{"position":[0,0],"pan_width":100,"reference_distance":25},"ambience":[{"shot":"w","asset":"room-tone"}]}
    save(policy,scene_policy)
    result,report=m.compile_mix(video,evidence,timeline,spec,policy)
    assert report["use_legacy_defaults"] is False
    assert result["foley"]["events"]==[]
    assert [x["id"] for x in report["omitted"]]==["one","silent"]
    assert result["ambience"][0]["start"]==0 and result["ambience"][0]["end"]==3
    save(policy,scene_policy|{"event_omissions":[]})
    reject("unreconciled generated contact event")
    # Historical procedural mappings remain available only with an explicit opt-in.
    save(policy,scene_policy|{"use_legacy_defaults":True})
    result,report=m.compile_mix(video,evidence,timeline,spec,policy)
    assert report["use_legacy_defaults"] is True
    assert result["foley"]["events"][0]["pan"]==.5 and result["foley"]["events"][0]["distance"]==2
    assert report["omitted"][0]["id"]=="silent"
    assert result["ambience"][0]["start"]==0 and result["ambience"][0]["end"]==3
    # Synthetic assets exercise arbitrary explicitly chosen names and exact event
    # matching; these fixtures are NOT actual natural-sound recordings.
    manifest["assets"]["selected-impact"]={**manifest["assets"]["wood-impact"]}
    manifest["assets"]["selected-moving-source"]={**manifest["assets"]["room-tone"]}
    save(p/"manifest.json",manifest)
    explicit={"version":1,"scene_events":True,"use_legacy_defaults":False,
        "event_assets":[{"id":"silent","action":"touch","material":"glass","asset":"selected-impact","gain_db":-24}],
        "ambience":[{"shot":"w","asset":"selected-moving-source","why":"synthetic moving-source fixture","positions":[[0,-.5,2],[2.9,.5,1]]}]}
    save(policy,explicit)
    result,report=m.compile_mix(video,evidence,timeline,spec,policy)
    assert [(x["id"],x["sample"],x["file"],x["gain_db"]) for x in result["foley"]["events"]]==[("silent",30000,"impact.wav",-24)]
    assert [x["id"] for x in report["omitted"]]==["one"]
    assert result["ambience"][0]["positions"]==explicit["ambience"][0]["positions"]
    assert report["use_legacy_defaults"] is False
    for override,message in [({"material":"wood"},"does not match action/material"),({"id":"unknown"},"matches no generated"),({"asset":"missing"},"mismatched licensed"),({"asset":"room-tone"},"mismatched licensed")]:
        save(policy,explicit|{"event_assets":[explicit["event_assets"][0]|override]})
        reject(message)
    save(policy,explicit|{"event_assets":explicit["event_assets"]*2})
    reject("duplicate explicit")
    save(policy,explicit|{"ambience":[explicit["ambience"][0]|{"why":""}]})
    reject("authored reason")
    save(policy,explicit|{"ambience":[explicit["ambience"][0]|{"positions":[[1,0,1]]}]})
    reject("start at zero")
    authored=[{"file":"room.wav","start":0,"end":3,"gain_db":-30}]
    save(spec,base|{"ambience":authored})
    save(policy,explicit)
    reject("replace existing authored ambience")
    save(policy,explicit|{"ambience":[]})
    result,report=m.compile_mix(video,evidence,timeline,spec,policy)
    assert result["ambience"]==authored
    save(spec,base)
    # Generate real local WAVs from the packaged CLI, without downloads or music.
    import sys
    generator=source.with_name("make_procedural_assets.py")
    selected=p/"local-sounds"
    subprocess.run([sys.executable,"-I",str(generator),str(selected),"--ambience-seconds","6.1",
                    "--environment","interior","--foley","--only","ventilation","fan-motor","distant-activity",
                    "step-carpet","step-gravel","page-turn","door-close","key-tap","latch-click"],check=True,timeout=60)
    local=m.read(selected/"assets-manifest.json")["assets"]
    assert set(local)=={"ventilation","fan-motor","distant-activity","step-carpet","step-gravel","page-turn","door-close","key-tap","latch-click"}
    import array
    for name,entry in local.items():
        path=selected/entry["file"]
        assert m.sha(path)==entry["sha256"] and entry["license"] and entry["command"][-1]=="<file>"
        with wave.open(str(path),"rb") as w:
            assert w.getframerate()==48000 and w.getnchannels()==2 and w.getsampwidth()==2
            assert abs(w.getnframes()/48000-entry["seconds"])<.002
            samples=array.array("h",w.readframes(w.getnframes()))
            assert max(map(abs,samples))>10 and max(map(abs,samples))<32767
    street=p/"street-sounds"
    subprocess.run([sys.executable,"-I",str(generator),str(street),"--ambience-seconds","2",
                    "--environment","street","--only","distant-road","passing-road"],check=True,timeout=60)
    assert set(m.read(street/"assets-manifest.json")["assets"])=={"distant-road","passing-road"}
    # A single ambience row covers two contiguous shots, with one source and
    # fades only at the outside boundaries. Use the actual generated WAV.
    for name,entry in local.items():
        manifest["assets"][name]=entry|{"file":"local-sounds/"+entry["file"]}
    save(p/"manifest.json",manifest)
    continuous={"shots":["w","t"],"asset":"ventilation","why":"same operating source across the cut","positions":[[0,-.3,2],[6,.3,1]]}
    save(policy,explicit|{"ambience":[continuous]})
    result,report=m.compile_mix(video,evidence,timeline,spec,policy)
    assert len(result["ambience"])==1 and result["ambience"][0]["start"]==0 and result["ambience"][0]["end"]==6
    assert result["ambience"][0]["positions"]==continuous["positions"]
    assert result["ambience"][0]["fade_in"]==result["ambience"][0]["fade_out"]==.25
    for bad,msg in [(continuous|{"shots":["t","w"]},"ordered and contiguous"),(continuous|{"shots":["w","w"]},"invalid continuous"),(continuous|{"shot":"w"},"invalid continuous"),(continuous|{"why":""},"authored reason"),(continuous|{"asset":"room-tone"},"shorter than shot")]:
        save(policy,explicit|{"ambience":[bad]})
        reject(msg)
    save(evidence,ev)
    save(policy,rules)
    (p/"step.wav").write_bytes(b"tampered")
    reject("mismatched licensed")
print("Action Foley: actual synthetic media, exact sample conversion, explicit omissions and six rejection cases passed")

# Real FFmpeg impulse regression: the old-binary fallback must preserve both
# onset and last sample, rather than simply removing latency compensation.
import array
import sys
mix_source = source.with_name("mix_audio.py")
mix_loader = importlib.util.spec_from_file_location("mix_audio", mix_source)
mix_module = importlib.util.module_from_spec(mix_loader)
mix_loader.loader.exec_module(mix_module)
# Recording provenance metadata is retained, with malformed declarations refused.
fixture_recording={"title":"synthetic metadata fixture","creator":"test","source_url":"https://example.org/fixture","license_url":"https://example.org/license","rights_basis":"synthetic test only","original_sha256":"a"*64,"edits":"none"}
fixture_entry={"sha256":"b"*64,"license":"synthetic test","kind":"foley","recording":fixture_recording}
assert mix_module.asset_provenance(fixture_entry)["recording"]==fixture_recording
for bad in [{"creator":""},{"source_url":"not-a-url"},{"original_sha256":"bad"},{"edits":"one\ntwo"}]:
    try:mix_module.asset_provenance(fixture_entry|{"recording":fixture_recording|bad})
    except ValueError:pass
    else:raise AssertionError("bad recording provenance accepted")
print("Explicit matching asset selection, sustained-source positions, preserved ambience and recording provenance passed.")
impulse = r"aevalsrc=if(eq(n\,1000)\,0.5\,if(eq(n\,4799)\,0.4\,0)):s=48000:d=0.1"
for mode in [False, None] + ([True] if mix_module.native_limiter_latency() else []):
    graph = mix_module.limiter_filter(-1.5, native_latency=mode)
    raw = subprocess.check_output(["ffmpeg","-nostdin","-v","error","-f","lavfi","-i",impulse,
                                   "-af",graph,"-f","f32le","-"], timeout=15)
    samples = array.array("f")
    samples.frombytes(raw)
    if sys.byteorder != "little":
        samples.byteswap()
    assert len(samples) == 4800
    assert [i for i,v in enumerate(samples) if abs(v) > .01] == [1000,4799]
    assert abs(samples[1000]-.5)<.001 and abs(samples[4799]-.4)<.001
print("FFmpeg limiter compensation preserves exact impulse timing and tail samples.")
