"""Local channel editorial queue. The host researches; this tool validates and persists its evidence.

No network requests, paid APIs, automatic uploads, or claimed audience measurements.
"""
import argparse
import csv
import tempfile
from datetime import datetime, timezone, timedelta
import json
import hashlib
import os
from pathlib import Path
import re
import sqlite3
import sys
import unicodedata
from urllib.parse import urlsplit
import uuid

PACKAGE = Path(__file__).resolve().parents[1]
LOCALES = {"en-IN", "hi-IN", "kn-IN", "ta-IN", "te-IN"}
PLATFORMS = {"youtube", "youtube_shorts", "instagram", "facebook", "tiktok", "x", "linkedin"}
SEARCH_PLATFORMS = {"web", "youtube", "instagram"}
STAGES = {"research","script","narration","creative-plan","visual-production","sound","review-delivery"}
WEIGHTS = {"curiosity": 15, "timeliness": 15, "evidence": 20, "coverage_gap": 20, "public_value": 20, "visual_feasibility": 10}
# Preserve the existing scope vocabulary for stored records. Ranking is
# national, not the specificity of the location label.
GEOGRAPHIC_RANK = {"bengaluru": 0, "karnataka": 0, "india": 0, "worldwide": 1}
COVERAGE_STATUS = ("limited", "undercovered-development")
EDITORIAL_POLICY = "india-first-public-interest-v4"
EDITORIAL_TZ = timezone(timedelta(hours=5, minutes=30))
ACTIVE = ("reserved", "in-production")


def now():
    return datetime.now(timezone.utc)


def stamp():
    return now().isoformat(timespec="seconds")


def default_db():
    return Path(os.environ.get("APPDATA") or os.environ.get("XDG_CONFIG_HOME") or Path.home()/".config")/"video-creator"/"channel"/"editorial.sqlite3"


def fail(s):
    raise ValueError(s)


def note(v, label, limit=2000):
    if not isinstance(v, str) or not v.strip() or len(v) > limit:
        fail("missing or oversized "+label)
    return v.strip()


def doc(p):
    if p.stat().st_size > 4*1024*1024:
        fail("JSON input exceeds bound")
    return json.loads(p.read_text(encoding="utf-8-sig"))


def digest(p):
    h=hashlib.sha256()
    with p.open("rb") as f:
        for b in iter(lambda:f.read(1024*1024),b""):
            h.update(b)
    return h.hexdigest()


def url(v, hosts=None, specific=True):
    note(v,"URL",2000)
    u=urlsplit(v)
    if u.scheme!="https" or not u.hostname or u.username or u.password or (specific and u.path in ("","/")) or (hosts and u.hostname.lower().removeprefix("www.") not in hosts):
        fail("invalid direct HTTPS URL")
    return v


def timestamp(v):
    t=datetime.fromisoformat(v.replace("Z","+00:00"))
    if t.tzinfo is None or t>now()+timedelta(minutes=5):
        fail("timestamp needs timezone and must not be in the future")
    return t


def norm(v):
    return " ".join(re.findall(r"[^\W_]+",unicodedata.normalize("NFKC",v).casefold(),re.UNICODE))


def identity(v):
    return re.sub(r"[\s_-]+","-",note(v,"concept_key",160).lower()).strip("-")


def labels(c):
    return {norm(c["question"]),*(norm(x) for x in c.get("aliases",[]))}-{""}


def similar(a,b):
    if a["concept_key"]==b["concept_key"] or labels(a)&labels(b):
        return "same concept key or normalized question/alias"
    for x in labels(a):
        for y in labels(b):
            u,v=set(x.split()),set(y.split())
            if min(len(u),len(v))>=4 and len(u&v)/len(u|v)>=.8:
                return "high lexical overlap; review as a possible duplicate"
    return None


def event_time(v):
    t=datetime.fromisoformat(note(v,"event_at",80).replace("Z","+00:00"))
    if t.tzinfo is None: fail("event_at requires timezone")
    return t

def timely_tier(c, clock=None):
    clock=clock or now()
    if c.get("kind")!="current": return 2
    t=event_time(c["event_at"])
    local=clock.astimezone(EDITORIAL_TZ)
    day=t.astimezone(EDITORIAL_TZ).date()
    if t < clock-timedelta(days=7) or t > clock+timedelta(days=7): return 3
    if t>=clock-timedelta(hours=24) and day<=local.date()+timedelta(days=1): return 0
    return 1

