"""Immutable local lesson storage. Evidence references are not authenticated reviews."""
import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile

PACKAGE = Path(__file__).resolve().parents[1]
MAX_RECORD = 64 * 1024
MAX_REVISIONS = 1000
MAX_SCAN = 2000
MAX_ATTESTATIONS = 100
ID = re.compile(r"[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*", re.ASCII)
VERSION = re.compile(r"(?:0|[1-9][0-9]{0,5})\.(?:0|[1-9][0-9]{0,5})\.(?:0|[1-9][0-9]{0,5})")
FIELDS = {"schema", "schema_version", "id", "version", "stage", "kind",
          "observation", "cause", "cause_status", "correction", "outcome",
          "applicability", "evidence", "limitations", "supersedes"}
STAGES = {"research", "script", "narration", "creative-plan",
          "visual-production", "sound", "review-delivery"}


class LessonError(ValueError):
    pass


def require(condition, message):
    if not condition:
        raise LessonError(message)


def canonical(value):
    return (json.dumps(value, sort_keys=True, ensure_ascii=False, allow_nan=False,
                       separators=(",", ":")) + "\n").encode("utf-8")


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def identity(id, version):
    require(isinstance(id, str) and len(id) <= 80 and ID.fullmatch(id), "invalid lesson id")
    require(isinstance(version, str) and VERSION.fullmatch(version), "invalid lesson version")
    return f"lesson-{id}@{version}"


def sha_valid(value):
    return isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value)


def text(value, limit=2000):
    return isinstance(value, str) and 0 < len(value.strip()) and len(value) <= limit and "\x00" not in value


def choice(value, allowed):
    return isinstance(value, str) and value in allowed


def token(value):
    return isinstance(value, str) and len(value) <= 80 and ID.fullmatch(value)


def safe_artifact(value):
    # Portable project-relative references only; no Windows drives, ADS, device names,
    # traversal, backslashes or ambiguous trailing spaces/dots.
    if not text(value, 500) or "\\" in value or any(ord(c) < 32 or c in ':*?"<>|' for c in value):
        return False
    for part in value.split("/"):
        if not part or part in {".", ".."} or part.endswith((" ", ".")):
            return False
        if re.fullmatch(r"(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])", part.split(".")[0], re.I):
            return False
    return True


def pin(record):
    return {k: record[k] for k in ("id", "version")} | {"sha256": digest(canonical(record))}


