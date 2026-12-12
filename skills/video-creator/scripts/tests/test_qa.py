"""P014.9 unified QA report tests on a short generated integration project (synthetic toned narration, plan, captions,
preflight, 540x960 render, narration-only mix). Needs Chromium and FFmpeg.

python -I scripts/tests/test_qa.py [--work <folder outside the package>]
"""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import wave

SOURCE = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("--work", default=str(Path(tempfile.gettempdir()) / "vc-qa-tests"))
ap.add_argument("--reconstruct", action="store_true", help="also regenerate delivery in a fresh project from retained fixture inputs")
ap.add_argument("--retention-lifecycle", action="store_true", help="authorize cleanup of generated disposable fixture frames only")
ap.add_argument("--editing-benchmark", action="store_true", help="measure actual revision checkpoint reuse and local edit isolation")
ap.add_argument("--determinism", action="store_true", help="add independent fresh-render RGB controls to editing benchmark")
ap.add_argument("--capture-probe", action="store_true", help="run bounded capture-order and repeated-capture diagnostics")
ap.add_argument("--optimized-capture-probe", action="store_true", help="compare single-capture repeated seeks across three independent sessions per mode")
ap.add_argument("--production-determinism", action="store_true", help="actual renderer triple-seek controls and localized artwork comparison")
ap.add_argument("--reference-migration", action="store_true", help="verify localized migration against a fresh full reference")
ap.add_argument("--platform-adaptation", action="store_true", help="render a separate full-bleed portrait and landscape adaptation")
ap.add_argument("--platform-fullhd", action="store_true", help="run platform adaptations at full resolution and 30 fps with resource guard")
ap.add_argument("--delivery-package", action="store_true", help="validate minimal and editable exports of the disposable production")
ap.add_argument("--publication-smoke", action="store_true", help="render the small synthetic QA fixture and export both social platforms; not artistic qualification")
opts = ap.parse_args()
if opts.publication_smoke and any((opts.delivery_package, opts.platform_adaptation, opts.platform_fullhd, opts.reconstruct, opts.retention_lifecycle, opts.editing_benchmark, opts.determinism, opts.capture_probe, opts.optimized_capture_probe, opts.production_determinism, opts.reference_migration)):
    ap.error("publication smoke must run separately")
if opts.delivery_package and any((opts.platform_adaptation,opts.platform_fullhd,opts.reconstruct,opts.retention_lifecycle,opts.editing_benchmark,opts.determinism,opts.capture_probe,opts.optimized_capture_probe,opts.production_determinism,opts.reference_migration)):
    ap.error("delivery package must run separately")
if opts.platform_fullhd: opts.platform_adaptation = True
if opts.platform_adaptation and any((opts.reconstruct,opts.retention_lifecycle,opts.editing_benchmark,opts.determinism,opts.capture_probe,opts.optimized_capture_probe,opts.production_determinism,opts.reference_migration)):
    ap.error("platform adaptation must run separately")
if opts.reference_migration: opts.production_determinism = True
if opts.production_determinism:
    if opts.retention_lifecycle or opts.capture_probe or opts.determinism or opts.optimized_capture_probe or opts.reconstruct:
        ap.error("production determinism must run separately")
    opts.editing_benchmark = True
if opts.optimized_capture_probe:
    if opts.retention_lifecycle or opts.capture_probe or opts.determinism: ap.error("optimized probe must run separately")
    opts.editing_benchmark = True
if opts.capture_probe:
    if opts.retention_lifecycle: ap.error("--capture-probe cannot combine with retention lifecycle")
    opts.editing_benchmark = True
if opts.determinism:
    if opts.retention_lifecycle: ap.error("--determinism cannot combine with retention lifecycle")
    opts.editing_benchmark = True
work = Path(opts.work).resolve()
if opts.retention_lifecycle:
    # Never delete an existing work directory for the destructive integration test.
    work = Path(tempfile.mkdtemp(prefix="vc-retention-"))
    opts.reconstruct = True
elif opts.delivery_package:
    work = Path(tempfile.mkdtemp(prefix="vc-delivery-"))
elif opts.platform_adaptation:
    work = Path(tempfile.mkdtemp(prefix="vc-platform-"))
elif opts.editing_benchmark:
    work = Path(tempfile.mkdtemp(prefix="vc-editing-"))
elif opts.publication_smoke:
    # Require a fresh disposable directory; never erase a caller-selected path.
    work.mkdir(parents=True, exist_ok=False)
else:
    shutil.rmtree(work, ignore_errors=True)
pkg = work / "installed" / "video-creator"
shutil.copytree(SOURCE, pkg, ignore=shutil.ignore_patterns("test-*results.json", "__pycache__"))
S = pkg / "scripts"
FIX = S / "tests" / "fixtures"
results = []
digest = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
snapshot = lambda: {p.relative_to(pkg).as_posix(): digest(p) for p in sorted(pkg.rglob("*")) if p.is_file()}
before = snapshot()
RATE = 24000


def check(name, ok, **detail):
    results.append(dict(name=name, ok=bool(ok), **detail))
    message = json.dumps(detail, ensure_ascii=True)
    print(("PASS " if ok else "FAIL ") + name + " " + (message[:260] if ok else message), flush=True)


def py(*args):
    return subprocess.run([sys.executable, "-I", *map(str, args)], capture_output=True, text=True, encoding="utf-8")