def editorial_rank(c):
    """Current stories first; then event geography, freshness, and stored priority.
    Geography describes the event or concrete affected community, not narrator locale.
    """
    tier = timely_tier(c)
    return (0 if tier < 2 else 1, GEOGRAPHIC_RANK[c["geographic_scope"]], tier)


def validate_candidate(c):
    if not isinstance(c,dict) or c.get("schema")!="video-creator.discovery-candidate" or c.get("version")!=1:
        fail("invalid candidate schema")
    c=json.loads(json.dumps(c,ensure_ascii=False))
    c["concept_key"]=identity(c.get("concept_key"))
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*",c["concept_key"]):
        fail("use a stable cross-language ASCII concept key")
    for key in ("question","angle","category","hook","payoff","visual_plan","limitations"):
        note(c.get(key),key)
    if c.get("geographic_scope") not in GEOGRAPHIC_RANK:
        fail("geographic_scope must be bengaluru, karnataka, india or worldwide")
    for key in ("event_location","geography_basis","public_value_reason","coverage_gap_reason"):
        note(c.get(key),key)
    if c.get("coverage_status") not in COVERAGE_STATUS:
        fail("autonomous stories require limited coverage or a documented undercovered development")
    aliases=c.get("aliases",[])
    if not isinstance(aliases,list) or len(aliases)>20:
        fail("aliases must be a bounded list")
    for a in aliases: note(a,"alias",300)
    c["aliases"]=aliases
    if c.get("kind") not in ("evergreen","current","seasonal"):
        fail("kind must be evergreen, current or seasonal")
    expiry=timestamp(c["checked_at"])+timedelta(days=1 if c["kind"]=="current" else 14)
    if c["kind"]=="current":
        t=event_time(c.get("event_at"))
        if c.get("event_status") not in ("occurred","ongoing","scheduled"): fail("current event status required")
        if c["event_status"]!="scheduled" and t>now(): fail("future event cannot be reported as occurred or ongoing")
        if c["event_status"]=="scheduled" and t<=now(): fail("scheduled event time passed; verify outcome and refresh")
        if timely_tier(c)==3: fail("current event outside seven-day discovery window")
        note(c.get("event_date_basis"),"event date/time precision and source")
        note(c.get("fresh_development"),"actual fresh development")
        if c["event_status"]=="scheduled": expiry=min(expiry,t)
    else:
        note(c.get("fallback_reason"),"evergreen/seasonal fallback or explicit editorial request")
    if expiry<=now():
        fail("coverage research is stale; refresh before queueing")
    evidence=c.get("sources")
    if not isinstance(evidence,list) or not 2<=len(evidence)<=12:
        fail("at least two actual research sources required")
    urls=set()
    for row in evidence:
        u=url(row["url"])
        if u in urls: fail("duplicate source URL")
        urls.add(u)
        for k in ("title","finding","publisher"): note(row.get(k),k)
        if row.get("role") not in ("primary","independent","context"):
            fail("source role required")
        timestamp(row["accessed_at"])
    if not any(s["role"]=="primary" for s in evidence) or not any(s["role"]=="independent" for s in evidence):
        fail("primary evidence and independent corroboration required")
    if len({norm(s["publisher"]) for s in evidence})<2:
        fail("independent publisher required")
    checks=c.get("coverage_checks")
    if not isinstance(checks,list) or not 4<=len(checks)<=30:
        fail("bounded actual coverage searches required")
    good={k:set() for k in SEARCH_PLATFORMS}
    for row in checks:
        platform=row.get("platform")
        if platform not in SEARCH_PLATFORMS or row.get("status") not in ("checked","unavailable"):
            fail("invalid search platform/status")
        note(row.get("query"),"query",500); note(row.get("language"),"search language",50)
        note(row.get("observation"),"coverage observation")
        checked=timestamp(row["checked_at"])
        if checked<now()-timedelta(days=1 if c["kind"]=="current" else 14):
            fail("stale individual coverage search")
        results=row.get("results")
        if not isinstance(results,list) or len(results)>12:
            fail("record a bounded sample of actual results, even when empty")
        if row["status"]=="unavailable" and results:
            fail("unavailable search cannot have observed results")
        for result in results:
            url(result["url"])
            note(result.get("title"),"result title",500)
            note(result.get("comparison"),"how existing coverage compares")
        if row["status"]=="checked":
            good[platform].add(norm(row["query"]))
    if len(good["web"])<2 or len(good["youtube"])<2:
        fail("at least two distinct successful web and YouTube queries required; blocked access is not evidence of absence")
    audience=c.get("audience")
    if not isinstance(audience,dict) or audience.get("locale") not in LOCALES:
        fail("supported audience locale required")
    for k in ("segment","geography","need","rationale","distribution_strategy"):
        note(audience.get(k),"audience "+k)
    signals=audience.get("signals")
    if not isinstance(signals,list) or not 1<=len(signals)<=12:
        fail("at least one observed audience signal required")
    for row in signals:
        url(row["url"])
        note(row.get("observation"),"audience observation")
        timestamp(row["accessed_at"])
    platform_plans=audience.get("platforms")
    if not isinstance(platform_plans,dict) or not {"youtube","instagram"}<=set(platform_plans) or not set(platform_plans)<=PLATFORMS:
        fail("YouTube and Instagram audience treatments required")
    for k,row in platform_plans.items():
        if not isinstance(row,dict): fail("audience.platforms."+k+" must be an object")
        # Lists of actual search terms are equivalent authored metadata.
        terms=row.get("discovery_terms")
        if isinstance(terms,list):
            if not terms or len(terms)>50 or any(not isinstance(t,str) or not t.strip() for t in terms):
                fail("audience.platforms."+k+".discovery_terms must contain nonempty strings")
            row["discovery_terms"]="; ".join(t.strip() for t in terms)
        for field in ("format","positioning","discovery_terms"):
            note(row.get(field),"audience.platforms."+k+"."+field)
    score=c.get("assessment")
    if not isinstance(score,dict) or set(score)!=set(WEIGHTS):
        fail("all weighted editorial criteria required")
    for key,row in score.items():
        if not isinstance(row,dict) or type(row.get("value")) is not int or not 0<=row["value"]<=5:
            fail("score must be an integer 0-5")
        note(row.get("reason"),key+" assessment")
    for key in ("public_value","evidence","coverage_gap","visual_feasibility"):
        if score[key]["value"] < 3:
            fail("autonomous discovery requires credible " + key + " (at least 3/5 with actual evidence)")
    c["priority"]=round(sum(score[k]["value"]*w/5 for k,w in WEIGHTS.items()),1)
    c["editorial_policy"]=EDITORIAL_POLICY
    c["expires_at"]=expiry.isoformat(timespec="seconds")
    c["novelty_scope"]="Undercovered-angle hypothesis from recorded searches only; not global uniqueness."
    return c


