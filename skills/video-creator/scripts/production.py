"""Common production navigation, delivery admission and exact missing-artifact recovery.
Uses existing project/QA contracts. Does not generate creative content or approve publication.
"""
import argparse
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from project import (Project, STAGES, LedgerError, load, reconcile, next_stage,
                     sha, skill_provenance, PACKAGE, main as ledger_main)
from path_budget import assess
from operation_log import operation


def local(root, name):
    if not isinstance(name, str) or not name or Path(name).is_absolute():
        raise LedgerError("expected a project-relative artifact path")
    path = (root / name).resolve()
    if not path.is_relative_to(root) or path.relative_to(root).as_posix() != name:
        raise LedgerError("noncanonical artifact path: " + name)
    return path


def pins(data):
    result = {}
    for stage in data["stages"].values():
        if stage["state"] != "completed":
            continue
        rows = [(o["path"], o["sha256"]) for o in stage["outputs"]]
        v = stage.get("validation") or {}
        rows.append((v["evidence"], v["evidence_sha256"]))
        for name, digest in rows:
            if name in result and result[name] != digest:
                raise LedgerError("conflicting artifact pins: " + name)
            result[name] = digest
    return result


def verified(root, name, expected):
    f = local(root, name)
    if not f.is_file() or sha(f) != expected:
        raise LedgerError("missing or changed artifact: " + name)
    return f


def read_current(root):
    data = load(root / "project.json")
    for name in pins(data):
        local(root, name)
    reconcile(data, root)
    return data


def package_identity(root, data, actual=None):
    pin = data["skill_provenance"]
    saved = json.loads(verified(root, pin["path"], pin["sha256"]).read_text(encoding="utf-8"))
    actual = actual if actual is not None else skill_provenance(PACKAGE)
    if saved["files_sha256"] != actual["files_sha256"] or saved["files"] != actual["files"]:
        raise LedgerError("installed skill differs from project-pinned package; use pinned release or explicit revision")
    verified(root, data["topic"]["path"], data["topic"]["sha256"])


def navigation(root):
    data = read_current(root)
    package_identity(root, data)
    nxt = next_stage(data, root)
    stage = nxt["stage"]
    state = ("delivery-check-required" if stage is None else
             "blocked" if not nxt["resumable"] else
             "inspect-worker-before-resume" if nxt["state"] == "running" else
             "ready-to-enter")
    return dict(schema="video-creator.production-navigation", version=1,
                project=data["id"], state=state, next=nxt,
                stage_attempts={k: v["attempts"] for k,v in data["stages"].items()},
                path_budget=assess(root),
                limitation="navigation does not establish worker liveness or creative acceptance")


STAGE_GUIDES = {
    "research": ("research.md", "narrative.md"),
    "script": ("narrative.md", "research.md"),
    "narration": ("narration.md", "captions.md"),
    "creative-plan": ("creative-direction.md", "scene-first.md"),
    "visual-production": ("visual-production.md", "rendering.md"),
    "sound": ("sound-design.md",),
    "review-delivery": ("quality-review.md", "audience-publishing.md"),
}


def handoff(root):
    """Compact reconciled stage context; paths are an index, not a substitute for inspection."""
    data = read_current(root)
    package_identity(root, data)
    return stage_handoff(root, data)


def executable_stage_routes(root, name):
    """Exact argv for installed stage owners; placeholders are only authored paths/values."""
    scripts = Path(__file__).resolve().parent
    def py(file, *args):
        return [sys.executable, "-I", str(scripts / file), *map(str, args)]
    contract = py("authoring.py", "contract", root, name) if name else None
    rows = {
        "research": [py("authoring.py", "prepare", root, name), py("authoring.py", "check", root, name), py("authoring.py", "complete-research", root)],
        "script": [py("authoring.py", "check", root, name), py("authoring.py", "complete-script", root)],
        "narration": [py("narration/stage.py", "validate", root), py("narration/stage.py", "run", root)],
        "creative-plan": [py("authoring.py", "prepare", root, name), py("authoring.py", "check", root, name), py("authoring.py", "review-plan", root), py("plan.py", "resolve", root, "--review-note", "plan/creative-decisions.md")],
        "visual-production": [py("authoring.py", "prototype", root, "--source", "<isolated topic source>", "--beats", "<isolated beats>", "--shot", "<shot ID>"), py("authoring.py", "assemble", root, "--manifest", "<authored manifest>", "--topic", "<assembled topic>", "--beats", "<authored beats>", "--style", "<native style>")],
    }
    return {"contract_argv": contract, "ordered_argv": rows.get(name, []),
            "boundary": "Author required inputs first; review/inspection remains real. Do not execute placeholders or repeat unchanged successful steps. Creative plan resolve with review-note follows actual independent challenge."}


