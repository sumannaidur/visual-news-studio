"""Temporary synthetic PCM only; no narration provider or rendering required."""
import copy
import hashlib
import json
from pathlib import Path
import struct
import sys
import tempfile
import unittest
import wave

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audio"))
from production_vocal_activity import compile_activity


class VocalActivityTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.put("project.json", {"schema": "video-creator.project", "version": 1})
        self.rate = 8000
        self.wav = self.root / "speech.wav"
        # Two speakers with a silent gap, then a repeated first speaker.
        with wave.open(str(self.wav), "wb") as w:
            w.setparams((1, 2, self.rate, 0, "NONE", "not compressed"))
            w.writeframes(struct.pack("<960h", *([2000]*160 + [0]*160 + [0]*160 + [3000]*160 + [0]*160 + [4000]*160)))
        digest = hashlib.sha256(self.wav.read_bytes()).hexdigest()
        self.routes = {name: {"provider": "fixture", "voice": name, "locale": "en-IN"} for name in ("a", "b")}
        turns, segments, reported = [], [], []
        for i, (name, start, end) in enumerate((("a", 0, 320), ("b", 480, 640), ("a", 800, 960))):
            sid = "s" + str(i)
            pin = str(i+1)*64
            turns.append(dict(segment=sid, speaker=name, start=start, end=end, **self.routes[name]))
            segments.append(dict(id=sid, offset_samples=start, sample_count=end-start, audio={"sha256": pin}, run_id=sid))
            reported.append(dict(id=sid, speaker=name, sha256=pin, run_id=sid, **self.routes[name]))
        self.timeline = dict(version=1, unit="sample", locale="en-IN", run_id="combined-test", audio=dict(path="speech.wav", sha256=digest, sample_rate=self.rate, sample_count=960), segments=segments)
        self.evidence = dict(stage="narration", passed=True, integrity=True, combined=dict(wav="speech.wav", timeline="timeline.json", sha256=digest, run_id="combined-test"), speakers=self.routes, speaker_turns=turns, speaker_turn_sample_rate=self.rate, segments=reported)
        self.save()

    def put(self, name, value):
        (self.root / name).write_text(json.dumps(value), encoding="utf-8")

    def save(self):
        self.put("timeline.json", self.timeline)
        self.put("evidence.json", self.evidence)

    def compile(self):
        self.save()
        return compile_activity(self.root, "evidence.json")

    def test_measured_tracks(self):
        out = self.compile()
        tracks = out["tracks"]
        self.assertEqual([(x["speaker"], x["startSample"], x["endSample"]) for x in tracks], [("a", 0, 320), ("b", 480, 640), ("a", 800, 960)])
        self.assertEqual(tracks[0]["values"], [0.86, 0])
        self.assertEqual(tracks[1]["values"], [0.86])
        self.assertEqual(out["audioSha256"], self.timeline["audio"]["sha256"])
        self.assertEqual(out["timelineSha256"], hashlib.sha256((self.root / "timeline.json").read_bytes()).hexdigest())
        self.assertEqual(out["narrationEvidenceSha256"], hashlib.sha256((self.root / "evidence.json").read_bytes()).hexdigest())

    def test_reject_stale_or_missing_inputs(self):
        original = copy.deepcopy(self.evidence)
        for key, value in (("passed", False), ("integrity", False), ("speaker_turn_sample_rate", 16000), ("speaker_turns", [])):
            with self.subTest(key=key):
                self.evidence = copy.deepcopy(original)
                self.evidence[key] = value
                with self.assertRaises(ValueError):
                    self.compile()
        self.evidence = original
        self.wav.write_bytes(self.wav.read_bytes() + b"x")
        with self.assertRaisesRegex(ValueError, "hash mismatch"):
            self.compile()

    def test_reject_mismatched_turn(self):
        original = copy.deepcopy(self.evidence)
        for key, value in (("speaker", "b"), ("voice", "b"), ("segment", "missing"), ("end", 319), ("start", False)):
            with self.subTest(key=key):
                self.evidence = copy.deepcopy(original)
                self.evidence["speaker_turns"][0][key] = value
                with self.assertRaises(ValueError):
                    self.compile()

    def test_reject_path_escape(self):
        self.evidence["combined"]["timeline"] = "../timeline.json"
        with self.assertRaisesRegex(ValueError, "outside project"):
            self.compile()


if __name__ == "__main__":
    unittest.main()
