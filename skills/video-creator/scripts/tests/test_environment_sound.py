"""RC.21 environment sound sets (FFmpeg lavfi, procedural approximations, provenance recorded).

Checks generation, manifest fields, audible levels and the space rule (non-diegetic only). It cannot judge realism;
listening remains a human step.
"""
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

S = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(S / "audio"))
from make_procedural_assets import ENVIRONMENTS  # noqa: E402

if not shutil.which("ffmpeg"):
    print("SKIP ffmpeg not available"); sys.exit(0)
results = []
def check(name, ok, **extra):
    results.append(ok); print(("PASS " if ok else "FAIL ") + name, json.dumps(extra))
work = Path(tempfile.mkdtemp(prefix="vc-env-sound-"))
try:
    for env, entries in ENVIRONMENTS.items():
        out = work / env
        r = subprocess.run([sys.executable, str(S / "audio/make_procedural_assets.py"), str(out), "--music-seconds", "2", "--ambience-seconds", "3",
                            "--environment", env, "--only", *[e[0] for e in entries]], capture_output=True, text=True)
        man = json.loads((out / "assets-manifest.json").read_text()) if r.returncode == 0 else {"assets": {}}
        levels = {}
        for name in man["assets"]:
            v = subprocess.run(["ffmpeg", "-nostats", "-i", str(out / f"{name}.wav"), "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
            levels[name] = float(v.split("mean_volume: ")[1].split(" dB")[0])
        check(f"{env}: every asset generated with environment provenance", r.returncode == 0 and set(man["assets"]) == {e[0] for e in entries}
              and all(a["environment"] == env and isinstance(a["diegetic"], bool) and a["note"] for a in man["assets"].values()), err=r.stderr[-200:])
        check(f"{env}: audible but not clipping", all(-48 < v < -3 for v in levels.values()), levels=levels)
    # Execute actual FFmpeg graph on a delayed spatial ambience with narration ducking.
    from mix_audio import build_graph, ambience_tracks
    for name,freq in [("speech",800),("bed",150)]:
        subprocess.run(["ffmpeg","-v","error","-y","-f","lavfi","-i",f"sine=frequency={freq}:duration=2",str(work/(name+".wav"))],check=True)
    spec={"narration":"speech.wav","ambience":[{"file":"bed.wav","start":.25,"end":1.75,"gain_db":-18,
         "positions":[[0,-.5,1],[1,.5,2]],"duck":{"threshold":.01,"ratio":8,"attack_ms":20,"release_ms":200}}]}
    inputs,graph=build_graph(spec,work,2)
    run=subprocess.run(["ffmpeg","-v","error","-y"]+sum([["-i",x] for x in inputs],[])+
        ["-filter_complex",graph,"-map","[mix]",str(work/"ducked.wav")],capture_output=True,text=True)
    check("delayed spatial ambience ducking graph executes",run.returncode==0,err=run.stderr[-300:])
    spec["ambience"][0]["duck"]["ratio"]=0
    try:
        list(ambience_tracks(spec,2)); refused=False
    except ValueError:
        refused=True
    check("invalid ambience ducking refused",refused)
    check("space set is non-diegetic only (no sound in vacuum)", all(e[5] is False for e in ENVIRONMENTS["space"]))
    check("railway distinguishes welded rolling from jointed clacks", {"rail-roll", "rail-clack"} <= {e[0] for e in ENVIRONMENTS["railway"]})
    r = subprocess.run([sys.executable, str(S / "audio/make_procedural_assets.py"), str(work / "x"), "--environment", "kitchen"], capture_output=True, text=True)
    check("environment sets need an ambience length", r.returncode != 0 and "--ambience-seconds" in (r.stdout + r.stderr))
    # O09: actual selected assets, per-source durations and same-project reuse.
    from prepare_assets import prepare
    import artifact_inventory as inv
    import wave
    from action_foley import scene_mix
    project=work/"demand-project"
    project.mkdir()
    (project/"audio").mkdir()
    def write_json(name, data):
        (project/name).write_text(json.dumps(data),encoding="utf-8")
    (project/"topic.txt").write_text("Synthetic audio fixture",encoding="utf-8")
    write_json("project.json",dict(schema="video-creator.project",version=1,id="audio-fixture",
        topic=dict(path="topic.txt",sha256=inv.digest(project/"topic.txt")[0]),
        stages={s:dict(state="pending",outputs=[],declared_inputs=[],validation=None) for s in inv.STAGES}))
    write_json("audio/score.json",dict(schema="video-creator.score",version=1,seconds=1,
        sections=[dict(start=0,end=1,intent="fixture",notes=[dict(at=0,duration=.8,instrument="pad",midi=60)])]))
    def demand(name, rows):
        write_json("audio/"+name+".json",dict(schema="video-creator.audio-demand",version=1,assets=rows))
        return prepare(project,"audio/"+name+".json","audio/"+name+"-manifest.json")
    needs=[dict(name="contact",procedural="key-tap"),dict(name="room",procedural="room-tone",seconds=2),
           dict(name="score",score="audio/score.json")]
    first=demand("first",needs)
    man=json.loads((project/first["manifest"]).read_text(encoding="utf-8"))
    wavs=list((project/"audio/generated").glob("*/asset.wav"))
    check("O09 only selected audio recipes generated",first["generated"]==3 and len(wavs)==3 and
          set(man["assets"])=={"contact","room","score"})
    with wave.open(str(project/"audio"/man["assets"]["room"]["file"]),"rb") as stream:
        check("O09 requested ambience duration and original PCM format",stream.getnframes()==96000 and
              (stream.getnchannels(),stream.getsampwidth(),stream.getframerate())==(2,2,48000))
    second=demand("second",[dict(name="contact-again",manifest=first["manifest"],asset="contact"),
                            dict(name="score",score="audio/score.json"),
                            dict(name="short-room",procedural="room-tone",seconds=1),
                            dict(name="room",procedural="room-tone",seconds=2)])
    man2=json.loads((project/second["manifest"]).read_text(encoding="utf-8"))
    check("O09 unchanged score and room reused; existing short Foley referenced without copy",
          second["generated"]==1 and second["reused"]==2 and second["referenced"]==1 and
          len(list((project/"audio/generated").glob("*/asset.wav")))==4 and
          man2["assets"]["score"]["file"]==man["assets"]["score"]["file"] and
          man2["assets"]["contact-again"]["file"]==man["assets"]["contact"]["file"])
    # Existing action compiler consumes the ordinary relative manifest paths.
    ev={"sceneSoundEvents":[{"id":"tap","sample":1000,"action":"tap","material":"key","position":[0,0]}],
        "shots":[{"id":"one","start":0,"end":1}],"media":{"sha256":"a"*64}}
    clock={"audio":{"sample_rate":24000,"sample_count":24000}}
    # scene_mix reads these two paths only for provenance hashes.
    policy=project/"audio/policy.json";policy.write_text("{}",encoding="utf-8")
    evidence=project/"audio/evidence.json";evidence.write_text("{}",encoding="utf-8")
    rules={"event_assets":[{"id":"tap","action":"tap","material":"key","asset":"contact-again"}],
           "event_omissions":[],"ambience":[{"shot":"one","asset":"short-room","why":"Fixture room tone"}]}
    compiled, report=scene_mix(ev,clock,{},rules,project/second["manifest"],man2["assets"],
                              project/"audio/mix.json",evidence,policy)
    check("O09 existing compiler uses referenced audio with actual event timing",
          compiled["foley"]["events"][0]["sample"]==1000 and len(compiled["ambience"])==1)
    def refused(name, rows):
        try:
            demand(name,rows)
            return False
        except (OSError,ValueError,KeyError):
            return not (project/"audio"/(name+"-manifest.json")).exists()
    check("O09 missing or ambiguous duration refused before synthesis",
          refused("bad-length",[dict(name="bad",procedural="room-tone")]) and
          refused("bad-shot",[dict(name="bad",procedural="key-tap",seconds=1)]))
    check("O09 duplicate names refused",refused("bad-duplicate",[needs[0],needs[0]]))
    initial_manifest_pin=inv.digest(project/first["manifest"])[0]
    try:
        prepare(project,"audio/first.json",first["manifest"])
        overwrite_refused=False
    except ValueError:
        overwrite_refused=True
    check("O09 existing manifest cannot be overwritten",
          overwrite_refused and inv.digest(project/first["manifest"])[0]==initial_manifest_pin)
    empty=demand("narration-only",[])
    check("O09 intentional narration-only route generates nothing",
          empty["assets"]==0 and empty["generated"]==0 and empty["unique_asset_bytes"]==0)
    # Duplicate inventory never implies deletability or modifies project files.
    original=project/"audio"/man["assets"]["contact"]["file"]
    copy=project/"audio/duplicate.wav";shutil.copyfile(original,copy)
    before=inv.inventory(project);duplicates=inv.duplicate_report(before)
    check("O09 duplicate report preserves exact files and makes no cleanup authorization",
          duplicates["duplicate_logical_bytes"]>=original.stat().st_size and
          duplicates["actual_reclaimed_bytes"]==0 and not duplicates["cleanup_authorized"] and
          before==inv.inventory(project))
    original.write_bytes(b"changed")
    check("O09 changed cache and existing asset both refused",
          refused("corrupt-cache",[needs[0]]) and
          refused("corrupt-existing",[dict(name="bad",manifest=first["manifest"],asset="contact")]))
finally:
    shutil.rmtree(work, ignore_errors=True)
print(f"{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