def stage_handoff(root, data):
    nxt = next_stage(data, root)
    name = nxt["stage"]
    upstream = []
    for stage in nxt.get("reuse", []):
        row = data["stages"][stage]
        validation = row.get("validation") or {}
        upstream.append(dict(stage=stage, outputs=[o["path"] for o in row["outputs"]],
                             evidence=validation.get("evidence")))
    from audience import FOCUS
    return dict(schema="video-creator.stage-handoff", version=1, project=data["id"], next=nxt,
                audience_focus=FOCUS.get(name),
                effective=data["config"]["effective"], topic=data["topic"]["path"],
                guides=["references/"+x for x in STAGE_GUIDES.get(name, ())],
                upstream=upstream, current_attempt=data["stages"][name]["attempts"] if name else None,
                authoring_contract=("python scripts/authoring.py contract PROJECT " + name) if name else None,
                executable_routes=executable_stage_routes(root, name),
                limitation="Index of verified upstream artifacts and current stage only; inspect relevant original evidence and running workers; no creative approval or automatic repair.")


def review_route(visual="unknown", audio="unknown", independent="unknown"):
    """Host-declared availability, never inferred from installed media tools."""
    if visual not in ("unknown","continuous-video","sampled-frames","unavailable") or audio not in (
            "unknown","audio-playback","unavailable") or independent not in ("unknown","available","unavailable"):
        raise LedgerError("invalid review capability declaration")
    if visual in ("sampled-frames","unavailable") or audio=="unavailable" or independent=="unavailable":
        route="candidate-review-limitation"
    elif "unknown" in (visual,audio,independent):
        route="verify-review-capability"
    else:
        route="full-review-route-declared"
    return dict(visual=visual,audio=audio,independent=independent,route=route,
                evidence="host declaration only",acceptance_granted=False,
                limitation="Availability is not actual inspection. Use current pinned review rules; no waiver or fabricated playback/listening.")


def runtime_inventory(target, overrides):
    # Inventory only: final checked config must still bind the selected route.
    from doctor import detect, compatibility
    if any("=" not in r for r in overrides):
        raise LedgerError("--runtime must be provider=path")
    args=argparse.Namespace(project=str(target),chrome=None,verify_hashes=False,
                            runtime=overrides,locale=None,style=None,provider=None,voice=None)
    report=detect(args)
    check=compatibility(args,report)
    routes={}
    for loc, row in report["locales"].items():
        routes[loc]=[dict(provider=r["provider"],voices=[dict(id=v["id"],
                    category=v.get("gender",v.get("category"))) for v in r["voices"] if v["in_bundle"] is True])
                    for r in row["routes"] if r["status"]=="available" and r["word_timing"]
                    and any(v["in_bundle"] is True for v in r["voices"])]
    styles=[k for k,v in report["styles"].items() if v["status"]=="available" and
            k not in check["subject_neutral_excluded_styles"]]
    return dict(scope="route inventory only; not checked production configuration",
                tools={k:v["status"] for k,v in report["tools"].items() if v.get("required")},
                styles=styles,locales=routes,
                problems=check["problems"],provider_status={k:v["status"] for k,v in report["narration_providers"].items()},
                runtime_overrides=list(overrides),host_invocation=report["host_invocation"])


