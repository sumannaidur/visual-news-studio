"""Owner-approved YouTube publishing; never invoked by the production pipeline."""
import argparse
from datetime import datetime, timezone, timedelta
import json
import os
from pathlib import Path
import re
import sqlite3
import sys
import tempfile
import time

import discovery as d
from publish import document, digest, local

SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl"
PACKAGE = Path(__file__).resolve().parents[1]
VIDEO_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
CHANNEL_ID = re.compile(r"^UC[A-Za-z0-9_-]{22}$")

def config_dir():
    return d.default_db().parent.parent / "publishing" / "youtube"

def fail(message):
    raise ValueError(message)

def iso(v):
    t=datetime.fromisoformat(v.replace("Z","+00:00"))
    if t.tzinfo is None: fail("schedule requires explicit timezone offset")
    return t.astimezone(timezone.utc)

def future(v):
    t=iso(v)
    if t<=d.now()+timedelta(minutes=2): fail("schedule must be at least two minutes in the future")
    return t.isoformat(timespec="seconds").replace("+00:00","Z")

def external(p):
    p=Path(p).resolve()
    if p.is_relative_to(PACKAGE): fail("publisher state must be outside the installed skill")
    return p

def secret_write(path,value):
    path=external(path)
    path.parent.mkdir(parents=True,exist_ok=True)
    pending=None
    try:
        with tempfile.NamedTemporaryFile(mode="w",encoding="utf-8",dir=path.parent,delete=False) as out:
            pending=Path(out.name)
            if os.name!="nt": os.chmod(pending,0o600)
            out.write(value)
        pending.replace(path)
    finally:
        if pending and pending.exists(): pending.unlink()

def api_client(folder,authorize=False):
    try:
        from google.oauth2.credentials import Credentials
        from google.auth.transport.requests import Request
        from google_auth_oauthlib.flow import InstalledAppFlow
        from googleapiclient.discovery import build
    except ImportError:
        fail("install optional Google client dependencies using the documented requirements file")
    folder=external(folder)
    token=folder/"token.json"
    creds=None
    if token.exists():
        creds=Credentials.from_authorized_user_file(str(token),[SCOPE])
        if not creds.has_scopes([SCOPE]): creds=None
    if creds and creds.expired and creds.refresh_token:
        try: creds.refresh(Request())
        except Exception:
            if not authorize: fail("OAuth refresh failed; run authorize locally")
            creds=None
    if not creds or not creds.valid:
        if not authorize: fail("run authorize locally before uploading")
        client=folder/"client_secrets.json"
        if not client.is_file(): fail("desktop OAuth client_secrets.json is missing")
        flow=InstalledAppFlow.from_client_secrets_file(str(client),[SCOPE])
        creds=flow.run_local_server(host="localhost",port=0,open_browser=True,access_type="offline",prompt="consent")
    secret_write(token,creds.to_json())
    return build("youtube","v3",credentials=creds,cache_discovery=False)

def channel(api):
    rows=api.channels().list(part="id,snippet",mine=True,maxResults=50).execute(num_retries=2).get("items",[])
    if len(rows)!=1 or not CHANNEL_ID.fullmatch(rows[0]["id"]):
        fail("expected exactly one authorized YouTube channel; choose the intended channel during OAuth")
    return {"id":rows[0]["id"],"title":rows[0]["snippet"]["title"]}

