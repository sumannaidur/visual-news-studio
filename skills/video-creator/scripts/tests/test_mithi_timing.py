"""P015.2B Mithi native word/phrase timing tests (system Python; no WSL, model or synthesis needed).

python -I scripts/tests/test_mithi_timing.py [--sample <dir with a Mithi WAV + timeline>] [--work <folder outside the package>]

Unit part: re-maps the recorded raw evidence of a real Mithi te-IN inference (fixtures/mithi-te-phrases.raw-duration.json)
and checks every rejection path. Integration part (with --sample): the real Mithi audio and timeline go through the
segment combiner, the ledger, the creative-plan resolver (repeated words) and the caption builder.
"""
import argparse
import copy
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

SOURCE = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("--sample", help="folder containing te-IN-ahana-phrases.wav and .timeline.json from a real Mithi run")
ap.add_argument("--work", default=str(Path(tempfile.gettempdir()) / "vc-mithi-timing-tests"))
a = ap.parse_args()
work = Path(a.work).resolve()
work.mkdir(parents=True, exist_ok=True)
work = Path(tempfile.mkdtemp(prefix="run-", dir=work))
pkg = work / "installed" / "video-creator"
shutil.copytree(SOURCE, pkg, ignore=shutil.ignore_patterns("test-*results.json", "__pycache__"))
S = pkg / "scripts"
sys.dont_write_bytecode = True
sys.path.insert(0, str(S / "narration" / "providers"))
from mithi_mapping import MappingError, map_timeline  # noqa: E402
sys.path.insert(0, str(S / "narration"))
from timeline import edge_ramp_gains, MITHI_EDGE_REVISION  # noqa: E402

digest = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
snapshot = lambda: {p.relative_to(pkg).as_posix(): digest(p) for p in sorted(pkg.rglob("*")) if p.is_file() and "__pycache__" not in p.parts}
before = snapshot()
results = []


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


# Boundary conditioning is independent of the model and sample timestamps.
gains = edge_ramp_gains(24000, 24000)
signal = [0.1] * 24000
conditioned = signal.copy()
n = len(gains)
for i, gain in enumerate(gains):
    conditioned[i] *= gain
    conditioned[-1-i] *= gain
check("Mithi edge ramp reaches zero at both boundaries with unchanged interior and sample count",
      n == 120 and gains[0] == 0 and gains[-1] == 1 and all(x <= y for x, y in zip(gains, gains[1:]))
      and conditioned[0] == conditioned[-1] == 0
      and conditioned[n:-n] == signal[n:-n] and len(conditioned) == len(signal))
check("edge ramp is bounded by rate and length and has explicit cache revision",
      len(edge_ramp_gains(48000, 48000)) == 240 and len(edge_ramp_gains(7, 24000)) == 3
      and not edge_ramp_gains(3, 24000) and not edge_ramp_gains(100, 0)
      and MITHI_EDGE_REVISION == "mithi-edge-ramp-v1")

raw = json.loads((SOURCE / "scripts/tests/fixtures/mithi-te-phrases.raw-duration.json").read_text(encoding="utf-8"))
text = raw["speech_text"]

# 1. Complete mapping from the real inference evidence.
records, evidence = map_timeline(text, raw)
words = [r for r in records if r["kind"] == "word"]
phrases = [r for r in records if r["kind"] == "phrase"]
check("all text words and phrases mapped with native_model timing", len(words) == len(text.split()) == 17 and len(phrases) == 7
      and all(r["source"] == "native_model" for r in words + phrases), words=len(words), phrases=len(phrases))
check("durations account for every audio sample", sum(raw["durations"]) * raw["samples_per_duration_unit"] == raw["sample_count"])
check("labels and offsets are slices of the original Unicode text", all(text[w["text_ref"]["start"]:w["text_ref"]["end"]] == w["label"] for w in words + phrases))
check("words are ordered, non-overlapping and inside the audio", all(0 <= x["start"] < x["end"] <= y["start"] for x, y in zip(words, words[1:]))
      and words[-1]["end"] <= raw["sample_count"])
check("phrases span exactly their first to last word", all(p["start"] == words[p["mapping"]["first_word"]]["start"]
      and p["end"] == words[p["mapping"]["stop_word"] - 1]["end"] for p in phrases))
