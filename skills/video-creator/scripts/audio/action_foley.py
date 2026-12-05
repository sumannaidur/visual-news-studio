"""Compile generated action contact evidence into the existing Foley mix contract.

Material and listening perspective are authored, not guessed. Never treat
generated-state evidence as proof of visible contact or real recorded sound.
"""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path


def sha(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024*1024), b""):
            h.update(chunk)
    return h.hexdigest()


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def number(x, lo, hi):
    return type(x) in (int, float) and math.isfinite(x) and lo <= x <= hi


# No automatic sound for a silent grasp. Explicit choices only.
ASSETS = {("footstep", "wood"): "step-wood",
          ("footstep", "stone"): "step-stone",
          ("grasp", "cloth"): "cloth-rustle",
          ("grasp", "cardboard"): "paper-rustle",
          ("touch", "paper"): "paper-rustle",
          ("seat-contact", "wood"): "wood-impact",
          ("seat-contact", "cloth"): "cloth-rustle",
          ("seat-release", "cloth"): "cloth-rustle",
          ("set-down", "wood"): "wood-impact",
          ("set-down", "metal"): "metal-contact"}


def scene_mix(ev, clock, spec, rules, manifest_path, manifest, mix_spec, evidence, policy):
    """Use generated contact events plus explicitly selected setting beds.
    Materials and ambience come from the scene author; never invent an environment."""
    rate, count = clock["audio"]["sample_rate"], clock["audio"]["sample_count"]
    total = count / rate
    if "ambience" in spec and rules.get("ambience"):
        raise ValueError("refuse to replace existing authored ambience")
    # Scene-event policies must opt in to the historical generic procedural map.
    legacy = rules.get("use_legacy_defaults", False)
    if type(legacy) is not bool:
        raise ValueError("invalid legacy sound default policy")
    selections = rules.get("event_assets", [])
    if not isinstance(selections,list) or len(selections)>64:
        raise ValueError("invalid explicit event assets")
    selected = {}
    for item in selections:
        if not isinstance(item,dict) or not all(isinstance(item.get(k),str) and item[k].strip() for k in ("id","action","material","asset")) or item["id"] in selected:
            raise ValueError("invalid or duplicate explicit event asset")
        if "gain_db" in item and not number(item["gain_db"],-80,-20):
            raise ValueError("invalid explicit event gain")
        selected[item["id"]]=item
    # Optional strict reconciliation: every generated event must be selected
    # or explicitly omitted with a reason. Legacy policies remain valid.
    omissions = rules.get("event_omissions")
    omitted_by_id = {}
    if omissions is not None:
        if not isinstance(omissions, list) or len(omissions) > 64:
            raise ValueError("invalid event omissions")
        for item in omissions:
            if (not isinstance(item, dict)
                    or not all(isinstance(item.get(k), str) and item[k].strip()
                               for k in ("id", "action", "material", "reason"))
                    or item["id"] in omitted_by_id or item["id"] in selected):
                raise ValueError("invalid, duplicate or conflicting event omission")
            omitted_by_id[item["id"]] = item
        if legacy:
            raise ValueError("strict event reconciliation requires explicit assets")
    used_omissions = set()
    used_selections=set()
    def asset(name, kind):
        row = manifest.get(name, {})
        path = (manifest_path.parent / row.get("file", "")).resolve()
        if row.get("kind") != kind or not row.get("license") or not path.is_file() or sha(path) != row.get("sha256"):
            raise ValueError("missing or mismatched licensed " + kind + " asset: " + name)
        return os.path.relpath(path, mix_spec.parent.resolve()), row
    listener = rules.get("listener", {})
    origin = listener.get("position", [0, 0])
    width, ref = listener.get("pan_width", 100), listener.get("reference_distance", 100)
    if not isinstance(origin, list) or len(origin) != 2 or not all(number(x,-1e8,1e8) for x in origin) or not number(width,.001,1e8) or not number(ref,.001,1e8):
        raise ValueError("invalid listening perspective")
    gain = rules.get("gain_db", -30)
    if not number(gain,-80,-20):
        raise ValueError("invalid scene contact gain")
    rows = ev.get("sceneSoundEvents", [])
    if not isinstance(rows,list) or len(rows)>64:
        raise ValueError("invalid scene contact events")
    events, omitted, ids = [], [], set()
    for e in rows:
        ident, sample = e.get("id"), e.get("sample")
        if not isinstance(ident,str) or not ident or ident in ids or type(sample) is not int or not 0<=sample<count:
            raise ValueError("invalid scene event identity or clock")
        ids.add(ident)
        action, material, pos = e.get("action"), e.get("material"), e.get("position")
        if not isinstance(action,str) or not isinstance(material,str):
            raise ValueError("invalid scene event material")
        omission = omitted_by_id.get(ident)
        if omission is not None:
            if omission["action"] != action or omission["material"] != material:
                raise ValueError("event omission does not match action/material: " + ident)
            used_omissions.add(ident)
            omitted.append(dict(id=ident, sample=sample, reason=omission["reason"],
                                action=action, material=material))
            continue
        choice=selected.get(ident)
        if omissions is not None and choice is None:
            raise ValueError("unreconciled generated contact event: " + ident)
        if choice is not None:
            if choice["action"]!=action or choice["material"]!=material:
                raise ValueError("explicit event asset does not match action/material: "+ident)
            name=choice["asset"]
            used_selections.add(ident)
        else:
            name=ASSETS.get((action,material)) if legacy else None
        if not name:
            omitted.append(dict(id=ident,reason="no authored matching sound asset" if not legacy else "no supported procedural material",action=action,material=material))
            continue
        if not isinstance(pos,list) or len(pos)!=2 or not all(number(x,-1e8,1e8) for x in pos):
            raise ValueError("mapped contact needs generated position")
        dx,dy = pos[0]-origin[0],pos[1]-origin[1]
        file,_ = asset(name,"foley")
        events.append(dict(id=ident,sample=sample,file=file,action=action,material=material,gain_db=choice.get("gain_db",gain) if choice else gain,
                           pan=max(-1,min(1,dx/width)),distance=max(1,min(100,math.hypot(dx,dy)/ref))))
    if used_omissions != set(omitted_by_id):
        raise ValueError("event omission matches no generated contact event")
    if used_selections!=set(selected):
        raise ValueError("explicit event asset matches no generated contact event")
    shots = {s["id"]:s for s in ev["shots"]}
    beds = rules.get("ambience", [])
    if not isinstance(beds,list) or len(beds)>16:
        raise ValueError("invalid setting beds")
    ambience=[]
    for bed in beds:
        if not isinstance(bed,dict):
            raise ValueError("invalid setting bed")
        # A single sustained source may cross contiguous cuts. Do not restart its
        # source or fade at every shot; the author declares the continuous span.
        if "shots" in bed:
            span=bed["shots"]
            if ("shot" in bed or not isinstance(span,list) or not 2<=len(span)<=64
                    or not all(isinstance(x,str) and x in shots for x in span)
                    or len(set(span))!=len(span)):
                raise ValueError("invalid continuous setting shots")
            parts=[shots[x] for x in span]
            if any(not number(p.get("start"),0,total) or not number(p.get("end"),0,total)
                   or p["end"]<=p["start"] for p in parts):
                raise ValueError("invalid continuous setting clock")
            if any(abs(a["end"]-b["start"])>1e-7 for a,b in zip(parts,parts[1:])):
                raise ValueError("continuous setting shots must be ordered and contiguous")
            shot={"start":parts[0]["start"],"end":parts[-1]["end"]}
            if not isinstance(bed.get("why"),str) or not bed["why"].strip():
                raise ValueError("continuous setting bed needs an authored reason")
        else:
            shot=shots.get(bed.get("shot"))
        name=bed.get("asset")
        if not shot or not isinstance(name,str) or not name:
            raise ValueError("unknown setting bed or shot")
        if name not in ("room-tone","wind","rain","machine-hum") and (not isinstance(bed.get("why"),str) or not bed["why"].strip()):
            raise ValueError("selected setting recording needs an authored reason")
        start,end=shot["start"],shot["end"]
        if not number(start,0,total) or not number(end,start,total) or end<=start:
            raise ValueError("invalid setting bed clock")
        gain=bed.get("gain_db",-32)
        pan,distance=bed.get("pan",0),bed.get("distance",1)
        if not number(gain,-80,-20) or not number(pan,-1,1) or not number(distance,1,100):
            raise ValueError("invalid setting bed mix")
        file,row=asset(name,"ambience")
        if not number(row.get("seconds"),end-start,600):
            raise ValueError("setting bed shorter than shot or continuous span")
        fade=min(.25,(end-start)/2)
        positions=bed.get("positions",[[0,pan,distance]])
        if not isinstance(positions,list) or not 1<=len(positions)<=32:
            raise ValueError("invalid setting bed position keys")
        previous=-1
        for key in positions:
            if not isinstance(key,list) or len(key)!=3 or not number(key[0],0,end-start) or key[0]<=previous or not number(key[1],-1,1) or not number(key[2],1,100):
                raise ValueError("invalid setting bed position keys")
            previous=key[0]
        if positions[0][0]!=0:
            raise ValueError("setting bed positions must start at zero")
        ambience.append(dict(file=file,start=start,end=end,gain_db=gain,fade_in=fade,fade_out=fade,positions=positions))
    events.sort(key=lambda e:(e["sample"],e["id"]))
    source=sha(evidence)
    spec["foley"]=dict(schema="video-creator.foley",version=1,sample_rate=rate,source_sha256=source,events=events)
    if "ambience" not in spec:
        spec["ambience"]=ambience
    return spec,dict(schema="video-creator.action-foley",version=1,status="compiled-not-listened",source_sha256=source,
                     video_sha256=ev["media"]["sha256"],policy_sha256=sha(policy),events=events,omitted=omitted,
                     ambience=spec["ambience"],use_legacy_defaults=legacy,explicit_assets=selections,
                     limitations="Authored asset selection and materials, generated contact positions; recording identity, rights and listening require review.")