def package(project,manifest,platform):
    root=external(project)
    path=local(root,manifest)
    if not path.is_relative_to(root/"publication"): fail("manifest must be under publication/")
    m=document(path)
    if m.get("schema")!="video-creator.publication-package" or m.get("version")!=1 or m.get("derivative_checks")!="passed":
        fail("checked publication manifest required")
    ledger=document(root/"project.json")
    stages=ledger["stages"]
    if m["project"]!=ledger["id"] or set(stages)!=d.STAGES or any(s["state"]!="completed" for s in stages.values()):
        fail("current seven-stage completed project required")
    pins={o["path"]:o["sha256"] for s in stages.values() for o in s["outputs"]}
    for name,sha in pins.items():
        if digest(local(root,name))!=sha: fail("stale project output: "+name)
    qa=stages["review-delivery"]["validation"]
    q=local(root,qa["evidence"])
    report=document(q)
    if report.get("schema")!="video-creator.qa-report" or report.get("passed") is not True or report.get("project")!=ledger["id"] or digest(q)!=m["canonical_qa_sha256"] or pins.get(qa["evidence"])!=digest(q) or qa["evidence_sha256"]!=digest(q):
        fail("current canonical QA required")
    if ledger.get("review_evidence_policy")=="clean-first-v1":
        if report.get("artistic_review",{}).get("status")!="accepted":
            fail("current final artistic acceptance required before upload")
        sys.path.insert(0,str(Path(__file__).resolve().parent))
        from qa import artistic_review
        render_paths=[p for p in report["deliverables"]["supporting"] if p.endswith("-evidence.json")]
        if not any(artistic_review(root,p,m["canonical_video"])["status"]=="accepted" for p in render_paths):
            fail("artistic review stale or final mixed delivery unreviewed")
    if report["deliverables"]["video"]!=m["canonical_video"] or pins.get(m["canonical_video"])!=m["canonical_sha256"]:
        fail("canonical video pin mismatch")
    files={}
    for row in m["files"]:
        name=row["file"]
        p=local(path.parent,name)
        if name in files or p.stat().st_size!=row["bytes"] or digest(p)!=row["sha256"]:
            fail("publication file changed: "+name)
        files[name]=row["sha256"]
    mapping=m["platforms"][platform]
    video=local(path.parent,mapping["video"])
    if video.suffix.lower()!=".mp4" or video.name not in files or not {"metadata.json",mapping["copy"],mapping["cover"]}<=set(files):
        fail("missing platform package files")
    if m["shared_video"] not in files or files[video.name]!=files[m["shared_video"]]:
        fail("platform export differs from checked master")
    meta=document(path.parent/"metadata.json")
    row=meta["platforms"][platform]
    title=row["title"]
    description="\n\n".join(x for x in [row["copy"]," ".join(row["hashtags"]),"Sources:\n"+"\n".join(meta["sources"]) if meta["sources"] else "",meta["disclosures"],"Audio credits:\n"+(path.parent/"audio-credits.txt").read_text(encoding="utf-8") if "audio-credits.txt" in files else ""] if x)
    if not title.strip() or len(title)>100 or len(description.encode("utf-8"))>5000 or any(x in title+description for x in "<>"):
        fail("YouTube title/description limit or unsupported characters; rebuild and review package")
    tags=row["keywords"]
    if sum(len(x)+3 for x in tags)>500: fail("YouTube tags exceed conservative limit")
    captions=[local(path.parent,x) for x in mapping.get("subtitles",[]) if x in files and x.endswith(".srt")]
    return {"project":ledger["id"],"root":str(root),"manifest":manifest,"manifest_sha":digest(path),"video":video,"video_sha":files[video.name],"title":title,"description":description,"tags":tags,"locale":meta["locale"],"captions":captions}

def plan(pkg,channel_id,privacy,when,kids,synthetic,category):
    if not CHANNEL_ID.fullmatch(channel_id): fail("explicit target channel ID required")
    if privacy not in ("private","public","unlisted"): fail("invalid privacy")
    if when and privacy!="private": fail("scheduled upload must be private until publishAt")
    status={"privacyStatus":privacy,"selfDeclaredMadeForKids":kids,"containsSyntheticMedia":synthetic}
    if when: status["publishAt"]=future(when)
    return {"snippet":{"title":pkg["title"],"description":pkg["description"],"tags":pkg["tags"],"categoryId":category,"defaultLanguage":pkg["locale"].split("-")[0],"defaultAudioLanguage":pkg["locale"].split("-")[0]},"status":status}

def store(folder):
    folder=external(folder)
    folder.mkdir(parents=True,exist_ok=True)
    db=sqlite3.connect(folder/"uploads.sqlite3",timeout=15,isolation_level=None)
    db.row_factory=sqlite3.Row
    db.execute("""CREATE TABLE IF NOT EXISTS uploads(
      channel TEXT, project TEXT, manifest_sha TEXT, video_sha TEXT, body TEXT,
      state TEXT, video_id TEXT, remote TEXT, updated TEXT,
      PRIMARY KEY(channel,project), UNIQUE(channel,video_sha))""")
    return db

def reserve(db,ch,pkg,body):
    # Durable reservation BEFORE any network mutation. Unknown outcomes are never retried as new uploads.
    db.execute("BEGIN IMMEDIATE")
    try:
        old=db.execute("SELECT * FROM uploads WHERE channel=? AND (project=? OR video_sha=?)",(ch,pkg["project"],pkg["video_sha"])).fetchone()
        if old: fail("existing upload reservation; inspect status or reconcile the original video, never re-upload blindly")
        db.execute("INSERT INTO uploads VALUES(?,?,?,?,?,'uploading',NULL,NULL,?)",(ch,pkg["project"],pkg["manifest_sha"],pkg["video_sha"],json.dumps(body,ensure_ascii=False),d.stamp()))
        db.commit()
    except Exception:
        db.rollback()
        raise