rain = [w for w in words if w["label"] == "వాన"]
check("repeated word has two distinct native spans", len(rain) == 2 and rain[0]["end"] <= rain[1]["start"], spans=[(w["start"], w["end"]) for w in rain])
pauses = [r for r in records if r["kind"] == "pause"]
check("spaces, punctuation and edges become pauses, never word time", pauses and all(
      not (p["start"] < w["end"] and w["start"] < p["end"]) for p in pauses for w in words), pauses=len(pauses))
check("mapping is deterministic from the recorded evidence", map_timeline(text, raw)[0] == records)

# 2. A hyphenated text word spanning two model words (model splits hyphens) maps to their union.
joined = text.replace("అమ్మా, ఈ", "అమ్మా,-ఈ", 1)
hy = [r for r in map_timeline(joined, raw)[0] if r["kind"] == "word"]
check("hyphenated text word spans its model words", len(hy) == 16 and hy[0]["label"] == "అమ్మా,-ఈ" and hy[0]["start"] == words[0]["start"]
      and hy[0]["end"] == words[1]["end"])


# 3. Invalid or inconsistent evidence is rejected with an explicit code (never estimated).
def mutate(fn):
    r = copy.deepcopy(raw); fn(r); return r


first_phoneme_of_word2 = next(k for k, e in enumerate(raw["decoded_to_encoder"]) if raw["token_word"][e] == 2)
phoneme_k = next(k for k, t in enumerate(raw["decoded_ids"]) if 0 < k and t not in raw["special_ids"]["punctuation"]
                 and t != raw["special_ids"]["space"])
cases = [("duration total differs from audio", text, mutate(lambda r: r.update(sample_count=r["sample_count"] + 600)), "duration-sample-mismatch"),
         ("token groups differ from model words", text, mutate(lambda r: r.update(model_word_groups=r["model_word_groups"] - 1)), "word-group-mismatch"),
         ("text word differs from the model's word", text.replace("వాన", "వర్షం", 1), raw, "word-mismatch"),
         ("text word missing (model words left over)", text.rsplit(" ", 1)[0], raw, "word-mismatch"),
         ("standalone punctuation word", text.replace("ఆకాశం", "— ఆకాశం", 1), raw, "untimed-word"),
         ("interrupted word ownership", text, mutate(lambda r: r["token_word"].__setitem__(r["decoded_to_encoder"][first_phoneme_of_word2], 0)), "non-contiguous-word"),
         ("phoneme without an owner", text, mutate(lambda r: r["token_word"].__setitem__(r["decoded_to_encoder"][phoneme_k], -1)), "orphan-phoneme"),
         ("decoded token not from the encoder", text, mutate(lambda r: r["decoded_ids"].__setitem__(phoneme_k, -5)), "token-correspondence"),
         ("duration list shorter than tokens", text, mutate(lambda r: (r["durations"].pop(), r.update(sample_count=sum(r["durations"]) * 600))), "token-count-mismatch")]
for name, t, r, code in cases:
    try:
        map_timeline(t, r); got = None
    except MappingError as error:
        got = error.code
    check(f"rejects {name}", got == code, got=got)

# 3b. P016: English apostrophe contractions (model word split "it's" -> "it", "s"; one phoneme group per contraction).
en = json.loads((SOURCE / "scripts/tests/fixtures/mithi-en-contractions.raw-duration.json").read_text(encoding="utf-8"))
er, _ = map_timeline(en["speech_text"], en)
ew = [r for r in er if r["kind"] == "word"]
check("en-IN contractions reconcile to one word per phoneme group", len(ew) == len(en["speech_text"].split()) == en["model_word_groups"] == 18
      and [w["label"] for w in ew if "'" in w["label"]] == ["it's", "doesn't", "Let's"] and all(w["mapping"]["method"] == "mithi_group_ownership_apostrophe_reconciled" for w in ew))
try:
    map_timeline(en["speech_text"].replace("it's", "its", 1), en); got = None
except MappingError as error:
    got = error.code
check("a model/group split mismatch without an apostrophe is still rejected", got == "word-group-mismatch", got=got)