def connect(path):
    path=path.resolve()
    if path.is_relative_to(PACKAGE):
        fail("editorial database must live outside installed skill")
    path.parent.mkdir(parents=True,exist_ok=True)
    db=sqlite3.connect(path,timeout=15,isolation_level=None)
    db.row_factory=sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA busy_timeout=15000")
    db.executescript("""
    CREATE TABLE IF NOT EXISTS topics(
      id TEXT PRIMARY KEY, concept TEXT NOT NULL UNIQUE, candidate TEXT NOT NULL,
      status TEXT NOT NULL, priority REAL NOT NULL, added TEXT NOT NULL,
      updated TEXT NOT NULL, project TEXT, project_id TEXT, proof TEXT, reason TEXT);
    DROP INDEX IF EXISTS one_active;
    CREATE INDEX IF NOT EXISTS active_topics ON topics(status,updated,id);
    CREATE UNIQUE INDEX IF NOT EXISTS unique_project ON topics(project) WHERE project IS NOT NULL;
    CREATE TABLE IF NOT EXISTS publications(
      topic_id TEXT NOT NULL REFERENCES topics(id), platform TEXT NOT NULL, url TEXT NOT NULL UNIQUE,
      recorded_at TEXT NOT NULL, PRIMARY KEY(topic_id,platform,url));
    CREATE TABLE IF NOT EXISTS events(
      id INTEGER PRIMARY KEY, topic_id TEXT, action TEXT NOT NULL, at TEXT NOT NULL, detail TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    """)
    return db


def event(db,id,action,detail):
    db.execute("INSERT INTO events(topic_id,action,at,detail) VALUES(?,?,?,?)",(id,action,stamp(),json.dumps(detail,ensure_ascii=False)))