def validate(record):
    require(isinstance(record, dict) and set(record) == FIELDS, "invalid lesson fields")
    require(record["schema"] == "video-creator.lesson" and
            type(record["schema_version"]) is int and record["schema_version"] == 1, "unsupported lesson schema")
    identity(record["id"], record["version"])
    require(choice(record["stage"], STAGES), "invalid stage")
    require(choice(record["kind"], {"success","failure","feedback"}), "invalid lesson kind")
    require(text(record["observation"]) and text(record["limitations"]), "observation and limitations required")
    for k in ("cause", "correction", "outcome"):
        require(record[k] is None or text(record[k]), "invalid " + k)
    require(choice(record["cause_status"], {"unknown","hypothesis","supported"}), "invalid cause status")
    require((record["cause"] is None) == (record["cause_status"] == "unknown"), "cause status inconsistent")
    app = record["applicability"]
    require(isinstance(app, dict) and set(app) == {"required","excludes","tags"}, "invalid applicability")
    for k,v in app.items():
        require(isinstance(v,list) and len(v)<=32 and all(token(x) for x in v), "invalid context tokens")
        require(len(set(v)) == len(v), "duplicate context token")
    require(not set(app["required"]) & set(app["excludes"]), "contradictory applicability")
    evidence = record["evidence"]
    require(isinstance(evidence,list) and len(evidence)<=16, "invalid evidence list")
    for e in evidence:
        require(isinstance(e,dict) and set(e)=={"project_id","artifact","sha256","kind","summary"}, "invalid evidence fields")
        require(isinstance(e["project_id"],str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}",e["project_id"]), "invalid evidence project id")
        require(safe_artifact(e["artifact"]) and sha_valid(e["sha256"]), "invalid evidence path or hash")
        require(choice(e["kind"], {"measurement","artifact","agent-assessment","owner-feedback","native-review"}), "invalid evidence kind")
        require(text(e["summary"]), "invalid evidence summary")
    require(record["cause_status"] != "supported" or bool(evidence), "supported cause requires evidence")
    prior = record["supersedes"]
    if prior is not None:
        require(isinstance(prior,dict) and set(prior)=={"id","version","sha256"}, "invalid predecessor pin")
        identity(prior["id"],prior["version"])
        require(prior["id"] == record["id"] and sha_valid(prior["sha256"]), "invalid predecessor identity")
        require(tuple(map(int,prior["version"].split("."))) < tuple(map(int,record["version"].split("."))), "revision must increase")
    require(len(canonical(record)) <= MAX_RECORD, "lesson exceeds record bound")
    return record


def parse(raw):
    def unique(pairs):
        out={}
        for k,v in pairs:
            require(k not in out, "duplicate JSON key")
            out[k]=v
        return out
    return validate(json.loads(raw.decode("utf-8"), object_pairs_hook=unique))


def read(path):
    require(not path.is_symlink() and path.is_file(), "missing or unsafe lesson file")
    with path.open("rb") as f:
        raw=f.read(MAX_RECORD+1)
    require(len(raw)<=MAX_RECORD,"lesson exceeds record bound")
    return raw


def overlaps(a,b):
    return a.is_relative_to(b) or b.is_relative_to(a)


class Registry:
    def __init__(self, root=None):
        base=Path(os.environ.get("APPDATA") or os.environ.get("XDG_CONFIG_HOME") or Path.home()/".config")/"video-creator"
        selected=Path(root or os.environ.get("VC_KNOWLEDGE") or base/"knowledge").expanduser()
        require(not selected.is_symlink(),"unsafe knowledge root")
        self.root=selected.resolve()
        assets=Path(os.environ.get("VC_ASSETS") or base/"source-assets").expanduser().resolve()
        prefs=Path(os.environ.get("VC_PREFERENCES") or base/"preferences.json").expanduser().resolve()
        require(not any(overlaps(self.root,p) for p in (PACKAGE,assets,prefs)), "knowledge must be separate from package, assets and preferences")
        for p in (self.root,*self.root.parents,*PACKAGE.parents):
            if (p/".git").exists() or (p/"project.json").exists():
                require(not overlaps(self.root,p),"knowledge must be outside repositories and projects")

    def path(self,id,version):
        p=self.root/(identity(id,version)+".json")
        require(not p.is_symlink() and p.resolve().parent==self.root,"unsafe lesson path")
        return p

    @contextmanager
    def writer(self):
        self.root.mkdir(parents=True,exist_ok=True)
        lock=self.root/".write-lock"
        try:
            fd=os.open(lock,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
        except FileExistsError:
            raise LessonError("writer active or interrupted; inspect lock before recovery") from None
        try:
            with os.fdopen(fd,"w") as f:
                f.write(str(os.getpid())+"\n")
            yield
        finally:
            lock.unlink()

    def load(self,id,version,expected_sha=None):
        raw=read(self.path(id,version))
        record=parse(raw)
        require((record["id"],record["version"])==(id,version),"lesson identity mismatch")
        require(raw==canonical(record),"noncanonical lesson record")
        sha=digest(raw)
        require(expected_sha is None or sha==expected_sha,"lesson digest mismatch")
        return record,sha

    def chain(self,id):
        identity(id,"0.0.0")
        records=[]
        for path in self.root.glob(f"lesson-{id}@*.json"):
            version=path.stem.split("@",1)[1]
            # Reviews share the lesson prefix but are not lesson revisions.
            if ".review-" in version:
                continue
            require(len(records)<MAX_REVISIONS,"revision scan bound exceeded")
            records.append(self.load(id,version))
        records.sort(key=lambda x:tuple(map(int,x[0]["version"].split("."))))
        previous=None
        for record,sha in records:
            require(record["supersedes"]==previous,"broken or branching revision chain")
            previous=pin(record)
        return records

    def add(self,record):
        validate(record)
        raw=canonical(record)
        with self.writer():
            path=self.path(record["id"],record["version"])
            require(not path.exists(),"immutable lesson already exists")
            history=self.chain(record["id"])
            require(len(history)<MAX_REVISIONS,"revision scan bound exceeded")
            prior=pin(history[-1][0]) if history else None
            require(record["supersedes"]==prior,"stale or missing predecessor pin")
            fd,tmp=tempfile.mkstemp(dir=self.root,prefix=".lesson-",suffix=".tmp")
            try:
                with os.fdopen(fd,"wb") as f:
                    f.write(raw); f.flush(); os.fsync(f.fileno())
                require(not path.exists() and not path.is_symlink(),"immutable lesson already exists")
                os.replace(tmp,path)
            finally:
                if os.path.exists(tmp):
                    os.unlink(tmp)
        return self.show(record["id"],record["version"],digest(raw))

    def review_history(self,id,version,sha):
        prefix=identity(id,version)+".review-"
        paths=[]
        for path in self.root.glob(prefix+"*.json"):
            require(len(paths)<MAX_ATTESTATIONS,"review scan bound exceeded")
            paths.append(path)
        history=[]
        prior=None
        for i,path in enumerate(sorted(paths),1):
            require(path.name==prefix+f"{i:06d}.json","invalid review sequence")
            raw=read(path)
            data=json.loads(raw.decode("utf-8"))
            require(isinstance(data,dict) and set(data)=={"schema","sequence","lesson","decision","reviewer","evidence","limitations","previous_sha256"},"invalid review fields")
            require(data["schema"]=="video-creator.lesson-review" and type(data["sequence"]) is int and data["sequence"]==i,"invalid review schema")
            require(data["lesson"]=={"id":id,"version":version,"sha256":sha},"review lesson pin mismatch")
            require(data["previous_sha256"]==prior and raw==canonical(data),"invalid review chain")
            require(choice(data["decision"],{"supported","rejected","withdrawn"}) and
                    text(data["reviewer"],100) and text(data["evidence"]) and text(data["limitations"]),"invalid review content")
            prior=digest(raw)
            history.append({"attestation":data,"sha256":prior})
        return history

    def review(self,id,version,expected_sha,decision,reviewer,evidence,limitations,expected_previous=None):
        require(sha_valid(expected_sha),"exact lesson pin required")
        require(expected_previous is None or sha_valid(expected_previous),"invalid previous review pin")
        require(choice(decision,{"supported","rejected","withdrawn"}),"invalid review decision")
        require(text(reviewer,100) and text(evidence) and text(limitations),"specific review evidence and limitations required")
        with self.writer():
            record,sha=self.load(id,version,expected_sha)
            self.chain(id)
            history=self.review_history(id,version,sha)
            prior=history[-1]["sha256"] if history else None
            require(prior==expected_previous,"stale review pin")
            require(len(history)<MAX_ATTESTATIONS,"review scan bound exceeded")
            if decision=="supported":
                require(record["correction"] is not None and bool(record["evidence"]) and record["cause_status"]!="hypothesis",
                        "support requires a correction, evidence and no unresolved cause hypothesis")
            seq=len(history)+1
            data=dict(schema="video-creator.lesson-review",sequence=seq,lesson=pin(record),
                      decision=decision,reviewer=reviewer,evidence=evidence,limitations=limitations,previous_sha256=prior)
            path=self.root/(identity(id,version)+f".review-{seq:06d}.json")
            require(not path.exists() and not path.is_symlink(),"immutable review already exists")
            fd,tmp=tempfile.mkstemp(dir=self.root,prefix=".review-",suffix=".tmp")
            try:
                with os.fdopen(fd,"wb") as f:
                    f.write(canonical(data)); f.flush(); os.fsync(f.fileno())
                require(not path.exists() and not path.is_symlink(),"immutable review already exists")
                os.replace(tmp,path)
            finally:
                if os.path.exists(tmp): os.unlink(tmp)
        return self.show(id,version,expected_sha)

    def describe(self,record,sha):
        history=self.review_history(record["id"],record["version"],sha)
        latest=history[-1] if history else None
        status=latest["attestation"]["decision"] if latest else "candidate"
        if status=="supported":
            require(record["correction"] is not None and bool(record["evidence"]) and record["cause_status"]!="hypothesis",
                    "unsupported lesson review content")
        return dict(record=record,sha256=sha,status=status,evidence_verified=False,review=latest)

    def search(self,context,stage=None,include_candidates=False,limit=20):
        require(isinstance(context,list) and len(context)<=64 and all(token(x) for x in context),"invalid search context")
        require(stage is None or choice(stage,STAGES),"invalid stage")
        require(type(limit) is int and 1<=limit<=100,"limit must be 1..100")
        ctx=set(context)
        ids=set()
        count=0
        for path in self.root.glob("lesson-*@*.json"):
            count+=1
            require(count<=MAX_SCAN,"knowledge scan bound exceeded")
            parts=path.stem.removeprefix("lesson-").split("@")
            require(len(parts)==2,"invalid lesson filename")
            if ".review-" in parts[1]: continue
            identity(*parts)
            ids.add(parts[0])
        matches=[]
        for id in sorted(ids):
            entries=[self.describe(r,s) for r,s in self.chain(id)]
            # New supported revisions replace older ones. A withdrawal or rejection
            # of a previously supported revision must not resurrect obsolete advice.
            selected=None
            for entry in entries:
                r=entry["record"]
                hist=self.review_history(id,r["version"],entry["sha256"])
                if any(h["attestation"]["decision"]=="supported" for h in hist):
                    selected=entry if entry["status"]=="supported" else None
                elif entry["status"]=="withdrawn":
                    selected=None
            candidates=[selected] if selected else []
            if include_candidates:
                candidates.extend(e for e in entries if e["status"]=="candidate")
            for entry in candidates:
                r=entry["record"]; app=r["applicability"]
                if stage is not None and stage!=r["stage"]: continue
                if not set(app["required"])<=ctx or set(app["excludes"])&ctx: continue
                # Empty required tokens are allowed for explicit broad lessons.
                score=len(set(app["required"]))+len(set(app["tags"])&ctx)
                matches.append(dict(**entry,context_score=score))
        matches.sort(key=lambda x:(x["status"]!="supported",-x["context_score"],x["record"]["id"],x["record"]["version"]))
        # No semantic contradiction detector: preserve separate records and require editorial comparison.
        return dict(matches=matches[:limit],total_matches=len(matches),truncated=len(matches)>limit,
                    limitations=["Review identity and evidence are caller assertions; artifact bytes not verified.",
                                 "Token matching is not semantic reasoning. Compare potentially conflicting lessons before reuse."])

    def show(self,id,version,expected_sha=None):
        record,sha=self.load(id,version,expected_sha)
        self.chain(id)
        return self.describe(record,sha)


def verify_evidence(record, project):
    """Verify local byte pins for one explicitly supplied quiescent project.
    No registry mutation, automatic support, semantic or artistic judgment."""
    validate(record)
    # Reuse the same conservative file/path checks used by retention tools.
    # Python isolated mode does not add the script directory to sys.path.
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    try:
        from artifact_inventory import digest as file_digest, document, linked, portable
    finally:
        sys.path.pop(0)
    root = Path(os.path.abspath(project))
    for p in (root, *root.parents):
        require(not linked(p.lstat()), "linked project root or ancestor")
    require(root.resolve() == root and not overlaps(root, PACKAGE)
            and not (root / ".git").exists(), "unsafe project root")
    require(not (root / "project.lock").exists(), "project writer active or interrupted")
    ledger, ledger_sha = document(root / "project.json")
    require(isinstance(ledger, dict) and ledger.get("schema") == "video-creator.project"
            and type(ledger.get("version")) is int and ledger["version"] == 1
            and isinstance(ledger.get("id"), str) and bool(ledger["id"]),
            "unsupported project identity")
    rows = []
    for e in record["evidence"]:
        row = dict(project_id=e["project_id"], artifact=e["artifact"], expected_sha256=e["sha256"])
        if e["project_id"] != ledger["id"]:
            rows.append(dict(row, status="different-project"))
            continue
        try:
            parts = portable(e["artifact"]).split("/")
            current = root
            for part in parts[:-1]:
                current = current / part
                require(not linked(current.lstat()) and current.is_dir(), "unsafe evidence directory")
            actual, size = file_digest(current / parts[-1])
            rows.append(dict(row, status="matched" if actual == e["sha256"] else "mismatch",
                             actual_sha256=actual, bytes=size))
        except FileNotFoundError:
            rows.append(dict(row, status="missing"))
        except (OSError, ValueError) as exc:
            rows.append(dict(row, status="unverified", reason=str(exc)))
    require(not (root / "project.lock").exists()
            and file_digest(root / "project.json")[0] == ledger_sha,
            "project changed during verification")
    passed = bool(rows) and all(row["status"] == "matched" for row in rows)
    return dict(schema="video-creator.lesson-evidence-check", version=1,
                lesson=pin(record), project_id=ledger["id"], project_sha256=ledger_sha,
                passed=passed, checks=rows,
                limitations=["Byte-pin verification only; caller must stop all project writers.",
                             "No verification of factual claims, artistic quality, reviewer identity or provenance.",
                             "No registry or project changes; multiple-project lessons need separate evidence review."])


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root")
    sub=parser.add_subparsers(dest="command",required=True)
    sub.add_parser("add").add_argument("file",type=Path)
    show=sub.add_parser("show")
    show.add_argument("id"); show.add_argument("version"); show.add_argument("--sha256")
    review=sub.add_parser("review")
    review.add_argument("id"); review.add_argument("version"); review.add_argument("--sha256",required=True)
    review.add_argument("--decision",required=True,choices=["supported","rejected","withdrawn"])
    review.add_argument("--reviewer",required=True); review.add_argument("--evidence",required=True)
    review.add_argument("--limitations",required=True); review.add_argument("--previous-sha256")
    verify=sub.add_parser("verify-evidence")
    verify.add_argument("id"); verify.add_argument("version"); verify.add_argument("--sha256",required=True)
    verify.add_argument("--project",type=Path,required=True)
    search=sub.add_parser("search")
    search.add_argument("--context",action="append",default=[]); search.add_argument("--stage",choices=sorted(STAGES))
    search.add_argument("--include-candidates",action="store_true"); search.add_argument("--limit",type=int,default=20)
    args=parser.parse_args()
    try:
        registry=Registry(args.root)
        if args.command=="add": result=registry.add(parse(read(args.file)))
        elif args.command=="show": result=registry.show(args.id,args.version,args.sha256)
        elif args.command=="review": result=registry.review(args.id,args.version,args.sha256,args.decision,args.reviewer,args.evidence,args.limitations,args.previous_sha256)
        elif args.command=="verify-evidence":
            require(sha_valid(args.sha256),"exact lesson pin required")
            result=verify_evidence(registry.show(args.id,args.version,args.sha256)["record"],args.project)
        else: result=registry.search(args.context,args.stage,args.include_candidates,args.limit)
        print(json.dumps(result,ensure_ascii=True,indent=2,allow_nan=False))
    except (ValueError,OSError) as error:
        print(f"knowledge: {error}",file=sys.stderr)
        return 1
    return 1 if args.command=="verify-evidence" and not result["passed"] else 0


if __name__=="__main__":
    sys.exit(main())