def invocation(a):
    """One startup routing snapshot. Never reserve, initialize or change preferences."""
    import preferences
    import discovery
    import publish
    import audience
    from resource_probe import snapshot
    actual=skill_provenance(PACKAGE)
    review=review_route(a.review_visual,a.review_audio,a.independent_review)
    queue=discovery.startup_summary(Path(a.db) if a.db else discovery.default_db(),topic=a.topic)
    chosen=queue["active"][0] if queue["active"] and not (a.project or a.topic) else None
    target=a.project or (chosen or {}).get("project")
    result=dict(schema="video-creator.invocation",version=1,
                skill={k:actual[k] for k in ("skill_version","files_sha256","origin_commit","origin_status")},
                review=review,queue=queue,project=None,preferences=None,profile=None,
                resources=None,path_budget=None,runtime_inventory=None,
                limitation="Read-only routing snapshot, not a reservation, worker liveness check, production admission or artistic review.")
    if target:
        root=Path(target).expanduser().resolve()
        if root.is_relative_to(PACKAGE):
            raise LedgerError("project must live outside the Skill package")
        data=load(root/"project.json")
        if chosen and (data["id"]!=chosen["project_id"] or str(root)!=str(Path(chosen["project"]).resolve())):
            raise LedgerError("active queue project identity changed")
        pin=data["skill_provenance"]
        saved=json.loads(verified(root,pin["path"],pin["sha256"]).read_text(encoding="utf-8"))
        verified(root,data["topic"]["path"],data["topic"]["sha256"])
        if chosen and discovery.norm((root/data["topic"]["path"]).read_text(encoding="utf-8"))!=discovery.norm(chosen["question"]):
            raise LedgerError("active queue topic identity changed")
        result["project"]=dict(path=str(root),id=data["id"],pinned_skill_version=saved["skill_version"],
                               pinned_commit=saved.get("origin_commit"))
        if saved["files_sha256"]!=actual["files_sha256"] or saved["files"]!=actual["files"]:
            result["action"]="pinned-package-required"
            result["reason"]="installed skill differs from project-pinned package; use pinned release or explicit revision"
            return result
        for name in pins(data):
            local(root,name)
        reconcile(data,root)
        hand=stage_handoff(root,data)
        result["handoff"]=hand
        result["action"]="delivery-check-required" if hand["next"]["stage"] is None else (
            "resume-project" if hand["next"]["resumable"] else "resolve-project-blocker")
        result["path_budget"]=assess(root)
        result["resources"]=snapshot(root)
        # Resume retains pinned settings; never reload saved preferences for it.
        return result
    try:
        store=preferences.store_path(a.store)
        doc=preferences.load(store)
        effective,source=preferences.resolve((doc or {}).get("preferences",{}),preferences.parse_pairs(a.set))
    except preferences.PrefError as exc:
        raise LedgerError(str(exc)) from exc
    result["preferences"]=dict(store=str(store),effective=preferences.nest(effective),source=preferences.nest(source),
                               checked=False)
    profile_path=Path(a.profile).expanduser().resolve() if a.profile else publish.profile_path().resolve()
    profile=publish.read_profile(profile_path) if profile_path.exists() else None
    result["profile"]=dict(path=str(profile_path),enabled=bool(profile and profile["enabled"]),
                           platforms=profile["platforms"] if profile and profile["enabled"] else [])
    root=Path(a.root or effective["output_dir"] or Path.cwd()).expanduser().resolve()
    if root.is_relative_to(PACKAGE):
        raise LedgerError("projects must live outside the Skill package")
    result["projects_root"]=str(root)
    result["path_budget"]=assess(root/"vc-00000000-00000000")
    result["resources"]=snapshot(root)
    result["action"]="resolve-path-budget" if not result["path_budget"]["passed"] else (
        "explicit-topic" if a.topic else "resume-reserved-topic" if chosen else "discover")
    result["topic"]=a.topic or (chosen or {}).get("question")
    result["audience_history"]=audience.summary(Path(a.db).resolve().with_name("audience.sqlite3") if a.db else None, limit=3)
    result["audience_focus"]=audience.FOCUS["research"]
    if a.topic:
        result["topic_constraint"]={"mode":"explicit","exact_topic":a.topic,"discovery_allowed":False,
            "init_argv":[sys.executable,"-I",str(Path(__file__).resolve().parent/"project.py"),"init","--root",str(root),"--topic",a.topic,"--config","<checked config path>","--production","--subject-neutral"]}
    if a.runtime_inventory and result["action"]!="resolve-path-budget":
        disk=result["resources"]["disk"]
        if disk is None:
            raise LedgerError("target volume unavailable; choose a measurable projects root")
        inv=runtime_inventory(disk["measured_path"],a.runtime)
        result["runtime_inventory"]=inv
        if inv["problems"] or not inv["styles"] or not any(inv["locales"].values()):
            result["action"]="resolve-runtime-blocker"
            result["reason"]="required tools, admitted style or installed timing-capable narration route unavailable; inspect runtime inventory"
    return result


# These compound operations delegate to the existing executable contracts.
# They intentionally stop at creative/review boundaries and never invent evidence.
def operation_project(root, stage=None):
    data=read_current(root)
    package_identity(root,data)
    if data.get("scene_contract")!="subject-neutral-v1" or data.get("production_policy")!="preview-review-v3":
        raise LedgerError("compound operations require current subject-neutral production")
    if stage is not None:
        nxt=next_stage(data,root)
        if nxt["stage"]!=stage or nxt["state"]!="running" or not nxt["resumable"]:
            raise LedgerError("enter or recover the current "+stage+" stage before compound operations")
    return data


def operation_input(root,name):
    path=local(root,name)
    if not path.is_file():
        raise LedgerError("missing required input: "+name)
    return path


def operation_output(root,name,parents):
    path=local(root,name)
    if not any(path.is_relative_to(root/p) and path!=root/p for p in parents):
        raise LedgerError("output must be a child of "+", ".join(parents))
    return path


def run_operation(root,label,command):
    # No shell interpolation, retries, paid service or arbitrary executable supplied by the caller.
    with operation(root, "controller:" + label, command):
        done=subprocess.run([str(x) for x in command],cwd=root,capture_output=True,text=True,
                            encoding="utf-8",errors="replace")
        if done.returncode:
            detail="\n".join(x for x in (done.stderr.strip(), done.stdout.strip()) if x)[-12000:]
            if "[skill-runtime]" in detail:
                raise LedgerError(f"{label} stopped (exit {done.returncode}): installed skill runtime defect; stop editing project artwork, preserve evidence and report the exact location.\n{detail}")
            raise LedgerError(f"{label} stopped (exit {done.returncode}). Fix the first concrete diagnostic, not the contract or style. Re-run only the failed operation after changing the relevant input. Details:\n{detail}")
        return done.stdout