def row(db,id):
    r=db.execute("SELECT * FROM topics WHERE id=?",(id,)).fetchone()
    if not r: fail("unknown topic id")
    return r


def full(db,r):
    v=dict(r)
    v["candidate"]=json.loads(v["candidate"])
    v["proof"]=json.loads(v["proof"]) if v["proof"] else None
    v["publications"]=[dict(p) for p in db.execute("SELECT platform,url,recorded_at FROM publications WHERE topic_id=? ORDER BY recorded_at",(v["id"],))]
    return v


def explicit_identity(c):
    c={k:c[k] for k in ("concept_key","question","aliases") if k in c}
    c["concept_key"]=identity(c["concept_key"])
    note(c.get("question"),"question")
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*",c["concept_key"]):
        fail("invalid concept key")
    if not isinstance(c.get("aliases",[]),list) or len(c.get("aliases",[]))>20:
        fail("invalid aliases")
    for a in c.get("aliases",[]): note(a,"alias",300)
    return c


def duplicate(db,c):
    for old in db.execute("SELECT * FROM topics"):
        why=similar(c,json.loads(old["candidate"]))
        if why:
            return {"accepted":False,"existing_id":old["id"],"status":old["status"],"reason":why}
    return None


def add(db,c,history=False):
    if history:
        c=explicit_identity(c)
        c["priority"]=0
        c["history_origin"]="owner-declared; not verified by project QA"
    else:
        c=validate_candidate(c)
    overlap=duplicate(db,c)
    if overlap: return overlap
    id=uuid.uuid4().hex[:16]
    status="created" if history else "queued"
    db.execute("INSERT INTO topics(id,concept,candidate,status,priority,added,updated,proof) VALUES(?,?,?,?,?,?,?,?)",
               (id,c["concept_key"],json.dumps(c,ensure_ascii=False),status,c["priority"],stamp(),stamp(),json.dumps({"origin":"owner-declared"}) if history else None))
    event(db,id,"import-history" if history else "add",c)
    return {"accepted":True,"id":id,"status":status,"priority":c["priority"]}


def current_candidate(c):
    # Older editorial assessments must be refreshed, not silently reweighted.
    return (c.get("editorial_policy")==EDITORIAL_POLICY and c.get("geographic_scope") in GEOGRAPHIC_RANK and timestamp_future(c["expires_at"])>now() and timely_tier(c)<3)


def ranked(db):
    rows=[]
    for r in db.execute("SELECT * FROM topics WHERE status='queued' ORDER BY priority DESC, added, id"):
        if current_candidate(json.loads(r["candidate"])):
            rows.append(r)
    return sorted(rows,key=lambda r: editorial_rank(json.loads(r['candidate'])))


def startup_summary(path,topic=None,limit=12):
    """Read-only compact navigation. Full candidate evidence remains in the queue."""
    path=Path(path).expanduser().resolve()
    if path.is_relative_to(PACKAGE):
        fail("editorial database must live outside installed skill")
    result=dict(path=str(path),exists=path.exists(),accounts={},active=[],fresh=[],recent=[],matches=[],
                counts=dict(active=0,fresh=0,stale=0,blocked=0,created=0,published=0),
                limitation="Bounded navigation only; refresh live discovery and perform full duplicate checks before reservation/creation.")
    if not result["exists"]:
        return result
    db=sqlite3.connect(path.as_uri()+"?mode=ro",uri=True,timeout=15,isolation_level=None)
    db.row_factory=sqlite3.Row
    try:
        db.execute("BEGIN")
        def compact(r):
            c=json.loads(r["candidate"])
            return dict(id=r["id"],concept=r["concept"],status=r["status"],question=c.get("question"),
                        geographic_scope=c.get("geographic_scope"),project=r["project"],project_id=r["project_id"],
                        checked_at=c.get("checked_at"),reason=r["reason"])
        rows=list(db.execute("SELECT * FROM topics ORDER BY updated DESC,id"))
        active=list(db.execute("SELECT * FROM topics WHERE status IN ('reserved','in-production') ORDER BY updated,id"))
        fresh=ranked(db)
        result["accounts"]=dict(db.execute("SELECT key,value FROM settings"))
        result["counts"].update(active=len(active),fresh=len(fresh),
            stale=sum(r["status"]=="queued" for r in rows)-len(fresh),
            **{s:sum(r["status"]==s for r in rows) for s in ("blocked","created","published")})
        result["active"]=[compact(r) for r in active[:limit]]
        result["fresh"]=[compact(r) for r in fresh[:limit]]
        result["recent"]=[compact(r) for r in rows[:limit]]
        if topic:
            matches=[r for r in rows if norm(topic) in {norm(x) for x in [json.loads(r["candidate"]).get("question",""),*json.loads(r["candidate"]).get("aliases",[])]}]
            result["matches"]=[compact(r) for r in matches[:limit]]
            result["exact_match_count"]=len(matches)
        return result
    finally:
        db.close()