# 3c. RC.21: capitalisation differences between the script and the model's word split are matched case-insensitively;
# labels and offsets keep the editorial text, and a genuinely different word is still rejected.
caps = en["speech_text"].replace("Look,", "LOOK,", 1).replace("Let's", "LET'S", 1)
cr, _ = map_timeline(caps, en)
cw = [r for r in cr if r["kind"] == "word"]
check("editorial capitals map to the model's word split without changing the text (NASA vs Nasa case)",
      [w["label"] for w in cw][:1] == ["LOOK,"] and "LET'S" in [w["label"] for w in cw]
      and all(caps[w["text_ref"]["start"]:w["text_ref"]["end"]] == w["label"] for w in cw)
      and [w["start"] for w in cw] == [w["start"] for w in ew])
lower = copy.deepcopy(en); lower["model_words"] = [w.lower() for w in en["model_words"]]
lr, _ = map_timeline(en["speech_text"], lower)
check("a lower-cased model word list maps the same samples", [r["start"] for r in lr if r["kind"] == "word"] == [w["start"] for w in ew])
try:
    map_timeline(en["speech_text"].replace("Look,", "Lock,", 1), en); got = None
except MappingError as error:
    got = error.code
check("a different word is still rejected after case-folding", got == "word-mismatch", got=got)

# P04: an untimed phrase is valid candidate evidence; combining must not invent timestamps or crash.
P0 = work / "untimed-combine"
P0.mkdir()
fixture = SOURCE / "scripts/tests/fixtures/narration"
shutil.copy(fixture / "synthetic-hi.wav", P0 / "a.wav")
candidate = json.loads((fixture / "synthetic-hi.timeline.json").read_text(encoding="utf-8"))
candidate["audio"]["path"] = "a.wav"
candidate["validation"] = "unreviewed"
phrase = next(r for r in candidate["records"] if r["kind"] == "phrase")
phrase.update(start=None, end=None, source=None)
phrase.pop("confidence", None)
write(P0, "a.json", candidate)
done = py(S / "narration/combine_segments.py", "--project", P0, "--id", "untimed",
          "--out-wav", "combined.wav", "--out-timeline", "combined.json", "a=a.json", "b=a.json")
summary = json.loads(done.stdout) if done.returncode == 0 else {}
check("combiner preserves untimed phrase endpoints and completes CLI summary",
      done.returncode == 0 and sum(row[1:] == [None, None] for row in summary.get("phrases", [])) == 2
      and summary.get("validation") == "unreviewed", err=done.stderr[-300:])

