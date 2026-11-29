"""Read-only mix authoring diagnostics, not a mixer or perceptual acceptance gate.

python -I analyze_mix.py mix-spec.json [--intent intent.json]
Intent is optional: {"speech":[[start,end]],"background_rests":[[start,end]]}.
Times are narration seconds; empty arrays mean explicitly no intervals.
"""
import argparse
import importlib.util
import json
import math
from pathlib import Path


def sibling(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


prof = sibling("profile_audio")
mixer = sibling("mix_audio")
MAX_EVENTS = 128


def intervals(intent, key, total):
    if key not in intent:
        return None
    values = intent[key]
    if not isinstance(values, list) or len(values) > 1000:
        raise ValueError(f"Invalid {key} intervals")
    result = []
    for pair in values:
        if (not isinstance(pair, list) or len(pair) != 2 or
                any(type(x) not in (int, float) or not math.isfinite(x) for x in pair)
                or not 0 <= pair[0] < pair[1] <= total + 1e-9):
            raise ValueError(f"Invalid {key} interval")
        if result and pair[0] < result[-1][1]:
            raise ValueError(f"{key} intervals must be ordered and nonoverlapping")
        result.append(pair)
    return result


def overlap(a, b):
    return max(0, min(a[1], b[1]) - max(a[0], b[0]))


def band_comparison(a, b):
    """Shape similarity on common measured bands, not an audibility model."""
    aa = {x["center_hz"]: x["rms_dbfs"] for x in a["bands"]}
    bb = {x["center_hz"]: x["rms_dbfs"] for x in b["bands"]}
    common = sorted(aa.keys() & bb.keys())
    if not common:
        return None
    def normalized(values):
        peak = max((values[k] for k in common if values[k] is not None), default=None)
        if peak is None:
            return None
        energy = [10 ** ((values[k] - peak)/10) if values[k] is not None else 0 for k in common]
        return [x/sum(energy) for x in energy]
    x, y = normalized(aa), normalized(bb)
    if x is None or y is None:
        return None
    return dict(common_centers_hz=common,
                shape_overlap=round(sum(min(i,j) for i,j in zip(x,y)), 4))


def analyze(spec_path, intent=None):
    spec_path = Path(spec_path).resolve(strict=True)
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    base = spec_path.parent
    intent = {} if intent is None else intent
    if not isinstance(intent, dict):
        raise ValueError("Intent must be an object")
    manifest = json.loads((base/spec["manifest"]).read_text(encoding="utf-8")) if spec.get("manifest") else {"assets": {}}
    known = {a["sha256"]: a for a in manifest["assets"].values() if a.get("license")}
    cache = {}
    def asset(file, verify=True, kind=None):
        path = (base/file).resolve(strict=True)
        if path not in cache:
            p = prof.profile(path)
            cache[path] = p
        p = cache[path]
        entry = known.get(p["sha256"])
        if verify and (not entry or (kind and entry.get("kind") != kind)):
            raise ValueError(f"Asset without verified provenance or required kind: {file}")
        if "bands" not in p:
            p["bands"] = prof.octave_profile(path,p["channels"],p["sample_rate"])
            p["mono_bands"] = (prof.octave_profile(path,p["channels"],p["sample_rate"],mono=True)
                               if p["channels"] != 1 else p["bands"])
        return p
    narration = asset(spec["narration"], verify=False)
    total = mixer.duration(base/spec["narration"])
    speech = intervals(intent,"speech",total)
    rests = intervals(intent,"background_rests",total)
    layers = []
    spectra = {}
    def add(id, kind, file, start, end, gain, distances=None):
        if type(gain) not in (int,float) or not math.isfinite(gain):
            raise ValueError("Invalid gain")
        p = asset(file,kind="foley" if kind=="foley" else None)
        spatial = distances is not None
        source = p["mono"] if spatial else p["native"]
        native = source["rms_dbfs"]
        if spatial:
            levels = [prof.estimated_spatial_rms(native,gain,d) for d in (max(distances),min(distances))]
        else:
            level = None if native is None else round(native+gain,3)
            levels = [level,level]
        if end <= start:
            raise ValueError("Invalid layer interval")
        span = [start,end]
        layers.append(dict(id=id,kind=kind,file=file,sha256=p["sha256"],interval=span,
                           source_rms_dbfs=native,gain_db=gain,estimated_rms_range_dbfs=levels,
                           speech_overlap_seconds=None if speech is None else round(sum(overlap(span,s) for s in speech),6),
                           background_rest_overlap_seconds=None if rests is None else round(sum(overlap(span,s) for s in rests),6)))
        spectra[id] = p["mono_bands"] if spatial else p["bands"]
    sfx = spec.get("sfx",[])
    if not isinstance(sfx,list) or len(sfx)>MAX_EVENTS:
        raise ValueError("Too many SFX for bounded preflight")
    if spec.get("music"):
        m=spec["music"]
        if mixer.duration(base/m["file"]) < total:
            raise ValueError("Music shorter than narration")
        add("music","music",m["file"],0,total,m.get("gain_db",0))
    for i,(track,start,end,gain,fi,fo,keys) in enumerate(mixer.ambience_tracks(spec,total)):
        if mixer.duration(base/track["file"])+1/48000 < (end-start)/48000:
            raise ValueError("Ambience shorter than authored interval")
        add(f"ambience:{i}","ambience",track["file"],start/48000,end/48000,gain,[k[2] for k in keys])
    for e in mixer.foley_events(spec,total):
        start=e["start_sample"]/48000
        add("foley:"+e["id"],"foley",e["file"],start,min(total,start+mixer.duration(base/e["file"])),e["gain_db"],[e["distance"]])
    for i,s in enumerate(sfx):
        if type(s["at"]) not in (int,float) or not 0<=s["at"]<total:
            raise ValueError("SFX outside narration")
        start=round(s["at"]*1000)/1000
        if start >= total:
            continue
        add(f"sfx:{i}","sfx",s["file"],start,min(total,start+mixer.duration(base/s["file"])),s.get("gain_db",-18))
    pairs=[]
    for i,a in enumerate(layers):
        for b in layers[i+1:]:
            seconds=overlap(a["interval"],b["interval"])
            if seconds:
                pairs.append(dict(a=a["id"],b=b["id"],scheduled_overlap_seconds=round(seconds,6),
                                  spectral_shape=band_comparison(spectra[a["id"]],spectra[b["id"]])))
    for layer in layers:
        layer["narration_spectral_shape"]=band_comparison(narration["bands"],spectra[layer["id"]])
        layer["potential_background_rest_conflict"]=None if rests is None else bool(layer["background_rest_overlap_seconds"])
    # Report peak scheduled concurrency, not audible concurrency.
    boundaries=sorted((t,delta) for l in layers for t,delta in [(l["interval"][0],1),(l["interval"][1],-1)])
    active=maximum=0
    for _,delta in boundaries:
        active+=delta
        maximum=max(active,maximum)
    for path,p in cache.items():
        if prof.digest(path)!=p["sha256"]:
            raise ValueError("Audio changed during analysis")
    return dict(schema="video-creator.mix-preflight",version=1,narration_seconds=total,
                narration_rms_dbfs=narration["native"]["rms_dbfs"],layers=layers,pairs=pairs,
                maximum_scheduled_background_layers=maximum,speech_intervals_supplied=speech is not None,
                background_rests_supplied=rests is not None,
                limitations=["Whole-source levels and spectral shapes; not interval-specific or rendered stem measurements.",
                             "Estimates exclude fades, ducking, trimming, channel conversion for nonspatial sources, and master processing.",
                             "Scheduled overlap can include silent material; rest conflicts require inspection.",
                             "No perceptual thresholds, automatic gain changes, or mix acceptance."])


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("spec",type=Path)
    parser.add_argument("--intent",type=Path)
    args=parser.parse_args()
    intent=json.loads(args.intent.read_text(encoding="utf-8")) if args.intent else None
    print(json.dumps(analyze(args.spec,intent),indent=2,allow_nan=False))


if __name__=="__main__":
    main()