def timestamp_future(v):
    return datetime.fromisoformat(v)


def set_status(db,r,status,reason=None):
    db.execute("UPDATE topics SET status=?,reason=?,updated=? WHERE id=?",(status,reason,stamp(),r["id"]))
    event(db,r["id"],status,{"reason":reason})


def inside(root,rel):
    if not isinstance(rel,str) or not rel or "\\" in rel or ":" in rel or any(x in ("",".","..") for x in rel.split("/")):
        fail("unsafe project-relative path")
    path=root.joinpath(*rel.split("/"))
    if path.resolve()!=path or not path.is_relative_to(root):
        fail("linked or escaping project path")
    return path


def load_project(path):
    root=Path(path).resolve()
    if root.is_relative_to(PACKAGE): fail("project inside skill")
    d=doc(root/"project.json")
    if d.get("schema")!="video-creator.project" or d.get("version")!=1 or set(d.get("stages",{}))!=STAGES:
        fail("invalid production ledger")
    topic=d["topic"]
    file=inside(root,topic["path"])
    if digest(file)!=topic["sha256"]: fail("topic pin changed")
    return root,d,file.read_text(encoding="utf-8")


def verify_linked_project(r):
    if not r["project"]: fail("link actual production project first")
    root,d,q=load_project(r["project"])
    if d["id"]!=r["project_id"] or norm(q)!=norm(json.loads(r["candidate"])["question"]):
        fail("linked project identity changed")
    return root,d,q


def admit_project(db,root,d,exclude=None):
    # Refuse copied ledgers with the same project ID at a different path.
    for r in db.execute("SELECT id,project,project_id FROM topics WHERE project_id=? OR project=?",(d["id"],str(root))):
        if r["id"]!=exclude: fail("project identity already associated with another topic")


def proof_for(r):
    root,d,q=verify_linked_project(r)
    if any(s["state"]!="completed" for s in d["stages"].values()):
        fail("all seven canonical stages must be completed")
    outputs={}
    for s in d["stages"].values():
        v=s.get("validation") or {}
        if v.get("evidence") and digest(inside(root,v["evidence"]))!=v.get("evidence_sha256"):
            fail("stale stage validation evidence")
        for o in s["outputs"]:
            path=inside(root,o["path"])
            if digest(path)!=o["sha256"]: fail("stale output "+o["path"])
            outputs[o["path"]]=o["sha256"]
    delivery=d["stages"]["review-delivery"]
    v=delivery["validation"]
    p=inside(root,v["evidence"])
    if digest(p)!=v["evidence_sha256"] or not any(o["path"]==v["evidence"] and o["sha256"]==v["evidence_sha256"] for o in delivery["outputs"]): fail("QA evidence changed or not pinned as delivery output")
    qa=doc(p)
    if qa.get("schema")!="video-creator.qa-report" or qa.get("passed") is not True or qa.get("project")!=d["id"]:
        fail("canonical QA not passed")
    video=qa["deliverables"]["video"]
    f=inside(root,video)
    if outputs.get(video)!=digest(f): fail("canonical video not pinned")
    if f.suffix.lower()!=".mp4": fail("expected MP4")
    return {"origin":"canonical-qa-pinned","project_id":d["id"],"video":video,"sha256":digest(f),"qa_sha256":digest(p),"human_review":d.get("approvals",{}).get("human_review",{}).get("status","pending")}


def channel_url(platform,v,post=False):
    hosts={"youtube":{"youtube.com","youtu.be","m.youtube.com"},"youtube_shorts":{"youtube.com","youtu.be","m.youtube.com"},"instagram":{"instagram.com"},"facebook":{"facebook.com","fb.watch","m.facebook.com"},"tiktok":{"tiktok.com","vm.tiktok.com"},"x":{"x.com","twitter.com"},"linkedin":{"linkedin.com"}}
    url(v,hosts[platform])
    p=urlsplit(v)
    if post and platform.startswith("youtube") and p.hostname!="youtu.be" and not (p.path.startswith(("/shorts/","/live/")) or p.path=="/watch" and "v=" in p.query):
        fail("YouTube publication needs a video URL, not a channel")
    if post and platform=="instagram" and not p.path.startswith(("/p/","/reel/","/tv/")):
        fail("Instagram publication needs a post/reel URL, not a profile")
    return v