# 4. Integration with the real Mithi audio: combiner, ledger, repeated-word cue resolution, Telugu captions.
if a.sample:
    sample = Path(a.sample)
    cfg = work / "te.json"
    py(S / "preferences.py", "resolve", "locale=te-IN", "--store", work / "prefs.json", "--json", cfg)
    P = Path(json.loads(py(S / "project.py", "init", "--root", work / "projects", "--topic", "mithi", "--config", cfg).stdout)["created"]["project"])

    def complete(stage, outputs):
        py(S / "project.py", "start", P, stage)
        ev = write(P, f"qa/{stage}-{digest(outputs[0])[:6]}.json", {"passed": True})
        done = py(S / "project.py", "complete", P, stage, *sum((["--output", o] for o in outputs), []), "--evidence", ev)
        assert done.returncode == 0, done.stderr

    complete("research", [write(P, "research/claims.json", {"claims": []})])
    complete("script", [write(P, "script/script.json", {"generic": True})])
    seg = P / "narration/segments"; seg.mkdir(parents=True)
    tl = json.loads((sample / "te-IN-ahana-phrases.timeline.json").read_text(encoding="utf-8"))
    shutil.copy(sample / "te-IN-ahana-phrases.wav", seg / "te-IN-ahana-phrases.wav")
    tl["audio"]["path"] = "narration/segments/te-IN-ahana-phrases.wav"
    write(P, "narration/segments/te-IN-ahana-phrases.timeline.json", tl)
    done = py(S / "narration/narrate.py", "validate", "--project", P, "narration/segments/te-IN-ahana-phrases.timeline.json")
    check("real Mithi timeline passes the provider-independent validator", done.returncode == 0, err=done.stderr[-200:])
    gap = 7200
    done = py(S / "narration/narrate.py", "combine", "--project", P, "--id", "te-two", "--gap-ms", "300", "--out-wav", "narration/narration.wav",
              "--out-timeline", "narration/narration.timeline.json", "s1=narration/segments/te-IN-ahana-phrases.timeline.json",
              "s2=narration/segments/te-IN-ahana-phrases.timeline.json")
    combined = json.loads((P / "narration/narration.timeline.json").read_text(encoding="utf-8")) if done.returncode == 0 else {"records": []}
    cw = [r for r in combined["records"] if r["kind"] == "word"]
    n = tl["audio"]["sample_count"]
    check("two Mithi segments combine sample-exactly with all words mapped", done.returncode == 0 and len(cw) == 34 and all(r["source"] == "native_model" for r in cw)
          and cw[17]["start"] == cw[0]["start"] + n + gap and combined["audio"]["sample_count"] == 2 * n + gap, err=done.stderr[-200:])
    complete("narration", [P / "narration/narration.wav", P / "narration/narration.timeline.json"])
    obj = [dict(id="o1", asset="a1", motif="m1", description="cloud")]
    plan = dict(schema="video-creator.creative-plan", version=1, narration=dict(timeline="narration/narration.timeline.json",
                sha256=digest(P / "narration/narration.timeline.json")), style="paper-explainer", style_reason="test", guardrails=["none"],
                story=[dict(segment="s1", role="hook", idea="a"), dict(segment="s2", role="resolution", idea="b")],
                motifs=[dict(id="m1", stands_for="rain")], assets=[dict(id="a1", kind="original", description="drawing")],
                shots=[dict(id="x", purpose="p", objects=obj, cues=[dict(id="sky", object="o1", action="b", at={"phrase_index": 2, "segment": "s2"}),
                                                                     dict(id="rain-2", object="o1", action="a", at={"word": "వాన", "segment": "s2", "occurrence": 2})])])
    write(P, "plan/creative-plan.json", plan)
    done = py(S / "plan.py", "resolve", P)
    res = json.loads((P / "plan/resolved-plan.json").read_text(encoding="utf-8")) if done.returncode == 0 else {}
    rain2 = [r for r in cw if r["label"] == "వాన"][3]
    cues = {c["id"]: c for c in (res.get("shots") or [{}])[0].get("cues", [])}
    check("repeated-word cue resolves to the second occurrence in segment s2", done.returncode == 0 and cues["rain-2"]["at"]["sample"] == rain2["start"]
          and cues["rain-2"]["at"]["timing_source"] == "native_model", err=done.stderr[-200:])
    plan["shots"][0]["cues"] = [dict(object="o1", action="a", at={"word": "వాన"})]
    write(P, "plan/creative-plan.json", plan)
    done = py(S / "plan.py", "validate", P)
    check("an unqualified repeated word is rejected as ambiguous", done.returncode == 1 and "[ambiguous-reference]" in done.stderr, err=done.stderr[-160:])
    done = py(S / "captions.py", "build", P)
    caps = json.loads((P / "captions/captions.json").read_text(encoding="utf-8")) if done.returncode == 0 else {}
    srt = (P / "captions/captions.srt").read_text(encoding="utf-8") if done.returncode == 0 else ""
    vtt = (P / "captions/captions.vtt").read_text(encoding="utf-8") if done.returncode == 0 else ""
    texts = " ".join(c["text"] for c in caps.get("cues", []))
    check("Telugu captions build with SRT and WebVTT, text preserved", done.returncode == 0 and texts.split() == combined["text"]["display"].split()
          and "వస్తుందా?" in srt and vtt.startswith("WEBVTT"), cues=len(caps.get("cues", [])), err=done.stderr[-200:])
    done = py(S / "captions.py", "check", P)
    check("caption artifact passes captions.py check", done.returncode == 0, err=(done.stderr or done.stdout)[-200:])

# P08.6: advisory scan and actual candidate identity/coverage, no model required.
from stage import pronunciation_risks, speech_preflight, mapping_failure_detail, segment_issues, segment_ok, StageError
from mithi_mapping import assign
advisory = pronunciation_risks({"segments":[{"id":"a","text":"IT grew 12.5% — in 2025."},{"id":"b","text":"NASA and ಕನ್ನಡ."}]})
check("pronunciation scan flags acronyms, numeric expressions and standalone punctuation without rewriting",
      advisory["total"] == 5 and advisory["findings"][0]["token"] == "IT"
      and "uppercase-acronym" in advisory["findings"][0]["risks"]
      and "standalone-symbol" in advisory["findings"][2]["risks"])