def preview_arguments(root,data,a):
    cfg=data["config"]["effective"]
    if cfg["style"] not in ("auto",a.style):
        raise LedgerError("selected style conflicts with pinned preference")
    if a.style not in ("paper-explainer","tech-explainer","flat-science","data-storytelling",
                       "documentary","whiteboard","kinetic-typography","x-ray-explainer",
                       "cinematic-world","adaptive-hybrid"):
        raise LedgerError("unsupported subject-neutral style")
    from qa import HEIGHT
    w,h=HEIGHT[cfg["orientation"]](cfg["resolution"])
    if not 0<a.scale<1 or any(x*a.scale%2 for x in (w,h)):
        raise LedgerError("preview scale must give even whole pixels below native resolution")
    registered=pins(data)
    timelines=[o["path"] for o in data["stages"]["narration"]["outputs"] if o["path"].endswith(".timeline.json")]
    if len(timelines)!=1:
        raise LedgerError("expected exactly one registered narration timeline; use explicit native commands for other layouts")
    timeline=timelines[0]
    plan=a.plan
    for name in (timeline,plan):
        if name not in registered:
            raise LedgerError("unregistered preview input: "+name)
        verified(root,name,registered[name])
    if plan not in {o["path"] for o in data["stages"]["creative-plan"]["outputs"]}:
        raise LedgerError("plan must be a registered creative-plan output")
    topic=operation_input(root,a.topic)
    out=operation_output(root,a.out,("visual","renders"))
    if (out/"video.mp4").exists() or (out/"video-evidence.json").exists():
        raise LedgerError("encoded preview already exists; inspect or prepare review, or choose a fresh output after source repair")
    args=["--project",str(root),"--topic",a.topic,"--timeline",timeline,"--plan",plan,
          "--out",a.out,"--style",a.style,"--locale",cfg["locale"],"--width",str(w),"--height",str(h),
          "--fps",str(cfg["fps"]),"--scale",str(a.scale),"--quality",str(a.quality),"--crf",str(a.crf)]
    captioned=cfg["captions"]["enabled"] and cfg["captions"]["burn_in"]
    if a.clean or not captioned:
        args+=["--no-captions"]
    else:
        operation_input(root,a.captions)
        args+=["--captions",a.captions]
    if getattr(a,"local_reuse",False) and (a.style!="adaptive-hybrid" or a.paired_clean or a.batch_frames is not None):
        raise LedgerError("local reuse requires ordinary full-range Adaptive Hybrid preview, not paired or batch capture")
    if a.paired_clean and (a.clean or not captioned):
        raise LedgerError("paired clean requires captioned preview")
    if a.options:
        if a.style=="adaptive-hybrid":
            raise LedgerError("hybrid options belong in the authored manifest")
        opts=json.loads(operation_input(root,a.options).read_text(encoding="utf-8"))
        if not isinstance(opts,dict):
            raise LedgerError("native options must be an authored JSON object")
        args+=["--options",json.dumps(opts,ensure_ascii=True,separators=(",",":"))]
    if a.action_checks:
        operation_input(root,a.action_checks)
        args+=["--action-checks",a.action_checks]
    for flag in ("font","chrome","encode_threads","capture_seeks","min_free_memory_mib","min_free_disk_mib"):
        value=getattr(a,flag)
        if value is not None:
            args+=["--"+flag.replace("_","-"),str(value)]
    if a.style=="adaptive-hybrid":
        groups=json.loads(topic.read_text(encoding="utf-8"))["groups"]
        if not isinstance(groups,list) or not 1<=len(groups)<=64:
            raise LedgerError("invalid hybrid groups")
        lint=[]
        for g in groups:
            f=operation_input(root,g["topic"])
            if sha(f)!=g["sha256"]:
                raise LedgerError("hybrid topic changed: "+g["topic"])
            if g["style"] not in ("paper-explainer","tech-explainer","flat-science","data-storytelling",
                                 "documentary","whiteboard","kinetic-typography","x-ray-explainer","cinematic-world"):
                raise LedgerError("unsupported native group style")
            lint.append((g["style"],str(f)))
    else:
        lint=[(a.style,str(topic))]
    return args,list(dict.fromkeys(lint)),out


def capture_preview(root,a):
    data=operation_project(root,"visual-production")
    args,lint,out=preview_arguments(root,data,a)
    scripts=PACKAGE/"scripts"
    pf=operation_input(root,a.preflight) if a.preflight else out/"preflight.json"
    if not a.preflight and pf.exists():
        raise LedgerError("preflight already exists; supply --preflight for exact native verification or use a fresh output")
    for style,topic in lint:
        run_operation(root,"native lint "+style,["node",scripts/"native-api.mjs",style,"--entry","--check",topic])
    if not a.preflight:
        run_operation(root,"visual preflight",["node",scripts/"preflight.mjs",*args])
    report=json.loads(pf.read_text(encoding="utf-8"))
    if report.get("schema")!="video-creator.preflight" or report.get("passed") is not True or report.get("status")!="passed":
        raise LedgerError("current passed preflight required")
    render=["node",scripts/"render.mjs",*args,"--preflight",str(pf)]
    if a.paired_clean:
        render+=["--paired-clean"]
    if getattr(a,"local_reuse",False):
        render+=["--local-reuse"]
    if a.reuse_from:
        operation_output(root,a.reuse_from,("visual","renders"))
        render+=["--reuse-from",a.reuse_from]
    if a.batch_frames is not None:
        render+=["--batch-frames",str(a.batch_frames)]
    output=run_operation(root,"preview capture",render)
    if a.batch_frames is not None:
        return dict(status="batch-progress-only",out=a.out,progress=output.strip()[-3000:],
                    limitation="No encoded preview or stage completion; resume the same settings and remove --batch-frames for complete encoding.")
    video=out/"video.mp4"
    evidence=out/"video-evidence.json"
    ev=json.loads(evidence.read_text(encoding="utf-8"))
    if ev.get("failures")!=[] or ev.get("window") is not None or ev.get("batch") is not None or ev.get("media",{}).get("sha256")!=sha(video):
        raise LedgerError("preview did not produce matching successful full-range evidence")
    return dict(status="captured-not-reviewed",video=video.relative_to(root).as_posix(),
                evidence=evidence.relative_to(root).as_posix(),preflight=pf.relative_to(root).as_posix(),
                frames=ev["frames"],duration=ev["duration"],cleanCapture=ev.get("cleanCapture"),
                next="Inspect actual preview; prepare-review only when ready for independent review. No artistic acceptance or stage completion.")