def export_queue(db,path):
    path=Path(path).resolve()
    if path.is_relative_to(PACKAGE) or path.suffix.lower()!=".csv":
        fail("export requires an external CSV path")
    path.parent.mkdir(parents=True,exist_ok=True)
    fields=["id","question","category","geographic_scope","event_location","geography_basis","coverage_status","public_value_reason","coverage_gap_reason","kind","event_at","event_status","fresh_development","angle","hook","payoff","priority","status","expires_at","checked_at","locale","source_urls","project","published_urls","reason"]
    def safe(v):
        s=str(v if v is not None else "")
        return "'"+s if s.lstrip().startswith(("=","+","-","@")) else s
    count=0
    pending=None
    try:
        with tempfile.NamedTemporaryFile(mode="w",encoding="utf-8-sig",newline="",dir=path.parent,delete=False) as out:
            pending=Path(out.name)
            writer=csv.DictWriter(out,fieldnames=fields)
            writer.writeheader()
            ordered=ranked(db)
            ids={r["id"] for r in ordered}
            ordered += [r for r in db.execute("SELECT * FROM topics ORDER BY updated DESC,id") if r["id"] not in ids]
            for r in ordered:
                v=full(db,r);c=v["candidate"]
                data={k:c.get(k,"") for k in fields}
                data.update(id=v["id"],priority=v["priority"],status="stale" if v["status"]=="queued" and not current_candidate(c) else v["status"],locale=c.get("audience",{}).get("locale",""),source_urls=" | ".join(x["url"] for x in c.get("sources",[])),project=v["project"],published_urls=" | ".join(x["url"] for x in v["publications"]),reason=v["reason"])
                writer.writerow({k:safe(data[k]) for k in fields})
                count+=1
        pending.replace(path)
    finally:
        if pending is not None and pending.exists(): pending.unlink()
    return {"path":str(path),"rows":count,"format":"Excel-readable UTF-8 CSV","source":"SQLite editorial queue"}

