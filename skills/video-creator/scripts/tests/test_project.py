"""P014.4C focused project/ledger tests (generic artifacts only; no creative generation).

python -I scripts/tests/test_project.py [--work <folder outside the package>]
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

SOURCE = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("--work", default=str(Path(tempfile.gettempdir()) / "vc-project-tests"))
work = Path(ap.parse_args().work).resolve()
work.mkdir(parents=True, exist_ok=True)
work = Path(tempfile.mkdtemp(prefix="run-", dir=work))
pkg = work / "installed" / "video-creator"
shutil.copytree(SOURCE, pkg, ignore=shutil.ignore_patterns("test-*results.json", "__pycache__"))
tool, prefs = pkg / "scripts" / "project.py", pkg / "scripts" / "preferences.py"
results = []
snapshot = lambda: {p.relative_to(pkg).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(pkg.rglob("*")) if p.is_file()}
before = snapshot()


def check(name, ok, **detail):
    results.append(dict(name=name, ok=bool(ok), **detail))
    print(("PASS " if ok else "FAIL ") + name + " " + json.dumps(detail)[:260])


def run(*args):
    done = subprocess.run([sys.executable, "-I", str(tool), *map(str, args)], capture_output=True, text=True, encoding="utf-8")
    try:
        out = json.loads(done.stdout) if done.stdout.strip() else {}
    except ValueError:
        out = {}
    return done.returncode, out, done.stderr.strip()


def resolve(file, *items):
    subprocess.run([sys.executable, "-I", str(prefs), "resolve", *items, "--store", str(work / "prefs.json"), "--json", str(file)],
                   capture_output=True, check=True)
    return file


def artifact(project, rel, text):
    path = Path(project) / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return path


def evidence(project, name, passed=True):
    return artifact(project, f"qa/{name}.json", json.dumps({"passed": passed}))


def state(project):
    return json.loads((Path(project) / "project.json").read_text(encoding="utf-8"))


cfg = resolve(work / "config-a.json", "locale=hi-IN", "style=auto")
projects = work / "projects"

# Initialization.
code, out, err = run("init", "--root", projects, "--topic", "A generic test topic", "--config", cfg)
P = out.get("created", {}).get("project")
m = state(P) if P else {}
check("init creates a versioned, uniquely identified project with topic, config and provenance",
      code == 0 and m["schema"] == "video-creator.project" and m["version"] == 1 and m["id"].startswith("vc-")
      and m["config"]["effective"]["locale"] == "hi-IN" and m["config"]["source"]["locale"] == "request"
      and list(m["stages"]) == ["research", "script", "narration", "creative-plan", "visual-production", "sound", "review-delivery"]
      and all(s["state"] == "pending" for s in m["stages"].values()), id=m.get("id"))
provenance_pin = m["skill_provenance"]
provenance_file = Path(P) / provenance_pin["path"]
provenance = json.loads(provenance_file.read_text(encoding="utf-8"))
check("project pins actual skill bytes separately from schema version",
      provenance_pin["sha256"] == hashlib.sha256(provenance_file.read_bytes()).hexdigest()
      and provenance["files"]["SKILL.md"] == hashlib.sha256((pkg / "SKILL.md").read_bytes()).hexdigest()
      and provenance["skill_version"] == provenance_pin["skill_version"]
      and provenance["files_sha256"] == provenance_pin["files_sha256"]
      and not any(p.startswith("scripts/tests/") for p in provenance["files"]))
code2, out2, err2 = run("init", "--root", projects, "--topic", "x", "--config", cfg, "--id", m["id"])
code3, out3, err3 = run("init", "--root", pkg / "projects", "--topic", "x")
check("existing project and in-package root are refused", code2 == 1 and "never overwritten" in err2 and code3 == 1 and "outside the Skill package" in err3)
# Explicit production policy is separate from the legacy fixture.
pc, po, pe = run("init", "--root", projects, "--topic", "Production policy fixture", "--production")
PP = po.get("created", {}).get("project")
check("production policy is persisted at init", pc == 0 and state(PP).get("production_policy") == "preview-review-v3")
for stage in ("research", "script", "narration", "creative-plan"):
    run("start", PP, stage)
    rc, _, er = run("complete", PP, stage, "--output", artifact(PP, stage + "/test.json", "{}"), "--evidence", evidence(PP, stage))
    assert rc == 0, er
run("start", PP, "visual-production")
rc, _, er = run("complete", PP, "visual-production", "--output", artifact(PP, "visual/test.json", "{}"), "--evidence", evidence(PP, "visual"))
check("production refuses generic passing visual evidence", rc == 1 and "preview-reviewed" in er and state(PP)["stages"]["visual-production"]["state"] == "running")


# Dependency enforcement.
code, out, err = run("start", P, "script")
check("a stage cannot start before its dependencies complete", code == 1 and "blocked" in err and state(P)["stages"]["script"]["state"] == "pending")

# Transitions and completion evidence.
run("start", P, "research")
a1 = artifact(P, "research/claims.json", '{"claims": []}')
r_no_ev = run("complete", P, "research", "--output", a1)
r_bad_ev = run("complete", P, "research", "--output", a1, "--evidence", evidence(P, "research-bad", False))
r_missing = run("complete", P, "research", "--output", Path(P) / "research/nope.json", "--evidence", evidence(P, "research"))
r_outside = run("complete", P, "research", "--output", work / "prefs-outside.json", "--evidence", evidence(P, "research"))
code, out, err = run("complete", P, "research", "--output", a1, "--evidence", evidence(P, "research"))
check("completion requires an existing in-project artifact and passing evidence",
      r_no_ev[0] == 1 and r_bad_ev[0] == 1 and r_missing[0] == 1 and r_outside[0] == 1 and code == 0
      and state(P)["stages"]["research"]["outputs"][0]["path"] == "research/claims.json")
code, out, err = run("start", P, "research")
check("a completed, verified stage is not repeated", code == 1 and "not repeated" in err)
for stage, rel in (("script", "script/script.json"), ("narration", "narration/narration.timeline.json")):
    run("start", P, stage); run("complete", P, stage, "--output", artifact(P, rel, stage), "--evidence", evidence(P, stage))
code, nxt, err = run("next", P)
check("next names the first unfinished stage and the verified stages it reuses", nxt.get("stage") == "creative-plan" and nxt["ready"]
      and nxt["reuse"] == ["research", "script", "narration"], next=nxt.get("stage"))

# Compact navigation is read-only, preserves reconciliation and avoids history/capability dumps.
ledger_before = Path(P, "project.json").read_bytes()
status_code, status, status_err = run("status", P)
full_code, full, _ = run("show", P)
check("compact status preserves effective states and next stage without full ledger",
      status_code == full_code == 0 and status["next"] == nxt
      and all(status["stages"][k]["state"] == v["state"] for k, v in full["stages"].items())
      and "history" not in status and "capabilities" not in status
      and len(json.dumps(status)) < len(json.dumps(full))
      and Path(P, "project.json").read_bytes() == ledger_before, err=status_err)

# Interrupted-stage recovery: a stage left running is resumable; completed stages are reused.
run("start", P, "creative-plan")
code, nxt, err = run("next", P)
code2, out2, err2 = run("start", P, "creative-plan")
check("an interrupted running stage is resumable without repeating earlier stages",
      nxt.get("stage") == "creative-plan" and nxt["state"] == "running" and nxt["resumable"] and code2 == 0
      and state(P)["stages"]["creative-plan"]["attempts"] == 2 and state(P)["stages"]["research"]["attempts"] == 1)

# Failure and blocked states keep their reasons.
run("fail", P, "creative-plan", "--reason", "plan validation failed")
f = state(P)["stages"]["creative-plan"]
run("block", P, "sound", "--reason", "music asset rights unknown")
b = state(P)["stages"]["sound"]
check("failed and blocked states record reasons", f["state"] == "failed" and f["failure"]["reason"] == "plan validation failed"
      and b["state"] == "blocked" and b["failure"]["reason"] == "music asset rights unknown")

# Artifact corruption invalidates the stage and everything downstream.
run("start", P, "creative-plan"); run("complete", P, "creative-plan", "--output", artifact(P, "plan/plan.json", "plan"), "--evidence", evidence(P, "plan"))
Path(P, "script/script.json").write_text("edited outside the ledger", encoding="utf-8")
code, out, err = run("verify", P)
st = out.get("stages", {})
check("a changed artifact invalidates its stage and downstream stages", st.get("research") == "completed" and st.get("script") == "invalidated"
      and st.get("narration") == "invalidated" and st.get("creative-plan") == "invalidated", stages=st)
code, nxt, err = run("next", P)
check("next resumes at the earliest invalidated stage", nxt.get("stage") == "script" and "artifact changed" in (nxt.get("invalidated") or {}).get("reason", ""))

compact_code, compact, compact_err = run("status", P)
check("compact status reports invalidated dependencies and resume reason",
      compact_code == 0 and compact["next"] == nxt
      and compact["stages"]["narration"]["state"] == "invalidated", err=compact_err)

# Re-completing upstream with identical output restores nothing automatically, but changed output re-invalidates downstream.
run("start", P, "script"); run("complete", P, "script", "--output", Path(P, "script/script.json"), "--evidence", evidence(P, "script2"))
check("downstream stays invalidated after upstream changes", state(P)["stages"]["narration"]["state"] == "invalidated")

# Configuration change invalidates only stages that depend on the changed keys.
Q = run("init", "--root", projects, "--topic", "Second generic topic", "--config", cfg)[1]["created"]["project"]
for stage, rel in (("research", "r.json"), ("script", "s.json"), ("narration", "n.json")):
    run("start", Q, stage); run("complete", Q, stage, "--output", artifact(Q, rel, stage), "--evidence", evidence(Q, stage))
code, out, err = run("reconfigure", Q, "--config", resolve(work / "config-b.json", "locale=hi-IN", "style=auto", "narration.voice=hf_alpha"))
st = out.get("stages", {})
check("a narration-only setting change invalidates narration but keeps research and script", st.get("research") == "completed"
      and st.get("script") == "completed" and st.get("narration") == "invalidated", stages=st)
code, out, err = run("reconfigure", Q, "--config", resolve(work / "config-c.json", "locale=hi-IN", "style=auto", "narration.voice=hf_alpha", "fps=25"))
check("a rendering-only setting change does not touch completed upstream stages", out.get("stages", {}).get("research") == "completed")

# Human review and publication are separate from technical completion.
code1, _, e1 = run("approve", Q, "human-review", "--by", "tester")
check("human approval is refused before technical completion", code1 == 1 and "technically completed" in e1)
R = run("init", "--root", projects, "--topic", "Third", "--config", cfg)[1]["created"]["project"]
for stage in ["research", "script", "narration", "creative-plan", "visual-production", "sound", "review-delivery"]:
    run("start", R, stage); run("complete", R, stage, "--output", artifact(R, f"out/{stage}.txt", stage), "--evidence", evidence(R, stage))
n = run("next", R)[1]
p1 = run("approve", R, "publication", "--by", "tester")
h = run("approve", R, "human-review", "--by", "tester", "--notes", "reviewed in full")
p2 = run("approve", R, "publication", "--by", "tester")
check("technical completion, human review and publication are distinct gates", n.get("technical_completion") and n["approvals"]["human_review"]["status"] == "pending"
      and p1[0] == 1 and h[0] == 0 and p2[0] == 0 and state(R)["approvals"]["publication"]["status"] == "approved")
Path(R, "out/sound.txt").write_text("changed", encoding="utf-8")
run("verify", R)
check("changing an artifact after approval revokes the approvals", state(R)["approvals"]["human_review"]["status"] == "revoked"
      and state(R)["stages"]["review-delivery"]["state"] == "invalidated")

# Single writer, atomic writes, corrupt manifests.
lock = Path(Q) / "project.lock"
lock.write_text(json.dumps({"pid": os.getpid()}))
code, out, err = run("verify", Q)
lock.write_text(json.dumps({"pid": 2147480000}))
code2, out2, err2 = run("verify", Q)
check("a live lock refuses writers; a stale lock is recovered and released", code == 1 and "locked" in err and code2 == 0 and not lock.exists()
      and not list(Path(Q).glob(".project-*")))
bad = artifact(work, "broken/project.json", "{broken")
digest_before = hashlib.sha256(bad.read_bytes()).hexdigest()
code, out, err = run("verify", bad.parent)
check("a corrupt manifest is refused and left untouched", code == 1 and hashlib.sha256(bad.read_bytes()).hexdigest() == digest_before)

# Synthetic checked-resolver fixture; no claim of local runtime availability.
checked_cfg=resolve(work/"checked-config.json","locale=hi-IN","narration.provider=mithi","narration.voice=charvi","style=auto")
checked_doc=json.loads(checked_cfg.read_text(encoding="utf-8"))
checked_doc["capabilities"]={"ready":True,"problems":[],"scope":"runtime probe only",
    "runtime_binding":{"locale":"hi-IN","narration.provider":"mithi","narration.voice":"charvi","style":"auto","presentation":"auto","output_dir":None},
    "required_tools":{k:"available" for k in ("python","node","ffmpeg","ffprobe")},
    "subject_neutral_auto_choices":{"styles":["paper-explainer"],"routes":[{"provider":"mithi","voices":["charvi"]}]}}
checked_cfg.write_text(json.dumps(checked_doc),encoding="utf-8")

# P01: reject missing, unchecked and mismatched input before creating folders.
for ident,args in [("missing",[]),("unchecked",["--config",cfg])]:
    rc,_,er=run("init","--root",projects,"--id","p01-"+ident,"--topic","fixture","--production","--subject-neutral",*args)
    check("strict init refuses "+ident,rc==1 and not (projects/("p01-"+ident)).exists(),error=er)
bad_doc=json.loads(json.dumps(checked_doc))
bad_doc["effective"]["narration"]["voice"]="another"
bad_cfg=artifact(work,"mismatched.json",json.dumps(bad_doc))
rc,_,er=run("init","--root",projects,"--id","p01-mismatch","--topic","fixture","--production","--subject-neutral","--config",bad_cfg)
check("strict init refuses mismatched capability binding",rc==1 and not (projects/"p01-mismatch").exists(),error=er)
bad_doc=json.loads(json.dumps(checked_doc));bad_doc["capabilities"]["ready"]=False
bad_cfg=artifact(work,"nonready.json",json.dumps(bad_doc))
rc,_,er=run("init","--root",projects,"--id","p01-nonready","--topic","fixture","--production","--subject-neutral","--config",bad_cfg)
check("strict init refuses non-ready capability",rc==1 and not (projects/"p01-nonready").exists(),error=er)

# RC.20 review grounding: new subject-neutral productions bind reviews to measured preview pixels.
code, out, err = run("init", "--root", projects, "--topic", "Grounded", "--config", checked_cfg, "--production", "--subject-neutral")
g = state(out["created"]["project"]) if code == 0 else {}
code2, out2, err2 = run("init", "--root", projects, "--topic", "Pinned", "--config", checked_cfg, "--production", "--subject-neutral", "--review-grounding", "none")
legacy = state(out2["created"]["project"]) if code2 == 0 else {}
code3, out3, err3 = run("init", "--root", projects, "--topic", "Bad", "--config", cfg, "--production", "--review-grounding", "frame-audit-v1")
code4, out4, err4 = run("verify", g and out["created"]["project"] or P, "--review-grounding", "none")
check("subject-neutral init pins a grounded review policy; revisions may keep the older policy; flag is init-only",
      g.get("review_policy") == "independent-v1" and "review_grounding" not in legacy and "review_policy" not in legacy
      and code3 == 1 and "require --subject-neutral" in err3 and code4 == 1 and "only valid with init" in err4, err=err3[-120:] + err4[-120:])
check("new subject-neutral projects pin shot direction policy",
      g.get("scene_direction_policy") == "shot-direction-v1" and "scene_direction_policy" not in state(P)
      and g.get("pose_case_policy") == "action-relevant-v1" and "pose_case_policy" not in state(P))
# RC.21: independent artistic review is the default; the RC.20 frame-audit policy can still be pinned explicitly.
code5, out5, err5 = run("init", "--root", projects, "--topic", "Older policy", "--config", checked_cfg, "--production", "--subject-neutral", "--review-policy", "frame-audit-v1")
older = state(out5["created"]["project"]) if code5 == 0 else {}
check("independent-v1 pins early preview admission without changing older policies", g.get("preview_admission_policy") == "review-before-capture-v1" and "preview_admission_policy" not in older and "preview_admission_policy" not in legacy)
check("independent-v1 is the default; --review-policy frame-audit-v1 keeps RC.20 grounding",
      g.get("review_policy") == "independent-v1" and older.get("review_grounding") == "frame-audit-v1" and older.get("review_policy") != "independent-v1",
      default=g.get("review_policy"), older=[older.get("review_policy"), older.get("review_grounding")], err=err5[-160:])

# Checked settings and their exact evidence are project-local and immutable.
gp=Path(out["created"]["project"])
check("new production pins checked resolver evidence",g.get("initialization_policy")=="checked-config-v1" and
    g["capabilities"]["ready"] is True and g["config"]["sha256"]==hashlib.sha256((gp/g["config"]["file"]).read_bytes()).hexdigest())
saved=(gp/g["config"]["file"]).read_bytes()
(gp/g["config"]["file"]).write_bytes(saved+b" ")
check("stage entry refuses changed configuration and releases own lock",
    run("start",gp,"research")[0]==1 and not (gp/"project.lock").exists())
(gp/g["config"]["file"]).write_bytes(saved)
previous=state(gp)
moved=artifact(work,"review-change.json",json.dumps({"effective":{**previous["config"]["effective"],"review_mode":"guided"},
    "source":{**previous["config"]["source"],"review_mode":"request"}}))
rc,_,er=run("reconfigure",gp,"--config",moved)
current=state(gp)
check("non-runtime change reuses checked capability and retains previous snapshot",rc==0 and current["config"]["effective"]["review_mode"]=="guided" and
    current["capabilities"]["report"]==previous["capabilities"]["report"] and (gp/previous["config"]["file"]).read_bytes()==saved,error=er)
mismatch=json.loads(moved.read_text(encoding="utf-8"));mismatch["effective"]["locale"]="en-IN"
changed=artifact(work,"route-change.json",json.dumps(mismatch))
check("runtime selector change requires fresh compatible evidence",run("reconfigure",gp,"--config",changed)[0]==1 and state(gp)==current)
check("valid restored evidence permits stage entry",run("start",gp,"research")[0]==0)

# P08.7: idempotent stage entry and live declared input integrity.
U = run("init", "--root", projects, "--topic", "Recovery fixture", "--config", cfg)[1]["created"]["project"]
inp = artifact(U, "inputs/reference.txt", "original")
rc, first, er = run("ensure", U, "research", "--input", inp)
before_resume = state(U)
rc2, resumed, er2 = run("ensure", U, "research")
check("ensure starts once and continues the same attempt without modifying history",
      rc == rc2 == 0 and first.get("action") == "started" and resumed.get("action") == "continue-existing-attempt"
      and resumed.get("attempts") == 1 and before_resume == state(U))
other = artifact(U, "inputs/other.txt", "different")
check("ensure refuses changed declared input list", run("ensure", U, "research", "--input", other)[0] == 1)
inp.write_text("changed", encoding="utf-8")
outp = artifact(U, "research/result.txt", "result")
evp = evidence(U, "recovery")
check("changed running input refuses both ensure and completion",
      run("ensure", U, "research")[0] == 1
      and run("complete", U, "research", "--output", outp, "--evidence", evp)[0] == 1
      and state(U)["stages"]["research"]["attempts"] == 1)
run("start", U, "research", "--input", inp)
check("explicit restart pins repaired input and completes", run("complete", U, "research", "--output", outp, "--evidence", evp)[0] == 0)
run("ensure", U, "script")
run("complete", U, "script", "--output", artifact(U, "script/result.txt", "script"), "--evidence", evidence(U, "script"))
check("ensure refuses already completed stage", run("ensure", U, "research")[0] == 1)
inp.unlink()
rc, changed, er = run("verify", U)
check("missing declared input invalidates completed stage and downstream while preserving outputs",
      rc == 0 and changed["stages"]["research"] == changed["stages"]["script"] == "invalidated"
      and outp.is_file() and run("next", U)[1]["stage"] == "research")
# P08.9.6: exact retries and separately pinned validation evidence.
V = run("init", "--root", projects, "--topic", "Evidence integrity", "--config", cfg)[1]["created"]["project"]
vo = artifact(V, "research/result.txt", "result")
ve = evidence(V, "separate")
run("ensure", V, "research")
check("initial completion succeeds", run("complete", V, "research", "--output", vo, "--evidence", ve)[0] == 0)
prior = state(V)
rc, retry, er = run("complete", V, "research", "--output", vo, "--evidence", ve)
check("exact completed-stage retry is idempotent", rc == 0 and retry.get("action") == "already-completed" and state(V) == prior, err=er)
check("different completed-stage outputs are refused", run("complete", V, "research", "--output", ve, "--evidence", ve)[0] == 1)
run("ensure", V, "script")
run("complete", V, "script", "--output", artifact(V, "script/result.txt", "script"), "--evidence", evidence(V, "script"))
ve.write_text('{"passed": true, "changed": true}', encoding="utf-8")
rc, states, er = run("verify", V)
check("changed separate evidence invalidates stage and dependents", rc == 0 and states["stages"]["research"] == states["stages"]["script"] == "invalidated", err=er)
# Exercise actual preflight registration helper with retained producer-shaped evidence.
sys.dont_write_bytecode = True
sys.path.insert(0, str(tool.parent))
from project import register_render_preflight, LedgerError
pre = artifact(V, "qa/preflight.json", json.dumps(dict(schema="video-creator.preflight", status="passed", passed=True, binding={"sha256": "binding"})))
render = artifact(V, "visual/video-evidence.json", json.dumps(dict(settings={"scale": 1}, failures=[], preflight={"path": str(pre), "binding": "binding"})))
row = {"path": "visual/video-evidence.json", "sha256": hashlib.sha256(render.read_bytes()).hexdigest(), "bytes": render.stat().st_size}
rows = register_render_preflight(Path(V), [row])
check("renderer-declared preflight is registered exactly once", len(rows) == 2 and rows[1]["path"] == "qa/preflight.json" and len(register_render_preflight(Path(V), rows)) == 2)
pre.write_text(json.dumps(dict(schema="video-creator.preflight", status="passed", passed=True, binding={"sha256": "other"})), encoding="utf-8")
try:
    register_render_preflight(Path(V), [row])
    refused = False
except LedgerError:
    refused = True
check("stale preflight binding refused before stage completion", refused)
# TP2-A: read-only cross-host qualification inventory.
qualification = pkg / "scripts" / "qualification.py"
def qualify(*args):
    done = subprocess.run([sys.executable, "-I", str(qualification), *map(str, args)],
                          capture_output=True, text=True, encoding="utf-8")
    return done.returncode, json.loads(done.stdout) if done.stdout else {}, done.stderr
Q = run("init", "--root", projects, "--topic", "Parity fixture", "--config", cfg)[1]["created"]["project"]
R = run("init", "--root", projects, "--topic", "Parity fixture", "--config", cfg)[1]["created"]["project"]
before_q = state(Q)
rc, comparison, er = qualify("compare", Q, R)
check("qualification compares matching inputs without claiming incomplete delivery",
      rc == 0 and comparison["comparisons"][0]["same_request_and_policy"]
      and not comparison["all_canonical_complete"] and comparison["reports"][0]["host_tokens"] is None
      and state(Q) == before_q, err=er)
run("ensure", Q, "research")
qo = artifact(Q, "research/result.txt", "original")
run("complete", Q, "research", "--output", qo, "--evidence", evidence(Q, "parity"))
qo.write_text("changed", encoding="utf-8")
before_q = state(Q)
rc, report, er = qualify("report", Q)
check("qualification detects changed output without mutating ledger",
      rc == 0 and report["stages"]["research"]["state"] == "invalidated" and state(Q) == before_q, err=er)
artifact(R, "inputs/topic.txt", "changed")
check("qualification refuses changed topic identity", qualify("report", R)[0] == 1)
# TP2-A: controller navigation and exact recovery.
controller = pkg / "scripts" / "production.py"
def control(*args):
    done = subprocess.run([sys.executable, "-I", str(controller), *map(str, args)],
                          capture_output=True, text=True, encoding="utf-8")
    return done.returncode, json.loads(done.stdout) if done.stdout else {}, done.stderr
C = run("init", "--root", projects, "--topic", "Controller fixture", "--config", cfg)[1]["created"]["project"]
rc, nav, er = control("next", C)
check("controller chooses first pending stage", rc == 0 and nav["next"]["stage"] == "research", err=er)
rc, hand, er = control("handoff", C)
check("P06 compact handoff exposes only current guides",rc==0 and hand["guides"]==["references/research.md","references/narrative.md"] and not hand["upstream"],err=er)
check("controller starts only earliest pending stage",
      control("enter", C)[0] == 0 and control("enter", C)[0] == 1
      and state(C)["stages"]["research"]["attempts"] == 1)
co = artifact(C, "research/result.txt", "original")
ce = evidence(C, "controller")
run("complete", C, "research", "--output", co, "--evidence", ce)
backup = work / "recovery-copy.txt"
backup.write_bytes(co.read_bytes())
before_c = state(C)
co.unlink()
bad = work / "bad-recovery.txt"
bad.write_text("different", encoding="utf-8")
args = ("recover", C, "--artifact", "research/result.txt", "--offline", "--source")
check("recovery refuses wrong bytes", control(*args, bad)[0] == 1 and not co.exists())
rc, recovery, er = control(*args, backup)
check("exact recovery preserves ledger and refuses overwrite",
      rc == 0 and recovery["restored"] and co.read_bytes() == backup.read_bytes()
      and state(C) == before_c and control(*args, backup)[0] == 1, err=er)
check("controller refuses incomplete nonproduction delivery",
      control("delivery", C, "--no-package-reason", "Owner explicitly declined packaging")[0] == 1)
# O02: one read-only startup report, explicit topics and pinned resume.
startup_args=("--db",work/"startup.sqlite3","--store",work/"startup-prefs.json","--profile",work/"startup-profile.json")
rc,inv,er=control("invocation",*startup_args,"--root",projects,
                 "--review-visual","sampled-frames","--review-audio","unavailable")
check("O02 startup discovers without creating stores or claiming full review",
      rc==0 and inv["action"]=="discover" and inv["queue"]["counts"]["active"]==0
      and inv["review"]["route"]=="candidate-review-limitation" and not inv["review"]["acceptance_granted"]
      and inv["runtime_inventory"] is None and not (work/"startup.sqlite3").exists()
      and not (work/"startup-prefs.json").exists(),err=er)
rc,explicit,er=control("invocation",*startup_args,"--topic","Explicit test topic","--root",projects,"--set","locale=kn-IN")
check("O02 explicit topic and unchecked preference precedence",
      rc==0 and explicit["action"]=="explicit-topic" and explicit["topic"]=="Explicit test topic"
      and explicit["preferences"]["effective"]["locale"]=="kn-IN" and not explicit["preferences"]["checked"]
      and explicit["review"]["route"]=="verify-review-capability",err=er)
before_resume=state(C)
rc,resume,er=control("invocation",*startup_args,"--project",C)
check("O02 same-package resume returns reconciled handoff without reloading prefs",
      rc==0 and resume["action"]=="resume-project" and resume["handoff"]["next"]["stage"]=="script"
      and resume["preferences"] is None and state(C)==before_resume,err=er)
# Queue navigation chooses reserved work only for bare invocation.
import discovery
db=discovery.connect(work/"startup.sqlite3")
ts=discovery.stamp()
fixture_candidate=dict(question="Controller fixture",aliases=[])
db.execute("INSERT INTO topics(id,concept,candidate,status,priority,added,updated) VALUES(?,?,?,?,?,?,?)",
           ("startup-fixture","startup-fixture",json.dumps(fixture_candidate),"reserved",0,ts,ts))
rc,reserved,er=control("invocation",*startup_args,"--root",projects)
check("O02 bare invocation resumes reserved topic without creating a project",
      rc==0 and reserved["action"]=="resume-reserved-topic" and reserved["topic"]=="Controller fixture"
      and reserved["project"] is None,err=er)
db.execute("UPDATE topics SET status='in-production',project=?,project_id=? WHERE id=?",
           (str(Path(C).resolve()),state(C)["id"],"startup-fixture"))
db.close()
rc,active,er=control("invocation",*startup_args)
check("O02 bare invocation resumes actual linked project",
      rc==0 and active["action"]=="resume-project" and active["project"]["id"]==state(C)["id"],err=er)
rc,new_topic,er=control("invocation",*startup_args,"--root",projects,"--topic","Another explicit topic")
check("O02 explicit topic is not redirected to unrelated active project",
      rc==0 and new_topic["action"]=="explicit-topic" and new_topic["queue"]["counts"]["active"]==1,err=er)
from production import review_route, runtime_inventory
from unittest.mock import patch
mock_report=dict(
    host_invocation="fixture only",
    system=dict(disk_free_gib=20),
    tools={"python":dict(required=True,status="available")},
    styles={"paper-explainer":dict(status="available"),"3d-explainer":dict(status="available")},
    narration_providers={"mithi":dict(status="available")},
    locales={"kn-IN":dict(routes=[dict(provider="mithi",status="available",word_timing=True,
                                     voices=[dict(id="installed",in_bundle=True,gender="female"),
                                             dict(id="unknown",in_bundle=None)])]),
             "en-IN":dict(routes=[dict(provider="mithi",status="available",word_timing=False,
                                     voices=[dict(id="unmeasured",in_bundle=True)])])})
with patch("doctor.detect",return_value=mock_report) as probe:
    inventory=runtime_inventory(projects,[])
check("O02 inventory uses one probe and only installed timing-capable choices",
      probe.call_count==1 and inventory["styles"]==["paper-explainer"]
      and inventory["locales"]["kn-IN"]==[dict(provider="mithi",voices=[dict(id="installed",category="female")])]
      and inventory["locales"]["en-IN"]==[])
check("O02 declared full review route never grants acceptance",
      review_route("continuous-video","audio-playback","available")["route"]=="full-review-route-declared"
      and not review_route("continuous-video","audio-playback","available")["acceptance_granted"])
descriptor=pkg/"SKILL.md"
original_descriptor=descriptor.read_bytes()
try:
    descriptor.write_bytes(original_descriptor+b"\nO02 mismatch fixture\n")
    rc,mismatch,er=control("invocation",*startup_args,"--project",C,"--runtime-inventory")
    check("O02 package mismatch routes to pinned release before runtime probe",
          rc==0 and mismatch["action"]=="pinned-package-required" and mismatch["runtime_inventory"] is None
          and "handoff" not in mismatch and state(C)==before_resume,err=er)
finally:
    descriptor.write_bytes(original_descriptor)
# O03: compound operations remain stage-bound, and stop on the first failure.
from production import run_operation, operation_output, verify_storyboard, preview_arguments
check("O03 compound capture refuses an incomplete nonproduction project",
      control("capture-preview",C,"--topic","visual/topic.js","--style","paper-explainer","--out","visual/preview")[0]==1)
check("O03 review and package refuse incomplete project",
      control("prepare-review",C,"--video","visual/video.mp4","--evidence","visual/video-evidence.json",
              "--out","visual/review-packet","--storyboard-out","visual/board")[0]==1
      and control("package",C)[0]==1)
import subprocess as sp
with patch("production.subprocess.run",return_value=sp.CompletedProcess([],6,"","fixture unsupported preflight")) as child:
    try:
        run_operation(Path(C),"preflight",["node","preflight.mjs"])
        refused=False
    except LedgerError as error:
        refused="exit 6" in str(error) and "fixture unsupported preflight" in str(error)
check("O03 preserves failed child status and diagnostic without retry",refused and child.call_count==1)
try:
    operation_output(Path(C),"research/claims.json",("visual","renders"))
    refused=False
except LedgerError:
    refused=True
check("O03 refuses output outside generated visual directories",refused)
fixture_video=artifact(C,"visual/test-preview.mp4","fixture bytes")
fixture_ev=artifact(C,"visual/test-preview-evidence.json","fixture evidence")
fixture_page=artifact(C,"visual/test-board/sheet-001.png","fixture sample")
digest_file=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
fixture_board=artifact(C,"visual/test-board/storyboard.json",json.dumps(dict(
    schema="video-creator.preview-storyboard",version=1,status="captured-not-reviewed",
    videoSha256=digest_file(fixture_video),evidenceSha256=digest_file(fixture_ev),
    pages=[dict(file=fixture_page.name,sha256=digest_file(fixture_page))])))
check("O03 retains an exact current storyboard without recapture",
      verify_storyboard(Path(C),"visual/test-board/storyboard.json",fixture_video,fixture_ev)==fixture_board)
fixture_page.write_text("changed",encoding="utf-8")
try:
    verify_storyboard(Path(C),"visual/test-board/storyboard.json",fixture_video,fixture_ev)
    refused=False
except LedgerError:
    refused=True
check("O03 refuses changed storyboard page",refused)
# Positive controller routing fixture: no real film or review is claimed.
from argparse import Namespace
from production import capture_preview
testroot=Path(C)
test_topic=artifact(C,"visual/route-topic.js","// fixture")
test_timeline=artifact(C,"narration/route.timeline.json","{}")
test_plan=artifact(C,"plan/route.json","{}")
test_caps=artifact(C,"captions/route.json","{}")
def route_row(f):
    return dict(path=f.relative_to(testroot).as_posix(),sha256=digest_file(f))
route_data=dict(config=dict(effective=dict(style="auto",orientation="vertical",resolution=1080,
                    fps=30,locale="en-IN",captions=dict(enabled=True,burn_in=True))),
                stages={"narration":dict(outputs=[route_row(test_timeline)]),
                        "creative-plan":dict(outputs=[route_row(test_plan)])})
request=Namespace(style="paper-explainer",scale=.5,quality=95,crf=18,topic="visual/route-topic.js",
                  out="visual/route-preview",plan="plan/route.json",captions="captions/route.json",
                  clean=False,paired_clean=True,options=None,action_checks=None,font=None,chrome=None,
                  encode_threads=None,capture_seeks=None,min_free_memory_mib=None,min_free_disk_mib=None,
                  preflight=None,reuse_from=None,batch_frames=None)
with patch("production.pins",return_value={r["path"]:r["sha256"] for r in (route_row(test_timeline),route_row(test_plan))}):
    args,lint,out=preview_arguments(testroot,route_data,request)
check("O03 preview uses pinned native dimensions, measured timeline and captions",
      args[args.index("--width")+1]=="1080" and args[args.index("--height")+1]=="1920"
      and args[args.index("--fps")+1]=="30" and args[args.index("--timeline")+1]=="narration/route.timeline.json"
      and args[args.index("--captions")+1]=="captions/route.json" and lint==[("paper-explainer",str(test_topic))])
calls=[]
def failing_preflight(root,label,command):
    calls.append(label)
    if label=="visual preflight":
        raise LedgerError("fixture preflight failure")
    return ""
with patch("production.operation_project",return_value=route_data), \
     patch("production.preview_arguments",return_value=(args,lint,out)), \
     patch("production.run_operation",side_effect=failing_preflight):
    try:
        capture_preview(testroot,request)
        refused=False
    except LedgerError as error:
        refused="fixture preflight failure" in str(error)
check("O03 failed preflight prevents render",refused and calls==["native lint paper-explainer","visual preflight"])
# TP2-A.5–A.7: path budget, observed intervals and portable frozen inputs.
from path_budget import assess, units
from replay_inputs import build as freeze_inputs, verify as verify_inputs
from production_telemetry import collect, usage_summary
check("Windows budget counts UTF-16 units and refuses long roots",
      units("a\U0001f600") == 3 and not assess(work / ("x"*150), True)["passed"])
check("non-Windows budget is advisory", assess(work / ("x"*150), False)["passed"])
tel = collect(Path(C), state(C))
check("telemetry retains actual attempt and does not invent host metrics",
      tel["stages"]["research"]["attempts"] == 1 and tel["attempts"][0]["outcome"] == "complete"
      and tel["attempts"][0]["elapsed_seconds"] is not None and tel["host_tokens"] is None)
usage_event=dict(session="one",id="a",role="producer",output_tokens=100,active_seconds=2)
usage=usage_summary([usage_event,usage_event,dict(session="two",id="a",role="critic",output_tokens=50,active_seconds=1)])
check("P06 deduplicates measured usage across sessions",usage["output_tokens"]==150 and usage["duplicate_events"]==1 and usage["by_role"]["critic"]["output_tokens"]==50)
check("P06 missing token delta stays unknown",usage_summary([{**usage_event,"output_tokens":None}])["output_tokens"] is None)
try:
    usage_summary([usage_event,{**usage_event,"output_tokens":99}])
    refused=False
except ValueError:refused=True
check("P06 conflicting repeated usage events refused",refused)
selection = [{"path":"research/result.txt","role":"research"}]
frozen = freeze_inputs(C, selection)
other = work / "portable-replay"
other.mkdir()
artifact(other, "research/result.txt", "original")
check("frozen inputs verify in independent directory", verify_inputs(other, frozen)["verified"])
artifact(other, "research/result.txt", "changed")
try:
    verify_inputs(other, frozen)
    refused = False
except LedgerError:
    refused = True
check("replay refuses changed bytes", refused)
try:
    freeze_inputs(C, [{"path":"../outside.txt","role":"research"}])
    refused = False
except LedgerError:
    refused = True
check("replay refuses traversal", refused)
from qualification import benchmark_contract, benchmark_runs
contract=dict(schema="video-creator.tp2-benchmark",version=1,topic_sha256="a"*64,skill_files_sha256="b"*64,research_inputs_sha256="c"*64,effective=dict(duration_seconds=60,orientation="vertical",fps=30,locale="en-IN"),policies={"scene_contract":"subject-neutral-v1"})
check("TP2-F contract fixes common targets and hosts",benchmark_contract(contract)["targets"]["output_tokens_below"]==150000 and len(benchmark_contract(contract)["hosts"])==3)
try:
    benchmark_contract({**contract,"effective":{**contract["effective"],"duration_seconds":45}})
    refused=False
except LedgerError:refused=True
check("TP2-F rejects changed benchmark duration",refused)
try:
    benchmark_runs(contract,[dict(host="claude",project=str(C))]*3)
    refused=False
except LedgerError:refused=True
check("TP2-F rejects repeated host identities",refused)
try:
    benchmark_runs(contract,[dict(host="claude",project=str(C))]*2,allow_partial=True)
    refused=False
except LedgerError:refused=True
check("P06 partial mode still refuses repeated hosts",refused)
from qualification import gate,performance_summary,quality_record,acceptance_summary,CRITERIA
check("TP2-F missing metrics remain missing",gate(None)=="missing" and performance_summary(tel)["retained_render_seconds"] is None)
inspection=dict(visual="continuous-playback",audio="listened",inspection=dict(visual="continuous-video",audio="audio-playback",scope="Full fixture playback and listening"))
record=dict(schema="video-creator.independent-review-record",version=1,evaluationPolicy="clean-first-v1",status="accepted",verdict="accept",criteria={k:dict(rating=4) for k in CRITERIA},defects=[],watched=inspection,finalReview={**inspection,"videoSha256":"a"*64},reviewer=dict(kind="owner"),semanticCoverage=dict(complete=True,reviewed=2,total=2))
qr=quality_record(record,"a"*64)
check("TP2-F recomputes twelve-criterion score",qr["score"]==8 and qr["eligible"])
check("TP2-F refuses stale final review",not quality_record(record,"b"*64)["eligible"])
rows=[dict(host=h,quality=qr,checks={"canonical":"passed"}) for h in ("claude","codex","antigravity")]
check("TP2-F missing replay blocks evidence target status",acceptance_summary(rows,None)["status"]=="incomplete")
check("TP2-F matching evidence does not grant qualification",acceptance_summary(rows,True)["status"]=="evidence-targets-met" and not acceptance_summary(rows,True)["qualified"])
rows[2]["quality"]={**qr,"score":9}
check("TP2-F excessive quality spread fails",acceptance_summary(rows,True)["status"]=="failed")
# P10: pure classifier and a real incomplete project, never a fabricated acceptance.
from qualification import FILM_POLICIES, film_policy_check, film_media_checks, film_status
check("P10 current policy inventory and absent policy remain distinct",
      all(v=="passed" for v in film_policy_check(FILM_POLICIES).values())
      and film_policy_check({})["prototype_policy"]=="missing")
check("P10 status never clears missing evidence",
      film_status({"quality":"missing"})=="incomplete" and film_status({"quality":"failed","other":"missing"})=="failed")
sample_media=dict(video_properties=dict(width=1080,height=1920),video_timing=dict(duration_ts="60"),video=dict(frames=1800))
sample_native=dict(settings=dict(scale=1,width=1080,height=1920,fps=30),output=[1080,1920],failures=[],media={"fixture":True})
sample_effective=dict(orientation="vertical",fps=30)
check("P10 native portrait clock and dimensions classifiers",
      all(v=="passed" for v in film_media_checks(sample_media,sample_effective,sample_native,True).values()))
check("P10 lower-scale and window renders do not qualify",
      film_media_checks(sample_media,sample_effective,{**sample_native,"settings":{**sample_native["settings"],"scale":.5}},True)["native_render"]=="failed"
      and film_media_checks(sample_media,sample_effective,{**sample_native,"window":{}},True)["native_render"]=="failed")
check("P10 overlong Shorts and wrong clock rejected",
      film_media_checks({**sample_media,"video_timing":{"duration_ts":"181"}},sample_effective,sample_native,True)["shorts_format"]=="failed"
      and film_media_checks({**sample_media,"video":{"frames":1200}},sample_effective,sample_native,True)["fps"]=="failed")
code,partial,err=qualify("film",C,"--shorts")
check("P10 actual incomplete project refuses qualification",code==1 and partial.get("qualified") is False
      and partial["checks"]["canonical"]=="missing" and partial["checks"]["quality"]=="missing",err=err)
# O10: measured delta handling and actual incomplete-project classification.
from optimization_measurement import meters, compare_runs, collect_run, CONDITIONS
u=dict(schema="video-creator.optimization-usage",version=1,project="fixture",video_sha256=None,
       complete=True,source="native host export",scope="all producer, critic and reviewer sessions",
       meter="fixed quota pool",allowance_unit="reported units",
       events=[dict(session="one",id="a",role="producer",stage="visual-production",input_tokens=50,
                    output_tokens=100,allowance_units=3),
               dict(session="two",id="a",role="critic",stage="creative-plan",input_tokens=25,
                    output_tokens=50,allowance_units=1)])
usage=meters({**u,"events":[*u["events"],u["events"][0]]},"fixture",None)
check("O10 host deltas deduplicate and attribute actual measured stage/role",
      usage["events"]==2 and usage["duplicate_events"]==1 and usage["totals"]["output_tokens"]==150
      and usage["totals"]["input_tokens"]==75 and usage["totals"]["active_seconds"] is None
      and usage["by_stage"]["visual-production"]["allowance_units"]==3)
try:
    meters({**u,"events":[u["events"][0],{**u["events"][0],"stage":"sound"}]},"fixture",None)
    refused=False
except ValueError:refused=True
check("O10 conflicting repeated event attribution refused",refused)
try:
    meters({**u,"video_sha256":"a"*64},"fixture",None)
    refused=False
except ValueError:refused=True
check("O10 stale film usage identity refused",refused)
conditions={k:"fixture conditions" for k in CONDITIONS};conditions["host"]="claude"
old=collect_run(dict(project=str(C),conditions=conditions,shorts=True),None)
check("O10 real incomplete project never invents final film or usage",
      old["film"] is None and old["usage"] is None and not old["canonical_complete"])
# Pure policy tests: synthetic rating/metric rows are not actual film evidence.
old={**old,"origin_commit":"a"*40,"skill_files_sha256":"a"*64,"research":{"input_sha256":"d"*64},
     "film":{"eligible":True,"quality":qr},"usage":usage}
new={**old,"project":"fixture-new","origin_commit":"b"*40,"skill_files_sha256":"b"*64,
     "usage":{**usage,"totals":{**usage["totals"],"output_tokens":100}}}
comparison=compare_runs(old,new)
check("O10 matched pair compares measured consumption without granting qualification",
      comparison["matched_conditions"] and comparison["quality_status"]=="ratings-maintained-or-improved"
      and comparison["usage_changes"]["output_tokens"]["change"]==-50
      and comparison["usage_changes"]["active_seconds"]["change"] is None and not comparison["qualified"])
bad_quality={**qr,"ratings":{**qr["ratings"],"animation":3}}
comparison=compare_runs(old,{**new,"film":{"eligible":True,"quality":bad_quality}})
check("O10 lower individual artistic rating is flagged",
      comparison["quality_status"]=="rating-regression-observed")
comparison=compare_runs(old,{**new,"film":None})
check("O10 unfinished baseline or candidate prevents measured savings claim",
      not comparison["both_films_eligible"] and not comparison["full_usage_comparable"]
      and comparison["usage_changes"]=={})
comparison=compare_runs(old,{**new,"conditions":{**conditions,"model":"different"}})
check("O10 model mismatch prevents controlled comparison",not comparison["matched_conditions"] and comparison["usage_changes"]=={})
comparison=compare_runs(old,{**new,"usage":{**new["usage"],"allowance_unit":"different unit"}})
check("O10 incompatible provider allowance not converted or compared",
      "allowance_units" not in comparison["usage_changes"] and "output_tokens" in comparison["usage_changes"])
comparison=compare_runs(old,{**new,"usage":{**new["usage"],"complete":False}})
check("O10 partial host export does not establish total savings",not comparison["full_usage_comparable"])
after = snapshot()
check("installed package unchanged", before == after, changed=sorted(k for k in set(before) | set(after) if before.get(k) != after.get(k))[:5])
(work / "project-test-results.json").write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
print(f"{sum(x['ok'] for x in results)}/{len(results)} passed - results: {work / 'project-test-results.json'}")
sys.exit(0 if all(x["ok"] for x in results) else 1)
