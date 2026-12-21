"""P014.6 focused creative-plan / cue-resolver tests with synthetic, provider-neutral timelines (no TTS needed).

python -I scripts/tests/test_plan.py [--work <folder outside the package>]
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import wave

SOURCE = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("--work", default=str(Path(tempfile.gettempdir()) / "vc-plan-tests"))
work = Path(ap.parse_args().work).resolve()
work.mkdir(parents=True, exist_ok=True)
work = Path(tempfile.mkdtemp(prefix="run-", dir=work))
pkg = work / "installed" / "video-creator"
shutil.copytree(SOURCE, pkg, ignore=shutil.ignore_patterns("test-*results.json", "__pycache__"))
S = pkg / "scripts"
results = []
digest = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
snapshot = lambda: {p.relative_to(pkg).as_posix(): digest(p) for p in sorted(pkg.rglob("*")) if p.is_file()}
before = snapshot()
RATE = 24000


def check(name, ok, **detail):
    results.append(dict(name=name, ok=bool(ok), **detail))
    print(("PASS " if ok else "FAIL ") + name + " " + json.dumps(detail, ensure_ascii=True)[:260])


def py(*args):
    return subprocess.run([sys.executable, "-I", *map(str, args)], capture_output=True, text=True, encoding="utf-8")


def write(project, rel, obj):
    path = Path(project) / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(obj if isinstance(obj, str) else json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def synthetic_timeline(project, locale, segments, name="narration"):
    """segments: [(id, [(word, start, end) | (word, None, None)], length_samples)] → silent WAV + combined-style timeline."""
    total = sum(n for _, _, n in segments)
    wav = Path(project) / f"narration/{name}.wav"
    wav.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(b"\0\0" * total)
    text, records, meta, offset = "", [], [], 0
    for sid, words, n in segments:
        if text:
            text += " "
        base = len(text)
        seg_words = []
        for wd, st, en in words:
            lo = len(text); text += wd + " "
            seg_words.append(dict(kind="word", label=wd, start=None if st is None else st + offset, end=None if en is None else en + offset,
                                  source=None if st is None else "forced_alignment", segment=sid, text_ref=dict(field="speech", start=lo, end=lo + len(wd))))
        text = text.rstrip()
        mapped = [w for w in seg_words if w["start"] is not None]
        records += seg_words
        records.append(dict(kind="phrase", label=text[base:], start=mapped[0]["start"], end=mapped[-1]["end"], source="forced_alignment", segment=sid,
                            text_ref=dict(field="speech", start=base, end=len(text))))
        meta.append(dict(id=sid, run_id=f"run-{sid}", validation="unreviewed", offset_samples=offset, sample_count=n, gap_after_samples=0))
        offset += n
    timeline = dict(version=1, unit="sample", locale=locale, validation="unreviewed", run_id="combined-test",
                    audio=dict(path=wav.relative_to(project).as_posix(), sha256=digest(wav), sample_rate=RATE, sample_count=total),
                    text=dict(display=text, speech=text), segments=meta,
                    records=sorted(records, key=lambda r: (r["kind"] != "word", r["start"] if r["start"] is not None else -1)))
    path = write(project, f"narration/{name}.timeline.json", timeline)
    return wav, path


def config(name, locale, *options):
    out = work / f"{name}.json"
    py(S / "preferences.py", "resolve", f"locale={locale}", *options, "--store", work / "prefs.json", "--json", out)
    return out


def complete(project, stage, outputs):
    py(S / "project.py", "start", project, stage)
    ev = write(project, f"qa/{stage}-{len(outputs)}-{digest(outputs[0])[:6]}.json", {"passed": True})
    done = py(S / "project.py", "complete", project, stage, *sum((["--output", o] for o in outputs), []), "--evidence", ev)
    assert done.returncode == 0, done.stderr


def new_project(locale, segments, *options):
    P = Path(json.loads(py(S / "project.py", "init", "--root", work / "projects", "--topic", "generic", "--config", config(locale, locale, *options)).stdout)["created"]["project"])
    complete(P, "research", [write(P, "research/claims.json", {"claims": []})])
    complete(P, "script", [write(P, "script/script.json", {"generic": True})])
    wav, tl = synthetic_timeline(P, locale, segments)
    complete(P, "narration", [wav, tl])
    return P, tl


def plan(tl, shots, **extra):
    return dict(schema="video-creator.creative-plan", version=1, narration=dict(timeline="narration/narration.timeline.json", sha256=digest(tl)),
                style="paper-explainer", style_reason="agent's documented reason", guardrails=["must not imply a guarantee"],
                story=[dict(segment="s1", role="hook", idea="first idea"), dict(segment="s2", role="resolution", idea="pay-off")],
                motifs=[dict(id="m1", stands_for="the repeated word")], assets=[dict(id="a1", kind="original", description="original drawing")],
                shots=shots) | extra


def run_plan(P, doc, command="validate"):
    write(P, "plan/creative-plan.json", doc)
    done = py(S / "plan.py", command, P)
    try:
        out = json.loads(done.stdout) if done.stdout.strip() else {}
    except ValueError:
        out = {}
    return done.returncode, out, done.stderr.strip()


# Kannada fixture: the word ಮರ is repeated (once per segment); ಸದಾ has no measured timing.
KN = [("s1", [("ಮರ", 2400, 12000), ("ನೆರಳು", 12000, 24000), ("ಕೊಡುತ್ತದೆ।", 24000, 34800)], 36000),
      ("s2", [("ಮರ", 2400, 12000), ("ಸದಾ", None, None), ("ತಂಪು", 12000, 24000), ("ನೀಡುತ್ತದೆ।", 24000, 34800)], 36000)]
P, tl = new_project("kn-IN", KN)
obj = [dict(id="o1", asset="a1", motif="m1", description="tree")]

real, clock = new_project("kn-IN", KN, "realistic_environments=true")
doc = plan(clock, [dict(id="only", purpose="tree", objects=obj, cues=[])])
check("realistic setting needs art direction", "art_direction" in run_plan(real, doc)[2])
doc["art_direction"] = dict(treatment="natural", palette={"bark":"#623320"}, surface="rough bark")
check("realistic setting needs environment", "requires environment" in run_plan(real, doc)[2])

# Different shot counts.
code, out, err = run_plan(P, plan(tl, [dict(id="only", purpose="whole idea", objects=obj, cues=[dict(object="o1", action="appear", at={"word": "ನೆರಳು"})])]))
check("one-shot plan resolves", code == 0 and out.get("shots") == 1 and out.get("cues") == 1, err=err[-150:])
three = [dict(id="a", purpose="hook", objects=obj, cues=[dict(object="o1", action="appear", at={"word": "ಮರ", "segment": "s1"})]),
         dict(id="b", purpose="turn", start={"word": "ಕೊಡುತ್ತದೆ"}, objects=obj, cues=[dict(object="o1", action="emphasis", at={"shot": "b", "offset_ms": 300})]),
         dict(id="c", purpose="pay-off", start={"segment": "s2"}, objects=obj, camera=[dict(at={"phrase_index": 0, "segment": "s2", "edge": "end", "offset_ms": -100}, intent="settle")],
              cues=[dict(object="o1", action="reveal", at={"word": "ಮರ", "occurrence": 2}), dict(object="o1", action="glow", at={"word": "ತಂಪು", "edge": "end"})])]
code, out, err = run_plan(P, plan(tl, three))
check("three-shot plan resolves with word, segment, phrase, shot-relative and offset anchors", code == 0 and out.get("shots") == 3 and out.get("cues") == 4, err=err[-150:])

# Ledger integration and exact resolution values.
code, ev, err = run_plan(P, plan(tl, three), "resolve")
res = json.loads((P / "plan/resolved-plan.json").read_text(encoding="utf-8")) if code == 0 else {}
st = json.loads((P / "project.json").read_text(encoding="utf-8"))["stages"]["creative-plan"]
shots = {s["id"]: s for s in res.get("shots", [])}
ok = code == 0 and st["state"] == "completed" and len(st["outputs"]) == 2 and \
    shots["a"]["cues"][0]["at"]["sample"] == 2400 and shots["b"]["start"]["sample"] == 24000 and \
    shots["b"]["cues"][0]["at"]["sample"] == 24000 + 7200 and shots["c"]["start"]["sample"] == 36000 and \
    shots["c"]["cues"][0]["at"]["sample"] == 36000 + 2400 and shots["c"]["cues"][1]["at"]["sample"] == 36000 + 24000 and \
    shots["c"]["camera"][0]["at"]["sample"] == 36000 + 34800 - 2400 and shots["c"]["end"]["sample"] == 72000
check("resolve completes the ledger stage with exact sample times", ok, stage=st["state"], err=err[-150:])
check("resolved plan keeps timeline hash, timing sources and unreviewed status", res.get("resolution", {}).get("timeline_sha256") == digest(tl)
      and res["resolution"]["timing_status"] == "unreviewed" and res["resolution"]["record_sources"] == ["forced_alignment"]
      and shots["c"]["cues"][0]["at"]["timing_source"] == "forced_alignment")

# VQ05: the optional film palette is independent of rendering backend.
base_art = dict(treatment="Editorial ink and wash", palette={"ink": "#252a30", "soil": "#a68867"}, edges="Selective ink", surface="Matte wash")
art_shots = [dict(s) for s in three]
art_shots[1]["art_direction"] = dict(treatment="Technical cutaway", palette={"soil": "#936d52", "metal": "#87949c"})
art_doc = plan(tl, art_shots, art_direction=base_art)
code, _, err = run_plan(P, art_doc)
check("VQ05 film appearance and motivated shot override resolve independently of backend", code == 0, err=err[-150:])
for bad, label in [
    (dict(treatment="Illustration", palette={"ink": "url(#bad)"}), "non-hex paint"),
    (dict(treatment="Illustration", palette={"none": "#252a30"}), "reserved role"),
    (dict(treatment="Illustration", palette={}), "empty palette"),
    (dict(treatment="Illustration", palette={"ink": "#252a30"}, backend="paper"), "unexpected backend field"),
]:
    code, _, err = run_plan(P, plan(tl, three, art_direction=bad))
    check("VQ05 rejects " + label, code == 1 and "[art-direction]" in err)
code, _, err = run_plan(P, plan(tl, art_shots))
check("VQ05 rejects orphan shot override", code == 1 and "[art-direction]" in err)

# Missing, ambiguous, unmapped and out-of-range references; ordering and bounds; provenance; styles.
def single(cue_at, **shot_extra):
    return plan(tl, [dict(id="x", purpose="p", objects=obj, cues=[dict(object="o1", action="a", at=cue_at)], **shot_extra)])

cases = [("ambiguous repeated word", single({"word": "ಮರ"}), "ambiguous-reference"),
         ("missing word", single({"word": "ಹೂವು"}), "missing-reference"),
         ("occurrence beyond matches", single({"word": "ಮರ", "occurrence": 3}), "missing-reference"),
         ("unmapped word (no invented time)", single({"word": "ಸದಾ"}), "unmapped-reference"),
         ("offset out of range", single({"word": "ನೀಡುತ್ತದೆ", "edge": "end", "offset_ms": 900}), "out-of-range"),
         ("unknown segment", single({"word": "ಮರ", "segment": "s9"}), "unknown-segment"),
         ("cue outside its shot", plan(tl, [dict(id="x", purpose="p", objects=obj), dict(id="y", purpose="q", start={"segment": "s2"}, objects=obj,
                                                                                         cues=[dict(object="o1", action="a", at={"word": "ಮರ", "segment": "s1"})])]), "cue-outside-shot"),
         ("cues out of time order", single({"word": "ತಂಪು"}) | {"shots": [dict(id="x", purpose="p", objects=obj, cues=[dict(object="o1", action="a", at={"word": "ತಂಪು"}),
                                                                                                                   dict(object="o1", action="b", at={"word": "ನೆರಳು"})])]}, "cue-order"),
         ("shot starting before the previous one", plan(tl, [dict(id="x", purpose="p"), dict(id="y", purpose="q", start={"segment": "s2"}),
                                                             dict(id="z", purpose="r", start={"word": "ನೆರಳು"})]), "cue-order"),
         ("cue on an object outside the shot", single({"word": "ತಂಪು"}) | {"shots": [dict(id="x", purpose="p", objects=obj, cues=[dict(object="ghost", action="a", at={"word": "ತಂಪು"})])]}, "missing-reference"),
         ("licensed asset without licence", plan(tl, [dict(id="x", purpose="p")], assets=[dict(id="a1", kind="licensed", description="photo", source="somewhere")]), "asset-provenance"),
         ("unregistered style", plan(tl, [dict(id="x", purpose="p")]) | {"style": "watercolour"}, "unknown-style"),
         ("extension for an unregistered style", plan(tl, [dict(id="x", purpose="p")], extensions={"oil-paint": {}}), "unknown-style")]
for name, doc, code_expected in cases:
    code, out, err = run_plan(P, doc)
    check(f"rejects {name}", code == 1 and f"[{code_expected}]" in err, err=err[-110:])
code, out, err = run_plan(P, plan(tl, [dict(id="x", purpose="p")], extensions={"paper-explainer": {"plates": ["sky", "ground"], "grain": True},
                                                                               "3d-explainer": {"note": "considered, not chosen"}}))
check("style-specific extensions pass through the common contract unchanged", code == 0, err=err[-120:])

# Cinematic intent remains metadata; original anchor resolution and legacy plans are unchanged.
direction = dict(action="shade moves across the ground", environment="tree beside a path",
                 composition="tree and shadow dominate", viewpoint="wide, static",
                 lighting="sun from left", performance={"omit": "no characters"},
                 sound="leaves rustle", continuity="shadow connects to next beat",
                 technique="layered SVG", assets=["a1"])
cin = plan(tl, [dict(id="x", purpose="p", direction=direction)], cinematic=True)
code, out, err = run_plan(P, cin, "resolve")
resolved_cin = json.loads((P / "plan/resolved-plan.json").read_text(encoding="utf-8")) if code == 0 else {}
check("cinematic direction survives resolution", code == 0 and resolved_cin.get("shots", [{}])[0].get("direction") == direction, err=err[-120:])
for name, bad in [
    ("missing shot direction", plan(tl, [dict(id="x", purpose="p")], cinematic=True)),
    ("unknown asset", plan(tl, [dict(id="x", purpose="p", direction=direction | {"assets": ["ghost"]})], cinematic=True)),
    ("empty omission reason", plan(tl, [dict(id="x", purpose="p", direction=direction | {"performance": {"omit": " "}})], cinematic=True)),
    ("omitted essential action", plan(tl, [dict(id="x", purpose="p", direction=direction | {"action": {"omit": "none"}})], cinematic=True)),
    ("invalid opt-in", cin | {"cinematic": "true"}),
]:
    code, out, err = run_plan(P, bad)
    check("rejects cinematic " + name, code == 1 and "[invalid-direction]" in err, err=err[-120:])

# Production routing only: set the flag in an isolated synthetic fixture, then restore it.
manifest_path = P / "project.json"
original_manifest = manifest_path.read_bytes()
fixture_manifest = json.loads(original_manifest)
fixture_manifest["production_policy"] = "preview-review-v1"
write(P, "project.json", fixture_manifest)
try:
    for name, doc in [("omitted", plan(tl, [dict(id="x", purpose="p")])), ("false", cin | {"cinematic": False})]:
        code, out, err = run_plan(P, doc)
        check("production refuses cinematic " + name, code == 1 and "[invalid-direction]" in err)
    code, out, err = run_plan(P, cin)
    check("production accepts valid cinematic plan", code == 0, err=err[-120:])
    fixture_manifest["production_policy"] = "preview-review-v3"
    fixture_manifest["scene_direction_policy"] = "shot-direction-v1"
    write(P, "project.json", fixture_manifest)
    for name, doc in [("missing cinematic", cin | {"cinematic": False}),
                      ("missing direction", plan(tl, [dict(id="x", purpose="p")], cinematic=True))]:
        code, out, err = run_plan(P, doc)
        check("current pinned production refuses " + name, code == 1 and "[invalid-direction]" in err, err=err[-120:])
    code, out, err = run_plan(P, cin)
    check("current pinned production accepts complete existing directions", code == 0, err=err[-120:])
    fixture_manifest["plan_implementation_policy"]="planned-artwork-v1"
    write(P,"project.json",fixture_manifest)
    code,_,err=run_plan(P,cin)
    check("implementation policy rejects absent named artwork",code==1 and "[plan-artwork]" in err,err=err[-160:])
    for name,objects in [("duplicate",[dict(id="tree",asset="a1"),dict(id="tree",asset="a1")]),("unmapped",[dict(id="tree")])]:
        doc=plan(tl,[dict(id="x",purpose="p",direction=direction,objects=objects)],cinematic=True)
        code,_,err=run_plan(P,doc)
        check("implementation policy rejects "+name,code==1 and "[plan-artwork]" in err,err=err[-160:])
    good=plan(tl,[dict(id="x",purpose="p",direction=direction,objects=[dict(id="tree",asset="a1")])],cinematic=True)
    code,_,err=run_plan(P,good)
    check("implementation policy accepts named mapped artwork",code==0,err=err[-160:])
    del fixture_manifest["plan_implementation_policy"]
    del fixture_manifest["scene_direction_policy"]
    write(P, "project.json", fixture_manifest)
    code, out, err = run_plan(P, plan(tl, [dict(id="x", purpose="p")]))
    check("older unpinned v3 plan remains compatible", code == 0, err=err[-120:])
finally:
    manifest_path.write_bytes(original_manifest)
    write(P, "plan/creative-plan.json", cin)

# Stale narration: a plan written against another narration, and narration changing after the plan completed.
stale = plan(tl, three) | {"narration": dict(timeline="narration/narration.timeline.json", sha256="0" * 64)}
code, out, err = run_plan(P, stale)
check("plan bound to a different narration hash is rejected", code == 1 and "[stale-narration]" in err)
py(S / "project.py", "verify", P)
wav2, tl2 = synthetic_timeline(P, "kn-IN", [KN[0], ("s2", KN[1][1], 40000)], name="narration-v2")
tl.write_text(tl2.read_text(encoding="utf-8").replace("narration-v2.wav", "narration.wav"), encoding="utf-8")
shutil.copy(wav2, P / "narration/narration.wav")
out = json.loads(py(S / "project.py", "verify", P).stdout)
code, o2, err = run_plan(P, plan(tl, three))
check("changed narration invalidates the completed plan stage and blocks the old plan", out["stages"]["narration"] == "invalidated"
      and out["stages"]["creative-plan"] == "invalidated" and code == 1 and ("[narration-not-verified]" in err or "[stale-narration]" in err), err=err[-120:])

# A failed resolve is recorded in the ledger with evidence.
Q, tlq = new_project("kn-IN", KN)
code, out, err = run_plan(Q, single({"word": "ಮರ"}) | {"narration": dict(timeline="narration/narration.timeline.json", sha256=digest(tlq))}, "resolve")
sq = json.loads((Q / "project.json").read_text(encoding="utf-8"))["stages"]["creative-plan"]
check("a failing resolve fails the ledger stage with its reason and evidence", code == 1 and sq["state"] == "failed"
      and "ambiguous-reference" in sq["failure"]["reason"] and sq["failure"]["evidence"] == "plan/plan-evidence.json")

# Locale independence: the same contract and resolver on an English timeline.
EN = [("s1", [("Trees", 0, 9600), ("give", 9600, 14400), ("shade.", 14400, 26400)], 30000),
      ("s2", [("Trees", 2400, 12000), ("cool", 12000, 20000), ("air.", 20000, 28000)], 30000)]
E, tle = new_project("en-IN", EN)
code, out, err = run_plan(E, plan(tle, [dict(id="a", purpose="p", objects=obj, cues=[dict(object="o1", action="a", at={"word": "shade"})]),
                                       dict(id="b", purpose="q", start={"segment": "s2"}, objects=obj, cues=[dict(object="o1", action="b", at={"word": "Trees", "occurrence": 2})])]), "resolve")
r = json.loads((E / "plan/resolved-plan.json").read_text(encoding="utf-8")) if code == 0 else {}
check("English timeline resolves with the same contract (punctuation-insensitive word match)", code == 0
      and r["shots"][0]["cues"][0]["at"]["sample"] == 14400 and r["shots"][1]["cues"][0]["at"]["sample"] == 32400, err=err[-120:])

# Subject-neutral production separates draft resolution from reviewed completion.
# The fixture uses the existing contract flag after upstream synthetic setup.
R, tlr = new_project("en-IN", EN)
manifest = json.loads((R / "project.json").read_text(encoding="utf-8"))
manifest["scene_contract"] = "subject-neutral-v1"
write(R, "project.json", manifest)
intent = dict(mode="comparison", subject="Two intentionally simplified visual references",
              reason="Compare the two reference states at the spoken words",
              hold_reason="Static comparison is the actual explanatory relationship")
doc = plan(tlr, [dict(id="a", purpose="whole idea", objects=obj, visual_intent=intent)])
# Refuse native-incompatible IDs in planning, rather than forcing a reviewed
# plan to be reopened during measured beat or renderer construction.
for label, shot in [
    ("underscore shot", dict(id="shot_a", objects=obj)),
    ("underscore object", dict(id="shot-a", objects=[obj[0] | {"id": "o_a"}])),
    ("underscore cue", dict(id="shot-a", objects=obj, cues=[dict(id="cue_a", object=obj[0]["id"], action="reveal", at={"segment": "s1"})])),
    ("leading digit", dict(id="1-shot", objects=obj)),
    ("overlong shot", dict(id="a" * 65, objects=obj)),
]:
    bad = plan(tlr, [dict(purpose="whole idea", visual_intent=intent, **shot)])
    code, _, err = run_plan(R, bad, "resolve")
    check("planning rejects native-incompatible " + label, code == 1 and "native-id" in err
          and json.loads((R / "project.json").read_text(encoding="utf-8"))["stages"]["creative-plan"]["state"] == "pending"
          and not (R / "plan/resolved-plan.json").exists(), err=err[-150:])
same = dict(intent, mode="action", before="The wheel is still", change="The wheel rotates", after="THE wheel is still.")
code, _, err = run_plan(R, plan(tlr, [dict(id="a", purpose="rotation", objects=obj, visual_intent=same)]))
check("reject copied action states", code == 1 and "visual-intent" in err)
sys.path.insert(0, str(S))
sys.dont_write_bytecode = True
from plan import story_shots
with tempfile.TemporaryDirectory() as folder:
    tmp = Path(folder)
    proof = tmp / "speech.json"
    proof.write_text(json.dumps(dict(story_check=dict(anchors=dict(
        answer=dict(segment="a", quote="moves now."), payoff=dict(segment="a", quote="normalized"))))))
    pj_test = dict(story_policy="spoken-anchors-v1", stages=dict(narration=dict(validation=dict(
        evidence=proof.name, evidence_sha256=digest(proof)))))
    clock = dict(records=[dict(kind="word", segment="a", label=t, start=i*10, end=i*10+10)
                          for i,t in enumerate(["It", "moves", "now"])])
    film = dict(resolution=dict(sample_rate=10), shots=[dict(id=str(i), start=dict(sample=i*10), end=dict(sample=i*10+10)) for i in range(3)])
    spans = story_shots(tmp, pj_test, clock, film)
    check("speech boundaries exclude prior shot and label fallback",
          spans["answer"]["shots"] == ["1", "2"] and spans["answer"]["scope"] == "words"
          and spans["payoff"]["scope"] == "segment" and len(spans["payoff"]["shots"]) == 3)
valid_native = plan(tlr, [dict(id="shot-a", purpose="whole idea", objects=[obj[0] | {"id": "o-a"}], visual_intent=intent,
                                 cues=[dict(id="cue-a", object="o-a", action="reveal", at={"segment": "s1"})])])
code, _, err = run_plan(R, valid_native)
check("planning accepts native-compatible hyphenated shot object and cue ids", code == 0, err=err[-150:])
code, draft, err = run_plan(R, doc, "resolve")
state = lambda: json.loads((R / "project.json").read_text(encoding="utf-8"))["stages"]["creative-plan"]
check("subject-neutral resolution produces draft and phrase index without completing the stage",
      code == 0 and draft.get("draft") is True and draft.get("completed") is False
      and len(draft.get("phrase_review_index", [])) == 2 and state()["state"] == "pending"
      and not (R / "plan/plan-evidence.json").exists(), err=err[-150:])
# P08.9.3: compact draft output is presentation only; exact evidence is unchanged.
draft_bytes = (R / "plan/resolved-plan.json").read_bytes()
ledger_bytes = (R / "project.json").read_bytes()
compact_run = py(S / "plan.py", "resolve", R, "--compact")
compact = json.loads(compact_run.stdout) if compact_run.returncode == 0 else {}
check("compact resolve retains exact hashes and full saved draft without repeating phrase text",
      compact_run.returncode == 0 and compact.get("phrase_review_count") == len(draft["phrase_review_index"])
      and "phrase_review_index" not in compact
      and "staging_review" in draft and compact.get("staging_review") == draft["staging_review"]
      and all(compact.get(k) == draft[k] for k in ("creative_plan_sha256", "resolved_plan_sha256", "timeline_sha256"))
      and compact.get("review_budget") == draft.get("review_budget")
      and (R / "plan/resolved-plan.json").read_bytes() == draft_bytes
      and (R / "project.json").read_bytes() == ledger_bytes, err=compact_run.stderr[-150:])
eco_doc = json.loads(ledger_bytes)
eco_doc["config"]["effective"]["economy"] = True
write(R,"project.json",eco_doc)
auto = py(S / "plan.py","resolve",R)
full = py(S / "plan.py","resolve",R,"--full")
check("economy uses compact output without altering plan bytes or hiding full review",
      auto.returncode == full.returncode == 0 and json.loads(auto.stdout) == compact
      and json.loads(full.stdout) == draft and (R/"plan/resolved-plan.json").read_bytes()==draft_bytes,
      err=auto.stderr[-150:])
(R / "project.json").write_bytes(ledger_bytes)
note = R / "plan/creative-decisions.md"
finish = lambda: py(S / "plan.py", "resolve", R, "--review-note", "plan/creative-decisions.md")
done = finish()
check("missing review note cannot complete", done.returncode == 1 and "review-note-required" in done.stderr and state()["state"] == "pending")
note.write_text("Reviewed old draft: " + "0" * 64, encoding="utf-8")
done = finish()
check("stale note cannot complete", done.returncode == 1 and "stale-review-note" in done.stderr and state()["state"] == "pending")
review_text = "\n".join(draft[k] for k in ("creative_plan_sha256", "resolved_plan_sha256", "timeline_sha256"))
note.write_text(review_text, encoding="utf-8")
changed = doc | {"style_reason": "A revised comparison treatment"}
write(R, "plan/creative-plan.json", changed)
done = finish()
check("changed plan must be resolved and reviewed again", done.returncode == 1 and "stale-review-draft" in done.stderr and state()["state"] == "pending")
code, draft2, err = run_plan(R, changed, "resolve")
done = finish()
check("old review cannot approve newly resolved draft", code == 0 and done.returncode == 1 and "stale-review-note" in done.stderr)
review_text2 = "\n".join(draft2[k] for k in ("creative_plan_sha256", "resolved_plan_sha256", "timeline_sha256"))
for label, line in [
    ("missing verdict", ""),
    ("revise verdict", "Final challenge: revise | " + draft2["resolved_plan_sha256"]),
    ("stale verdict", "Final challenge: ready | " + draft["resolved_plan_sha256"]),
    ("conflicting verdicts", "Final challenge: ready | " + draft2["resolved_plan_sha256"] + "\nFinal challenge: revise | " + draft2["resolved_plan_sha256"]),
]:
    note.write_text(review_text2 + "\n" + line, encoding="utf-8")
    done = finish()
    check("rejects " + label + " even with current review hashes", done.returncode == 1 and "final-challenge-required" in done.stderr and state()["state"] == "pending")
note.write_text(review_text2 + "\nFinal challenge: ready | " + draft2["resolved_plan_sha256"], encoding="utf-8")
done = finish()
st = state()
check("explicit reviewed completion pins the existing note", done.returncode == 0 and st["state"] == "completed"
      and len(st["outputs"]) == 3 and any(o["path"] == "plan/creative-decisions.md" and o["sha256"] == digest(note) for o in st["outputs"]), err=done.stderr[-150:])
done = py(S / "plan.py", "resolve", R)
check("completed plan not silently reopened", done.returncode == 1 and "review-reopen-required" in done.stderr)
note.write_text("changed review", encoding="utf-8")
effective = json.loads(py(S / "project.py", "show", R).stdout)
check("changing pinned review note invalidates completed plan", effective["stages"]["creative-plan"]["state"] == "invalidated")

# P08.9.1: real CLI reservations, current hashes and persistent budget.
B, tlb = new_project("en-IN", EN)
bm = json.loads((B / "project.json").read_text(encoding="utf-8"))
bm.update(scene_contract="subject-neutral-v1", plan_review_budget_policy="bounded-v2")
write(B,"project.json",bm)
base_doc = plan(tlb,[dict(id="a",purpose="whole idea",objects=obj,visual_intent=intent)])
py(S/"project.py","ensure",B,"creative-plan")
code, bd, err = run_plan(B,base_doc,"resolve")
bn=B/"plan/creative-decisions.md"
def ready_note(d):
    bn.write_text("\n".join(d[k] for k in ("creative_plan_sha256","resolved_plan_sha256","timeline_sha256"))+"\nFinal challenge: ready | "+d["resolved_plan_sha256"],encoding="utf-8")
def reserve(*args):
    return py(S/"plan.py","review-request",B,*args)
def finalize():
    return py(S/"plan.py","resolve",B,"--review-note","plan/creative-decisions.md")
ready_note(bd)
check("pinned plan cannot complete without current review reservation",finalize().returncode==1)
# P08.9.2: deterministic errors must not consume the independent review budget.
for label, bad_shot, expected in [
    ("duplicate object", {"objects": obj + obj}, "duplicate-object"),
    ("conflicting anchor selectors", {"cues": [dict(object="o1", action="reveal", at={"word": "shade", "at": "narration-start"})]}, "ambiguous-anchor"),
    ("nonzero first shot", {"start": {"segment": "s2"}}, "first-shot-start"),
    ("boolean phrase index", {"camera": [dict(at={"phrase_index": False}, intent="settle")]}, "invalid-anchor"),
    ("nonfinite offset", {"camera": [dict(at={"at": "narration-start", "offset_ms": float("nan")}, intent="settle")]}, "invalid-anchor"),
]:
    invalid = base_doc | {"shots": [base_doc["shots"][0] | bad_shot]}
    code, _, err = run_plan(B, invalid, "resolve")
    refused = reserve()
    history = json.loads((B / "project.json").read_text(encoding="utf-8"))["history"]
    check("pre-review refuses " + label + " without spending a slot",
          code == refused.returncode == 1 and expected in err and expected in refused.stderr
          and not any(e.get("event") == "plan-review-request" for e in history), err=err[-150:])
code, bd, err = run_plan(B, base_doc, "resolve")
ready_note(bd)
one=reserve()
same=reserve()
check("initial challenge reserves one slot; identical request is idempotent",
      one.returncode==same.returncode==0 and json.loads(one.stdout)["dispatch"] is True
      and json.loads(same.stdout)["dispatch"] is False and json.loads(same.stdout)["requests"]==1)
for n in range(1,4):
    code, bd, err = run_plan(B,base_doc|{"style_reason":f"Revised comparison {n}"},"resolve")
    req=reserve()
    check(f"repair {n} reserves next slot with same-reviewer guidance",code==req.returncode==0
          and json.loads(req.stdout)["request"]==n+1 and json.loads(req.stdout)["mode"]=="same-reviewer-regression")
# A stale attempt/restart must not buy more review requests.
py(S/"project.py","start",B,"creative-plan")
code, fifth, err = run_plan(B,base_doc|{"style_reason":"Over budget"},"resolve")
over=reserve()
ready_note(fifth)
check("fifth distinct draft challenge refused after restart; unreserved draft cannot complete",
      over.returncode==1 and "review-budget" in over.stderr and finalize().returncode==1)
check("budget cannot be expanded mid-cycle",reserve("--max-repairs","8").returncode==1)
code, bd, err = run_plan(B,base_doc|{"style_reason":"Revised comparison 3"},"resolve")
ready_note(bd)
done=finalize()
check("last genuinely reviewed draft remains eligible for normal completion",
      code==done.returncode==0 and json.loads(done.stdout)["review_budget"]["requests"]==4,err=done.stderr[-150:])
bn.write_text("changed review note",encoding="utf-8")
py(S/"project.py","verify",B)
py(S/"project.py","ensure",B,"creative-plan")
code, reopened, err = run_plan(B,base_doc|{"style_reason":"New draft after completion"},"resolve")
refused=reserve()
check("v2 budget remains exhausted after completion and reopen",code==0 and reopened["review_budget"]["requests"]==4 and refused.returncode==1 and "review-budget" in refused.stderr,err=refused.stderr[-150:])
code, original, err = run_plan(B,base_doc,"resolve")
again=reserve()
check("previous exact reservation is reusable even after completion",code==again.returncode==0 and json.loads(again.stdout)["dispatch"] is False and json.loads(again.stdout)["request"]==1)
after = snapshot()
check("installed package unchanged", before == after, changed=sorted(k for k in set(before) | set(after) if before.get(k) != after.get(k))[:5])
(work / "plan-test-results.json").write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{sum(x['ok'] for x in results)}/{len(results)} passed - results: {work / 'plan-test-results.json'}")
sys.exit(0 if all(x["ok"] for x in results) else 1)
