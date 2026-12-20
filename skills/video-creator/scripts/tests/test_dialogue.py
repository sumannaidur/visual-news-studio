"""P035.1 structural dialogue tests, no model/runtime required."""
import copy
import json
from pathlib import Path
import sys
import tempfile
import unittest
import shutil
import subprocess
import wave

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "narration"))
from stage import duration_window, estimate_summary, narration_summary, story_check, validate_script, speaker_routes, speaker_turns, StageError
from estimate import authored_pauses, estimate

DEFAULT = dict(locale="hi-IN", provider="kokoro-onnx", voice="hf_alpha")
CFG = dict(locale="hi-IN", narration=dict(provider="kokoro-onnx", voice="hf_alpha"))
SCRIPT = dict(schema="video-creator.script", version=1, locale="hi-IN",
              speakers={"guide": {"provider": "kokoro-onnx", "voice": "hf_alpha"},
                        "visitor": {"provider": "mithi", "voice": "charvi"}},
              segments=[dict(id="a", role="hook", text="नमस्ते", speaker="guide"),
                        dict(id="b", role="example", text="धन्यवाद", speaker="visitor"),
                        dict(id="c", role="resolution", text="ठीक है", speaker="guide")])


class DialogueTests(unittest.TestCase):
    def validate(self, script):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            path = root / "script.json"
            path.write_text(json.dumps(script), encoding="utf-8")
            return validate_script(root, {"stages": {"research": {"outputs": []}}}, CFG, path)

    def test_spoken_passages_across_speakers(self):
        policy = dict(story_policy="spoken-anchors-v1")
        cfg = dict(CFG, orientation="vertical", duration_seconds=60)
        script = copy.deepcopy(SCRIPT)
        script["segments"][0]["text"] = "क्यों?"
        script["segments"][1]["text"] = "समय पूरा हुआ।"
        script["segments"][2]["text"] = "अब घड़ी शून्य दिखाती है।"
        script["segments"][2]["claims"] = ["c1"]
        self.assertIsNone(story_check(script, policy, dict(cfg, duration_seconds=90)))
        self.assertIsNone(story_check(script, policy, dict(cfg, orientation="horizontal")))
        script["story"] = dict(opening="क्यों?", answer="समय पूरा हुआ।", payoff="घड़ी शून्य दिखाती है।")
        with self.assertRaisesRegex(StageError, "supporting research"):
            story_check(script, policy, cfg)
        script["segments"][1]["claims"] = ["c1"]
        report = story_check(script, policy, cfg)
        self.assertEqual(report["anchors"]["payoff"]["segment"], "c")
        script["segments"][2]["text"] += " क्यों?"
        with self.assertRaisesRegex(StageError, "unique passage"):
            story_check(script, policy, cfg)

    def test_economy_window_and_summary(self):
        cfg = dict(orientation="vertical", duration_seconds=60)
        config = dict(effective=cfg, source=dict(duration_seconds="saved"))
        self.assertEqual(duration_window(config), (54, 66))
        cfg["economy"] = True
        low, high = duration_window(config)
        self.assertEqual((low, high), (45, 60))
        self.assertTrue(low <= 49.6 <= high)
        self.assertEqual(duration_window(config, 0), (60, 60))
        config["source"]["duration_seconds"] = "request"
        self.assertEqual(duration_window(config), (54, 66))
        config["source"]["duration_seconds"] = "default"
        cfg["orientation"] = "horizontal"
        self.assertEqual(duration_window(config), (54, 66))
        cfg.update(orientation="vertical", duration_seconds=30)
        self.assertEqual(duration_window(config), (27, 33))
        evidence = dict(combined={}, segments=[dict(reused=True),dict(reused=False)],
                        measured_seconds=49.6, range_seconds=[low,high], accepted_deviation=None, pronunciation_risks={})
        short = narration_summary(evidence)
        self.assertEqual((short["segments"],short["reused"]),(2,1))
        self.assertEqual(len(evidence["segments"]),2)
        self.assertFalse(estimate_summary(SCRIPT, DEFAULT, SCRIPT["speakers"], 200, (low,high))["available"])

    def test_routes_and_turns(self):
        script, _, default, story = self.validate(SCRIPT)
        self.assertIsNone(story)
        routes = speaker_routes(script, default)
        self.assertEqual(routes["guide"], DEFAULT)
        self.assertEqual(routes["visitor"]["provider"], "mithi")
        combined = {"segments": [{"id": "a", "offset_samples": 0, "sample_count": 100},
                                 {"id": "b", "offset_samples": 120, "sample_count": 90},
                                 {"id": "c", "offset_samples": 230, "sample_count": 70}]}
        turns = speaker_turns(script, routes, combined)
        self.assertEqual([(t["speaker"], t["start"], t["end"]) for t in turns],
                         [("guide", 0, 100), ("visitor", 120, 210), ("guide", 230, 300)])
        self.assertEqual(turns[0]["voice"], turns[2]["voice"])
        with self.assertRaises(StageError):
            speaker_turns(script, routes, {"segments": list(reversed(combined["segments"]))})

    def test_candidate_same_provider_routes(self):
        # Registry/turn structure only. Does not certify model presence, audio or language quality.
        primary = {"kn-IN": "vaidehi", "te-IN": "ahana", "ta-IN": "malini",
                   "en-IN": "anirban", "hi-IN": "charvi"}
        for locale, voice in primary.items():
            with self.subTest(locale=locale):
                second = "vaidehi" if locale == "en-IN" else "anirban"
                script = copy.deepcopy(SCRIPT)
                script["locale"] = locale
                script["speakers"] = {"guide": {"provider": "mithi", "voice": voice},
                                      "visitor": {"provider": "mithi", "voice": second}}
                routes = speaker_routes(script, dict(locale=locale, provider="mithi", voice=voice))
                self.assertEqual(routes["guide"]["voice"], voice)
                self.assertNotEqual(routes["guide"]["voice"], routes["visitor"]["voice"])
                self.assertEqual(routes["visitor"]["locale"], locale)

    def test_three_distinct_voice_routes(self):
        script = copy.deepcopy(SCRIPT)
        script["locale"] = "kn-IN"
        script["speakers"] = {k: {"provider": "mithi", "voice": v} for k, v in (("guide", "vaidehi"), ("visitor", "anirban"), ("reader", "satvik"))}
        script["segments"][2]["speaker"] = "reader"
        routes = speaker_routes(script, dict(locale="kn-IN", provider="mithi", voice="vaidehi"))
        self.assertEqual(len(routes), 3)
        combined = {"segments": [{"id": "a", "offset_samples": 0, "sample_count": 100}, {"id": "b", "offset_samples": 120, "sample_count": 90}, {"id": "c", "offset_samples": 230, "sample_count": 70}]}
        self.assertEqual([t["voice"] for t in speaker_turns(script, routes, combined)], ["vaidehi", "anirban", "satvik"])

    def test_invalid_measured_turns(self):
        script, _, default, story = self.validate(SCRIPT)
        self.assertIsNone(story)
        routes = speaker_routes(script, default)
        segments=[dict(id="a",offset_samples=0,sample_count=100),dict(id="b",offset_samples=100,sample_count=100),dict(id="c",offset_samples=200,sample_count=100)]
        for index, field, value in [(1,"offset_samples",99),(0,"sample_count",0),(1,"offset_samples",100.5),(2,"sample_count",101)]:
            bad=copy.deepcopy(segments)
            bad[index][field]=value
            with self.assertRaises(StageError):
                speaker_turns(script,routes,{"segments":bad,"audio":{"sample_count":300}})
        self.assertEqual(len(speaker_turns(script,routes,{"segments":segments,"audio":{"sample_count":300}})),3)

    def test_legacy(self):
        script = copy.deepcopy(SCRIPT)
        del script["speakers"]
        for seg in script["segments"]:
            del seg["speaker"]
        self.validate(script)
        self.assertEqual(speaker_routes(script, DEFAULT), {})
        self.assertEqual(speaker_turns(script, {}, {}), [])

    def test_bad_speakers(self):
        for spec in [None, {}, {"guide": {"provider": "auto", "voice": "auto"}},
                     {"guide": {"provider": "mithi", "voice": "unknown"}},
                     {"guide": SCRIPT["speakers"]["guide"], "visitor": SCRIPT["speakers"]["guide"]}]:
            with self.subTest(spec=spec), self.assertRaises(StageError):
                self.validate(dict(SCRIPT, speakers=spec))
        for seg in [dict(SCRIPT["segments"][0], speaker="missing"), dict(SCRIPT["segments"][0], speaker=None)]:
            with self.assertRaises(StageError):
                self.validate(dict(SCRIPT, segments=[seg, SCRIPT["segments"][1]]))

    def test_authored_pauses(self):
        self.assertEqual(authored_pauses(SCRIPT["segments"]),[200,200,0])
        script=copy.deepcopy(SCRIPT)
        script["segments"][0]["pause_after_ms"]=80
        script["segments"][2]["pause_after_ms"]=600
        self.validate(script)
        self.assertEqual(authored_pauses(script["segments"]),[80,200,600])
        rates={"voices":{"fixture":{"chars_per_second":10,"locale":"hi-IN"}}}
        result=estimate(script["segments"],"fixture",rates=rates,locale="hi-IN")
        self.assertAlmostEqual(result["added_silence_seconds"],.88)
        for value in (True,-1,2001,1.5,"500"):
            bad=copy.deepcopy(script)
            bad["segments"][0]["pause_after_ms"]=value
            with self.assertRaises(StageError):
                self.validate(bad)

    def test_sample_exact_pause_and_single_segment(self):
        scripts=Path(__file__).resolve().parents[1]
        fixture=scripts/"tests"/"fixtures"/"narration"
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            (root/"narration").mkdir()
            shutil.copyfile(fixture/"synthetic-hi.wav",root/"narration"/"synthetic-hi.wav")
            shutil.copyfile(fixture/"synthetic-hi.timeline.json",root/"source.json")
            for name,spec,gap,expected in [("single",["a=source.json"],"0",[14400]),
                ("joined",["a=source.json","b=source.json"],"80",[1920,14400])]:
                result=subprocess.run([sys.executable,"-I",str(scripts/"narration"/"combine_segments.py"),"--project",str(root),
                    "--id",name,"--gap-ms",gap,"--tail-ms","600","--out-wav",name+".wav","--out-timeline",name+".json",*spec],
                    capture_output=True,text=True,encoding="utf-8")
                self.assertEqual(result.returncode,0,result.stderr)
                item=json.loads((root/(name+".json")).read_text(encoding="utf-8"))
                self.assertEqual([m["gap_after_samples"] for m in item["segments"]],expected)
                self.assertTrue(all(item["checks"].values()))
                with wave.open(str(root/(name+".wav")),"rb") as wav:
                    self.assertEqual(wav.getnframes(),138000*len(spec)+sum(expected))
                    wav.setpos(wav.getnframes()-expected[-1])
                    self.assertEqual(wav.readframes(expected[-1]),bytes(expected[-1]*2))

    def test_per_provider_limit(self):
        script = copy.deepcopy(SCRIPT)
        script["segments"][1]["text"] = "परीक्षण " * 45
        self.validate(script)  # Mithi has a model-piece limit, not Kokoro's char limit.
        script["segments"][1]["speaker"] = "guide"
        with self.assertRaisesRegex(StageError, "segment-too-long"):
            self.validate(script)


if __name__ == "__main__":
    unittest.main()