# Topic-independent lexical admission for all supported locales.
for locale, phrase in [("en-IN","Read this"),("hi-IN","यह देखिए"),("kn-IN","ಇದನ್ನು ನೋಡಿ"),("ta-IN","இதைக் காணுங்கள்"),("te-IN","ఇది చూడండి")]:
    draft={"segments":[{"id":"s1","text":phrase+" —"}]}
    result=speech_preflight(draft,{},{"provider":"mithi","locale":locale})
    check("standalone punctuation refused before synthesis "+locale, not result["passed"] and result["findings"][0]["token"]=="—")
    draft["segments"][0]["text"]=phrase+"."
    check("attached punctuation remains valid "+locale,speech_preflight(draft,{},{"provider":"mithi","locale":locale})["passed"])
check("preflight is provider-specific and honors speaker routes",
      speech_preflight({"segments":[{"id":"s","speaker":"a","text":"यह —"}]},
                       {"a":{"provider":"kokoro-onnx"}},{"provider":"mithi"})["passed"])
for digits in ("१२३","೧೨೩","௧௨௩","౧౨౩","123"):
    plan=assign(digits,["123"])
    check("equivalent decimal glyphs preserve original label and offsets "+digits,
          plan==[(digits,0,len(digits),[0])])
for original, model in [("१२३",["124"]),("12",["one","two"]),("12",["1","-","2"])]:
    try:
        assign(original,model)
        refused=False
    except MappingError:
        refused=True
    check("no fabricated numeric expansion or empty model word "+original+str(model),refused)
P1=work/"segment-admission"
segdir=P1/"narration/segments";segdir.mkdir(parents=True)
name="a-test"
shutil.copy(fixture/"synthetic-hi.wav",segdir/(name+".wav"))
candidate=copy.deepcopy(candidate)
candidate["audio"]["path"]="narration/segments/"+name+".wav"
candidate["text"]={"speech":"IT sector.","display":"IT sector."}
candidate["locale"]="en-IN"
candidate["timing"]={"provider":"mithi"}
candidate["records"]=[
 {"kind":"word","label":"IT","start":1,"end":3,"source":"native_model","text_ref":{"field":"speech","start":0,"end":2}},
 {"kind":"word","label":"sector.","start":4,"end":8,"source":"native_model","text_ref":{"field":"speech","start":3,"end":10}},
 {"kind":"phrase","label":"IT sector.","start":1,"end":8,"source":"native_model","text_ref":{"field":"speech","start":0,"end":10}}]
selected={"locale":"en-IN","provider":"mithi","voice":"anirban"}
expected=candidate["audio"]["path"]
check("valid segment has complete measured mapping",segment_issues(candidate,"IT sector.",selected,expected,P1)==[])
unmapped=copy.deepcopy(candidate)
unmapped["records"][0].update(start=None,end=None,source=None)
write(P1,"narration/segments/"+name+".timeline.json",unmapped)
write(P1,"narration/segments/"+name+".mapping.json",{"result":"rejected","reason":"[word-mismatch] original token differs from model word"})
check("retained provider rejection exposed directly", "original token differs" in mapping_failure_detail(P1,name))
check("unmapped segment detected before combination",segment_issues(unmapped,"IT sector.",selected,expected,P1)==["IT"])
try:
    segment_ok(P1,name,"IT sector.",selected)
    refused=False
except StageError as error:
    refused=error.code=="segment-unmapped"
check("identical unmapped candidate is retained and not blindly regenerated",refused and (P1/expected).is_file())
try:
    segment_issues(candidate,"Different text.",selected,expected,P1)
    refused=False
except ValueError:
    refused=True
check("wrong text identity is rejected despite matching audio hash",refused)
write(P1,"narration/segments/"+name+".timeline.json",candidate)
check("valid unchanged segment remains reusable",segment_ok(P1,name,"IT sector.",selected)==candidate)
from mithi_mapping import ownership_plan
check("frontend ownership check uses real contraction fixture", ownership_plan(en["speech_text"], en)[1] == "mithi_group_ownership_apostrophe_reconciled")
check("frontend ownership matches actual native words", ownership_plan(text, raw)[1] == "mithi_token_word_ownership")
try:
    ownership_plan("different text", raw)
    rejected = False