def write(project, rel, obj):
    path = Path(project) / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(obj if isinstance(obj, str) else json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def narration(project, segments):
    """segments: [(id, [(word, start_s, end_s)], length_s)] -> toned WAV (tone only while words are spoken) + combined-style timeline."""
    total = round(sum(n for _, _, n in segments) * RATE)
    pcm, text, records, meta, offset = [0] * total, "", [], [], 0
    for sid, words, n in segments:
        text += " " if text else ""
        base, seg = len(text), []
        for wd, st, en in words:
            a, b = offset + round(st * RATE), offset + round(en * RATE)
            for i in range(a, b):
                pcm[i] = int(8000 * math.sin(2 * math.pi * 220 * i / RATE))
            lo = len(text); text += wd + " "
            seg.append(dict(kind="word", label=wd, start=a, end=b, source="forced_alignment", segment=sid, text_ref=dict(field="speech", start=lo, end=lo + len(wd))))
        text = text.rstrip()
        records += seg + [dict(kind="phrase", label=text[base:], start=seg[0]["start"], end=seg[-1]["end"], source="forced_alignment", segment=sid,
                               text_ref=dict(field="speech", start=base, end=len(text)))]
        meta.append(dict(id=sid, run_id=f"run-{sid}", validation="unreviewed", offset_samples=offset, sample_count=round(n * RATE), gap_after_samples=0))
        offset += round(n * RATE)
    wav = Path(project) / "narration/narration.wav"
    wav.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(struct.pack(f"<{total}h", *pcm))
    tl = write(project, "narration/narration.timeline.json", dict(
        version=1, unit="sample", locale="und", validation="unreviewed", run_id="combined-test",
        audio=dict(path="narration/narration.wav", sha256=digest(wav), sample_rate=RATE, sample_count=total),
        text=dict(display=text, speech=text), segments=meta, records=sorted(records, key=lambda r: (r["kind"] != "word", r["start"]))))
    return wav, tl


def complete(project, stage, outputs):
    py(S / "project.py", "start", project, stage)
    ev = write(project, f"qa/{stage}-{digest(outputs[-1])[:8]}.json", {"passed": True})
    done = py(S / "project.py", "complete", project, stage, *sum((["--output", o] for o in outputs), []), "--evidence", ev)
    assert done.returncode == 0, done.stderr


def resolve_plan(project, timeline):
    doc = dict(schema="video-creator.creative-plan", version=1, narration=dict(timeline="narration/narration.timeline.json", sha256=digest(timeline)),
               style="paper-explainer", style_reason="generic test", guardrails=[],
               story=[dict(segment="s1", role="hook", idea="growth"), dict(segment="s2", role="resolution", idea="water")],
               motifs=[], assets=[dict(id="art", kind="original", description="test shapes")],
               shots=[dict(id="open", purpose="growth", objects=[dict(id="sun", asset="art"), dict(id="leaf", asset="art")],
                           cues=[dict(id="sun-in", object="sun", action="appear", at={"word": "Sun"}),
                                 dict(id="leaf-in", object="leaf", action="appear", at={"word": "leaf"})]),
                      dict(id="close", purpose="water", start={"segment": "s2"}, objects=[dict(id="drop", asset="art")],
                           cues=[dict(id="drop-in", object="drop", action="appear", at={"word": "falls"})])])
    write(project, "plan/creative-plan.json", doc)
    done = py(S / "plan.py", "resolve", project)
    assert done.returncode == 0, done.stderr


def render(project, out, *extra, topic=FIX / "plan-topic.js", plan="plan/resolved-plan.json"):
    args = ["node", S / "render.mjs", "--project", project, "--topic", topic, "--timeline", "narration/narration.timeline.json", "--out", out, *extra]
    if plan:
        args += ["--plan", plan]
    done = subprocess.run(list(map(str, args)), capture_output=True, text=True, encoding="utf-8")
    return done.returncode, (done.stdout + done.stderr).strip()


def evidence(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


SEG1 = ("s1", [("Sun", .5, 1.0), ("rises,", 1.0, 1.6), ("leaf", 1.8, 2.3), ("grows.", 2.3, 2.9)], 3.2)
SEG2 = ("s2", [("Rain", .3, .8), ("falls.", .8, 1.5)], 2.0)
TOPIC = FIX / "plan-topic.js"
cfg = work / "cfg.json"
py(S / "preferences.py", "resolve", "locale=en-IN", "resolution=540", "fps=24", "--store", work / "prefs.json", "--json", cfg)
P = Path(json.loads(py(S / "project.py", "init", "--root", work / "projects", "--topic", "generic qa", "--config", cfg).stdout)["created"]["project"])
complete(P, "research", [write(P, "research/claims.json", {"claims": [{"id": "c1", "claim": "generic", "status": "verified", "sources": [{"url": "https://example.org/synthetic-fixture"}] if opts.publication_smoke else ["S1"]}]}),
                         write(P, "research/sources.json", {"sources": [{"id": "S1", "title": "generic test source"}]})])
complete(P, "script", [write(P, "script/script.json", {"generic": True})])
wav, tl = narration(P, [SEG1, SEG2])
complete(P, "narration", [wav, tl])
resolve_plan(P, tl)
assert py(S / "captions.py", "build", P).returncode == 0


def node(script, *args, project=None, topic=None, fps=24):
    if opts.production_determinism and script in ('render.mjs','preflight.mjs'):
        args = (*args, '--capture-seeks', '3')
    done = subprocess.run(["node", str(S / script), "--project", str(project or P), "--topic", str(topic or TOPIC), "--timeline", "narration/narration.timeline.json",
                           "--plan", "plan/resolved-plan.json", "--captions", "captions/captions.json", "--fps", str(fps), *map(str, args)],
                          capture_output=True, text=True, encoding="utf-8")
    assert done.returncode == 0, done.stdout + done.stderr
    return done


# P041.3A: exercise the final-stage opt-in before the existing legacy regression.
# The fixture asserts the measured DOM layout inside symbols() and build();
# the engine asserts stage stability at every sampled time including caption updates.
stage_fixture = FIX / "stage-layout-topic.js"
stage_out = work / "stage-layout-keys"
node("render.mjs", "--out", stage_out, "--scale", "0.5", "--keys-only", topic=stage_fixture)
stage_ev = evidence(stage_out / "keys-evidence.json")
stage_geometry = stage_ev.get("stageGeometry", {})
stage_width, stage_height = stage_geometry.get("width", 0), stage_geometry.get("height", 0)
check("Paper final-stage opt-in succeeds in framed artwork initialization and keys",
      stage_ev["validation"]["status"] == "passed" and len(stage_ev["keyframes"]) >= 2
      and stage_geometry.get("mode") == "final" and stage_geometry.get("unit") == "css-px"
      and 0 < stage_width < 1080 and 0 < stage_height < 1920
      and math.isclose(stage_geometry.get("ratio", 0), stage_width / stage_height, rel_tol=1e-12),
      stage=stage_geometry)
node("preflight.mjs", "--out", P / "qa/preflight", "--scale", "0.5")
node("render.mjs", "--out", P / "render/final", "--scale", "0.5", "--name", "video.mp4", "--preflight", "qa/preflight/preflight.json")
VP = ["render/final/" + evidence(P / "render/final/video-evidence.json")["sourceSnapshot"]["path"], "render/final/video.mp4", "render/final/video-evidence.json", "captions/captions.json", "captions/captions.srt", "captions/captions.vtt", "qa/preflight/preflight.json"]
py(S / "project.py", "start", P, "visual-production")
done = py(S / "project.py", "complete", P, "visual-production", *sum((["--output", P / f] for f in VP), []), "--evidence", P / "qa/preflight/preflight.json")
assert done.returncode == 0, done.stderr
ARGS = ["--video", "audio/final.mp4", "--render-evidence", "render/final/video-evidence.json", "--preflight", "qa/preflight/preflight.json",
        "--mix-evidence", "audio/mix.evidence.json"]


def qa(*extra, env=None):
    done = subprocess.run([sys.executable, "-I", str(S / "qa.py"), "report", str(P), *ARGS, *map(str, extra)], capture_output=True, text=True, encoding="utf-8", env=env)
    out_dir = next((extra[i + 1] for i, x in enumerate(extra) if x == "--out-dir"), "qa")
    rep = json.loads((P / out_dir / "qa-report.json").read_text(encoding="utf-8")) if (P / out_dir / "qa-report.json").exists() else {}
    return done.returncode, rep, (done.stdout + done.stderr).strip()


# Missing: sound has not run yet.
code, rep, out = qa("--out-dir", "qa/missing")
st = {k: v["status"] for k, v in rep.get("technical", {}).get("checks", {}).items()}
check("missing stage and evidence block technical completion", code == 1 and st.get("stage:sound") == "missing" and st.get("artifact:mix-evidence") == "missing"
      and st.get("audio-mix") == "missing" and rep["technical"]["status"] == "failed", blocking=rep.get("technical", {}).get("blocking"), out=out[-200:])

# Sound: narration-only mix muxed onto the rendered video (existing mixer).
write(P, "audio/mix-spec.json", {"narration": "../narration/narration.wav", "loudness": {"integrated_lufs": -16, "true_peak_db": -1.5}, "output": "mix.wav",
                                 "video": {"input": "../render/final/video.mp4", "output": "final.mp4"}})
done = py(S / "audio" / "mix_audio.py", P / "audio/mix-spec.json")
assert done.returncode == 0, done.stdout[-400:] + done.stderr[-400:]
py(S / "project.py", "start", P, "sound")
done = py(S / "project.py", "complete", P, "sound", "--output", P / "audio/mix.wav", "--output", P / "audio/final.mp4", "--evidence", P / "audio/mix.evidence.json")
assert done.returncode == 0, done.stderr

# Passed: all technical checks, ledger review-delivery completed; nothing approved.
code, rep, out = qa("--complete")
tech = rep.get("technical", {})
check("all technical checks pass against the current project and configuration", code == 0 and tech.get("status") == "passed" and not tech.get("blocking"),
      statuses={k: v["status"] for k, v in tech.get("checks", {}).items()},
      failures={k: v for k, v in tech.get("checks", {}).items() if v["status"] != "passed"}, out=out[-300:])
fv = tech.get("checks", {}).get("final-video", {}).get("detail", {})
check("final MP4 matches the configured 540x960 at 24 fps with all rendered frames",
      isinstance(fv, dict) and fv.get("size") == "540x960" and fv.get("fps") == "24/1" and fv.get("frames") == "125", detail=fv)
if opts.publication_smoke and (code != 0 or not rep.get("passed")):
    (work / "qa-results.json").write_text(json.dumps(results, indent=2)+"\n", encoding="utf-8")
    print("Publication smoke stopped at actual QA failure; no publication attempted.", flush=True)
    sys.exit(1)
ledger = json.loads((P / "project.json").read_text(encoding="utf-8"))
check("ledger review-delivery stage completed from the QA report", ledger["stages"]["review-delivery"]["state"] == "completed"
      and ledger["stages"]["review-delivery"]["validation"]["evidence"] == "qa/qa-report.json")
check("technical success grants no human or publication approval", rep["human_review"]["status"] == "pending" and rep["publication"]["ready"] is False
      and len(rep["human_review"]["checklist"]) == 12 and all(i["status"] == "pending" for i in rep["human_review"]["checklist"])
      and ledger["approvals"]["human_review"]["status"] == "pending")
items = (P / "qa/human-review-checklist.md").read_text(encoding="utf-8")
check("checklist covers facts, story, composition, illustration, motion, pronunciation, accent, naturalness, captions, audio and licensing",
      all(k in items for k in ("factual-accuracy", "storytelling", "visual-composition", "illustration-quality", "motion", "pronunciation", "accent",
                               "narration-naturalness", "caption-readability", "audio-balance", "licensing")))
prov = rep["provenance"]
check("provenance recorded where available and explicitly missing otherwise", prov["voice"] == "MISSING" and prov["model"].startswith("MISSING")
      and prov["timing_method"] == "MISSING" and prov["timing_status"] == "unreviewed" and prov["fonts"]["caption"] != "MISSING" and "narration-only" in prov["audio_assets"], provenance=prov)
d = rep["deliverables"]
check("deliverables name the final video, subtitles, sources and supporting artifacts", d["video"] == "audio/final.mp4"
      and d["subtitles"] == ["captions/captions.srt", "captions/captions.vtt"] and "research/sources.json" in d["sources"] and "qa/preflight/preflight.json" in d["supporting"])
report_md = (P / "qa/delivery-report.md").read_text(encoding="utf-8")
check("readable delivery report states technical pass and open human gates", "technical PASSED" in report_md and "Human review: **pending**" in report_md)

if opts.publication_smoke:
    # Consume actual QA and ledger output, not a mocked passing report.
    # Synthetic noncanonical fixture: never advertise it as a real film.
    assert code == 0 and rep["passed"] is True, out
    final = P / rep["deliverables"]["video"]
    canonical = {f: digest(f) for f in (final, P / "qa/qa-report.json", P / "project.json")}
    row = lambda title, copy, moment: dict(title=title, copy=copy, hashtags=["#Fixture"],
        keywords=["synthetic fixture"], pinned_comment="Which fixture scene is clearer?",
        cover={"time_seconds":moment,"headline":title,"reason":"Synthetic rendered scene for integration only"})
    metadata = write(P, "publication-input.json", {
        "schema":"video-creator.publication-copy","version":1,"locale":"en-IN",
        "platforms":{"youtube_shorts":row("Fixture question","Synthetic opening test.",.5),
                     "instagram":row("Fixture result","Synthetic visual result test.",3.5)},
        "cover":{"time_seconds":.5,"headline":"Fixture","reason":"Test frame"},
        "sources":["https://example.org/synthetic-fixture"],
        "disclosures":"Synthetic engineering fixture; not a factual film or artistic approval."
    })
    built = py(S/"publish.py","build","--project",P,"--profile",work/"no-profile.json",
               "--metadata",metadata.name,"--out","publication/first","--unbranded")
    assert built.returncode == 0, built.stdout + built.stderr
    pack = json.loads(built.stdout)
    dest = P/"publication/first"
    check("P07 actual QA to publication uses two default portrait targets and one unchanged video",
          set(pack["platforms"])=={"youtube_shorts","instagram"} and len(list(dest.glob("*.mp4")))==1
          and digest(dest/pack["shared_video"])==canonical[final] and all(digest(f)==h for f,h in canonical.items()))
    a,b = (pack["platforms"][k] for k in ("youtube_shorts","instagram"))
    check("P07 distinct paste-ready copy, actual platform covers and both subtitles",
          a["copy"]=="youtube-shorts-description.txt" and b["copy"]=="instagram-caption.txt"
          and (dest/a["copy"]).read_bytes()!=(dest/b["copy"]).read_bytes()
          and a["cover"]!=b["cover"] and all((dest/r["cover"]).is_file() and len(r["subtitles"])==2
              and all((dest/n).is_file() for n in r["subtitles"]) for r in (a,b))
          and (dest/a["upload_details"]).is_file() and (dest/pack["posting_plan"]).is_file())
    inspected = py(S/"publish.py","inspect","--project",P,"--manifest","publication/first/manifest.json",
                   "--manifest-sha256",digest(dest/"manifest.json"))
    check("P07 publication inventory is verified, no approval or upload",
          inspected.returncode==0 and json.loads(inspected.stdout)["passed"] and not pack["uploaded"]
          and not pack["publication_ready"])
    check("P07 synthetic project cannot pass canonical production admission",
          py(S/"production.py","delivery",P,"--manifest","publication/first/manifest.json").returncode!=0)
    after = snapshot()
    check("installed package unchanged", before == after)
    (work/"qa-results.json").write_text(json.dumps(results,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f"{sum(x['ok'] for x in results)}/{len(results)} passed — synthetic smoke only")
    sys.exit(0 if all(x["ok"] for x in results) else 1)

# Read-only replay: use the same live validators, without rewriting evidence or ledger.
def project_snapshot(project=None):
    project = project or P
    return {p.relative_to(project).as_posix(): digest(p) for p in project.rglob("*") if p.is_file()}

def replay(*extra):
    return py(S / "qa.py", "replay", P, *ARGS, *extra)

original = project_snapshot()
replayed = replay()
replay_doc = json.loads(replayed.stdout) if replayed.returncode == 0 else {}
check("live QA replay passes without changing any project bytes",
      replayed.returncode == 0 and replay_doc.get("unchanged") is True
      and replay_doc.get("report", {}).get("passed") is True
      and replay_doc.get("purge_authorized") is False and original == project_snapshot(),
      err=replayed.stderr[-300:])
wrong = replay("--video", "render/final/video.mp4")
check("wrong video fails read-only replay without changing project",
      wrong.returncode == 1 and original == project_snapshot())
refused = replay("--complete")
check("replay cannot complete or overwrite delivery records",
      refused.returncode == 1 and original == project_snapshot())
# Actual checkpoint quarantine is simulated only inside this temporary integration fixture.
# Keep the frame outside the project while testing the same live validators.
frame = next((P / "render/final/frames").glob("*.jpg"))
held = work / "held-frame.jpg"
frame.rename(held)
try:
    without_frame = project_snapshot()
    replayed = replay()
    check("QA replay passes with an unreferenced checkpoint frame absent",
          replayed.returncode == 0 and without_frame == project_snapshot(),
          err=replayed.stderr[-300:])
finally:
    held.rename(frame)

# Actual lifecycle on the generated fixture only. The flag authorizes the
# disposable test data, never any user production or externally selected root.
if opts.retention_lifecycle:
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(S))
    import cleanup_plan as planner
    import cleanup_quarantine as quarantine
    import cleanup_restore as restore
    import cleanup_purge as purge
    import recovery_inspect as recovery
    inv=planner.inv
    original=project_snapshot()
    snap=inv.inventory(P)
    assert not snap["issues"] and not snap["excluded"], snap
    ev=evidence(P/"render/final/video-evidence.json")
    source_manifest=P/"render/final"/ev["sourceSnapshot"]["path"]
    manifest=evidence(source_manifest)
    assert digest(source_manifest)==ev["sourceSnapshot"]["sha256"]
    assert all(digest(source_manifest.parent/r["path"])==r["sha256"] for r in manifest["inputs"])
    check("retention fixture preserves pinned source snapshot", bool(manifest["inputs"]), bytes=manifest["bytes"])
    def filepin(rel):
        return dict(path=rel,sha256=digest(P/rel))
    release=dict(schema="video-creator.checkpoint-release",version=1,project_id=snap["project_id"],
        ledger_sha256=snap["ledger_sha256"],inventory_sha256=planner.pin(snap),
        reviewer="disposable synthetic fixture authorization",review_released=True,
        external_references_checked=True,writers_stopped=True,regeneration_inputs_retained=True,
        delivery=filepin("audio/final.mp4"),qa=filepin("qa/qa-report.json"),
        checkpoints=[dict(directory="render/final/frames",config_hash=ev["checkpoint"]["configHash"],
          manifest_sha256=digest(P/"render/final/frames/manifest.json"),
          journal_sha256=digest(P/"render/final/frames/frames.jsonl"),
          render_evidence=filepin("render/final/video-evidence.json"))])
    proposal=planner.plan(P,release)
    write(work,"retention-plan.json",proposal)
    assert not proposal["blockers"], proposal["blockers"]
    assert len(proposal["candidates"])==ev["frames"], proposal["candidates"]
    h=planner.pin(proposal)
    check("retention plan selects only actual journal-pinned frames",
          all(c["path"].startswith("render/final/frames/") and c["path"].endswith(".jpg") for c in proposal["candidates"])
          and original==project_snapshot(), frames=len(proposal["candidates"]), bytes=proposal["projected_bytes"])
    first=quarantine.quarantine(P,release,proposal,h)
    location=Path(first["location"])
    inspection=recovery.inspect(P,location,h)
    check("real quarantine is reversible and reports zero reclaimed bytes",
          first["actual_reclaimed_bytes"]==0 and inspection["state"]=="quarantined" and not inspection["blockers"])
    done=replay()
    check("live QA after full quarantine",done.returncode==0,err=done.stderr[-300:])
    assert done.returncode==0,done.stderr
    restored=restore.restore(P,location,h)
    check("full restoration reproduces original project bytes",
          restored["restored_now"]==ev["frames"] and original==project_snapshot())
    assert original==project_snapshot()
    second=quarantine.quarantine(P,release,proposal,h)
    location=Path(second["location"])
    pp=purge.propose(P,location,h)
    auth=planner.pin(pp)
    write(work,"retention-purge-proposal.json",dict(proposal=pp,purge_sha256=auth))
    # Exact separate digest, confined to the fresh synthetic fixture.
    assert P.is_relative_to(work) and location.is_relative_to(work)
    removed=purge.purge(P,location,h,auth)
    expected={k:v for k,v in original.items() if k not in {c["path"] for c in proposal["candidates"]}}
    check("real purge removes only approved checkpoint bytes",
          removed["actual_removed_logical_bytes"]==proposal["projected_bytes"]
          and project_snapshot()==expected and {p.name for p in location.iterdir()}=={"journal.jsonl"},
          logical_bytes=removed["actual_removed_logical_bytes"],volume_delta=removed["observed_volume_free_delta_bytes"])
    assert project_snapshot()==expected
    done=replay()
    check("live QA after permanent frame purge",done.returncode==0,err=done.stderr[-300:])
    assert done.returncode==0,done.stderr
    write(work,"retention-results.json",dict(project=str(P),before_bytes=snap["total_bytes"],
          after_bytes=inv.inventory(P)["total_bytes"],frames=ev["frames"],purge=removed,
          retained_hashes_match=project_snapshot()==expected,post_purge_qa=True,
          source_snapshot_sha256=ev["sourceSnapshot"]["sha256"],synthetic_fixture=True))

# Opt-in reconstruction proof: copy only selected retained inputs, not old frames,
# derived visual/audio outputs, QA reports, or the original project ledger.
if opts.reconstruct:
    original = project_snapshot()
    source_ledger = evidence(P / "project.json")
    q = Path(json.loads(py(S / "project.py", "init", "--root", work / "reconstructed",
                          "--topic-file", P / source_ledger["topic"]["path"], "--config", cfg).stdout)["created"]["project"])
    def copy_input(rel):
        src, dst = P / rel, q / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
        assert digest(src) == digest(dst), rel
        return dst
    for stage in ("research", "script", "narration"):
        st = source_ledger["stages"][stage]
        outputs = [copy_input(row["path"]) for row in st["outputs"]]
        ev = copy_input(st["validation"]["evidence"])
        started = py(S / "project.py", "start", q, stage)
        assert started.returncode == 0, started.stderr
        completed = py(S / "project.py", "complete", q, stage,
                       *sum((["--output", p] for p in outputs), []), "--evidence", ev)
        assert completed.returncode == 0, completed.stderr
    copy_input("plan/creative-plan.json")
    copy_input("audio/mix-spec.json")
    # Fixture topic is a retained package input, not an original project output.
    topic = q / "source/topic.js"
    topic.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(TOPIC, topic)
    original_render = evidence(P / "render/final/video-evidence.json")
    assert digest(topic) == original_render["inputs"]["topic"]["sha256"]
    check("reconstruction workspace has new identity and no copied generated media",
          evidence(q / "project.json")["id"] != source_ledger["id"]
          and not (q / "render").exists() and not (q / "audio/final.mp4").exists()
          and not (q / "audio/mix.wav").exists() and not (q / "qa/qa-report.json").exists())
    done = py(S / "plan.py", "resolve", q)
    assert done.returncode == 0, done.stderr
    done = py(S / "captions.py", "build", q)
    assert done.returncode == 0, done.stderr
    node("preflight.mjs", "--out", q / "qa/preflight", project=q, topic=topic)
    node("render.mjs", "--out", q / "render/final", "--scale", "0.5", "--name", "video.mp4",
         "--preflight", "qa/preflight/preflight.json", project=q, topic=topic)
    rendered = evidence(q / "render/final/video-evidence.json")
    check("reconstruction captures all fresh frames", rendered["checkpoint"]["rendered"] == rendered["frames"]
          and rendered["checkpoint"]["reused"] == 0 and rendered["failures"] == [],
          frames=rendered["frames"], checkpoint=rendered["checkpoint"])
    done = py(S / "project.py", "start", q, "visual-production")
    assert done.returncode == 0, done.stderr
    done = py(S / "project.py", "complete", q, "visual-production",
              *sum((["--output", q / f] for f in VP if not f.startswith("render/final/source-snapshots/")), []),
              "--output", q / "render/final" / rendered["sourceSnapshot"]["path"], "--output", topic,
              "--evidence", q / "qa/preflight/preflight.json")
    assert done.returncode == 0, done.stderr
    done = py(S / "audio/mix_audio.py", q / "audio/mix-spec.json")
    assert done.returncode == 0, done.stderr
    done = py(S / "project.py", "start", q, "sound")
    assert done.returncode == 0, done.stderr
    done = py(S / "project.py", "complete", q, "sound",
              "--output", q / "audio/mix.wav", "--output", q / "audio/final.mp4",
              "--output", q / "audio/mix-spec.json", "--evidence", q / "audio/mix.evidence.json")
    assert done.returncode == 0, done.stderr
    done = py(S / "qa.py", "report", q, *ARGS, "--complete")
    rebuilt = evidence(q / "qa/qa-report.json")
    check("reconstructed delivery passes existing live technical QA",
          done.returncode == 0 and rebuilt["passed"] is True, blocking=rebuilt["technical"]["blocking"])
    old_video = evidence(P / "qa/qa-report.json")["technical"]["checks"]["final-video"]["detail"]
    new_video = rebuilt["technical"]["checks"]["final-video"]["detail"]
    check("reconstructed delivery matches original technical media properties",
          old_video == new_video, original=old_video, reconstructed=new_video)
    check("reconstruction retains original project and grants no new approvals",
          original == project_snapshot() and rebuilt["human_review"]["status"] == "pending"
          and rebuilt["publication"]["ready"] is False)
    write(work, "reconstruction-results.json", dict(original=str(P), reconstructed=str(q),
          original_sha256=digest(P / "audio/final.mp4"), reconstructed_sha256=digest(q / "audio/final.mp4"),
          original_unchanged=original == project_snapshot(), technical_pass=rebuilt["passed"],
          media_properties_match=old_video == new_video, fresh_frames=rendered["checkpoint"]["rendered"],
          reused_frames=rendered["checkpoint"]["reused"], synthetic_fixture=True))

# P039.6: independent verified exports before negative QA mutations.
if opts.delivery_package:
    parent_before=project_snapshot()
    manifests={}
    for mode in ("minimal","editable"):
        dest=work/f"delivery-{mode}"
        done=py(S/"delivery_package.py",P,dest,"--mode",mode,*ARGS,"--confirm-writers-stopped")
        assert done.returncode==0,done.stderr
        m=evidence(dest/"delivery-manifest.json")
        expected={r["path"]:r["sha256"] for r in m["files"]}
        actual={p.relative_to(dest).as_posix():digest(p) for p in dest.rglob("*") if p.is_file() and p!=dest/"delivery-manifest.json"}
        check(mode+" export verifies every copied file and live QA",
              expected==actual and m["technical_pass"] and m["live_qa_replayed"] and not m["publication_ready"])
        check(mode+" export has intended scope",
              (expected==parent_before if mode=="editable" else
               "audio/final.mp4" in expected and "captions/captions.srt" in expected
               and "qa/qa-report.json" in expected and not any("/frames/" in k for k in expected)))
        manifests[mode]=dict(destination=str(dest),files=len(expected),bytes=m["total_bytes"])
        refused=py(S/"delivery_package.py",P,dest,"--mode",mode,*ARGS,"--confirm-writers-stopped")
        check(mode+" export refuses overwrite",refused.returncode!=0 and evidence(dest/"delivery-manifest.json")==m)
    check("delivery packaging preserves source project",project_snapshot()==parent_before)
    write(work,"delivery-packaging.json",dict(exports=manifests,source_unchanged=project_snapshot()==parent_before))

# P039.5A/B: three independent full-bleed compositions, identical narration and story.
if opts.platform_adaptation:
    parent_before=project_snapshot()
    topic=FIX/"platform-topic.js"
    import time
    reports={}
    fps=30 if opts.platform_fullhd else 24
    scale=1 if opts.platform_fullhd else .5
    resolution=1080 if opts.platform_fullhd else 540
    expected_frames=math.ceil(5.2*fps)
    for orient,width,height in (("vertical",1080,1920),("horizontal",1920,1080),("square",1080,1080)):
        started=time.perf_counter()
        config=work/f"{orient}-cfg.json"
        done=py(S/"preferences.py","resolve","locale=en-IN",f"resolution={resolution}",f"fps={fps}",
                "orientation="+orient,"--store",work/"prefs.json","--json",config)
        assert done.returncode==0,done.stderr
        made=py(S/"project.py","init","--root",work/"projects","--topic","generic qa","--config",config)
        assert made.returncode==0,made.stderr
        q=Path(json.loads(made.stdout)["created"]["project"])
        for stage,rels in (("research",["research/claims.json","research/sources.json"]),
                           ("script",["script/script.json"]),
                           ("narration",["narration/narration.wav","narration/narration.timeline.json"])):
            for rel in rels:
                (q/rel).parent.mkdir(parents=True,exist_ok=True)
                shutil.copyfile(P/rel,q/rel)
            complete(q,stage,[q/rel for rel in rels])
        (q/"plan").mkdir(exist_ok=True)
        shutil.copyfile(P/"plan/creative-plan.json",q/"plan/creative-plan.json")
        assert py(S/"plan.py","resolve",q).returncode==0
        assert py(S/"captions.py","build",q).returncode==0
        (q/"source").mkdir()
        src=q/"source/topic.js";shutil.copyfile(topic,src)
        dims=("--width",str(width),"--height",str(height),"--scale",str(scale))
        guard=("--min-free-memory-mib","1024","--min-free-disk-mib","2048") if opts.platform_fullhd else ()
        node("preflight.mjs","--out",q/"qa/preflight",*dims,project=q,topic=src,fps=fps)
        node("render.mjs","--out",q/"render/final",*dims,"--name","video.mp4",
             "--preflight","qa/preflight/preflight.json",*guard,project=q,topic=src,fps=fps)
        ev=evidence(q/"render/final/video-evidence.json")
        outputs=[q/f for f in VP if not f.startswith("render/final/source-snapshots/")]
        outputs.extend([q/"render/final"/ev["sourceSnapshot"]["path"],src])
        assert py(S/"project.py","start",q,"visual-production").returncode==0
        done=py(S/"project.py","complete",q,"visual-production",
                *sum((["--output",f] for f in outputs),[]),"--evidence",q/"qa/preflight/preflight.json")
        assert done.returncode==0,done.stderr
        (q/"audio").mkdir()
        shutil.copyfile(P/"audio/mix-spec.json",q/"audio/mix-spec.json")
        done=py(S/"audio/mix_audio.py",q/"audio/mix-spec.json");assert done.returncode==0,done.stderr
        assert py(S/"project.py","start",q,"sound").returncode==0
        done=py(S/"project.py","complete",q,"sound","--output",q/"audio/mix.wav","--output",q/"audio/final.mp4",
                "--evidence",q/"audio/mix.evidence.json");assert done.returncode==0,done.stderr
        done=py(S/"qa.py","report",q,*ARGS,"--complete")
        qa_doc=evidence(q/"qa/qa-report.json")
        final=qa_doc["technical"]["checks"]["final-video"]["detail"]
        check(orient+" adaptation passes full delivery QA at native aspect",
              done.returncode==0 and qa_doc["passed"] and final["size"]==f"{int(width*scale)}x{int(height*scale)}"
              and final["frames"]==str(expected_frames) and final["fps"]==f"{fps}/1" and not qa_doc["publication"]["ready"],detail=final)
        reports[orient]=dict(project=str(q),video=str(q/"audio/final.mp4"),size=final["size"],
            frames=final["frames"],timeline_sha256=digest(q/"narration/narration.timeline.json"),
            audio_sha256=digest(q/"narration/narration.wav"),topic_sha256=digest(src),
            settings=ev["settings"],shots=ev["shots"],technical_pass=qa_doc["passed"],
            render_seconds=ev["renderWallSeconds"],total_seconds=time.perf_counter()-started,
            video_bytes=(q/"audio/final.mp4").stat().st_size,
            checkpoint_bytes=sum(p.stat().st_size for p in (q/"render/final/frames").glob("*.jpg")),
            resources=ev.get("resources"),delivery_sha256=digest(q/"audio/final.mp4"))
    a=reports["vertical"]
    check("adaptations preserve narration, source and shot timing",
          all(a[k]==b[k] for b in reports.values() for k in ("timeline_sha256","audio_sha256","topic_sha256","shots")))
    check("platform adaptation preserves baseline production",project_snapshot()==parent_before)
    write(work,"platform-adaptation.json",dict(adaptations=reports,synthetic_fixture=True,
          visual_review_required=True,square_supported=True,full_resolution=opts.platform_fullhd,fps=fps))

# P039.4 actual media benchmark. Both revisions use the production revision
# workflow, not copied parent ledgers. Keep every output for inspection.
if opts.editing_benchmark:
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(S))
    import revision as revisions
    import revision_compare as comparison
    import revision_seed as seeding
    import shot_isolation as isolation
    import time
    inv=comparison.inv
    parent_before=project_snapshot()
    parent_ev=evidence(P/"render/final/video-evidence.json")
    parent_inventory=inv.inventory(P)
    dest=work/"editing-revisions";dest.mkdir()
    benchmark={}
    for label,kinds,shots in (("unchanged",["sound"],[]),("local",["artwork"],["close"])):
        started=time.perf_counter()
        request=dict(schema="video-creator.edit-request",version=1,
            parent_inventory_sha256=comparison.pin(parent_inventory),qa="qa/qa-report.json",
            render_evidence="render/final/video-evidence.json",kinds=kinds,shots=shots,shared_or_timing_change=False)
        impact=comparison.analyze(P,request)
        created=revisions.create_revision(P,request,impact,comparison.pin(impact),dest)
        q=Path(created["project"])
        topic=q/"source/topic.js";topic.parent.mkdir()
        source=TOPIC.read_text(encoding="utf-8")
        if label=="local":
            assert source.count("#59758D")==1
            source=source.replace("#59758D","#A04B65")
        topic.write_text(source,encoding="utf-8",newline="")
        # Preserve exact original bytes for unchanged topic (including line endings).
        if label=="unchanged":shutil.copyfile(TOPIC,topic)
        if not (q/"plan/creative-plan.json").exists():
            (q/"plan").mkdir(exist_ok=True)
            shutil.copyfile(P/"plan/creative-plan.json",q/"plan/creative-plan.json")
        done=py(S/"plan.py","resolve",q);assert done.returncode==0,done.stderr
        done=py(S/"captions.py","build",q);assert done.returncode==0,done.stderr
        node("preflight.mjs","--out",q/"qa/preflight","--scale","0.5",project=q,topic=topic)
        pre="qa/preflight/preflight.json"
        out=q/"render/final";out.mkdir(parents=True)
        # Capture report before creating any checkpoint files.
        report=comparison.compare(P,q,pre)
        write(work,label+"-comparison.json",report)
        seed_start=time.perf_counter()
        seed=seeding.seed(P,q,pre,comparison.pin(report),"render/final")
        seed_seconds=time.perf_counter()-seed_start
        write(work,label+"-seed.json",seed)
        render_start=time.perf_counter()
        node("render.mjs","--out",out,"--scale","0.5","--name","video.mp4","--preflight",pre,project=q,topic=topic)
        render_seconds=time.perf_counter()-render_start
        ev=evidence(out/"video-evidence.json")
        if label=="local":
            audit=isolation.audit(P,q,pre,"render/final/video-evidence.json")
            write(work,"local-isolation.json",audit)
            check("actual local edit falls back without cross-configuration reuse",
                  seed["status"]=="full-render-required" and ev["checkpoint"]["reused"]==0)
            # A failed isolation observation is evidence, not a broken audit.
            check("actual isolation audit reports measured outcome without authorizing reuse",
                  audit["status"] in ("isolation-observed","isolation-not-established","full-render-required")
                  and audit["frame_reuse_authorized"] is False, outcome=audit["status"])
        else:
            check("actual identical configuration checkpoint reuse",
                  seed["status"]=="seeded" and ev["checkpoint"]["reused"]==parent_ev["frames"]
                  and ev["checkpoint"]["rendered"]==0, seed=seed,checkpoint=ev["checkpoint"])
        done=py(S/"project.py","start",q,"visual-production");assert done.returncode==0,done.stderr
        outputs=[q/f for f in VP if not f.startswith("render/final/source-snapshots/")]
        outputs.extend([out/ev["sourceSnapshot"]["path"],topic])
        done=py(S/"project.py","complete",q,"visual-production",
                *sum((["--output",f] for f in outputs),[]),"--evidence",q/pre)
        assert done.returncode==0,done.stderr
        (q/"audio").mkdir(exist_ok=True)
        shutil.copyfile(P/"audio/mix-spec.json",q/"audio/mix-spec.json")
        done=py(S/"audio/mix_audio.py",q/"audio/mix-spec.json");assert done.returncode==0,done.stderr
        done=py(S/"project.py","start",q,"sound");assert done.returncode==0,done.stderr
        done=py(S/"project.py","complete",q,"sound","--output",q/"audio/mix.wav",
                "--output",q/"audio/final.mp4","--evidence",q/"audio/mix.evidence.json")
        assert done.returncode==0,done.stderr
        done=py(S/"qa.py","report",q,*ARGS,"--complete")
        qa_doc=evidence(q/"qa/qa-report.json")
        check(label+" revision passes live delivery QA without inherited approvals",
              done.returncode==0 and qa_doc["passed"] and qa_doc["human_review"]["status"]=="pending"
              and not qa_doc["publication"]["ready"],blocking=qa_doc["technical"]["blocking"])
        benchmark[label]=dict(project=str(q),seed=seed,checkpoint=ev["checkpoint"],
            seed_seconds=seed_seconds,render_seconds=render_seconds,total_seconds=time.perf_counter()-started,
            project_bytes=inv.inventory(q)["total_bytes"],technical_pass=qa_doc["passed"])
    if opts.determinism:
        import importlib.util
        spec=importlib.util.spec_from_file_location("pixel_diagnostics",S/"tests/pixel_diagnostics.py")
        pixels=importlib.util.module_from_spec(spec);spec.loader.exec_module(pixels)
        control_dirs=[]
        for i in range(2):
            out=work/f"fresh-control-{i}"
            node("render.mjs","--out",out,"--scale","0.5","--name","video.mp4",
                 "--preflight","qa/preflight/preflight.json")
            ev=evidence(out/"video-evidence.json")
            check("independent control "+str(i)+" captures every frame under original configuration",
                  ev["checkpoint"]["rendered"]==125 and ev["checkpoint"]["reused"]==0
                  and ev["checkpoint"]["configHash"]==parent_ev["checkpoint"]["configHash"]
                  and ev["failures"]==[])
            control_dirs.append(out/"frames")
        base=P/"render/final/frames"
        local=Path(benchmark["local"]["project"])/"render/final/frames"
        reports={}
        for label,a,b in (("parent-control-0",base,control_dirs[0]),("parent-control-1",base,control_dirs[1]),
                          ("control-control",*control_dirs),("parent-local",base,local),
                          ("control-local",control_dirs[0],local)):
            reports[label]=pixels.compare(a,b,125,540,960,76)
        write(work,"determinism-results.json",reports)
        check("decoded pixel diagnostics cover five independent comparisons",
              len(reports)==5 and all(r["frame_reuse_authorized"] is False for r in reports.values()))
    if opts.capture_probe:
        node("tests/capture_probe.mjs","--out",work/"capture-probe","--scale","0.5")
        probe=evidence(work/"capture-probe/capture-probe.json")
        check("capture probe reports eight independent browser sessions",
              len(probe["reports"])==8 and all(r["total"]==125 for r in probe["reports"])
              and probe["frameReuseAuthorized"] is False)
    if opts.optimized_capture_probe:
        node("tests/capture_probe.mjs","--out",work/"optimized-capture-probe","--scale","0.5","--optimized-probe")
        probe=evidence(work/"optimized-capture-probe/capture-probe.json")
        check("optimized capture probe covers nine sessions and all within-mode pairs",
              probe["optimized"] is True and len(probe["reports"])==9
              and all(r["total"]==125 for r in probe["reports"])
              and len(probe["comparisons"])==3 and all(len(c["all_pairs"])==3 for c in probe["comparisons"])
              and probe["frameReuseAuthorized"] is False)
    if opts.production_determinism:
        controls=[]
        base=P/"render/final/frames"
        local=Path(benchmark["local"]["project"])/"render/final/frames"
        for i in range(2):
            out=work/f"production-control-{i}"
            node("render.mjs","--out",out,"--scale","0.5","--name","video.mp4",
                 "--preflight","qa/preflight/preflight.json")
            ev=evidence(out/"video-evidence.json")
            check("production triple-seek control "+str(i)+" is fresh and configuration bound",
                  ev["settings"].get("captureSeeks")==3 and ev["checkpoint"]["rendered"]==125
                  and ev["checkpoint"]["reused"]==0 and ev["checkpoint"]["configHash"]==parent_ev["checkpoint"]["configHash"]
                  and ev["failures"]==[])
            controls.append((out/"frames",ev["renderWallSeconds"]))
        def differences(a,b):
            return [i for i in range(125) if digest(a/f"{i:06d}.jpg")!=digest(b/f"{i:06d}.jpg")]
        pairs={}
        for label,a,b in (("parent-control-0",base,controls[0][0]),("parent-control-1",base,controls[1][0]),
                          ("control-control",controls[0][0],controls[1][0]),("parent-local",base,local),
                          ("control-local",controls[0][0],local)):
            d=differences(a,b)
            pairs[label]=dict(changed_before=[i for i in d if i<76],changed_after=[i for i in d if i>=76])
        # Explicitly check a default-mode render refuses triple-seek preflight.
        refused= subprocess.run(["node",str(S/"render.mjs"),"--project",str(P),"--topic",str(TOPIC),
            "--timeline","narration/narration.timeline.json","--plan","plan/resolved-plan.json",
            "--captions","captions/captions.json","--fps","24","--scale","0.5",
            "--out",str(work/"wrong-capture-mode"),"--preflight","qa/preflight/preflight.json"],
            capture_output=True,text=True,encoding="utf-8")
        check("default capture refuses triple-seek preflight binding",
              refused.returncode!=0 and "preflight-stale" in refused.stderr,err=refused.stderr[-300:])
        write(work,"production-determinism.json",dict(pairs=pairs,control_render_seconds=[c[1] for c in controls],
            parent_render_seconds=parent_ev["renderWallSeconds"],local_render_seconds=benchmark["local"]["render_seconds"],
            exact_control_repeatability=all(not p["changed_before"] and not p["changed_after"] for k,p in pairs.items() if "local" not in k),
            frame_reuse_authorized=False))
    if opts.reference_migration:
        import reference_migration as migration
        q=Path(benchmark["local"]["project"])
        pre="qa/preflight/preflight.json";ref="render/final/video-evidence.json"
        proof=isolation.audit(P,q,pre,ref)
        if proof["status"]!="isolation-observed":
            write(work,"reference-migration.json",dict(status="refused",proof=proof))
            check("reference migration requires observed isolation",False,outcome=proof["status"])
        else:
            out=q/"render/migrated";out.mkdir()
            proof=isolation.audit(P,q,pre,ref)
            auth=comparison.pin(proof)
            ref_before=project_snapshot(q)
            try:
                migration.migrate(P,q,pre,ref,"invalid","render/migrated")
                refused=False
            except ValueError:refused=True
            check("reference migration rejects wrong authorization",refused and not (out/"frames").exists())
            t=time.perf_counter()
            seeded=migration.migrate(P,q,pre,ref,auth,"render/migrated")
            seed_seconds=time.perf_counter()-t
            node("render.mjs","--out",out,"--scale","0.5","--name","video.mp4","--preflight",pre,
                 project=q,topic=q/"source/topic.js")
            ev=evidence(out/"video-evidence.json")
            diffs=differences(q/"render/final/frames",out/"frames")
            check("reference migration reuses 76 frames and regenerates 49",
                  seeded["copied_frames"]==76 and ev["checkpoint"]["reused"]==76 and ev["checkpoint"]["rendered"]==49)
            check("migrated render equals independent reference JPEG sequence",
                  not diffs and ev["failures"]==[],differences=diffs)
            after=project_snapshot(q)
            check("migration preserves every existing reference artifact",
                  all(after.get(k)==v for k,v in ref_before.items()))
            write(work,"reference-migration.json",dict(status="tested",seed=seeded,checkpoint=ev["checkpoint"],
                seed_seconds=seed_seconds,render_seconds=ev["renderWallSeconds"],reference_render_seconds=benchmark["local"]["render_seconds"],
                differences=diffs,reference_required=True,net_render_savings_established=False))
    check("editing benchmark preserves parent production",project_snapshot()==parent_before)
    write(work,"editing-benchmark.json",dict(parent=str(P),parent_render_seconds=parent_ev["renderWallSeconds"],
          parent_bytes=parent_inventory["total_bytes"],revisions=benchmark,parent_unchanged=project_snapshot()==parent_before,
          synthetic_fixture=True,localized_reuse_implemented=False))

# Failed: a video that is a project artifact but not the mixed delivery file.
code, rep, out = qa("--out-dir", "qa/failed", "--video", "render/final/video.mp4")
fv = rep.get("technical", {}).get("checks", {}).get("final-video", {})
check("a wrong final video fails its checks", code == 1 and fv.get("status") == "failed" and any("mix evidence" in p for p in fv.get("detail", [])), detail=fv.get("detail"))
code, rep, out = qa("--out-dir", "qa/foreign", "--preflight", "qa/missing/qa-report.json")
check("evidence that is not a recorded artifact of the stage is rejected", code == 1 and rep["technical"]["checks"]["artifact:preflight"]["status"] == "failed")

# Unsupported: without FFmpeg the media checks cannot run; they are reported unsupported, never passed.
env = dict(os.environ, PATH=os.environ.get("SystemRoot", r"C:\Windows") + r"\System32")
code, rep, out = qa("--out-dir", "qa/unsupported", env=env)
st = {k: v["status"] for k, v in rep.get("technical", {}).get("checks", {}).items()}
check("unavailable media tools make checks unsupported and block technical completion", code == 1 and st.get("final-video") == "unsupported"
      and st.get("narration-sync") == "unsupported" and rep["technical"]["status"] == "failed", statuses=st, out=out[-200:])

# Approvals are explicit and staged.
py(S / "project.py", "approve", P, "human-review", "--by", "test reviewer")
code, rep, out = qa("--out-dir", "qa/after-review")
check("an approved human review still does not make the video publication-ready", rep["human_review"]["status"] == "approved" and rep["publication"]["ready"] is False)
py(S / "project.py", "approve", P, "publication", "--by", "test owner")
code, rep, out = qa("--out-dir", "qa/after-publication")
check("publication readiness needs technical pass plus both explicit approvals", rep["publication"]["ready"] is True)

# Stale: a delivered subtitle file changes -> ledger invalidates visual production, QA blocks, approvals revoked.
(P / "captions/captions.srt").write_text((P / "captions/captions.srt").read_text(encoding="utf-8") + "\n", encoding="utf-8")
stale_before = project_snapshot()
stale_replay = replay()
check("stale artifact refuses replay without revoking persisted approvals",
      stale_replay.returncode == 1 and stale_before == project_snapshot())
code, rep, out = qa("--out-dir", "qa/stale")
st = {k: v["status"] for k, v in rep.get("technical", {}).get("checks", {}).items()}
check("changed artifacts make stages and captions stale and revoke approvals", code == 1 and st.get("stage:visual-production") == "stale"
      and st.get("captions") == "stale" and rep["human_review"]["status"] != "approved" and rep["publication"]["ready"] is False, statuses=st)

# P042.6B: real preview -> guarded full-scale -> ledger -> QA, at small native
# delivery size. Synthetic fixture assertions exercise routing, NOT human playback.
# Keep the existing legacy/recovery regressions above unchanged.
if not any((opts.reconstruct, opts.retention_lifecycle, opts.editing_benchmark,
            opts.platform_adaptation, opts.delivery_package)):
    made = py(S / "project.py", "init", "--root", work / "projects", "--topic", "synthetic preview gate", "--config", cfg, "--production")
    assert made.returncode == 0, made.stderr
    G = Path(json.loads(made.stdout)["created"]["project"])
    complete(G, "research", [write(G, "research/claims.json", {"claims": [{"id":"c1", "claim":"fixture", "status":"verified", "sources":["S1"]}]}),
                             write(G, "research/sources.json", {"sources":[{"id":"S1","title":"synthetic fixture"}]})])
    complete(G, "script", [write(G, "script/script.json", {"generic":True})])
    gwav, gtl = narration(G, [SEG1, SEG2])
    complete(G, "narration", [gwav, gtl])
    resolve_plan(G, gtl)
    assert py(S / "captions.py", "build", G).returncode == 0
    assert py(S / "project.py", "start", G, "visual-production").returncode == 0
    dims = ("--width", "540", "--height", "960", "--fps", "24")
    pre = "qa/preflight/preflight.json"
    node("preflight.mjs", "--out", G / "qa/preflight", *dims[:4], project=G)
    def gated(out, *extra):
        return subprocess.run(["node", str(S / "render.mjs"), "--project", str(G), "--topic", str(TOPIC),
            "--timeline", "narration/narration.timeline.json", "--plan", "plan/resolved-plan.json",
            "--captions", "captions/captions.json", "--out", str(G / out), "--preflight", pre,
            *dims, *map(str, extra)], capture_output=True, text=True, encoding="utf-8")
    denied = gated("render/missing-review")
    check("production capture without preview review is refused before output creation",
          denied.returncode != 0 and "preview-review-invalid" in denied.stderr
          and not (G / "render/missing-review").exists(), error=denied.stderr[-250:])
    preview = gated("render/preview", "--scale", ".5")
    assert preview.returncode == 0, preview.stdout + preview.stderr
    pe_path = "render/preview/video-evidence.json"
    pv_path = "render/preview/video.mp4"
    pe = evidence(G / pe_path)
    check("whole synthetic preview has matching media hash, full shot coverage and lower scale",
          pe["media"]["sha256"] == digest(G / pv_path) and pe["output"] == [270,480]
          and pe["failures"] == [] and pe["frames"] == 125 and "window" not in pe
          and set(pe["shotsSeen"]) == {"open","close"})
    review_path = "visual/preview-review.json"
    # Test-only declaration to exercise acceptance of a well-formed record.
    # It is explicitly NOT an assertion that a human or agent watched this fixture.
    review = dict(schema="video-creator.preview-review",version=1,status="passed",
        method="continuous-playback", reviewer="synthetic contract fixture (no actual viewer)",
        summary="Automated positive-path test only; artistic review not performed.",
        audioReview="unreviewed",placeholders=[],
        evidence=dict(path=pe_path,sha256=digest(G / pe_path)),
        video=dict(path=pv_path,sha256=digest(G / pv_path)),
        shots=[dict(id=s["id"],status="passed",visibleAction="fixture shape reveal",
                    meaning="synthetic contract exercise",observation="test declaration, not a viewing result") for s in pe["shots"]],
        joins=[dict(from_=a["id"],to=b["id"],status="passed",observation="synthetic cut declaration") for a,b in zip(pe["shots"],pe["shots"][1:])])
    for row in review["joins"]:
        row["from"] = row.pop("from_")
    write(G, review_path, review)
    denied = gated("render/missing-motion-audit", "--preview-review", review_path)
    check("production capture refuses missing motion audit",
          denied.returncode != 0 and "pinned motion audit" in denied.stderr)
    audit_path = "visual/preview-motion-audit.json"
    scanned = py(S / "preview-motion-audit.py", G / pv_path, "--out", G / audit_path)
    assert scanned.returncode == 0, scanned.stdout + scanned.stderr
    audit = evidence(G / audit_path)
    review["motionAudit"] = dict(path=audit_path, sha256=digest(G / audit_path),
        reviews=[dict(start=v["start"], end=v["end"], disposition="justified-hold",
                      observation="Synthetic contract test; no actual artistic review.") for v in audit["reviewIntervals"]])
    # Synthetic declarations only: this exercises the review schema, not actual viewing.
    import math
    windows = []
    def add_windows(start, end, phrase, text):
        if end - start <= 1e-9:
            return
        n = math.ceil((end - start) / 4)
        for i in range(n):
            a = start + (end - start) * i / n
            b = end if i == n - 1 else start + (end - start) * (i + 1) / n
            windows.append(dict(start=a, end=b, phrase=phrase, text=text, status="passed",
                mode="continuity", subject="Synthetic fixture subject",
                source="Synthetic fixture native source", alignment="Synthetic coverage declaration for " + (text or "pause"),
                holdReason="Synthetic test only, no actual review",
                samples=[dict(seconds=a+(b-a)*q, observation="Synthetic sample declaration")
                         for q in (.1, .9)]))
    cursor = 0
    for i, phrase in enumerate(pe["phrases"], 1):
        add_windows(cursor, phrase["start"], None, "")
        add_windows(phrase["start"], phrase["end"], i, phrase["text"])
        cursor = phrase["end"]
    add_windows(cursor, pe["duration"], None, "")
    write(G, review_path, review)
    denied = gated("render/missing-speech-review", "--preview-review", review_path)
    check("production capture refuses missing speech review",
          denied.returncode != 0 and "speech review requires every" in denied.stderr)
    review["speechReview"] = dict(version=1, status="passed", windows=windows)
    write(G, review_path, review)
    # Change bytes in a disposable copy, never the original reviewed preview.
    bad_video = "render/preview/tampered.mp4"
    shutil.copyfile(G / pv_path, G / bad_video)
    with (G / bad_video).open("ab") as stream:
        stream.write(b"tamper")
    bad = dict(review,video=dict(review["video"],path=bad_video))
    bad_path = "visual/tampered-review.json"
    write(G,bad_path,bad)
    denied = gated("render/tampered", "--preview-review", bad_path)
    check("production capture refuses changed preview media",
          denied.returncode != 0 and "preview video hash or size mismatch" in denied.stderr
          and not (G / "render/tampered/video.mp4").exists(), error=denied.stderr[-250:])
    done = gated("render/final", "--preview-review", review_path)
    assert done.returncode == 0, done.stdout + done.stderr
    fe_path = "render/final/video-evidence.json"
    fv_path = "render/final/video.mp4"
    fe = evidence(G / fe_path)
    pin = fe["previewReview"]
    check("actual full-scale small-canvas render records declared review and exact preview pins",
          fe["output"] == [540,960] and fe["media"]["sha256"] == digest(G / fv_path)
          and pin["status"] == "declared-passed" and pin["reviewSha256"] == digest(G / review_path)
          and pin["evidenceSha256"] == digest(G / pe_path) and pin["videoSha256"] == digest(G / pv_path)
          and pin["shots"] == 2 and pin["joins"] == 1)
    outputs = [fe_path, fv_path, review_path, pe_path, pv_path, audit_path, pre,
               "captions/captions.json","captions/captions.srt","captions/captions.vtt",
               "render/final/" + fe["sourceSnapshot"]["path"]]
    def visual_complete(items):
        return py(S / "project.py","complete",G,"visual-production",
                  *sum((["--output",G / f] for f in items),[]),"--evidence",G / pre)
    refused = visual_complete([p for p in outputs if p != pv_path])
    check("visual completion refuses missing preview output ownership",
          refused.returncode != 0 and "preview-reviewed" in refused.stderr)
    refused_audit = visual_complete([p for p in outputs if p != audit_path])
    check("visual completion refuses missing motion audit ownership",
          refused_audit.returncode != 0 and "preview-reviewed" in refused_audit.stderr)
    completed = visual_complete(outputs)
    assert completed.returncode == 0, completed.stderr
    write(G,"audio/mix-spec.json",{"narration":"../narration/narration.wav",
          "loudness":{"integrated_lufs":-16,"true_peak_db":-1.5},"output":"mix.wav",
          "video":{"input":"../render/final/video.mp4","output":"final.mp4"}})
    mixed = py(S / "audio/mix_audio.py", G / "audio/mix-spec.json")
    assert mixed.returncode == 0, mixed.stdout + mixed.stderr
    assert py(S / "project.py","start",G,"sound").returncode == 0
    done = py(S / "project.py","complete",G,"sound","--output",G / "audio/mix.wav",
              "--output",G / "audio/final.mp4","--evidence",G / "audio/mix.evidence.json")
    assert done.returncode == 0, done.stderr
    args = ["--video","audio/final.mp4","--render-evidence",fe_path,"--preflight",pre,"--mix-evidence","audio/mix.evidence.json"]
    qa_done = py(S / "qa.py","report",G,*args,"--complete")
    qr = evidence(G / "qa/qa-report.json")
    check("gated fixture passes delivery QA without human or publication approval",
          qa_done.returncode == 0 and qr["technical"]["checks"]["production-preview-review"]["status"] == "passed"
          and qr["human_review"]["status"] == "pending" and qr["publication"]["ready"] is False,
          blocking=qr["technical"]["blocking"])
    # Modify a disposable retained review after completion: normal ledger invalidation must cascade.
    with (G / review_path).open("a",encoding="utf-8") as stream:
        stream.write("\n")
    changed = py(S / "project.py","verify",G)
    states = json.loads(changed.stdout)["stages"] if changed.returncode == 0 else {}
    check("changed retained review invalidates visual and downstream delivery",
          states.get("visual-production") == "invalidated" and states.get("sound") == "invalidated"
          and states.get("review-delivery") == "invalidated")

after = snapshot()
check("installed package unchanged", before == after, changed=sorted(k for k in set(before) | set(after) if before.get(k) != after.get(k))[:5])
(work / "qa-results.json").write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{sum(x['ok'] for x in results)}/{len(results)} passed - results: {work / 'qa-results.json'}")
sys.exit(0 if all(x["ok"] for x in results) else 1)
