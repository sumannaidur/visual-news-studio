"""Canonical research completion uses the existing shared source verifier (Node 22+)."""
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

SCRIPT=Path(__file__).resolve().parents[1]/"project.py"
def run(*args):
    return subprocess.run([sys.executable,"-I",str(SCRIPT),*map(str,args)],capture_output=True,text=True,encoding="utf-8",timeout=90)
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
with tempfile.TemporaryDirectory() as d:
    root=Path(d)
    # Synthetic runtime evidence is confined to this disposable test fixture.
    cfg=root/"checked.json"
    subprocess.run([sys.executable,"-I",str(SCRIPT.with_name("preferences.py")),"resolve","economy=true","locale=en-IN","narration.provider=mithi","narration.voice=anirban","--store",str(root/"prefs.json"),"--json",str(cfg)],check=True,capture_output=True)
    checked=json.loads(cfg.read_text(encoding="utf-8"))
    checked["capabilities"]={"ready":True,"problems":[],"scope":"runtime probe only",
        "runtime_binding":{"locale":"en-IN","narration.provider":"mithi","narration.voice":"anirban","style":"auto","presentation":"auto","output_dir":None},
        "required_tools":{k:"available" for k in ("python","node","ffmpeg","ffprobe")},
        "subject_neutral_auto_choices":{"styles":["paper-explainer"],"routes":[{"provider":"mithi","voices":["anirban"]}]}}
    cfg.write_text(json.dumps(checked),encoding="utf-8")
    result=run("init","--root",root,"--topic","Generic test","--production","--subject-neutral","--config",cfg)
    assert result.returncode==0,result.stderr
    p=Path(json.loads(result.stdout)["created"]["project"])
    assert json.loads((p/"project.json").read_text())["claim_review_policy"]=="context-v2"
    assert run("start",p,"research").returncode==0
    ledger=p/"research/claims.json"
    notes=p/"research/sources.md"
    snap=p/"research/snapshots/source.txt"
    snap.parent.mkdir(parents=True,exist_ok=True)
    snap.write_text("The object’s weight is measured in newtons. A complete relevant statement.",encoding="utf-8")
    notes.write_text("Actual context and limitations reviewed.",encoding="utf-8")
    source=dict(url="https://example.org/report/one",title="Test",accessed="2026-01-01",excerpt="The object’s weight is",snapshot=dict(kind="text",path="research/snapshots/source.txt",sha256=sha(snap)))
    doc=dict(schema="video-creator.claims",version=1,claims=[dict(id="c1",text="Weight is measured in newtons.",status="verified",sources=[source],context=dict(kind="direct",support="The source names newtons as the unit of weight.",qualifications="No numerical measurement is claimed.",quantities=[]))])
    def save():
        ledger.write_text(json.dumps(doc,ensure_ascii=False),encoding="utf-8")
    def complete(*artifacts,extra=()):
        return run("complete",p,"research",*sum((["--output",str(f)] for f in artifacts),[]),*extra)
    save()
    fake=p/"research/fake.json"
    fake.write_text('{"passed":true}',encoding="utf-8")
    reject=complete(ledger,notes,snap,extra=("--evidence",fake))
    assert reject.returncode==1 and "short contextless excerpt" in reject.stderr,reject.stderr
    assert json.loads((p/"project.json").read_text())["stages"]["research"]["state"]=="running"
    source["excerpt"]="The object’s weight is measured in newtons."
    # Isolate the existing source-integrity checks from the new grounding gate.
    doc["visual_grounding"]=dict(mode="abstract",subject="Weight as a measured physical quantity",
        limits="Explain the measurement unit without depicting a specific object or location.")
    save()
    reject=complete(ledger,notes)
    assert reject.returncode==1 and "must pin current file" in reject.stderr,reject.stderr
    original=source["snapshot"]["sha256"]
    source["snapshot"]["sha256"]="0"*64
    save()
    reject=complete(ledger,notes,snap)
    assert reject.returncode==1 and "stale hash" in reject.stderr,reject.stderr
    source["snapshot"]["sha256"]=original
    save()
    context=doc["claims"][0].pop("context")
    save()
    reject=complete(ledger,notes,snap)
    assert reject.returncode==1 and "needs context" in reject.stderr,reject.stderr
    doc["claims"][0]["context"]=context
    save()
    # Valid abstract topics need no invented reference photographs.
    abstract=subprocess.run(["node",str(SCRIPT.parent/"lib/claim-contract.mjs"),str(p)],
        capture_output=True,text=True,encoding="utf-8",timeout=60)
    assert abstract.returncode==0,abstract.stderr
    summary=json.loads(abstract.stdout)["visualGrounding"]
    assert summary["mode"]=="abstract" and summary["references"]==[]
    # Independently exercise the new missing-declaration refusal.
    doc.pop("visual_grounding")
    save()
    reject=complete(ledger,notes,snap)
    assert reject.returncode==1 and "requires visual_grounding" in reject.stderr,reject.stderr
    doc["visual_grounding"]=dict(mode="reconstruction",subject="Synthetic fixture subject and environment",
        limits="Fixture reference only; no real place or dimensional claim.")
    save()
    reject=complete(ledger,notes,snap)
    assert reject.returncode==1 and "retained direct reference" in reject.stderr,reject.stderr
    ref_dir=p/"research/visual-references"
    ref_dir.mkdir()
    img=ref_dir/"view.png"
    # Tiny synthetic PNG for file integrity tests, not artistic or real-world evidence.
    original_image=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=")
    img.write_bytes(original_image)
    mf=p/"research/visual-references.json"
    rows=[dict(id="site",title="Fixture",url="https://example.org/fixture/view",license="Synthetic fixture only",
        relation="context",notes="Synthetic sample of a reference image header.",
        file="research/visual-references/view.png",sha256=sha(img))]
    def save_refs():
        mf.write_text(json.dumps(rows),encoding="utf-8")
    save_refs()
    reject=complete(ledger,notes,snap,mf,img)
    assert reject.returncode==1 and "retained direct reference" in reject.stderr,reject.stderr
    rows[0]["relation"]="direct";save_refs()
    reject=complete(ledger,notes,snap,mf)
    assert reject.returncode==1 and "must pin current file" in reject.stderr,reject.stderr
    img.write_bytes(b"not an image")
    rows[0]["sha256"]=sha(img);save_refs()
    reject=complete(ledger,notes,snap,mf,img)
    assert reject.returncode==1 and "invalid reference image header" in reject.stderr,reject.stderr
    img.write_bytes(original_image)
    rows[0]["sha256"]=sha(img);save_refs()
    result=complete(ledger,notes,snap,mf,img)
    assert result.returncode==0,result.stderr
    report=json.loads((p/"research/research-evidence.json").read_text())
    assert report["passed"] and len(report["claims"])==1 and len(report["pins"])==4
    assert report["visualGrounding"]["references"][0]["retained"] is True
    plan=p/"plan/grounding-fixture.json";plan.parent.mkdir(exist_ok=True)
    def check_grounding(mode,refs):
        plan.write_text(json.dumps({"shots":[{"id":"one","direction":{"grounding":{
            "mode":mode,"references":refs,"limits":"Synthetic fixture, not a real reconstruction."}}}]}),encoding="utf-8")
        return subprocess.run(["node",str(SCRIPT.parent/"lib/claim-contract.mjs"),str(p),
            "plan/grounding-fixture.json"],capture_output=True,text=True,encoding="utf-8")
    assert check_grounding("reconstruction",[]).returncode==1
    assert check_grounding("reconstruction",["unknown"]).returncode==1
    assert check_grounding("reconstruction",["site"]).returncode==0
    assert check_grounding("illustrative",[]).returncode==0
    img.write_bytes(b"changed")
    assert "stale reference image hash" in check_grounding("reconstruction",["site"]).stderr
    img.write_bytes(original_image)
    assert "traceability only" in report["scope"]
    state=json.loads((p/"project.json").read_text())["stages"]["research"]
    assert state["state"]=="completed" and state["validation"]["evidence_sha256"]==sha(p/"research/research-evidence.json")
    assert run("next",p).returncode==0
    # P08.9.7B.1: inspect the actual draft against the pinned research without TTS,
    # new review artifacts, or modifying the completed stage.
    draft = p/"script/script.json"
    draft.parent.mkdir(exist_ok=True)
    locale = json.loads((p/"project.json").read_text())["config"]["effective"].get("locale")
    script = dict(schema="video-creator.script",version=1,locale=locale,segments=[
        dict(id="s1",text="Weight is measured in newtons.",claims=["c1"]),
        dict(id="s2",text="That is the unit of weight.",claims=["c1"]),
        dict(id="s3",text="Let us look closer.",claims=[])])
    def view():
        draft.write_text(json.dumps(script),encoding="utf-8")
        return subprocess.run([sys.executable,"-I",str(SCRIPT.parent/"narration/stage.py"),"claim-context",str(p)],capture_output=True,text=True,encoding="utf-8",timeout=90)
    before=(p/"project.json").read_bytes()
    result=view()
    assert result.returncode==0,result.stderr
    report=json.loads(result.stdout)
    assert report["script_sha256"]==sha(draft) and report["research_sha256"]==sha(ledger)
    assert list(report["claims"])==["c1"] and len(report["segments"])==3
    assert report["claims"]["c1"]["context"]==context
    assert report["claims"]["c1"]["sources"][0]["excerpt"]==source["excerpt"]
    assert report["segments"][2]["claims"]==[] and "not factual entailment" in report["scope"]
    assert (p/"project.json").read_bytes()==before and not (p/"narration").exists()
    script["segments"][0]["claims"]=["unknown"]
    result=view()
    assert result.returncode==1 and "unknown-claim" in result.stderr,result.stderr
    script["segments"][0]["claims"]=["c1"]
    # Exercise the same script validator used before synthesis, with the real pinned claim.
    def validate_story(**changes):
        candidate = dict(schema="video-creator.script", version=1, locale=locale, segments=[
            dict(id="a",role="hook",text="Which unit?"),
            dict(id="b",role="mechanism",text="Look for newtons.",claims=["c1"]),
            dict(id="c",role="resolution",text="That is the unit of weight.",claims=["c1"])])
        candidate.update(changes)
        draft.write_text(json.dumps(candidate),encoding="utf-8")
        return subprocess.run([sys.executable,"-I",str(SCRIPT.parent/"narration/stage.py"),"validate",str(p)],
                              capture_output=True,text=True,encoding="utf-8",timeout=90)
    story = dict(opening="Which unit?",answer="Look for newtons.",payoff="That is the unit of weight.")
    valid = validate_story(story=story)
    assert valid.returncode == 0,valid.stderr
    timing = json.loads(valid.stdout)["speech_preflight"]["duration"]
    assert timing["available"] and timing["range_seconds"] == [45,60] and timing["outside_estimate"],timing
    assert json.loads(valid.stdout)["story_check"]["anchors"]["answer"]["segment"] == "b"
    for change, error in [({}, "add story.opening"), (dict(story=dict(story,answer="Missing")), "unique passage"),
                          (dict(story=dict(story,opening="unit?")), "preamble"),
                          (dict(story=dict(story,answer="That is")), "first third"),
                          (dict(story=dict(story,payoff="Which unit?")), "spoken order"),
                          (dict(story=dict(story,payoff="That")), "final third")]:
        invalid = validate_story(**change)
        assert invalid.returncode == 1 and error in invalid.stderr,invalid.stderr
    assert (p/"project.json").read_bytes()==before and not (p/"narration").exists()
    snap.write_text("Changed source bytes.",encoding="utf-8")
    result=view()
    assert result.returncode==1 and "stale research output" in result.stderr,result.stderr
    snap.write_text("The object’s weight is measured in newtons. A complete relevant statement.",encoding="utf-8")
    (p/"research/research-evidence.json").write_text('{"passed":true}',encoding="utf-8")
    result=view()
    assert result.returncode==1 and "stale research validation evidence" in result.stderr,result.stderr
    assert (p/"project.json").read_bytes()==before
print("Research completion and P02 visual grounding reject missing, unpinned, invalid or stale evidence and validate shot bindings; canonical evidence recorded.")
