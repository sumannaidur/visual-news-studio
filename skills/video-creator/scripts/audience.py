"""Local owner-supplied audience observations and advisory editorial timing.
No analytics API, scraping, audience prediction or new production gate.
"""
import argparse
from datetime import date, datetime, timezone
import hashlib
import json
import math
import os
from pathlib import Path
import sqlite3
import sys

PACKAGE = Path(__file__).resolve().parents[1]
PLATFORMS = ("instagram", "youtube_shorts", "youtube", "facebook", "tiktok", "x", "linkedin")
COUNTS = {"views", "viewers", "engaged_views", "likes", "shares", "saves", "comments",
          "follows", "profile_visits", "shown_in_feed"}
RATES = {"skip_rate", "like_rate", "share_rate", "non_follower_view_pct", "age_18_34_pct",
         "stayed_to_watch_pct", "shorts_feed_view_pct", "average_percentage_viewed"}
SECONDS = {"average_watch_seconds", "elapsed_hours"}
FOCUS = {
    "research": "Identify a concrete viewer need or surprising verified consequence. Preserve the explicit topic, evidence and public value.",
    "script": "Choose one central question. In the existing story-role map identify first-frame subject, first useful reveal, earned payoff, audience relevance and optional natural closing. Compare achievable treatments; cut tangents, not essential qualifiers.",
    "narration": "Direct natural spoken thoughts, emphasis, pronunciation and meaningful pauses. Do not accelerate or remove necessary explanation to satisfy pacing advice.",
    "creative-plan": "Use the measured speech clock. Assess whether useful value arrives before lengthy setup, each shot adds understanding and the visible answer resolves the opening. Inspect mobile scale, continuity, evidence and sound intent in the existing critic pass.",
    "visual-production": "Inspect the actual opening and isolated scene at phone scale: recognizable focal subject, motivated views, believable environment/action, unobstructed labels and a readable consequence. Preserve all existing native evidence gates.",
    "sound": "Listen to actual voice and mix where available. Motivate ambience, action sound and silence with the scene; preserve intelligibility without effects quotas.",
    "review-delivery": "Use existing opening, full preview and final review; check early value, answer, phone overlays, sound and natural channel identity. Distinguish technical pass, editorial judgment and observed audience behaviour."
}

def default_store():
    return Path(os.environ.get("APPDATA") or os.environ.get("XDG_CONFIG_HOME") or Path.home()/".config")/"video-creator"/"channel"/"audience.sqlite3"

def store_path(path):
    p = Path(path).expanduser().resolve()
    if p.is_relative_to(PACKAGE):
        raise ValueError("audience data must stay outside the skill")
    return p

def finite(x):
    return type(x) in (int, float) and math.isfinite(x)

def required_text(x, label, max_len=500):
    if not isinstance(x,str) or not x.strip() or len(x)>max_len:
        raise ValueError("invalid "+label)
    return x.strip()

def observed_time(s):
    s=required_text(s,"observed_at",40)
    if len(s)==10:
        return date.fromisoformat(s).isoformat()
    d=datetime.fromisoformat(s.replace("Z","+00:00"))
    if d.tzinfo is None:
        raise ValueError("timestamp needs offset or date only")
    return d.astimezone(timezone.utc).isoformat()

def validate_observation(d):
    if not isinstance(d,dict) or d.get("schema")!="video-creator.audience-observation" or d.get("version")!=1:
        raise ValueError("invalid audience observation schema")
    if d.get("platform") not in PLATFORMS:
        raise ValueError("unsupported platform")
    duration=d.get("duration_seconds")
    if not finite(duration) or not 0<duration<=86400:
        raise ValueError("invalid duration_seconds")
    m=d.get("metrics")
    if not isinstance(m,dict) or not m or set(m)-COUNTS-RATES-SECONDS:
        raise ValueError("unknown or empty metrics")
    for k,v in m.items():
        if v is None:continue
        if not finite(v) or v<0 or (k in COUNTS and type(v) is not int) or (k in RATES and k!="average_percentage_viewed" and v>100):
            raise ValueError("invalid metric "+k)
    if not any(v is not None for v in m.values()):
        raise ValueError("at least one observed metric required")
    out=dict(schema=d["schema"],version=1,platform=d["platform"],post=required_text(d.get("post"),"post",200),
             source=required_text(d.get("source"),"source"),period=required_text(d.get("period"),"period",100),
             observed_at=observed_time(d.get("observed_at")),duration_seconds=duration,metrics=m)
    for k in ("topic","format","locale","experiment","notes"):
        if d.get(k) is not None:out[k]=required_text(d[k],k,1200)
    return out

def derive(d):
    m=d["metrics"]; result={}
    if m.get("average_watch_seconds") is not None:
        result["watch_to_duration_pct"]=round(100*m["average_watch_seconds"]/d["duration_seconds"],2)
    for metric in ("likes","shares","saves","comments","follows","profile_visits"):
        if m.get(metric) is not None:
            for base in ("viewers","views"):
                if m.get(base):
                    result[metric+"_per_"+base+"_pct"]=round(100*m[metric]/m[base],3)
    return result

def record(path,doc):
    p=store_path(path);d=validate_observation(doc)
    raw=json.dumps(d,ensure_ascii=False,sort_keys=True,separators=(",",":"))
    key=hashlib.sha256(raw.encode("utf-8")).hexdigest()
    p.parent.mkdir(parents=True,exist_ok=True)
    with sqlite3.connect(p) as db:
        db.execute("CREATE TABLE IF NOT EXISTS observations (sha TEXT PRIMARY KEY, platform TEXT NOT NULL, post TEXT NOT NULL, observed TEXT NOT NULL, payload TEXT NOT NULL)")
        changed=db.execute("INSERT OR IGNORE INTO observations VALUES (?,?,?,?,?)",(key,d["platform"],d["post"],d["observed_at"],raw)).rowcount
    return {"status":"recorded" if changed else "already-recorded","sha256":key,"store":str(p),"derived":derive(d),"scope":"Owner-reported, not independently verified"}

