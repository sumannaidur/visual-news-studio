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

# Realism changes affect creative planning and every dependent stage, not research
# or narration. Use ordinary ledger fixtures so no production review is fabricated.
realism_stages = ("research", "script", "narration", "creative-plan",
                  "visual-production", "sound", "review-delivery")
upstream_realism, downstream_realism = realism_stages[:3], realism_stages[3:]
realism_off = resolve(work / "config-realism-off.json", "locale=hi-IN", "style=auto",
                      "realistic_environments=false")
realism_on = resolve(work / "config-realism-on.json", "locale=hi-IN", "style=auto",
                     "realistic_environments=true")
legacy_realism = json.loads(realism_off.read_text(encoding="utf-8"))
for key in ("realistic_environments", "economy"):
    legacy_realism["effective"].pop(key)
    legacy_realism["source"].pop(key)
legacy_realism_path = work / "config-realism-legacy.json"
legacy_realism_path.write_text(json.dumps(legacy_realism), encoding="utf-8")


def complete_realism_fixture(project, stages):
    for stage in stages:
        rc, _, er = run("start", project, stage)
        assert rc == 0, er
        rc, _, er = run("complete", project, stage,
                        "--output", artifact(project, f"out/{stage}.txt", stage),
                        "--evidence", evidence(project, stage))
        assert rc == 0, er
    assert run("approve", project, "human-review", "--by", "fixture tester")[0] == 0
    assert run("approve", project, "publication", "--by", "fixture tester")[0] == 0


def realism_invalidated(project, result):
    rc, out, _ = result
    doc = state(project)
    return (rc == 0 and all(out["stages"][k] == "completed" for k in upstream_realism)
            and all(out["stages"][k] == "invalidated" for k in downstream_realism)
            and all(doc["approvals"][k]["status"] == "revoked"
                    for k in ("human_review", "publication"))
            and run("next", project)[1].get("stage") == "creative-plan")


realism_project = run("init", "--root", projects, "--topic", "Realism fixture",
                      "--config", legacy_realism_path)[1]["created"]["project"]
complete_realism_fixture(realism_project, realism_stages)
legacy_state = state(realism_project)
legacy_plan_fingerprint = legacy_state["stages"]["creative-plan"]["inputs_fingerprint"]
rc, out, er = run("reconfigure", realism_project, "--config", realism_off)
off_state = state(realism_project)
check("legacy missing realism and explicit false preserve completed stages and approvals",
      rc == 0 and off_state["stages"] == legacy_state["stages"]
      and off_state["approvals"] == legacy_state["approvals"], err=er)
check("enabling realism invalidates creative-plan through delivery and revokes approvals",
      realism_invalidated(realism_project, run("reconfigure", realism_project, "--config", realism_on)))
complete_realism_fixture(realism_project, downstream_realism)
on_state = state(realism_project)
rc, out, er = run("reconfigure", realism_project, "--config", realism_on)
unchanged_on = state(realism_project)
check("unchanged true realism retains revalidated stages and approvals",
      rc == 0 and unchanged_on["stages"] == on_state["stages"]
      and unchanged_on["approvals"] == on_state["approvals"]
      and on_state["stages"]["creative-plan"]["inputs_fingerprint"] != legacy_plan_fingerprint, err=er)
# Simulate a pre-fix RC.31.5 ledger that already requested realism but
# recorded the old (non-realism) fingerprint. A verification must not trust it.
old_true = run("init", "--root", projects, "--topic", "Old realism fixture",
               "--config", realism_on)[1]["created"]["project"]
complete_realism_fixture(old_true, realism_stages)
old_true_doc = state(old_true)
old_true_path = Path(old_true, "project.json")
# Reconstruct the exact previous creative-plan fingerprint from this fixture's
# topic and upstream artifact pins, not from another project's fingerprint.
plan_cfg = {k: old_true_doc["config"]["effective"][k]
            for k in ("style", "orientation", "duration_seconds")}
plan_deps = {name: sorted((o["path"], o["sha256"])
                          for o in old_true_doc["stages"][name]["outputs"])
             for name in ("script", "narration")}