def record(db,ch,project,state,video_id=None,remote=None):
    db.execute("UPDATE uploads SET state=?,video_id=COALESCE(?,video_id),remote=?,updated=? WHERE channel=? AND project=?",(state,video_id,json.dumps(remote) if remote is not None else None,d.stamp(),ch,project))

def upload(api,db,ch,pkg,body,media_factory=None):
    if media_factory is None:
        from googleapiclient.http import MediaFileUpload
        media_factory=MediaFileUpload
    reserve(db,ch,pkg,body)
    try:
        # Recheck approved bytes immediately before the transfer.
        if digest(pkg["video"])!=pkg["video_sha"]: fail("approved video changed")
        request=api.videos().insert(part="snippet,status",body=body,media_body=media_factory(str(pkg["video"]),mimetype="video/mp4",chunksize=8*1024*1024,resumable=True))
        response=None
        while response is None:
            _,response=request.next_chunk(num_retries=3)
        vid=response.get("id","")
        if not VIDEO_ID.fullmatch(vid): fail("upload result has no valid video ID")
        record(db,ch,pkg["project"],"uploaded",vid)
        return vid
    except Exception:
        record(db,ch,pkg["project"],"outcome-unknown")
        raise

def remote_status(api,ch,vid):
    if not VIDEO_ID.fullmatch(vid): fail("invalid video ID")
    rows=api.videos().list(part="snippet,status,processingDetails",id=vid).execute(num_retries=2).get("items",[])
    if len(rows)!=1 or rows[0]["snippet"]["channelId"]!=ch: fail("remote video not found on approved channel")
    v=rows[0]; s=v["status"]
    processing=v.get("processingDetails",{}).get("processingStatus")
    if s.get("uploadStatus") in ("failed","rejected","deleted") or processing in ("failed","terminated"):
        state="remote-failed"
    elif s.get("privacyStatus")=="public" and s.get("uploadStatus")=="processed": state="published"
    elif s.get("privacyStatus")=="private" and s.get("publishAt"): state="scheduled" if iso(s["publishAt"])>d.now() else "schedule-pending"
    else: state="uploaded-"+s.get("privacyStatus","unknown")
    return {"id":vid,"url":"https://www.youtube.com/watch?v="+vid,"state":state,"title":v["snippet"]["title"],"privacy":s.get("privacyStatus"),"publish_at":s.get("publishAt"),"processing":processing,"upload_status":s.get("uploadStatus")}