def command(db,a):
    op=a.command
    if op=="configure":
        for k in ("youtube","instagram"):
            v=getattr(a,k)
            if v:
                db.execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",(k,channel_url(k,v)))
        return dict(db.execute("SELECT key,value FROM settings"))
    if op=="export": return export_queue(db,a.output or default_db().with_name("topics.csv"))
    if op=="add": return add(db,doc(a.file))
    if op=="import-history":
        if not a.confirm_owner_report: fail("explicit owner confirmation required for historical import")
        return add(db,doc(a.file),True)
    if op=="check":
        return duplicate(db,explicit_identity(doc(a.file))) or {"accepted":True,"reason":"no local identity or high-overlap match; semantic review still needed"}
    if op=="project-status":
        root,d,q=load_project(a.project)
        candidates=list(db.execute("SELECT * FROM topics WHERE project_id=? OR project=?",(d["id"],str(root))))
        if any(r["project_id"]!=d["id"] or r["project"]!=str(root) for r in candidates): fail("project association conflicts with recorded path or id")
        matches=candidates
        if len(matches)>1: fail("multiple queue entries for project")
        if matches:
            r=matches[0]
            if norm(q)!=norm(json.loads(r["candidate"])["question"]): fail("linked topic identity changed")
            return {"linked":True,"id":r["id"],"status":r["status"],"project_id":d["id"],"project":str(root)}
        overlaps=[{"id":r["id"],"status":r["status"],"project_id":r["project_id"]} for r in db.execute("SELECT * FROM topics") if norm(json.loads(r["candidate"])["question"])==norm(q)]
        return {"linked":False,"project_id":d["id"],"same_question":overlaps,"next":"Do not mark another project created; link or track this exact production only through the existing queue policy."}
    if op=="track":
        c=explicit_identity(doc(a.file))
        overlap=duplicate(db,c)
        if overlap: return overlap
        root,d,q=load_project(a.project)
        admit_project(db,root,d)
        if norm(q)!=norm(c["question"]) or d.get("scene_contract")!="subject-neutral-v1":
            fail("explicit project must match pinned question and subject-neutral contract")
        c.update(priority=0,origin="explicit-topic; no discovery novelty claim")
        id=uuid.uuid4().hex[:16]
        db.execute("INSERT INTO topics(id,concept,candidate,status,priority,added,updated,project,project_id) VALUES(?,?,?,?,?,?,?,?,?)",(id,c["concept_key"],json.dumps(c,ensure_ascii=False),"in-production",0,stamp(),stamp(),str(root),d["id"]))
        event(db,id,"track-explicit",c)
        return {"accepted":True,"id":id,"status":"in-production"}
    if op=="list":
        rows=[full(db,r) for r in db.execute("SELECT * FROM topics ORDER BY priority DESC,added,id")]
        return {"accounts":dict(db.execute("SELECT key,value FROM settings")),"next":[full(db,r) for r in ranked(db)],"active":[r for r in rows if r["status"] in ACTIVE],"blocked":[r for r in rows if r["status"]=="blocked"],"created":[r for r in rows if r["status"]=="created"],"published":[r for r in rows if r["status"]=="published"],"stale":[r for r in rows if r["status"]=="queued" and not current_candidate(r["candidate"])]}
    if op in ("next","reserve"):
        active=list(db.execute("SELECT * FROM topics WHERE status IN ('reserved','in-production') ORDER BY updated,id"))
        independent=getattr(a,"independent",False)
        requested=getattr(a,"topic_id",None)
        if requested and not independent: fail("explicit topic selection requires --independent")
        if active and not independent: return {"action":"resume-existing","topic":full(db,active[0]),"active":[full(db,r) for r in active]}
        items=ranked(db)
        if requested:
            items=[r for r in items if r["id"]==requested]
            if not items: fail("requested topic is not fresh and queued")
        if not items: return {"action":"discover","reason":"no fresh queued candidate under current editorial policy; refresh older candidates or discover new stories"}
        r=items[0]
        if op=="reserve": set_status(db,r,"reserved")
        return {"action":"produce" if op=="reserve" else "preview-next","topic":full(db,row(db,r["id"]))}
    r=row(db,a.id)
    if op=="refresh":
        if r["status"] not in ("queued","blocked"): fail("refresh queued or blocked topics only")
        c=validate_candidate(doc(a.file))
        old=json.loads(r["candidate"])
        if c["concept_key"]!=old["concept_key"] or norm(c["question"])!=norm(old["question"]):
            fail("refresh cannot change topic identity")
        for other in db.execute("SELECT * FROM topics WHERE id!=?",(r["id"],)):
            if similar(c,json.loads(other["candidate"])): fail("refresh overlaps another topic")
        db.execute("UPDATE topics SET candidate=?,priority=?,updated=? WHERE id=?",(json.dumps(c,ensure_ascii=False),c["priority"],stamp(),r["id"]))
        event(db,r["id"],"refresh",c)
    elif op=="link":
        if r["status"]!="reserved": fail("reserve the topic first")
        root,d,q=load_project(a.project)
        if norm(q)!=norm(json.loads(r["candidate"])["question"]): fail("initialize project with exact selected question")
        if d.get("scene_contract")!="subject-neutral-v1": fail("new discovery project requires subject-neutral contract")
        admit_project(db,root,d,exclude=r["id"])
        if r["project"] and (r["project"]!=str(root) or r["project_id"]!=d["id"]): fail("reservation already has a different project")
        db.execute("UPDATE topics SET project=?,project_id=? WHERE id=?",(str(root),d["id"],r["id"]))
        set_status(db,r,"in-production")
    elif op=="block":
        if r["status"] not in ACTIVE: fail("only active topic may be blocked")
        set_status(db,r,"blocked",note(a.reason,"blocker"))
    elif op=="retry":
        if r["status"]!="blocked": fail("only blocked topic may be retried")
        if r["project"]:
            verify_linked_project(r)
            set_status(db,r,"in-production")
        else:
            if not current_candidate(json.loads(r["candidate"])): fail("refresh stale or older-policy candidate first")
            set_status(db,r,"queued")
    elif op=="created":
        if r["status"]!="in-production": fail("topic must be in production")
        p=proof_for(r)
        from publish import profile_path, read_profile
        profile=profile_path()
        if a.publication_manifest or (profile.exists() and read_profile(profile)["enabled"]):
            if not a.publication_manifest: fail("enabled channel requires a completed publication manifest before created status")
            root=Path(r["project"]).resolve()
            manifest_path=inside(root,a.publication_manifest)
            manifest=doc(manifest_path)
            if (not manifest_path.is_relative_to(root/"publication") or manifest.get("schema")!="video-creator.publication-package" or manifest.get("project")!=p["project_id"] or manifest.get("canonical_sha256")!=p["sha256"] or manifest.get("canonical_qa_sha256")!=p["qa_sha256"] or manifest.get("derivative_checks")!="passed"):
                fail("current verified publication manifest required")
            rows=manifest.get("files",[])
            names={x["file"] for x in rows}
            required={"metadata.json","cover-frame.png","review-before-upload.md"}
            if manifest.get("branding_enabled") is False:
                required.add("video-unbranded.mp4")
            else:
                required.update({"video-branded.mp4","profile.json"})
            if len(names)!=len(rows) or not required<=names: fail("publication package incomplete")
            if "platforms" in manifest:
                mapping=manifest["platforms"]
                if not isinstance(mapping,dict) or not mapping: fail("publication platform mapping missing")
                for platform, item in mapping.items():
                    if not isinstance(item,dict) or not {item.get("video"),item.get("copy"),item.get("cover")}<=names or not set(item.get("subtitles",[]))<=names:
                        fail("platform publication artifacts incomplete")
            for x in rows:
                path=inside(manifest_path.parent,x["file"])
                if digest(path)!=x["sha256"] or path.stat().st_size!=x["bytes"]: fail("publication artifact changed")
            p.update(publication_manifest=a.publication_manifest,publication_manifest_sha256=digest(manifest_path))
        db.execute("UPDATE topics SET proof=? WHERE id=?",(json.dumps(p),r["id"]))
        set_status(db,r,"created")
    elif op=="published":
        if r["status"] not in ("created","published"): fail("record completed topic first")
        if not a.confirm_owner_report: fail("explicit owner report required")
        v=channel_url(a.platform,a.url,True)
        db.execute("INSERT OR IGNORE INTO publications(topic_id,platform,url,recorded_at) VALUES(?,?,?,?)",(r["id"],a.platform,v,stamp()))
        if not db.execute("SELECT 1 FROM publications WHERE topic_id=? AND platform=? AND url=?",(r["id"],a.platform,v)).fetchone():
            fail("publication link belongs to another record")
        set_status(db,r,"published","owner-reported URL; not independently verified")
    else: fail("unsupported command")
    return full(db,row(db,r["id"]))


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--db",type=Path,default=default_db())
    sub=p.add_subparsers(dest="command",required=True)
    c=sub.add_parser("configure");c.add_argument("--youtube");c.add_argument("--instagram")
    for op in ("add","import-history","check","track"):
        c=sub.add_parser(op);c.add_argument("file",type=Path)
        if op=="track":c.add_argument("project",type=Path)
        if op=="import-history":c.add_argument("--confirm-owner-report",action="store_true")
    sub.add_parser("list")
    for op in ("next","reserve"):
        c=sub.add_parser(op);c.add_argument("--independent",action="store_true");c.add_argument("--topic-id")
    c=sub.add_parser("project-status");c.add_argument("project",type=Path)
    c=sub.add_parser("export");c.add_argument("--output",type=Path)
    for op in ("refresh","link","block","retry","created","published"):
        c=sub.add_parser(op);c.add_argument("id")
        if op=="refresh":c.add_argument("file",type=Path)
        if op=="link":c.add_argument("project",type=Path)
        if op=="block":c.add_argument("reason")
        if op=="created":c.add_argument("--publication-manifest")
        if op=="published":
            c.add_argument("platform",choices=sorted(PLATFORMS));c.add_argument("url");c.add_argument("--confirm-owner-report",action="store_true")
    a=p.parse_args()
    try:
        db=connect(a.db)
        try:
            db.execute("BEGIN IMMEDIATE")
            result=command(db,a)
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:db.close()
        print(json.dumps(result,ensure_ascii=True,indent=2))
        return 0
    except (ValueError,OSError,KeyError,TypeError,AttributeError,sqlite3.Error) as e:
        print("editorial queue refused: "+str(e),file=sys.stderr)
        return 1


if __name__=="__main__":
    raise SystemExit(main())