def summary(path=None,limit=5):
    p=store_path(path or default_store())
    if type(limit) is not int or not 1<=limit<=20:raise ValueError("limit must be 1..20")
    result={"available":False,"store":str(p),"platforms":{},"scope":"Owner-reported observations, latest per post; no pooling across platforms or cumulative snapshots, causal conclusions, automatic topic changes or performance prediction. Same-date ties use import order."}
    if not p.exists():return result
    try:
        with sqlite3.connect(p.as_uri()+"?mode=ro",uri=True,timeout=2) as db:
            for platform in PLATFORMS:
                rows=db.execute("""SELECT payload FROM (
                    SELECT payload, observed, rowid AS seq, row_number() OVER (PARTITION BY post ORDER BY observed DESC,rowid DESC) AS n
                    FROM observations WHERE platform=?
                    ) WHERE n=1 ORDER BY observed DESC,seq DESC LIMIT ?""",(platform,limit)).fetchall()
                if rows:
                    samples=[]
                    for (raw,) in rows:
                        d=validate_observation(json.loads(raw))
                        samples.append({**d,"derived":derive(d)})
                    result["platforms"][platform]=samples
        result["available"]=bool(result["platforms"])
    except (sqlite3.Error,OSError,ValueError,TypeError) as e:
        result["warning"]="Optional audience history unreadable: "+str(e)[:200]
    return result

def timing_report(script,timeline=None,resolved=None):
    """Only explicit editorial markers; never infer a payoff from role labels."""
    segments=script.get("segments",[])
    if not isinstance(segments,list):segments=[]
    by_id={s["id"]:s for s in segments if isinstance(s,dict) and isinstance(s.get("id"),str)}
    ids=list(by_id);intent=script.get("editorial")
    intent=intent if isinstance(intent,dict) else {}
    intervals={}
    if isinstance(timeline,dict):
        rate=timeline.get("audio",{}).get("sample_rate")
        if finite(rate) and rate>0:
            for s in timeline.get("segments",[]):
                if not isinstance(s,dict) or not isinstance(s.get("id"),str):continue
                a,b=s.get("offset_samples"),s.get("sample_count")
                if finite(a) and finite(b) and a>=0 and b>0:
                    intervals[s["id"]]=(a/rate,(a+b)/rate)
    markers={};findings=[]
    for name in ("hook_segment","early_value_segment","payoff_segment"):
        chosen=intent.get(name)
        if chosen is None:
            findings.append(name+" not explicitly mapped; inspect actual story-role map")
            continue
        if not isinstance(chosen,str) or chosen not in by_id:
            findings.append(name+" does not identify a current script segment")
            continue
        row={"id":chosen,"order":ids.index(chosen)+1}
        if chosen in intervals:
            a,b=intervals[chosen]
            row.update(start_seconds=round(a,3),end_seconds=round(b,3))
            if resolved:
                row["shots"]=[s["id"] for s in resolved.get("shots",[]) if s["start"]["seconds"]<b and s["end"]["seconds"]>a]
        markers[name]=row
    h=markers.get("hook_segment",{});v=markers.get("early_value_segment",{});p=markers.get("payoff_segment",{})
    if h.get("order",1)>1:findings.append("Hook mapped after initial segment; inspect opening delay")
    if v.get("order",0)>p.get("order",len(ids)+1):findings.append("Early value mapped after payoff; inspect actual story order")
    if v.get("start_seconds",0)>8:findings.append("Mapped first useful reveal starts after 8s; for short social films consider earlier verified value if appropriate")
    if p.get("start_seconds",0)>16:findings.append("Mapped payoff starts after 16s; inspect whether useful discoveries precede it. Later full answers can be appropriate")
    return {"scope":"Advisory segment index; segment bounds do not locate an exact spoken fact, prove visual execution, audience drop-off or retention. No duration or retention gate.",
            "segment_count":len(ids),"markers":markers,"findings":findings}

def project_timing(project,timeline=None,resolved=None):
    try:
        p=Path(project)/"script"/"script.json"
        if p.stat().st_size>2*1024*1024:raise ValueError("script too large")
        return timing_report(json.loads(p.read_text(encoding="utf-8-sig")),timeline,resolved)
    except (OSError,ValueError,TypeError,KeyError,AttributeError) as e:
        return {"scope":"optional editorial index unavailable; inspect actual script","warning":str(e)[:200]}

def main(argv=None):
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--store")
    sub=ap.add_subparsers(dest="command",required=True)
    sub.add_parser("record").add_argument("file")
    sub.add_parser("summary").add_argument("--limit",type=int,default=5)
    t=sub.add_parser("timing");t.add_argument("script");t.add_argument("--timeline");t.add_argument("--plan")
    a=ap.parse_args(argv)
    try:
        def load(p):return json.loads(Path(p).read_text(encoding="utf-8-sig"))
        if a.command=="record":r=record(a.store or default_store(),load(a.file))
        elif a.command=="summary":r=summary(a.store,a.limit)
        else:r=timing_report(load(a.script),load(a.timeline) if a.timeline else None,load(a.plan) if a.plan else None)
        print(json.dumps(r,ensure_ascii=True,indent=2));return 0
    except (OSError,ValueError,TypeError,sqlite3.Error,KeyError,AttributeError) as e:
        print(str(e),file=sys.stderr);return 1

if __name__=="__main__":sys.exit(main())