except MappingError:
    rejected = True
check("frontend mismatches rejected before audio inference", rejected)
# O05: no real model needed to verify bounded grouping and failure behavior.
from stage import segment_jobs, pending_group, synthesize_group
from unittest.mock import patch, Mock
test_script={"segments":[{"id":f"s{i}","text":f"Sentence {i}.","speaker":"a"} for i in range(10)]}
jobs=segment_jobs(test_script,{"a":selected},selected)
check("O05 preserves existing cache identity",
      jobs[0][3]=="s0-"+hashlib.sha256(json.dumps(["Sentence 0.","en-IN","mithi","anirban",MITHI_EDGE_REVISION],ensure_ascii=False).encode()).hexdigest()[:10])
with patch("stage.segment_ok",return_value=None):
    check("O05 bounded native batches preserve script order",pending_group(P1,jobs,0)==jobs[:8]
          and pending_group(P1,jobs,8)==jobs[8:] and pending_group(P1,jobs,0,True)==jobs[:1])
    other=(jobs[2][0],{**selected,"voice":"charvi"},jobs[2][2],jobs[2][3])
    check("O05 does not cross a different speaker route",pending_group(P1,[*jobs[:2],other,*jobs[3:]],0)==jobs[:2])
with patch("stage.segment_ok",side_effect=[None, candidate]):
    check("O05 stops before reusable segment",pending_group(P1,jobs,0)==jobs[:2])
with patch("stage.segment_ok",side_effect=StageError("segment-unmapped","fixture")):
    check("O05 does not retry rejected lookahead",pending_group(P1,jobs,0)==jobs[:1])
lock=Mock()
child=Mock(pid=123,returncode=0)
child.communicate.return_value=("{}", "")
with patch("stage.subprocess.Popen",return_value=child) as launch:
    size=synthesize_group(P1,jobs[:3],{"mithi":"runtime.json"},lock)
    cmd=launch.call_args.args[0]
    request=json.loads(Path(cmd[cmd.index("--batch-file")+1]).read_text(encoding="utf-8"))
    check("O05 uses one actual batch command for three unchanged text inputs",
          size==3 and launch.call_count==1 and "batch" in cmd and [r["id"] for r in request]==[j[3] for j in jobs[:3]]
          and all((P1/r["text_file"]).read_text(encoding="utf-8").strip()==j[2] for r,j in zip(request,jobs)))
child.returncode=1
child.communicate.return_value=("", "fixture native failure")
with patch("stage.subprocess.Popen",return_value=child) as launch:
    try:
        synthesize_group(P1,jobs[:3],{"mithi":"runtime.json"},lock)
        failed=False
    except StageError as error:
        failed=error.code=="synthesis-failed" and "fixture native failure" in str(error)
    check("O05 partial failure does not silently rerun or overwrite speech",failed and launch.call_count==1)
from onset_repair import inspect as inspect_onset, repair as repair_onset
rate=24000
sample=[0]*2400
sample[10:80]=[20000 if i%2 else -20000 for i in range(70)]
sample[1200:1800]=[2000]*600
fixed,finding=repair_onset(sample,rate,1200)
check("isolated pre-speech onset repair preserves sample clock and interior",finding["candidate"] and len(fixed)==len(sample) and fixed[300:]==sample[300:] and max(abs(x) for x in fixed[:300])==0)
check("near-speech burst is not repaired",not inspect_onset(sample,rate,350)["candidate"])
noisy=sample.copy()
noisy[350:500]=[1000]*150
check("sustained noise not automatically muted",not inspect_onset(noisy,rate,1200)["candidate"])
check("quiet normal onset unchanged",repair_onset([0]*2400,rate,1200)[0]==[0]*2400)
after = snapshot()
check("installed package unchanged", before == after, changed=sorted(k for k in set(before) | set(after) if before.get(k) != after.get(k))[:5])
(work / "mithi-timing-test-results.json").write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{sum(x['ok'] for x in results)}/{len(results)} passed")
sys.exit(0 if all(x["ok"] for x in results) else 1)