def verify_storyboard(root,name,video,evidence):
    p=operation_input(root,name)
    b=json.loads(p.read_text(encoding="utf-8"))
    if (b.get("schema")!="video-creator.preview-storyboard" or b.get("version")!=1
        or b.get("status")!="captured-not-reviewed" or b.get("videoSha256")!=sha(video)
        or b.get("evidenceSha256")!=sha(evidence) or not b.get("pages")):
        raise LedgerError("storyboard is not for this exact preview and evidence")
    for row in [*b["pages"],*b.get("actionPages",[])]:
        if Path(row["file"]).name!=row["file"]:
            raise LedgerError("invalid storyboard page name")
        verified(root,(p.parent.relative_to(root)/row["file"]).as_posix(),row["sha256"])
    return p


def prepare_review(root,a):
    data=operation_project(root,"visual-production")
    if data.get("review_policy")!="independent-v1":
        raise LedgerError("prepare-review requires independent-v1")
    video=operation_input(root,a.video)
    evidence=operation_input(root,a.evidence)
    ev=json.loads(evidence.read_text(encoding="utf-8"))
    if (not 0<ev["settings"]["scale"]<1 or ev.get("window") is not None or ev.get("batch") is not None
        or ev.get("failures")!=[] or ev.get("media",{}).get("sha256")!=sha(video)):
        raise LedgerError("requires exact successful complete lower-scale preview")
    out=operation_output(root,a.out,("visual","renders"))
    if out.exists():
        raise LedgerError("fresh review packet directory required; preserve previous review evidence")
    if bool(a.clean_evidence)!=bool(a.clean_video):
        raise LedgerError("supply both clean evidence and clean video, or neither")
    for name in (a.clean_evidence,a.clean_video,a.references):
        if name:
            operation_input(root,name)
    if a.hero and not local(root,a.hero).is_dir():
        raise LedgerError("missing hero evidence directory")
    if a.storyboard:
        board=verify_storyboard(root,a.storyboard,video,evidence)
    else:
        board_dir=operation_output(root,a.storyboard_out,("visual","renders"))
        if board_dir==out or board_dir.is_relative_to(out) or out.is_relative_to(board_dir):
            raise LedgerError("storyboard and review packet need separate nonnested directories")
        if board_dir.exists():
            raise LedgerError("storyboard directory already exists; explicitly supply current --storyboard or choose a fresh directory")
        run_operation(root,"preview storyboard",[sys.executable,"-I",PACKAGE/"scripts/preview-storyboard.py",
                      video,"--evidence",evidence,"--out",board_dir])
        board=verify_storyboard(root,(board_dir/"storyboard.json").relative_to(root).as_posix(),video,evidence)
    cmd=["node",PACKAGE/"scripts/review-packet.mjs","build","--project",str(root),
         "--evidence",a.evidence,"--video",a.video,"--storyboard",board.relative_to(root).as_posix(),"--out",a.out]
    for flag in ("hero","references","clean_evidence","clean_video"):
        value=getattr(a,flag)
        if value:
            local(root,value)
            cmd+=["--"+flag.replace("_","-"),value]
    result=json.loads(run_operation(root,"independent review packet",cmd))
    return dict(status="awaiting-independent-review",storyboard=board.relative_to(root).as_posix(),
                packet=result,limitation="Actual evidence only. No reviewer dispatch, observations, verdict or acceptance generated.")


def package_delivery(root,a):
    data=operation_project(root)
    if any(s["state"]!="completed" for s in data["stages"].values()):
        raise LedgerError("complete canonical QA and all seven stages before packaging")
    qa=data["stages"]["review-delivery"]["validation"]["evidence"]
    # The existing builder checks canonical QA and all pins before writing; final delivery checks admission.
    # Do not synthesize a no-package reason or approval.
    operation_input(root,a.metadata)
    out=operation_output(root,a.out,("publication",))
    if out.exists():
        raise LedgerError("fresh publication directory required; use delivery for an existing package")
    import publish
    profile=Path(a.profile).expanduser().resolve() if a.profile else publish.profile_path()
    publish.build(root,profile,a.metadata,qa,a.out,a.platforms,a.unbranded)
    result=delivery(root,manifest=(out/"manifest.json").relative_to(root).as_posix())
    return dict(status="package-built-and-integrity-checked",admission=result,
                next="Inspect actual export, cover, native copy and upload details. Owner publication approval remains separate.")