def sync_public(topic_db,project,remote):
    if remote["state"]!="published": return "not public/processed; topic history unchanged"
    db=d.connect(topic_db)
    try:
        db.execute("BEGIN IMMEDIATE")
        rows=db.execute("SELECT * FROM topics WHERE project_id=? AND status IN ('created','published')",(project,)).fetchall()
        if len(rows)!=1: db.rollback(); return "no unique completed topic record; history unchanged"
        r=rows[0]
        existing=db.execute("SELECT topic_id FROM publications WHERE url=?",(remote["url"],)).fetchone()
        if existing and existing["topic_id"]!=r["id"]: fail("remote URL already belongs to another topic")
        db.execute("INSERT OR IGNORE INTO publications(topic_id,platform,url,recorded_at) VALUES(?,?,?,?)",(r["id"],"youtube",remote["url"],d.stamp()))
        d.set_status(db,r,"published","verified public and processed through authorized YouTube API")
        db.commit()
        try:
            d.export_queue(db,Path(topic_db).with_name("topics.csv"))
        except (OSError,ValueError): return "history recorded; CSV export failed, rerun discovery export"
        return "verified publication recorded"
    except Exception:
        db.rollback();raise
    finally: db.close()

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--config",type=Path,default=config_dir())
    p.add_argument("--topic-db",type=Path,default=d.default_db())
    sub=p.add_subparsers(dest="command",required=True)
    sub.add_parser("authorize")
    sub.add_parser("list")
    for cmd in ("prepare","upload"):
        q=sub.add_parser(cmd);q.add_argument("--project",type=Path,required=True);q.add_argument("--manifest",required=True)
        q.add_argument("--platform",choices=("youtube","youtube_shorts"),default="youtube_shorts")
        q.add_argument("--channel",required=True);q.add_argument("--privacy",choices=("private","public","unlisted"),default="private")
        q.add_argument("--publish-at");q.add_argument("--made-for-kids",choices=("yes","no"),required=True)
        q.add_argument("--synthetic-media",choices=("yes","no"),required=True);q.add_argument("--category",default="27",choices=("1","2","10","15","17","19","20","22","23","24","25","26","27","28","29"))
        if cmd=="upload": q.add_argument("--approve",required=True,help="approval digest from prepare; owner must explicitly approve")
    for cmd in ("status","reconcile","captions"):
        q=sub.add_parser(cmd);q.add_argument("--channel",required=True);q.add_argument("--project-id",required=True)
        if cmd=="reconcile": q.add_argument("--video-id",required=True);q.add_argument("--confirm-owner-match",action="store_true",required=True)
        if cmd=="captions":
            q.add_argument("--project",type=Path,required=True);q.add_argument("--manifest",required=True);q.add_argument("--platform",choices=("youtube","youtube_shorts"),default="youtube_shorts");q.add_argument("--confirm-owner",action="store_true",required=True)
    a=p.parse_args()
    try:
        folder=external(a.config)
        if a.command=="authorize":
            result=channel(api_client(folder,True))
        elif a.command=="prepare" or a.command=="upload":
            import hashlib
            pkg=package(a.project,a.manifest,a.platform)
            body=plan(pkg,a.channel,a.privacy,a.publish_at,a.made_for_kids=="yes",a.synthetic_media=="yes",a.category)
            approval=hashlib.sha256(json.dumps([a.channel,pkg["project"],pkg["manifest_sha"],pkg["video_sha"],body],sort_keys=True,ensure_ascii=False).encode()).hexdigest()
            if a.command=="prepare":
                result={"approval":approval,"channel":a.channel,"project":pkg["project"],"video":str(pkg["video"]),"body":body,"notice":"review actual video, rights, disclosures and metadata before explicit owner approval"}
            else:
                if a.approve!=approval: fail("approval digest differs from current package or requested settings")
                api=api_client(folder)
                if channel(api)["id"]!=a.channel: fail("authorized account differs from approved channel")
                db=store(folder)
                try:
                    vid=upload(api,db,a.channel,pkg,body)
                    result=remote_status(api,a.channel,vid)
                    record(db,a.channel,pkg["project"],result["state"],vid,result)
                    result["topic_sync"]=sync_public(a.topic_db,pkg["project"],result)
                finally: db.close()
        else:
            db=store(folder)
            try:
                if a.command=="list":
                    result=[{k:r[k] for k in ("channel","project","state","video_id","updated")} for r in db.execute("SELECT * FROM uploads ORDER BY updated DESC")]
                else:
                    api=api_client(folder)
                    if channel(api)["id"]!=a.channel: fail("authorized channel mismatch")
                    r=db.execute("SELECT * FROM uploads WHERE channel=? AND project=?",(a.channel,a.project_id)).fetchone()
                    if not r: fail("no upload reservation")
                    vid=r["video_id"]
                    if a.command=="reconcile":
                        if vid and vid!=a.video_id: fail("cannot replace known video ID")
                        vid=a.video_id
                    if not vid: fail("unknown upload outcome; inspect YouTube Studio and reconcile the actual video ID")
                    result=remote_status(api,a.channel,vid)
                    if a.command=="reconcile" and result["title"]!=json.loads(r["body"])["snippet"]["title"]: fail("remote title differs from approved upload")
                    if a.command=="captions":
                        from googleapiclient.http import MediaFileUpload
                        pkg=package(a.project,a.manifest,a.platform)
                        if pkg["project"]!=a.project_id or pkg["manifest_sha"]!=r["manifest_sha"]: fail("caption package differs from approved upload")
                        if len(pkg["captions"])!=1: fail("exactly one pinned SRT required")
                        lang=pkg["locale"].split("-")[0]
                        existing=api.captions().list(part="snippet",videoId=vid).execute(num_retries=2).get("items",[])
                        if any(x["snippet"]["language"]==lang and x["snippet"].get("name")=="Video Creator" for x in existing): fail("matching caption track already exists; inspect in Studio")
                        response=api.captions().insert(part="snippet",body={"snippet":{"videoId":vid,"language":lang,"name":"Video Creator","isDraft":False}},media_body=MediaFileUpload(str(pkg["captions"][0]),mimetype="application/octet-stream",resumable=False)).execute(num_retries=0)
                        result["caption_id"]=response["id"]
                    record(db,a.channel,a.project_id,result["state"],vid,result)
                    result["topic_sync"]=sync_public(a.topic_db,a.project_id,result)
            finally: db.close()
        print(json.dumps(result,ensure_ascii=True,indent=2))
        return 0
    except Exception as e:
        # Avoid logging arbitrary SDK exception bodies containing credentials or upload-session URLs.
        message=str(e) if isinstance(e,ValueError) else type(e).__name__
        print("YouTube publisher refused or interrupted: "+message,file=sys.stderr)
        return 1

if __name__=="__main__":
    raise SystemExit(main())
