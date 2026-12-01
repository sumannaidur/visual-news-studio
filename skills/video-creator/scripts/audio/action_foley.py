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
          ("set-down", "wood"): "wood-impact",
          ("set-down", "metal"): "metal-contact"}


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
    if rules.get("version") != 1 or not isinstance(rules.get("rules"), list):
        raise ValueError("invalid material policy")
    if len(rules["rules"]) > 64:
        raise ValueError("too many sound rules")
    rule_map = {}
    for rule in rules["rules"]:
        key = (rule["shot"], rule["verb"], rule["kind"])
        if key in rule_map or not all(isinstance(k,str) and k for k in key):
            raise ValueError("duplicate or invalid sound rule")
        if rule["verb"] not in ("walk", "transfer") or (rule["kind"], rule["material"]) not in ASSETS:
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
            if kind not in {"walk":{"footstep"},"transfer":{"grasp","set-down"},"conversation":set()}.get(verb,set()):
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