def enter(root):
    nav = navigation(root)
    if not nav["path_budget"]["passed"]:
        raise LedgerError("Windows portable path budget exceeded; use a shorter real workspace")
    if nav["state"] != "ready-to-enter" or nav["next"]["state"] != "pending":
        raise LedgerError("enter only starts the earliest pending stage; inspect recovery or explicit restart for other states")
    # Existing ledger validates dependencies and owns the write lock.
    return ledger_main(["ensure", str(root), nav["next"]["stage"]])


def delivery(root, manifest=None, no_package_reason=None):
    data = read_current(root)
    package_identity(root, data)
    if not data.get("production_policy") or data.get("scene_contract") != "subject-neutral-v1":
        raise LedgerError("subject-neutral canonical production required")
    if any(s["state"] != "completed" for s in data["stages"].values()):
        raise LedgerError("all seven canonical stages must be completed")
    registered = pins(data)
    v = data["stages"]["review-delivery"]["validation"]
    qa = verified(root, v["evidence"], v["evidence_sha256"])
    report = json.loads(qa.read_text(encoding="utf-8"))
    technical = report.get("technical") or {}
    checks = technical.get("checks") or {}
    required = {"stage:"+n for n in STAGES if n != "review-delivery"} | {
        "final-video", "visual-preflight", "render-media-checks", "production-preview-review",
        "captions", "audio-mix", "narration-sync", "narration-timeline",
        "artifact:video", "artifact:render-evidence", "artifact:preflight", "artifact:mix-evidence"}
    if (report.get("schema") != "video-creator.qa-report" or report.get("version") != 1
        or report.get("project") != data["id"] or report.get("config_sha256") != data["config"]["sha256"]
        or report.get("passed") is not True or technical.get("status") != "passed"
        or technical.get("blocking") != [] or not required <= checks.keys()
        or any(c.get("status") != "passed" for c in checks.values())):
        raise LedgerError("current canonical QA with mandatory passing checks required")
    video = report["deliverables"]["video"]
    if video not in registered:
        raise LedgerError("canonical video is not registered")
    verified(root, video, registered[video])
    for name in report["deliverables"].get("subtitles", []):
        if name not in registered:
            raise LedgerError("subtitle not registered: " + name)
        verified(root, name, registered[name])
    if bool(manifest) == bool(no_package_reason):
        raise LedgerError("provide exactly one package manifest or explicit no-package reason")
    package = None
    if manifest:
        m = local(root, manifest)
        doc = json.loads(m.read_text(encoding="utf-8"))
        if (doc.get("schema") != "video-creator.publication-package" or doc.get("version") != 1
            or doc.get("project") != data["id"] or doc.get("canonical_video") != video
            or doc.get("canonical_sha256") != registered[video]
            or doc.get("canonical_qa_sha256") != v["evidence_sha256"]
            or doc.get("derivative_checks") != "passed" or doc.get("uploaded") is not False):
            raise LedgerError("publication package does not match canonical delivery")
        seen = set()
        for row in doc["files"]:
            name = row["file"]
            if not isinstance(name, str) or Path(name).name != name or name in seen:
                raise LedgerError("invalid publication inventory")
            seen.add(name)
            f = verified(root, (m.parent.relative_to(root) / name).as_posix(), row["sha256"])
            if f.stat().st_size != row["bytes"]:
                raise LedgerError("publication artifact size differs: " + name)
        if not doc["platforms"] or doc["shared_video"] not in seen:
            raise LedgerError("publication inventory incomplete")
        for row in doc["platforms"].values():
            for name in [row["video"], row["copy"], row["cover"], *row["subtitles"],
                         *([row["thumbnail"]] if row.get("thumbnail") else []),
                         *([row["upload_details"]] if row.get("upload_details") else [])]:
                if name not in seen:
                    raise LedgerError("publication artifact not inventoried: " + name)
        package = dict(path=manifest, sha256=sha(m), platforms=sorted(doc["platforms"]))
    elif len(no_package_reason.strip()) < 12:
        raise LedgerError("record the explicit owner decision declining packaging")
    return dict(schema="video-creator.delivery-admission", version=1, project=data["id"],
                canonical_video=video, video_sha256=registered[video], qa_sha256=v["evidence_sha256"],
                package=package, package_declined_reason=no_package_reason,
                status="canonical-candidate", artistic_review=report.get("artistic_review"),
                human_review=data["approvals"]["human_review"]["status"],
                publication_authorized=False,
                limitation="integrity admission only; does not replay media QA, prove host invocation, verify owner statements or grant approval")