old_payload = dict(topic=old_true_doc["topic"]["sha256"], config=plan_cfg,
                   deps=plan_deps, inputs=old_true_doc["stages"]["creative-plan"]["declared_inputs"])
old_true_doc["stages"]["creative-plan"]["inputs_fingerprint"] = hashlib.sha256(
    json.dumps(old_payload, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
old_true_path.write_text(json.dumps(old_true_doc), encoding="utf-8")
check("pre-fix true realism fingerprint requires revalidation and revokes stale approvals",
      realism_invalidated(old_true, run("verify", old_true)))
check("disabling realism invalidates the same downstream stages and revokes approvals",
      realism_invalidated(realism_project, run("reconfigure", realism_project, "--config", realism_off)))
complete_realism_fixture(realism_project, downstream_realism)
check("revalidated false realism returns to the legacy-compatible fingerprint",
      state(realism_project)["stages"]["creative-plan"]["inputs_fingerprint"] == legacy_plan_fingerprint)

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
check("VQ01 original response preservation is pinned only for new independent projects",
      g.get("review_submission_policy") == "preserved-judgments-v1" and "review_submission_policy" not in older and "review_submission_policy" not in legacy)
check("VQ03 strict projects pin decoded representative inspection", g.get("prototype_inspection_policy") == "decoded-representative-v1")
check("VQ02 concise evidence review is pinned for new independent projects only",
      g.get("review_response_policy") == "concise-evidence-v1" and "review_response_policy" not in older and "review_response_policy" not in legacy)
check("VQ06 repair history policy is pinned only for new independent projects",
      g.get("review_repair_policy") == "source-and-samples-v1" and "review_repair_policy" not in older and "review_repair_policy" not in legacy)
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
check("P06 compact handoff exposes only current guides, including early audience direction",rc==0 and hand["guides"]==["references/research.md","references/narrative.md","references/audience-publishing.md"] and not hand["upstream"],err=er)
artifact(C, "publication/candidate.mp4", "unverified")
rc, hand, er = control("handoff", C)
check("standalone MP4 does not advance delivery", rc == 0 and hand["delivery"]["state"] == "blocked"
      and len(hand["delivery"]["remaining"]) == 7
      and hand["delivery"]["unverified_media"] == ["publication/candidate.mp4"], err=er)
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
# VQ08 current-policy comparison is separate from the historical token cap.
from qualification import VQ_SCHEMA, VQ_POLICIES, vq_contract, vq_common_review, vq_platforms
from project import digest
vq = vq_contract(dict(contract,schema=VQ_SCHEMA,origin_commit="e"*40,prompt_sha256="f"*64,conditions_sha256="1"*64,
    policies=VQ_POLICIES,effective={**contract["effective"],"resolution":1080,"review_mode":"autonomous"}))
check("VQ08 pins exact origin and common inputs with no fixed output token ceiling",vq["targets"]["token_limit"] is None and vq["origin_commit"]=="e"*40)
try:
    vq_contract({**vq,"policies":{}})
    refused=False
except LedgerError:refused=True
check("VQ08 refuses earlier policy set",refused)
check("VQ08 checks both actual publisher platform identifiers",vq_platforms(["youtube_shorts","instagram"]) and not vq_platforms(["youtube_shorts"]))
# Small synthetic byte-binding fixture, not film production or perception.
from tempfile import TemporaryDirectory
with TemporaryDirectory(prefix="vc-common-review-") as temp:
    base=Path(temp); films=[]; mapping=[]; responses=[]; runs=[]
    for i,host in enumerate(("claude","codex","antigravity"),1):
        ident="film-"+str(i)
        file=base/(ident+".mp4");file.write_bytes(("fixture-"+host).encode())
        h=hashlib.sha256(file.read_bytes()).hexdigest()
        films.append(dict(id=ident,file=file.name,sha256=h))
        mapping.append(dict(id=ident,host=host,project=host,video_sha256=h))
        responses.append(dict(id=ident,video_sha256=h,watched=True,listened=True,criteria={k:dict(rating=4,notes="Fixture note") for k in CRITERIA},strongest="Fixture strong",weakest="Fixture weak",defects=[]))
        runs.append(dict(host=host,project=host,media=dict(container_sha256=h)))
    packet=base/"packet.json"; packet.write_text(json.dumps(dict(schema="video-creator.vq08-review-packet",version=1,contract_sha256=digest(vq),films=films,criteria=list(CRITERIA))),encoding="utf-8")
    pin=hashlib.sha256(packet.read_bytes()).hexdigest()
    private=dict(packet_sha256=pin,contract_sha256=digest(vq),private_mapping=mapping)
    response=dict(schema="video-creator.vq08-common-review",version=1,packet_sha256=pin,reviewer="Fixture reviewer",
                  independent_of_producers=True,host_mapping_seen=False,common_research_checked=True,films=responses)
    common=vq_common_review(vq,runs,packet,private,response)
    check("VQ08 one common reviewer binds all film hashes",all(x["score"]==8 and x["eligible"] for x in common["films"].values()))
    responses[1]["listened"]=False
    check("VQ08 missing listening cannot qualify",not vq_common_review(vq,runs,packet,private,response)["films"]["codex"]["eligible"])
    responses[1]["listened"]=True
    responses[1]["defects"]=[dict(severity="major",description="Fixture major")]
    check("VQ08 material defects cannot qualify",not vq_common_review(vq,runs,packet,private,response)["films"]["codex"]["eligible"])
    (base/"film-1.mp4").write_bytes(b"changed")
    try:
        vq_common_review(vq,runs,packet,private,response)
        refused=False
    except LedgerError:refused=True
    check("VQ08 refuses changed common review video",refused)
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
# P04: within one reconciliation, repeated roles of the same verified artifact
# share a real digest, but a later pass must re-read bytes (even same-size edits).
from unittest.mock import patch
from collections import Counter
import project as ledger_module
digest_fixture = work / "digest-reuse"
digest_fixture.mkdir()
shared = digest_fixture / "evidence.json"
shared.write_text('{"passed":true}', encoding="utf-8")
original_sha = ledger_module.sha
h = original_sha(shared)
stages_fixture = {name: {"state":"pending"} for name in ledger_module.STAGES}
doc = {"stages":stages_fixture, "config":{"effective":{}}, "topic":{"sha256":"x"}, "approvals":{}}
for name in ("research","script"):
    stage = stages_fixture[name]
    stage.update(state="completed", outputs=[{"path":"evidence.json","sha256":h}],
                 validation={"evidence":"evidence.json","evidence_sha256":h},
                 declared_inputs=[["evidence.json",h]])
    stage["inputs_fingerprint"] = ledger_module.expected_fingerprint(doc,name,stage["declared_inputs"])
counts = Counter()
def counted_sha(path):
    counts[Path(path).resolve()] += 1
    return original_sha(path)
with patch.object(ledger_module,"sha",side_effect=counted_sha):
    ledger_module.reconcile(doc,digest_fixture)
    check("P04 same artifact is hashed once per reconciliation across output, evidence and declared inputs",
          counts[shared.resolve()]==1 and all(stages_fixture[n]["state"]=="completed" for n in ("research","script")))
    ledger_module.reconcile(doc,digest_fixture)
    check("P04 a new reconciliation always rehashes",counts[shared.resolve()]==2)
    previous = shared.stat()
    shared.write_text('{"passed":null}', encoding="utf-8")
    os.utime(shared,ns=(previous.st_atime_ns,previous.st_mtime_ns))
    ledger_module.reconcile(doc,digest_fixture)
    check("P04 same-size edited bytes with restored mtime invalidate upstream and downstream",
          counts[shared.resolve()]==3 and all(stages_fixture[n]["state"]=="invalidated" for n in ("research","script")))
after = snapshot()
check("installed package unchanged", before == after, changed=sorted(k for k in set(before) | set(after) if before.get(k) != after.get(k))[:5])
(work / "project-test-results.json").write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
print(f"{sum(x['ok'] for x in results)}/{len(results)} passed - results: {work / 'project-test-results.json'}")
sys.exit(0 if all(x["ok"] for x in results) else 1)