def compile_mix(video, evidence, timeline, mix_spec, policy):
    ev, clock, spec, rules = map(read, (evidence, timeline, mix_spec, policy))
    if (ev.get("failures") != [] or ev.get("window") is not None or ev.get("batch") is not None
            or ev.get("media", {}).get("sha256") != sha(video)):
        raise ValueError("matching successful complete render required")
    if spec.get("video") and sha(mix_spec.parent/spec["video"]["input"]) != ev["media"]["sha256"]:
        raise ValueError("mix video differs from the inspected render")
    audio = clock["audio"]
    rate, count = audio["sample_rate"], audio["sample_count"]
    if type(rate) is not int or not 1 <= rate <= 192000 or type(count) is not int or count <= 0:
        raise ValueError("invalid narration clock")
    total = count/rate
    if (ev.get("inputs", {}).get("timeline", {}).get("sha256") != sha(timeline)
            or ev.get("inputs", {}).get("audio", {}).get("sha256") != audio["sha256"]
            or sha(mix_spec.parent/spec["narration"]) != audio["sha256"]
            or not number(ev.get("duration"), total-1/rate, total+1/rate)):
        raise ValueError("render, timeline and mix narration must match")
    if "foley" in spec:
        raise ValueError("refuse to replace existing authored Foley")
    manifest_path = mix_spec.parent/spec["manifest"]
    manifest = read(manifest_path)["assets"]
    if rules.get("version") == 1 and rules.get("scene_events") is True:
        return scene_mix(ev, clock, spec, rules, manifest_path, manifest, mix_spec, evidence, policy)
    if rules.get("version") != 1 or not isinstance(rules.get("rules"), list):
        raise ValueError("invalid material policy")
    if len(rules["rules"]) > 64:
        raise ValueError("too many sound rules")
    rule_map = {}
    for rule in rules["rules"]:
        key = (rule["shot"], rule["verb"], rule["kind"])
        if key in rule_map or not all(isinstance(k,str) and k for k in key):
            raise ValueError("duplicate or invalid sound rule")
        if rule["verb"] not in ("walk", "transfer", "carry", "relocate", "reach", "seat-transition") or (rule["kind"], rule["material"]) not in ASSETS:
            raise ValueError("unsupported contact/material mapping")
        if not number(rule.get("gain_db",-30),-80,-20) or not number(rule.get("pan",0),-1,1) or not number(rule.get("distance",1),1,100):
            raise ValueError("invalid conservative sound gain or position")
        rule_map[key] = rule
    actions = ev.get("constructionActions")
    if not isinstance(actions,list) or not actions or len(actions)>64:
        raise ValueError("no bounded construction action evidence")
    shots = {s["id"]: s for s in ev["shots"]}
    events, omitted, used = [], [], set()
    for i, action in enumerate(actions):
        shot, verb = action["shot"], action["verb"]
        bounds = shots.get(shot)
        if (not bounds or action.get("status") != "passed" or action.get("scope") != "generated-state-only"
                or not number(action["start"],bounds["start"],bounds["end"])
                or not number(action["end"],action["start"],bounds["end"])
                or action["end"] <= action["start"] or not isinstance(action.get("events"),list)
                or len(action["events"])>64):
            raise ValueError("invalid action evidence")
        previous = -1
        for j, event in enumerate(action["events"]):
            at, kind = event["at"],event["kind"]
            if not number(at,action["start"],action["end"]) or at<previous or not at<min(total,bounds["end"]):
                raise ValueError("contact event outside action/narration clock")
            previous = at
            if kind not in {"walk":{"footstep"},"carry":{"footstep"},"relocate":{"grasp","footstep","set-down"},"transfer":{"grasp","set-down"},"reach":{"touch"},"seat-transition":{"seat-contact","seat-release"},"conversation":set()}.get(verb,set()):
                raise ValueError("contact kind does not match action")
            key = (shot,verb,kind)
            rule = rule_map.get(key)
            if rule is None:
                omitted.append(dict(shot=shot,verb=verb,kind=kind,at=at,reason="no authored material rule"))
                continue
            used.add(key)
            name = ASSETS[(kind,rule["material"])]
            asset = manifest.get(name,{})
            file = (manifest_path.parent/asset.get("file","")).resolve()
            if asset.get("kind")!="foley" or not asset.get("license") or not file.is_file() or sha(file)!=asset.get("sha256"):
                raise ValueError("missing or mismatched licensed Foley asset: "+name)
            sample = round(at*rate)
            if not 0<=sample<count:
                raise ValueError("rounded event outside narration")
            events.append(dict(id="action-%d-%d"%(i+1,j+1),sample=sample,
                file=os.path.relpath(file,mix_spec.parent.resolve()),action=verb+":"+kind,
                material=rule["material"],gain_db=rule.get("gain_db",-30),
                pan=rule.get("pan",0),distance=rule.get("distance",1)))
    if used != set(rule_map):
        raise ValueError("sound rule matches no generated contact event")
    if len(events)>64:
        raise ValueError("Foley exceeds existing 64-event mixer limit")
    events.sort(key=lambda e:(e["sample"],e["id"]))
    # Existing mixer uses this hash as provenance metadata. The compiler itself
    # verified the actual file and clock; no claim of cryptographic attestation.
    source = sha(evidence)
    spec["foley"] = dict(schema="video-creator.foley",version=1,sample_rate=rate,
                         source_sha256=source,events=events)
    report = dict(schema="video-creator.action-foley",version=1,status="compiled-not-listened",
                  source_sha256=source,video_sha256=ev["media"]["sha256"],timeline_sha256=sha(timeline),
                  policy_sha256=sha(policy),events=events,omitted=omitted,
                  limitations="Generated contact state, not pixel verification; synthetic audio; review actual rendered contact and mixed sound.")
    return spec,report


if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for name in ("video","evidence","timeline","mix-spec","policy","out"):
        p.add_argument("--"+name,required=True,type=Path)
    a=p.parse_args()
    if a.out.resolve().parent!=a.mix_spec.resolve().parent:
        p.error("output mix spec must share input spec directory to preserve relative paths")
    report_path=a.out.with_suffix(".action-foley.json")
    if a.out.exists() or report_path.exists():
        p.error("refuse to overwrite existing mix spec or report")
    spec,report=compile_mix(a.video,a.evidence,a.timeline,a.mix_spec,a.policy)
    with a.out.open("x",encoding="utf-8") as f:
        json.dump(spec,f,ensure_ascii=False,indent=2)
    with report_path.open("x",encoding="utf-8") as f:
        json.dump(report,f,ensure_ascii=False,indent=2)
    print("Compiled %d contact sounds, omitted %d; review required."%(len(report["events"]),len(report["omitted"])))