def checkpoint_release(root, admission, snapshot):
    """Discover only QA-supported, ledger-owned, full-range frame groups; no mutation."""
    from cleanup_plan import pin, inv
    data=load(root/"project.json")
    qa_path=data["stages"]["review-delivery"]["validation"]["evidence"]
    report=json.loads(verified(root,qa_path,admission["qa_sha256"]).read_text(encoding="utf-8"))
    files={f["path"]:f for f in snapshot["files"]}
    groups=[]
    for name in sorted(set(report["deliverables"].get("supporting",[]))):
        row=files.get(name)
        if not row or not name.endswith("/video-evidence.json") or not any(
            r["stage"]=="visual-production" and r["source"] in ("ledger.output","ledger.validation") for r in row["references"]):
            continue
        ev,_=inv.document(root/name)
        directory=(Path(name).parent/"frames").as_posix()
        manifest=files.get(directory+"/manifest.json");journal=files.get(directory+"/frames.jsonl")
        if not manifest or not journal or ev.get("window") is not None or ev.get("failures")!=[]:
            continue
        config=(ev.get("checkpoint") or {}).get("configHash")
        if not config or not any(f.startswith(directory+"/") and f.endswith(".jpg") for f in files):
            continue
        groups.append(dict(directory=directory,config_hash=config,manifest_sha256=manifest["sha256"],
            journal_sha256=journal["sha256"],render_evidence=dict(path=name,sha256=row["sha256"])))
    return dict(schema="video-creator.checkpoint-release",version=1,project_id=snapshot["project_id"],
        ledger_sha256=snapshot["ledger_sha256"],inventory_sha256=pin(snapshot),
        reviewer="owner-delegated generated-frame retention (caller assertions)",
        review_released=True,external_references_checked=True,writers_stopped=True,regeneration_inputs_retained=True,
        delivery=dict(path=admission["canonical_video"],sha256=admission["video_sha256"]),
        qa=dict(path=qa_path,sha256=admission["qa_sha256"]),checkpoints=groups)


def finish(root, manifest=None, no_package_reason=None, authorized=False, offline=False, dependencies_released=False):
    admission=delivery(root,manifest,no_package_reason)
    result=dict(delivery=admission,cleanup=dict(status="retained",actual_removed_logical_bytes=0))
    if manifest:
        m=local(root,manifest);doc=json.loads(m.read_text(encoding="utf-8"))
        result["uploads"]={k:{field:(m.parent.relative_to(root)/row[field]).as_posix()
            for field in ("video","copy","upload_details","thumbnail","cover") if row.get(field)}
            for k,row in doc["platforms"].items()}
    if not authorized:
        result["cleanup"]["reason"]="no standing owner authorization supplied for generated frame deletion"
        return result
    if not offline or not dependencies_released:
        result["cleanup"]["reason"]="writer inactivity and review/dependency release must be confirmed"
        return result
    if (admission.get("artistic_review") or {}).get("status") not in ("accepted","not-required"):
        result["cleanup"]["reason"]="artistic review candidate retained for repair"
        return result
    from cleanup_plan import plan, pin, inv
    from cleanup_quarantine import quarantine
    from cleanup_purge import propose, purge
    location=None
    try:
        snapshot=inv.inventory(root)
        duplicate_summary=inv.duplicate_report(snapshot,limit=1)
        result["storage_before_cleanup"]={k:duplicate_summary[k] for k in ("duplicate_groups","duplicate_logical_bytes","inventory_issues","excluded_paths","cleanup_authorized")}
        if snapshot["issues"] or snapshot["excluded"]:
            raise ValueError("inventory issues or exclusions; preserve all files")
        release=checkpoint_release(root,admission,snapshot)
        proposal=plan(root,release)
        if proposal["blockers"]:
            raise ValueError("checkpoint plan blocked: "+str(proposal["blockers"][:3]))
        if not proposal["candidates"]:
            result["cleanup"]["reason"]="no eligible journal-pinned frames"
            return result
        digest=pin(proposal)
        q=quarantine(root,release,proposal,digest)
        location=q["location"]
        # Internal exact integrity pins, not a claim of separately obtained owner digest approval.
        # This route requires explicit delegated authorization and actual offline/release assertions.
        pp=propose(root,location,digest)
        removed=purge(root,location,digest,pin(pp))
        result["cleanup"]={**removed,"authorization_scope":"owner-delegated generated-frame cleanup","journal_directory":location}
    except (OSError,ValueError,KeyError,TypeError,AttributeError,IndexError) as exc:
        result["cleanup"]=dict(status="blocked-or-interrupted",reason=str(exc),journal_directory=location,
            limitation="preserve project and any quarantine; do not retry blindly")
    result["delivery"]=delivery(root,manifest,no_package_reason)
    return result


