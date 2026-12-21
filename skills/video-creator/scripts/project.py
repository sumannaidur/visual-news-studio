"""Video Creator project manifest and production stage ledger (standard library only).

  python scripts/project.py init    --root <projects folder> (--topic "<text>" | --topic-file <file>) [--config <resolve.json>] [--capabilities <doctor.json>] [--id <id>] [--production [--subject-neutral [--review-grounding frame-audit-v1|none]]]
  python scripts/project.py show    <project>
  python scripts/project.py next    <project>                                   next resumable stage (or none)
  python scripts/project.py start   <project> <stage> [--input <file> ...]
  python scripts/project.py ensure  <project> <stage> [--input <file> ...]  register or continue same running attempt
  python scripts/project.py complete <project> <stage> --output <file> [...] --evidence <json>
  python scripts/project.py fail    <project> <stage> --reason "<text>" [--evidence <file>]
  python scripts/project.py block   <project> <stage> --reason "<text>"
  python scripts/project.py reconfigure <project> --config <resolve.json> [--capabilities <doctor.json>]
  python scripts/project.py verify  <project>                                   re-hash artifacts, invalidate what changed
  python scripts/project.py approve <project> human-review|publication --by "<name>" [--notes "<text>"] [--reject]

Stages follow SKILL.md. The ledger is independent of language, provider, style and backend: it records fingerprints,
artifacts, evidence and states, never creative content. Exit codes: 0 ok, 1 refused/invalid, 2 usage.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
import re
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
PACKAGE = Path(__file__).resolve().parents[1]
SCHEMA, VERSION = "video-creator.project", 1
# Stages, dependencies and the configuration keys (prefixes) each stage depends on. Mirrors the SKILL.md stage table.
STAGES = {
    "research": dict(depends_on=[], config=["locale", "cost_policy"]),
    "script": dict(depends_on=["research"], config=["locale", "duration_seconds", "narration.tone", "narration.accent"]),
    "narration": dict(depends_on=["script"], config=["locale", "narration.", "duration_seconds"]),
    "creative-plan": dict(depends_on=["script", "narration"], config=["style", "orientation", "duration_seconds"]),
    "visual-production": dict(depends_on=["creative-plan", "narration"], config=["style", "orientation", "resolution", "fps", "captions."]),
    "sound": dict(depends_on=["narration", "visual-production"], config=["music.", "sfx."]),
    "review-delivery": dict(depends_on=["visual-production", "sound"], config=["review_mode", "captions.", "output_dir"]),
}
STATES = {"pending", "running", "completed", "failed", "blocked", "invalidated"}


class LedgerError(Exception):
    pass


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def sha(path):
    h = hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def digest(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()


def flat(d, prefix=""):
    out = {}
    for k, v in (d or {}).items():
        out.update(flat(v, f"{prefix}{k}.") if isinstance(v, dict) else {f"{prefix}{k}": v})
    return out


def inside(path, root):
    path, root = Path(path).resolve(), Path(root).resolve()
    if not path.is_relative_to(root):
        raise LedgerError(f"{path} is outside the project folder")
    return path.relative_to(root).as_posix()


def atomic_write(path, data):
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".project-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2); f.write("\n")
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


class Project:
    """Single-writer access: an exclusive lock file holding the owner's PID; stale locks from dead processes are recovered."""

    def __init__(self, root):
        self.root = Path(root).resolve()
        self.file = self.root / "project.json"
        self.lock = self.root / "project.lock"
        if not self.file.exists():
            raise LedgerError(f"no project manifest at {self.file}")

    def __enter__(self):
        for _ in range(2):
            try:
                fd = os.open(self.lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
                os.write(fd, json.dumps({"pid": os.getpid(), "since": now()}).encode()); os.close(fd)
                break
            except FileExistsError:
                pid = json.loads(self.lock.read_text() or "{}").get("pid")
                if pid_alive(pid):
                    raise LedgerError(f"project is locked by running process {pid}") from None
                self.lock.unlink(missing_ok=True)
        else:
            raise LedgerError("could not lock the project")
        try:
            self.data = load(self.file)
        except BaseException:
            self.lock.unlink(missing_ok=True)
            raise
        return self

    def __exit__(self, *exc):
        self.lock.unlink(missing_ok=True)

    def save(self, event):
        self.data["history"].append(dict(at=now(), **event))
        reconcile(self.data, self.root)
        atomic_write(self.file, self.data)


def pid_alive(pid):
    if not isinstance(pid, int):
        return False
    if os.name == "nt":
        import ctypes
        handle = ctypes.windll.kernel32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not handle:
            return False
        code = ctypes.c_ulong()
        ctypes.windll.kernel32.GetExitCodeProcess(handle, ctypes.byref(code)); ctypes.windll.kernel32.CloseHandle(handle)
        return code.value == 259  # STILL_ACTIVE
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def load(file):
    try:
        data = json.loads(Path(file).read_text(encoding="utf-8"))
    except ValueError as error:
        raise LedgerError(f"project manifest is not valid JSON: {error}") from None
    if data.get("schema") != SCHEMA or data.get("version") != VERSION:
        raise LedgerError(f"unsupported project manifest ({data.get('schema')} v{data.get('version')}); left untouched")
    if set(data.get("stages", {})) != set(STAGES) or any(s["state"] not in STATES for s in data["stages"].values()):
        raise LedgerError("project manifest stages do not match this Skill's stage contract")
    if data.get("initialization_policy") is not None:
        verify_initialization(Path(file).resolve().parent, data)
    return data


def flexible_short(config):
    cfg = config.get("effective") or {}
    return (cfg.get("economy") is True and cfg.get("orientation") == "vertical"
            and cfg.get("duration_seconds") == 60
            and (config.get("source") or {}).get("duration_seconds") != "request")


def expected_fingerprint(data, name, extra_inputs=None):
    """Inputs of a stage: topic, its configuration subset and the verified outputs of its dependencies."""
    effective = flat(data["config"].get("effective"))
    subset = {k: v for k, v in effective.items() if any(k == p or (p.endswith(".") and k.startswith(p)) for p in STAGES[name]["config"])}
    if name == "narration" and flexible_short(data["config"]):
        subset["duration_range"] = [45, 60]
    # Only true introduces a new dependency. Missing and explicit false retain
    # the legacy fingerprint, while older true projects must revalidate once.
    if name == "creative-plan" and effective.get("realistic_environments") is True:
        subset["realistic_environments"] = True
    deps = {d: sorted((o["path"], o["sha256"]) for o in data["stages"][d]["outputs"]) for d in STAGES[name]["depends_on"]}
    return digest(dict(topic=data["topic"]["sha256"], config=subset, deps=deps, inputs=extra_inputs or []))


def input_problem(data, name, root, hash_path=None):
    """Check the current bytes of the originally declared inputs, not just their saved hashes."""
    hash_path = sha if hash_path is None else hash_path
    stage = data["stages"][name]
    for rel, expected in stage.get("declared_inputs", []):
        path = (root / rel).resolve()
        if not path.is_relative_to(root) or not path.is_file():
            return f"declared input missing or outside project: {rel}"
        if hash_path(path) != expected:
            return f"declared input changed: {rel}"
    if any(data["stages"][d]["state"] != "completed" for d in STAGES[name]["depends_on"]):
        return "upstream stage no longer completed"
    if stage["inputs_fingerprint"] != expected_fingerprint(data, name, stage.get("declared_inputs")):
        return "inputs or configuration changed"
    return None


def reconcile(data, root):
    """Invalidate completed stages whose artifacts changed or whose inputs no longer match; cascade downstream."""
    # One quiescent reconciliation only. The same output can also be validation
    # evidence and an input to several later stages. Hash its actual bytes once
    # per unchanged file identity, never across calls, commands or mutations.
    observed = {}
    def identity(path):
        info = path.stat()
        return (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)
    def hash_path(path):
        path = path.resolve()
        before = identity(path)
        saved = observed.get(path)
        if saved is not None and saved[0] == before:
            return saved[1]
        value = sha(path)
        if identity(path) != before:
            raise LedgerError("artifact changed during reconciliation: " + str(path))
        observed[path] = (before, value)
        return value

    for name in STAGES:  # declaration order is topological
        stage = data["stages"][name]
        if stage["state"] != "completed":
            continue
        reason = None
        for out in stage["outputs"]:
            path = root / out["path"]
            if not path.is_file():
                reason = f"artifact missing: {out['path']}"; break
            if hash_path(path) != out["sha256"]:
                reason = f"artifact changed: {out['path']}"; break
        if not reason:
            v = stage.get("validation") or {}
            rel = v.get("evidence")
            path = (root / rel).resolve() if isinstance(rel, str) and rel else None
            if path is None or not path.is_relative_to(root) or not path.is_file():
                reason = "validation evidence missing or outside project"
            elif hash_path(path) != v.get("evidence_sha256"):
                reason = "validation evidence changed: " + rel
        if not reason:
            reason = input_problem(data, name, root, hash_path)
        if reason:
            stage.update(state="invalidated", invalidated=dict(at=now(), reason=reason))
            for approval in data["approvals"].values():
                if approval["status"] == "approved":
                    approval.update(status="revoked", revoked_reason=f"{name}: {reason}")


def config_from(path):
    if not path:
        return dict(effective={}, source={}, file=None, sha256=None)
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return dict(effective=data.get("effective", {}), source=data.get("source", {}), file=str(Path(path).resolve()), sha256=sha(path))


INITIALIZATION_POLICY = "checked-config-v1"


def validate_checked_config(doc):
    """Validate resolver evidence, not a fresh probe or proof of actual host invocation."""
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    import preferences as prefs
    try:
        effective=doc["effective"]; source=doc["source"]
        if not isinstance(effective,dict) or not isinstance(source,dict):
            raise LedgerError("effective settings and setting origins must be objects")
        settings=prefs.flat(effective); origins=prefs.flat(source)
        rules=prefs.validators()
        # Accept older documents only when both value and origin are absent.
        for optional in ("economy", "realistic_environments"):
            if optional not in settings and optional not in origins:
                rules.pop(optional)
        if set(settings)!=set(rules) or set(origins)!=set(rules):
            raise LedgerError("complete resolved effective settings and origins required")
        if prefs.nest(settings)!=effective or prefs.nest(origins)!=source:
            raise LedgerError("noncanonical resolved settings or origins")
        for k,v in settings.items():
            rules[k](v)
            if origins[k] not in ("default","saved","request","editorial-selection"):
                raise LedgerError("invalid setting origin: "+k)
        binding=prefs.runtime_binding(settings)
        locale,provider,voice=settings["locale"],settings["narration.provider"],settings["narration.voice"]
        if not locale or provider=="auto" or not voice or voice=="auto":
            raise LedgerError("choose explicit locale, narration provider and installed voice before production")
        if settings["style"]=="3d-explainer":
            raise LedgerError("legacy 3d-explainer is diagnostic-only")
        caps=doc["capabilities"]
        if caps.get("ready") is not True or caps.get("problems")!=[] or caps.get("scope")!="runtime probe only":
            raise LedgerError("a ready preferences.py resolve --check report is required")
        if caps.get("runtime_binding")!=binding:
            raise LedgerError("capability report does not match resolved runtime selectors; rerun resolve --check")
        required=caps.get("required_tools")
        if not isinstance(required,dict) or not {"python","node","ffmpeg","ffprobe"}<=required.keys() or any(v!="available" for v in required.values()):
            raise LedgerError("required runtime tools are unavailable or unverified")
        choices=caps["subject_neutral_auto_choices"]
        styles=choices["styles"]
        if not isinstance(styles,list) or "3d-explainer" in styles or not any(s not in ("adaptive-hybrid","3d-explainer") and s in prefs.registries()[2] for s in styles):
            raise LedgerError("no verified subject-neutral native style available")
        if settings["style"]!="auto" and settings["style"] not in styles:
            raise LedgerError("selected style/presentation is unavailable for subject-neutral production")
        if not any(r["provider"]==provider and isinstance(r["voices"],list) and voice in r["voices"] for r in choices["routes"]):
            raise LedgerError("selected narration voice is not verified for the chosen locale/provider")
        doctor=doc.get("doctor_report")
        if doctor is not None:
            compatibility=doctor["compatibility"]
            if compatibility.get("ready") is not True or compatibility.get("problems")!=[]:
                raise LedgerError("supplemental doctor report is not ready")
            requested=compatibility["requested"]
            for key,expected in (("locale",locale),("provider",provider),("voice",voice),("style",settings["style"])):
                if requested.get(key) is not None and requested[key]!=expected:
                    raise LedgerError("supplemental doctor report conflicts with selected "+key)
            tools=doctor["tools"]
            if not all(tools[k].get("status")=="available" for k in ("python","node","ffmpeg","ffprobe")):
                raise LedgerError("supplemental doctor report lacks required tools")
        return doc
    except (KeyError,TypeError,AttributeError,ValueError,prefs.PrefError) as exc:
        raise LedgerError("invalid or unchecked production configuration; run preferences.py resolve --check --json: "+str(exc)) from None


def checked_document(config, capabilities=None, previous=None):
    if not config:
        raise LedgerError("new subject-neutral production requires --config from preferences.py resolve --check --json")
    try:
        doc=json.loads(Path(config).read_text(encoding="utf-8"))
        if not isinstance(doc,dict):
            raise LedgerError("checked configuration must be an object")
        # Only unchanged runtime selectors may retain the previous check.
        if "capabilities" not in doc and previous is not None:
            doc["capabilities"]=previous["capabilities"]
            if "doctor_report" in previous:
                doc["doctor_report"]=previous["doctor_report"]
        if capabilities:
            extra=json.loads(Path(capabilities).read_text(encoding="utf-8"))
            if extra!=doc:
                if not isinstance(extra,dict) or "compatibility" not in extra:
                    raise LedgerError("use the same checked resolver document or a compatible doctor report")
                doc["doctor_report"]=extra
        return validate_checked_config(doc)
    except (OSError,ValueError,TypeError,KeyError) as exc:
        raise LedgerError("cannot read checked production configuration: "+str(exc)) from None


def pin_checked_config(root, doc):
    """Retain normalized resolver evidence under its actual content hash."""
    raw=(json.dumps(doc,ensure_ascii=False,indent=2,sort_keys=True)+"\n").encode("utf-8")
    checksum=hashlib.sha256(raw).hexdigest()
    rel="inputs/config-"+checksum+".json"
    path=root/rel
    if path.parent.resolve()!=path.parent:
        raise LedgerError("configuration snapshot parent must not be linked")
    if path.exists() or path.is_symlink():
        if path.is_symlink() or not path.is_file() or sha(path)!=checksum:
            raise LedgerError("existing configuration snapshot conflicts with its pin")
    else:
        with path.open("xb") as f:
            f.write(raw)
    return (dict(effective=doc["effective"],source=doc["source"],file=rel,sha256=checksum),
            dict(ready=True,report=doc["capabilities"],path=rel,sha256=checksum))


def verify_initialization(root, data):
    """Check saved evidence on every ledger access; never silently repair modified settings."""
    if data.get("initialization_policy")!=INITIALIZATION_POLICY:
        raise LedgerError("unknown production initialization policy")
    try:
        config=data["config"]; caps=data["capabilities"]; checksum=config["sha256"]
        expected="inputs/config-"+checksum+".json"
        if not re.fullmatch(r"[a-f0-9]{64}",checksum) or config["file"]!=expected or caps["path"]!=expected or caps["sha256"]!=checksum:
            raise LedgerError("production configuration pin is missing or inconsistent")
        path=root/expected
        if path.resolve()!=path or not path.is_file():
            raise LedgerError("pinned production configuration missing or linked")
        raw=path.read_bytes()
        if hashlib.sha256(raw).hexdigest()!=checksum:
            raise LedgerError("pinned production configuration changed")
        doc=json.loads(raw)
        if doc["effective"]!=config["effective"] or doc["source"]!=config["source"] or doc["capabilities"]!=caps["report"] or caps["ready"] is not True:
            raise LedgerError("ledger configuration or capability mirror differs from pinned evidence")
        validate_checked_config(doc)
        topic=data["topic"]
        if topic["path"]!="inputs/topic.txt" or (root/topic["path"]).resolve()!=root/topic["path"] or sha(root/topic["path"])!=topic["sha256"]:
            raise LedgerError("pinned production topic changed")
        return doc
    except (OSError,ValueError,KeyError,TypeError,AttributeError) as exc:
        raise LedgerError("production initialization evidence missing or invalid: "+str(exc)) from None


def skill_provenance(package):
    """Hash the actual package, not a claimed release name or a Git checkout elsewhere."""
    descriptor = (package / "SKILL.md").read_text(encoding="utf-8-sig")
    match = re.search(r"^\s+version:\s*(\S+)\s*$", descriptor, re.MULTILINE)
    files = {}
    for path in sorted(package.rglob("*")):
        rel = path.relative_to(package)
        if (rel.parts[:2] == ("scripts", "tests") or
                any(part in ("__pycache__", ".pytest_cache", ".git") for part in rel.parts) or
                path.suffix in (".pyc", ".pyo") or rel.as_posix() == ".install-identity.json"):
            continue
        if path.is_file():
            files[rel.as_posix()] = sha(path)
    version = match.group(1) if match else None
    origin, status = None, "unrecorded"
    identity = package / ".install-identity.json"
    if identity.is_file():
        try:
            record = json.loads(identity.read_text(encoding="utf-8-sig"))
            recorded = {row["path"]: row["sha256"] for row in record["files"]
                        if not row["path"].startswith("scripts/tests/")}
            commit = record.get("origin_commit")
            if (record.get("schema") == "video-creator.install-identity" and record.get("version") == 1
                    and record.get("skill_version") == version and recorded == files):
                status = "matches-install-manifest"
                if isinstance(commit, str) and re.fullmatch(r"[0-9a-f]{40}", commit):
                    origin = commit
            else:
                status = "installation-mismatch"
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            status = "invalid-install-manifest"
    return dict(schema="video-creator.skill-provenance", version=1, skill_version=version,
                origin_commit=origin, origin_status=status, files=files, files_sha256=digest(files))


def cmd_init(a, *, inherited_legacy=False):
    if getattr(a,"subject_neutral",False) and not a.production:
        raise LedgerError("--subject-neutral requires --production")
    root = Path(a.root).resolve()
    if root.is_relative_to(PACKAGE):
        raise LedgerError("projects must live outside the Skill package")
    if bool(a.topic) == bool(a.topic_file):
        raise LedgerError("give exactly one of --topic or --topic-file")
    pid = a.id or f"vc-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{secrets.token_hex(4)}"
    if not pid.replace("-", "").isalnum():
        raise LedgerError("project id may contain letters, digits and '-' only")
    folder = root / pid
    if folder.exists():
        raise LedgerError(f"{folder} already exists; projects are never overwritten")
    if a.production and os.name == "nt":
        # Import locally so isolated CLI and existing embedded callers remain supported.
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from path_budget import assess
        budget = assess(folder)
        if not budget["passed"]:
            raise LedgerError("Windows portable path budget exceeded before project creation: "
                              + str(budget["projected_snapshot_units"]) + " > " + str(budget["limit"])
                              + "; choose a shorter real workspace root (not a drive alias)")
    strict=bool(getattr(a,"subject_neutral",False) and not inherited_legacy)
    checked=checked_document(a.config,a.capabilities) if strict else None
    if not getattr(a,"subject_neutral",False) and (getattr(a,"review_grounding",None) not in (None,"none") or getattr(a,"review_policy",None)):
        raise LedgerError("--review-grounding/--review-policy require --subject-neutral (they read the decoded preview)")
    topic = a.topic if a.topic else Path(a.topic_file).read_text(encoding="utf-8")
    if not topic.strip():
        raise LedgerError("topic must not be empty")
    legacy_config=config_from(a.config) if not strict else None
    legacy_caps=json.loads(Path(a.capabilities).read_text(encoding="utf-8")) if a.capabilities and not strict else None
    folder.mkdir(parents=True)
    (folder / "inputs").mkdir()
    (folder / "inputs" / "topic.txt").write_text(topic, encoding="utf-8")
    if strict:
        config,capabilities=pin_checked_config(folder,checked)
    else:
        config=legacy_config
        capabilities=legacy_caps and dict(ready=legacy_caps.get("compatibility",legacy_caps.get("capabilities",{})).get("ready"),report=legacy_caps)
    data = dict(schema=SCHEMA, version=VERSION, id=pid, created=now(),
                topic=dict(path="inputs/topic.txt", sha256=sha(folder / "inputs" / "topic.txt"), source=a.topic_file and str(Path(a.topic_file).resolve())),
                config=config, capabilities=capabilities,
                stages={n: dict(state="pending", depends_on=s["depends_on"], inputs_fingerprint=None, outputs=[], validation=None,
                                attempts=0, started=None, finished=None, failure=None, invalidated=None, declared_inputs=[]) for n, s in STAGES.items()},
                approvals=dict(human_review=dict(status="pending"), publication=dict(status="not-approved")),
                history=[dict(at=now(), event="init")])
    if strict:
        data["initialization_policy"]=INITIALIZATION_POLICY
        data["story_policy"]="spoken-anchors-v1"
        data["visual_grounding_policy"]="reference-grounding-v1"
        data["state_artwork_policy"]="state-artwork-v1"
        data["plan_implementation_policy"]="planned-artwork-v1"
        data["prototype_policy"]="window-first-v1"
        data["prototype_inspection_policy"]="decoded-representative-v1"
    if a.production:
        data["production_policy"] = "preview-review-v3"
    if getattr(a,"subject_neutral",False):
        data["scene_contract"] = "subject-neutral-v1"
        data["style_review_policy"] = "audience-v1"
        data["plan_review_budget_policy"] = "bounded-v2"
        # New projects require the existing shot-direction fields; older ledgers remain compatible.
        data["scene_direction_policy"] = "shot-direction-v1"
        data["pose_case_policy"] = "action-relevant-v1"
        data["claim_review_policy"] = "context-v2"
        # RC.21: new subject-neutral productions use the independent review policy (no producer-authored verdicts; a
        # verified review packet gates the full-scale candidate render). Revisions keep their parent's pinned policy:
        # --review-policy frame-audit-v1 (RC.20) or --review-grounding none (RC.19).
        policy = getattr(a, "review_policy", None) or ("frame-audit-v1" if getattr(a, "review_grounding", None) == "frame-audit-v1" else None)
        if getattr(a, "review_grounding", None) == "none" and policy is None:
            pass
        elif (policy or "independent-v1") == "independent-v1":
            data["review_policy"] = "independent-v1"
            data["review_evidence_policy"] = "clean-first-v1"
            data["inspection_method_policy"] = "explicit-v1"
            data["review_integrity_policy"] = "sealed-first-pass-v1"
            data["review_submission_policy"] = "preserved-judgments-v1"
            data["review_response_policy"] = "concise-evidence-v1"
            data["review_repair_policy"] = "source-and-samples-v1"
            data["preview_admission_policy"] = "review-before-capture-v1"
        else:
            data["review_grounding"] = "frame-audit-v1"
    elif getattr(a, "review_grounding", None) not in (None, "none") or getattr(a, "review_policy", None):
        raise LedgerError("--review-grounding/--review-policy require --subject-neutral (they read the decoded preview)")
    provenance = skill_provenance(PACKAGE)
    provenance_path = folder / "inputs" / "skill-provenance.json"
    atomic_write(provenance_path, provenance)
    data["skill_provenance"] = dict(path="inputs/skill-provenance.json", sha256=sha(provenance_path),
                                    skill_version=provenance["skill_version"], origin_commit=provenance["origin_commit"],
                                    origin_status=provenance["origin_status"], files_sha256=provenance["files_sha256"])
    atomic_write(folder / "project.json", data)
    return dict(id=pid, project=str(folder))


def require_stage(name):
    if name not in STAGES:
        raise LedgerError(f"unknown stage {name!r}; stages: {', '.join(STAGES)}")


def next_stage(data, root):
    for name in STAGES:
        s = data["stages"][name]
        if s["state"] == "completed":
            continue
        ready = all(data["stages"][d]["state"] == "completed" for d in STAGES[name]["depends_on"])
        # A running stage may be in progress or interrupted; the ledger cannot tell, so it is reported as resumable.
        return dict(stage=name, state=s["state"], resumable=s["state"] in ("running", "failed", "invalidated", "pending") and ready, ready=ready,
                    last_failure=s["failure"], invalidated=s["invalidated"],
                    waiting_for=[d for d in STAGES[name]["depends_on"] if data["stages"][d]["state"] != "completed"],
                    reuse=[d for d in STAGES if data["stages"][d]["state"] == "completed"])
    return dict(stage=None, technical_completion=True, approvals=data["approvals"])


def evidence_passed(path):
    try:
        ev = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    return ev.get("passed") is True or ev.get("failures") == [] or ev.get("ready") is True or \
        (isinstance(ev.get("compatibility"), dict) and ev["compatibility"].get("ready") is True)


def verify_research_outputs(root, outputs, plan=None):
    """Reuse the renderer's existing source validator before accepting research."""
    try:
        result = subprocess.run(
            ["node", str(PACKAGE / "scripts/lib/claim-contract.mjs"), str(root)]+([plan] if plan else []),
            capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60)
        if result.returncode:
            raise LedgerError("research source verification failed: " + result.stderr.strip()[-2000:])
        report = json.loads(result.stdout)
        if report.get("passed") is not True:
            raise LedgerError("research source verification did not pass")
        pinned = {o["path"]: o["sha256"] for o in outputs}
        for row in report["pins"]:
            if pinned.get(row["path"]) != row["sha256"]:
                raise LedgerError("research output must pin current file: " + row["path"])
        if not pinned.get("research/sources.md") or not (root / "research/sources.md").read_text(encoding="utf-8").strip():
            raise LedgerError("research output must include the source review note research/sources.md")
        return report
    except (OSError, subprocess.TimeoutExpired, ValueError, KeyError) as e:
        raise LedgerError("cannot verify research sources: " + str(e)) from e


def verify_packet_outputs(root, outputs, render_path=None, require_admission=False):
    """independent-v1: a full-scale render gated by a verified review packet, with the packet, preview evidence, preview
    video and final video pinned. The result is a review CANDIDATE; artistic acceptance is recorded separately."""
    pins = {o["path"]: o["sha256"] for o in outputs}
    manifest = json.loads((root / "project.json").read_text(encoding="utf-8")) if (root / "project.json").is_file() else {}
    require_submission = manifest.get("review_submission_policy") == "preserved-judgments-v1"
    require_admission = require_admission or require_submission
    for path in ([render_path] if render_path else [p for p in pins if p.endswith("-evidence.json")]):
        if path not in pins:
            continue
        try:
            ev = json.loads((root / path).read_text(encoding="utf-8"))
            rp = ev.get("reviewPacket") or {}
            if (ev.get("settings", {}).get("scale") != 1 or "window" in ev or "batch" in ev or ev.get("failures") != []
                    or rp.get("status") != "candidate-packet" or rp.get("artisticReview") != "candidate" or not rp.get("binding")
                    or rp.get("binding") != ev.get("preflight", {}).get("binding")):
                continue
            name = ev["name"]
            if Path(name).name != name or not name.endswith(".mp4"):
                continue
            required = [(rp["packetPath"], rp["packetSha256"]), (rp["evidencePath"], rp["evidenceSha256"]), (rp["videoPath"], rp["videoSha256"]),
                        ((Path(path).parent / name).as_posix(), ev["media"]["sha256"])]
            if require_admission:
                admission = rp.get("admission") or {}
                if admission.get("policy") != "review-before-capture-v1" or admission.get("packetSha256") != rp["packetSha256"]:
                    continue
                if manifest.get("review_repair_policy") == "source-and-samples-v1":
                    history = admission.get("repairHistory")
                    if not isinstance(history, list):
                        continue
                    packet = json.loads((root / rp["packetPath"]).read_text(encoding="utf-8"))
                    if packet.get("repairPolicy") != "source-and-samples-v1" or packet.get("repairHistory") != history:
                        continue
                    if history and admission.get("status") != "reviewed-candidate":
                        continue
                    for row in history:
                        base = "visual/reviewer-submissions/" + row["previewSha256"] + "/"
                        for key, name in (("review", "preview.json"), ("context", "repair-context.json")):
                            pin = row[key]
                            pf = root / pin["path"]
                            if pin["path"] != base + name or inside(pf, root) != pin["path"] or sha(pf) != pin["sha256"]:
                                raise ValueError("repair history pin changed")
                            if pin["path"] not in pins:
                                outputs.append(dict(path=pin["path"], sha256=pin["sha256"], bytes=pf.stat().st_size))
                                pins[pin["path"]] = pin["sha256"]
                            required.append((pin["path"], pin["sha256"]))
                if admission.get("status") == "reviewed-candidate":
                    h = admission.get("recordSha256")
                    p = admission.get("recordPath")
                    if not isinstance(h, str) or len(h) != 64 or p != "visual/review-records/" + h + ".json":
                        continue
                    f = root / p
                    if inside(f, root) != p or not f.is_file() or sha(f) != h:
                        continue
                    record = json.loads(f.read_text(encoding="utf-8"))
                    if record.get("packet", {}).get("sha256") != rp["packetSha256"]:
                        continue
                    if not all(isinstance(v, str) and len(v) == 64 and pins.get(k) == v for k, v in required):
                        continue
                    if p not in pins:
                        outputs.append(dict(path=p, sha256=h, bytes=f.stat().st_size))
                        pins[p] = h
                    required.append((p, h))
                    submission = admission.get("submission")
                    if require_submission and not isinstance(submission, dict):
                        continue
                    if submission is not None:
                        source = "visual/reviewer-submissions/" + rp["videoSha256"] + "/preview.json"
                        sf = root / source
                        if (submission.get("policy") != "preserved-judgments-v1" or submission.get("phase") != "preview"
                                or submission.get("path") != source or record.get("submission") != submission
                                or inside(sf, root) != source or sha(sf) != submission.get("sha256")):
                            continue
                        if source not in pins:
                            outputs.append(dict(path=source, sha256=submission["sha256"], bytes=sf.stat().st_size))
                            pins[source] = submission["sha256"]
                        required.append((source, submission["sha256"]))
                elif admission.get("status") != "review-unavailable-candidate" or not isinstance(admission.get("reason"), str) or len(admission["reason"].strip()) < 12:
                    continue
            if all(isinstance(h, str) and len(h) == 64 and pins.get(p) == h for p, h in required):
                return
        except (OSError, ValueError, TypeError, KeyError, AttributeError):
            continue
    raise LedgerError("independent-v1 visual completion requires a full-scale render gated by a verified review packet, with the packet, preview evidence, preview video and final video pinned")


def verify_production_outputs(root, outputs, render_path=None, require_motion=False, require_speech=False, require_frame_audit=False):
    """Require a renderer-declared full-scale gated delivery and all three retained preview pins.
    This checks ledger ownership and integrity, not actual human viewing or artistic truth."""
    pins = {o["path"]: o["sha256"] for o in outputs}
    if render_path is None:
        candidates = [p for p in pins if p.endswith("-evidence.json")]
    else:
        candidates = [render_path]
    for path in candidates:
        if path not in pins:
            continue
        try:
            ev = json.loads((root / path).read_text(encoding="utf-8"))
            review = ev.get("previewReview") or {}
            if (ev.get("settings", {}).get("scale") != 1 or "window" in ev or "batch" in ev
                    or ev.get("failures") != [] or review.get("status") != "declared-passed"
                    or review.get("schema") != "video-creator.preview-review" or review.get("version") != 1
                    or review.get("binding") != ev.get("preflight", {}).get("binding")
                    or not review.get("binding")):
                continue
            required = [(review["reviewPath"], review["reviewSha256"]),
                        (review["evidencePath"], review["evidenceSha256"]),
                        (review["videoPath"], review["videoSha256"])]
            motion = review.get("motionReview")
            if require_motion or motion is not None:
                if not isinstance(motion, dict) or motion.get("status") != "declared-reviewed":
                    continue
                required.append((motion["path"], motion["sha256"]))
            speech = review.get("speechReview")
            if require_speech and (not isinstance(speech, dict) or speech.get("status") != "declared-reviewed" or not isinstance(speech.get("windows"), int) or speech["windows"] < 1):
                continue
            frame = review.get("frameAudit")
            if require_frame_audit or frame is not None:
                if not isinstance(frame, dict) or frame.get("status") != "declared-resolved":
                    continue
                required.append((frame["path"], frame["sha256"]))
            name = ev["name"]
            if Path(name).name != name or not name.endswith(".mp4"):
                continue
            required.append(((Path(path).parent / name).as_posix(), ev["media"]["sha256"]))
            if all(isinstance(h, str) and len(h) == 64 and pins.get(p) == h for p, h in required):
                return
        except (OSError, ValueError, TypeError, KeyError, AttributeError):
            continue
    raise LedgerError("production visual completion requires a full-scale preview-reviewed render and pinned final video, review, preview evidence, preview video and applicable motion and frame audit outputs")


def register_render_preflight(root, outputs):
    """Resolve the renderer-declared preflight, never guess by filename or search."""
    pins = {o["path"]: o for o in outputs}
    for row in list(outputs):
        if not row["path"].endswith("-evidence.json"):
            continue
        try:
            ev = json.loads((root / row["path"]).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if not isinstance(ev, dict) or ev.get("settings", {}).get("scale") != 1 or "window" in ev or "batch" in ev or ev.get("failures") != []:
            continue
        pre = ev.get("preflight")
        if not isinstance(pre, dict) or not isinstance(pre.get("path"), str) or not pre.get("binding"):
            continue
        path = (root / pre["path"]).resolve()
        rel = inside(path, root)
        if not path.is_file():
            raise LedgerError("render-declared preflight missing: " + rel)
        try:
            report = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as error:
            raise LedgerError("render-declared preflight unreadable: " + rel) from error
        if (report.get("schema") != "video-creator.preflight" or report.get("status") != "passed"
                or report.get("passed") is not True or report.get("binding", {}).get("sha256") != pre["binding"]):
            raise LedgerError("render-declared preflight failed or stale: " + rel)
        current = dict(path=rel, sha256=sha(path), bytes=path.stat().st_size)
        if rel in pins and pins[rel] != current:
            raise LedgerError("preflight changed during registration: " + rel)
        if rel not in pins:
            outputs.append(current)
            pins[rel] = current
    return outputs


def compact_status(data, root):
    """Read-only reconciled navigation; full ledger remains available via show."""
    return dict(project=str(root), id=data["id"], next=next_stage(data, root),
                stages={name: dict(state=stage["state"], attempts=stage["attempts"],
                                   output_count=len(stage["outputs"]),
                                   failure=stage["failure"], invalidated=stage["invalidated"])
                        for name, stage in data["stages"].items()},
                approvals=data["approvals"],
                detail_source="project.json; use show for the complete reconciled ledger")


def main(argv, *, inherited_legacy=False):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["init", "show", "status", "next", "start", "ensure", "complete", "fail", "block", "reconfigure", "verify", "approve"])
    ap.add_argument("args", nargs="*")
    for opt in ("root", "topic", "topic-file", "config", "capabilities", "id", "evidence", "reason", "by", "notes"):
        ap.add_argument("--" + opt)
    ap.add_argument("--output", action="append", default=[]); ap.add_argument("--input", action="append", default=[])
    ap.add_argument("--reject", action="store_true")
    ap.add_argument("--production", action="store_true", help="init a production with mandatory preview review")
    ap.add_argument("--subject-neutral", action="store_true", help="candidate measured beat and cast policy")
    ap.add_argument("--review-policy", choices=("independent-v1", "frame-audit-v1"), default=None,
                    help="review policy for subject-neutral productions (default independent-v1: review packet + outside reviewer; frame-audit-v1 keeps RC.20)")
    ap.add_argument("--review-grounding", choices=("frame-audit-v1", "none"), default=None,
                    help="preview review grounding for subject-neutral productions (default frame-audit-v1; none keeps the RC.19 policy for revisions of older projects)")
    a = ap.parse_args(argv)
    if a.command == "init":
        if not a.root:
            raise LedgerError("--root is required")
        return dict(created=cmd_init(a,inherited_legacy=inherited_legacy))
    if a.production or a.subject_neutral or a.review_grounding or a.review_policy:
        raise LedgerError("production flags are only valid with init")
    if not a.args:
        raise LedgerError("project folder required")
    root = Path(a.args[0]).resolve()
    if a.command in ("show", "status", "next"):
        data = load(root / "project.json")
        reconcile(data, root)  # report effective states without writing
        if a.command == "status":
            return compact_status(data, root)
        return data if a.command == "show" else next_stage(data, root)
    with Project(root) as p:
        d, stages = p.data, p.data["stages"]
        reconcile(d, root)
        if a.command in ("start", "ensure", "complete", "fail", "block"):
            if len(a.args) < 2:
                raise LedgerError("stage name required")
            name = a.args[1]; require_stage(name); s = stages[name]
        if a.command in ("start", "ensure"):
            if a.command == "ensure" and s["state"] == "running":
                problem = input_problem(d, name, root)
                if problem:
                    raise LedgerError(f"{name}: {problem}; explicitly start a new attempt after resolving it")
                if a.input and sorted((inside(f, root), sha(f)) for f in a.input) != s["declared_inputs"]:
                    raise LedgerError(f"{name}: supplied inputs differ from running attempt; explicitly start a new attempt")
                return dict(project=str(root), stage=name, state="running", attempts=s["attempts"],
                            action="continue-existing-attempt", limitation="ledger state does not prove worker inactivity; check active processes before resuming")
            if s["state"] == "completed":
                raise LedgerError(f"{name} is already completed with verified artifacts; it is not repeated (verify or reconfigure to invalidate it)")
            missing = [x for x in STAGES[name]["depends_on"] if stages[x]["state"] != "completed"]
            if missing:
                raise LedgerError(f"{name} is blocked: dependencies not completed: {', '.join(missing)}")
            declared = sorted((inside(f, root), sha(f)) for f in a.input)
            s.update(state="running", attempts=s["attempts"] + 1, started=now(), finished=None, failure=None, declared_inputs=declared,
                     inputs_fingerprint=expected_fingerprint(d, name, declared))
            p.save(dict(event="start", stage=name, attempt=s["attempts"]))
            if a.command == "ensure":
                return dict(project=str(root), stage=name, state="running", attempts=s["attempts"], action="started")
        elif a.command == "complete":
            if s["state"] == "completed":
                requested = {inside(f, root) for f in a.output}
                saved = {o["path"] for o in s["outputs"]}
                v = s["validation"]
                # Exact retry only. No state or history changes.
                if requested and requested == saved and a.evidence and inside(a.evidence, root) == v["evidence"]:
                    return dict(project=str(root), stages={n: st["state"] for n, st in stages.items()},
                                approvals=d["approvals"], action="already-completed")
                raise LedgerError(f"{name} is completed; use the exact registered outputs and evidence, or explicitly revise")
            if s["state"] != "running":
                raise LedgerError(f"{name} is {s['state']}; start it before completing")
            if not a.output:
                raise LedgerError("completion needs at least one --output artifact")
            canonical_research = name == "research" and d.get("scene_contract") == "subject-neutral-v1"
            if not canonical_research or a.evidence:
                if not a.evidence or not evidence_passed(a.evidence):
                    raise LedgerError("completion needs --evidence JSON that records a pass (passed: true, failures: [], or ready: true)")
            outputs = []
            for f in a.output:
                rel = inside(f, root)
                if not (root / rel).is_file():
                    raise LedgerError(f"output artifact missing: {rel}")
                outputs.append(dict(path=rel, sha256=sha(root / rel), bytes=(root / rel).stat().st_size))
            if len({o["path"] for o in outputs}) != len(outputs):
                raise LedgerError("duplicate output artifact")
            if name == "visual-production" and d.get("production_policy") in ("preview-review-v1", "preview-review-v2", "preview-review-v3"):
                outputs = register_render_preflight(root, outputs)
                if d.get("review_policy") == "independent-v1":
                    require_admission = d.get("preview_admission_policy") == "review-before-capture-v1"
                    if require_admission and any(o["path"] == "visual/independent-review.json" for o in outputs):
                        raise LedgerError("mutable latest review is not a visual-stage output; immutable admission snapshot is registered automatically")
                    verify_packet_outputs(root, outputs, require_admission=require_admission)
                else:
                    verify_production_outputs(root, outputs, require_motion=d["production_policy"] in ("preview-review-v2", "preview-review-v3"), require_speech=d["production_policy"] == "preview-review-v3", require_frame_audit=d.get("review_grounding") == "frame-audit-v1")
            problem = input_problem(d, name, root)
            if problem:
                raise LedgerError(f"{name}'s inputs changed while it was running: {problem}; start it again")
            evidence = a.evidence
            if canonical_research:
                report = verify_research_outputs(root, outputs)
                if not evidence:
                    evidence = root / "research/research-evidence.json"
                    if inside(evidence, root) != "research/research-evidence.json":
                        raise LedgerError("research evidence path must stay in research")
                    if any(o["path"] == "research/research-evidence.json" for o in outputs):
                        raise LedgerError("generated research evidence is not a research --output artifact")
                    atomic_write(evidence, report)
            s.update(state="completed", outputs=outputs, finished=now(), invalidated=None,
                     validation=dict(passed=True, evidence=inside(evidence, root), evidence_sha256=sha(evidence)))
            p.save(dict(event="complete", stage=name, outputs=[o["path"] for o in outputs]))
        elif a.command in ("fail", "block"):
            if not a.reason:
                raise LedgerError("--reason is required")
            s.update(state="failed" if a.command == "fail" else "blocked", finished=now(),
                     failure=dict(reason=a.reason, evidence=a.evidence and inside(a.evidence, root)))
            p.save(dict(event=a.command, stage=name, reason=a.reason))
        elif a.command == "reconfigure":
            if not a.config:
                raise LedgerError("--config is required")
            old = d["config"]["sha256"]
            if d.get("initialization_policy")==INITIALIZATION_POLICY:
                previous=verify_initialization(root,d)
                checked=checked_document(a.config,a.capabilities,previous)
                d["config"],d["capabilities"]=pin_checked_config(root,checked)
            else:
                d["config"] = config_from(a.config)
                if a.capabilities:
                    caps = json.loads(Path(a.capabilities).read_text(encoding="utf-8"))
                    d["capabilities"] = dict(ready=caps.get("compatibility", caps.get("capabilities", {})).get("ready"), report=caps)
            p.save(dict(event="reconfigure", previous_config_sha256=old))
        elif a.command == "verify":
            p.save(dict(event="verify"))
        elif a.command == "approve":
            kind = a.args[1] if len(a.args) > 1 else None
            if kind not in ("human-review", "publication") or not a.by:
                raise LedgerError("approve needs human-review|publication and --by")
            key = kind.replace("-", "_")
            if any(st["state"] != "completed" for st in stages.values()):
                raise LedgerError("human gates need every production stage technically completed first")
            if kind == "publication" and d["approvals"]["human_review"]["status"] != "approved":
                raise LedgerError("publication approval needs an approved human review first")
            d["approvals"][key] = dict(status="rejected" if a.reject else "approved", by=a.by, at=now(), notes=a.notes)
            p.save(dict(event="approve", gate=kind, status=d["approvals"][key]["status"]))
        return dict(project=str(root), stages={n: st["state"] for n, st in stages.items()}, approvals=d["approvals"])


if __name__ == "__main__":
    try:
        print(json.dumps(main(sys.argv[1:]), ensure_ascii=True, indent=2))
    except LedgerError as error:
        print(f"[project] {error}", file=sys.stderr)
        sys.exit(1)
