"""P035.1 structural dialogue tests, no model/runtime required."""
import copy
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "narration"))
from stage import validate_script, speaker_routes, speaker_turns, StageError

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

    def test_routes_and_turns(self):
        script, _, default = self.validate(SCRIPT)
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
        script, _, default = self.validate(SCRIPT)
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

    def test_per_provider_limit(self):
        script = copy.deepcopy(SCRIPT)
        script["segments"][1]["text"] = "परीक्षण " * 45
        self.validate(script)  # Mithi has a model-piece limit, not Kokoro's char limit.
        script["segments"][1]["speaker"] = "guide"
        with self.assertRaisesRegex(StageError, "segment-too-long"):
            self.validate(script)


if __name__ == "__main__":
    unittest.main()