def recover(root, name, source):
    # Must be offline: ledger lock is not a lock on external renderers or arbitrary shell commands.
    with Project(root) as p:
        package_identity(root, p.data)
        expected = pins(p.data).get(name)
        if not expected:
            raise LedgerError("artifact must have a retained completed-stage pin; no recovery of invalidated pins")
        dest = local(root, name)
        if dest.exists() or dest.is_symlink():
            raise LedgerError("recovery never overwrites an existing artifact")
        source = Path(source).resolve()
        if not source.is_file() or sha(source) != expected:
            raise LedgerError("recovery source does not match original pin")
        if not dest.parent.is_dir():
            raise LedgerError("original artifact parent must exist")
        fd, tmp = tempfile.mkstemp(prefix=".recover-", dir=dest.parent)
        try:
            with os.fdopen(fd, "wb") as out, source.open("rb") as inp:
                shutil.copyfileobj(inp, out, 1024 * 1024)
                out.flush()
                os.fsync(out.fileno())
            if sha(tmp) != expected:
                raise LedgerError("recovery copy hash differs")
            # Atomic no-overwrite publication on filesystems supporting hard links.
            os.link(tmp, dest)
        finally:
            Path(tmp).unlink(missing_ok=True)
        return dict(schema="video-creator.artifact-recovery", version=1, path=name,
                    sha256=expected, restored=True, ledger_changed=False,
                    limitation="exact byte restoration only; run normal reconciliation before delivery; no approval restored or granted")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="command", required=True)
    startup=sub.add_parser("invocation",help="compact read-only startup routing")
    target=startup.add_mutually_exclusive_group()
    target.add_argument("--topic");target.add_argument("--project")
    startup.add_argument("--root");startup.add_argument("--db");startup.add_argument("--store");startup.add_argument("--profile")
    startup.add_argument("--set",action="append",default=[],metavar="KEY=VALUE")
    startup.add_argument("--runtime-inventory",action="store_true")
    startup.add_argument("--runtime",action="append",default=[])
    startup.add_argument("--review-visual",choices=("unknown","continuous-video","sampled-frames","unavailable"),default="unknown")
    startup.add_argument("--review-audio",choices=("unknown","audio-playback","unavailable"),default="unknown")
    startup.add_argument("--independent-review",choices=("unknown","available","unavailable"),default="unknown")
    capture=sub.add_parser("capture-preview",help="native lint, preflight and lower-scale capture")
    capture.add_argument("project");capture.add_argument("--topic",required=True);capture.add_argument("--style",required=True)
    capture.add_argument("--out",required=True);capture.add_argument("--plan",default="plan/resolved-plan.json")
    capture.add_argument("--captions",default="captions/captions.json");capture.add_argument("--options")
    capture.add_argument("--preflight");capture.add_argument("--action-checks");capture.add_argument("--reuse-from");capture.add_argument("--local-reuse",action="store_true")
    capture.add_argument("--scale",type=float,default=.5);capture.add_argument("--quality",type=int,default=95)
    capture.add_argument("--crf",type=int,default=18);capture.add_argument("--font");capture.add_argument("--chrome")
    capture.add_argument("--encode-threads",type=int);capture.add_argument("--capture-seeks",type=int)
    capture.add_argument("--min-free-memory-mib",type=int);capture.add_argument("--min-free-disk-mib",type=int)
    capture.add_argument("--batch-frames",type=int);capture.add_argument("--paired-clean",action="store_true")
    capture.add_argument("--clean",action="store_true",help="capture separate captions-off companion, not final delivery")
    prep=sub.add_parser("prepare-review",help="build storyboard and independent packet from actual preview")
    prep.add_argument("project");prep.add_argument("--video",required=True);prep.add_argument("--evidence",required=True)
    prep.add_argument("--out",required=True);boards=prep.add_mutually_exclusive_group(required=True)
    boards.add_argument("--storyboard");boards.add_argument("--storyboard-out")
    for key in ("hero","references","clean-evidence","clean-video"):
        prep.add_argument("--"+key)
    pack=sub.add_parser("package",help="build and integrity-check local publication package after QA")
    pack.add_argument("project");pack.add_argument("--metadata",default="publication-input.json")
    pack.add_argument("--out",default="publication/first");pack.add_argument("--profile")
    pack.add_argument("--platforms",nargs="+");pack.add_argument("--unbranded",action="store_true")
    for name in ("next", "handoff", "enter", "delivery", "finish", "recover"):
        parser = sub.add_parser(name)
        parser.add_argument("project")
        if name in ("delivery","finish"):
            parser.add_argument("--manifest")
            parser.add_argument("--no-package-reason")
        if name=="finish":
            parser.add_argument("--owner-authorized-generated-frame-cleanup",action="store_true")
            parser.add_argument("--confirm-writers-stopped",action="store_true")
            parser.add_argument("--confirm-dependencies-released",action="store_true")
        if name == "recover":
            parser.add_argument("--artifact", required=True)
            parser.add_argument("--source", required=True)
            parser.add_argument("--offline", action="store_true", required=True)
    a = ap.parse_args()
    root = Path(a.project).resolve() if a.project else None
    try:
        if a.command == "invocation":
            result=invocation(a)
        elif a.command == "capture-preview":
            result=capture_preview(root,a)
        elif a.command == "prepare-review":
            result=prepare_review(root,a)
        elif a.command == "package":
            result=package_delivery(root,a)
        elif a.command == "next":
            result = navigation(root)
        elif a.command == "handoff":
            result = handoff(root)
        elif a.command == "enter":
            result = enter(root)
        elif a.command == "delivery":
            result = delivery(root, a.manifest, a.no_package_reason)
        elif a.command == "finish":
            result=finish(Path(os.path.abspath(a.project)),a.manifest,a.no_package_reason,
                a.owner_authorized_generated_frame_cleanup,a.confirm_writers_stopped,a.confirm_dependencies_released)
        else:
            result = recover(root, a.artifact, a.source)
        print(json.dumps(result, ensure_ascii=True, indent=2))
    except (LedgerError, OSError, ValueError, KeyError, TypeError, AttributeError, sqlite3.Error) as exc:
        print("[production] " + str(exc), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
