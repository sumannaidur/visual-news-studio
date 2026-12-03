"""Bounded synthetic tests: style selection and local publication derivative."""
import hashlib
import json
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from plan import validate_style_review, PlanError
from publish import build, validate_metadata, read_profile, probe, digest, default_platforms, select_platforms, recorded_audio_credits


class StyleTests(unittest.TestCase):
    def test_scene_comparison(self):
        styles = ["paper-explainer", "data-storytelling", "adaptive-hybrid", "3d-explainer"]
        plan = {"style": "paper-explainer", "style_review": {"mode": "auto", "reason": "one style fits the scene"}, "shots": [{"style_reason": "subject action", "style_options": [{"style": "paper-explainer", "reason": "character"}, {"style": "data-storytelling", "reason": "numbers not central"}]}]}
        validate_style_review(plan, styles, True)
        with self.assertRaises(PlanError):
            validate_style_review({**plan, "style_review": None}, styles, True)
        plan["shots"][0]["style_options"].pop()
        with self.assertRaises(PlanError):
            validate_style_review(plan, styles, True)
        plan["style_review"] = {"mode": "explicit", "reason": "owner asked", "constraint": "saved style"}
        validate_style_review(plan, styles, True)


class PlatformTests(unittest.TestCase):
    def test_recording_credits(self):
        row={"title":"Synthetic recording metadata fixture","creator":"Fixture creator","source_url":"https://example.org/sound","license_url":"https://example.org/license","edits":"trimmed"}
        entry={"license":"fixture license","recording":row}
        report={"provenance":{"audio_assets":{"one.wav":entry,"two.wav":entry}}}
        self.assertEqual(len(recorded_audio_credits(report)),1)
        self.assertIn(row["source_url"],recorded_audio_credits(report)[0])
        self.assertEqual(recorded_audio_credits({}),[])
        with self.assertRaises(ValueError):
            recorded_audio_credits({"provenance":{"audio_assets":{"one.wav":{"recording":{}}}}})

    def test_defaults_and_format_policy(self):
        portrait = {"width": 1080, "height": 1920}
        landscape = {"width": 1920, "height": 1080}
        self.assertIn("instagram", default_platforms(portrait))
        self.assertIn("youtube_shorts", default_platforms(portrait))
        self.assertNotIn("instagram", default_platforms(landscape))
        self.assertEqual(select_platforms(portrait, {"platforms": ["youtube"]}), ["youtube"])
        with self.assertRaisesRegex(ValueError, "portrait revision"):
            select_platforms(landscape, requested=["instagram"])
        with self.assertRaises(ValueError):
            select_platforms(portrait, requested=["youtube", "youtube"])


def png():
    def chunk(k, d):
        return struct.pack(">I", len(d)) + k + d + struct.pack(">I", zlib.crc32(k + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 16, 16, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress((b"\0" + b"\xff\x00\x00\xaa" * 16) * 16)) + chunk(b"IEND", b"")


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "FFmpeg/FFprobe not available")
class PackageTests(unittest.TestCase):
    def test_actual_watermark_derivative(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp).resolve()
            root, profile_dir = base / "project", base / "profile"
            root.mkdir()
            profile_dir.mkdir()
            mark = profile_dir / "logo.png"
            mark.write_bytes(png())
            p = {"schema":"video-creator.channel-profile","version":1,"enabled":True,"name":"Test channel","tagline":"Test only","assets":{"watermark":{"file":mark.name,"sha256":digest(mark)}},"platforms":["youtube"],"watermark":{"corner":"top-left","fraction":.085,"opacity":.8,"margin_fraction":.04}}
            profile = profile_dir / "profile.json"
            profile.write_text(json.dumps(p), encoding="utf-8")
            source = root / "canonical.mp4"
            subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i","color=c=blue:s=160x240:r=24:d=1","-f","lavfi","-i","sine=frequency=440:duration=1","-c:v","libx264","-pix_fmt","yuv420p","-c:a","aac","-shortest",str(source)], check=True)
            source_sha = digest(source)
            qa = root / "qa.json"
            qa.write_text(json.dumps({"schema":"video-creator.qa-report","project":"test","passed":True,"deliverables":{"video":"canonical.mp4","subtitles":[]}}), encoding="utf-8")
            stages = {"sound":{"state":"completed","outputs":[{"path":"canonical.mp4","sha256":source_sha}]},"review-delivery":{"state":"completed","outputs":[{"path":"qa.json","sha256":digest(qa)}],"validation":{"evidence":"qa.json","evidence_sha256":digest(qa)}}}
            (root/"project.json").write_text(json.dumps({"id":"test","stages":stages}),encoding="utf-8")
            m = {"schema":"video-creator.publication-copy","version":1,"locale":"en-IN","platforms":{"youtube":{"title":"Synthetic test","copy":"Test only","pinned_comment":"What did you see?","hashtags":["#Test"],"keywords":["test"]}},"sources":[],"disclosures":"Synthetic fixture","cover":{"time_seconds":.3,"headline":"Test","reason":"Actual fixture frame"}}
            (root/"copy.json").write_text(json.dumps(m),encoding="utf-8")
            subtitle=root/"captions.srt";subtitle.write_text("1\n00:00:00,000 --> 00:00:00,900\nFixture\n",encoding="utf-8")
            q=json.loads(qa.read_text());q["deliverables"]["subtitles"]=["captions.srt"]
            q["provenance"]={"audio_assets":{"fixture.wav":{"license":"fixture license","recording":{"title":"Synthetic recording metadata fixture","creator":"Fixture creator","source_url":"https://example.org/sound","license_url":"https://example.org/license","edits":"trimmed"}}}}
            qa.write_text(json.dumps(q),encoding="utf-8")
            stages["review-delivery"]["outputs"]=[{"path":"qa.json","sha256":digest(qa)}]
            stages["review-delivery"]["validation"]["evidence_sha256"]=digest(qa)
            (root/"project.json").write_text(json.dumps({"id":"test","stages":stages}),encoding="utf-8")
            with self.assertRaisesRegex(ValueError,"subtitle missing"):
                build(root,profile,"copy.json","qa.json","publication/missing")
            self.assertFalse((root/"publication/missing").exists())
            stages["review-delivery"]["outputs"].append({"path":"captions.srt","sha256":digest(subtitle)})
            (root/"project.json").write_text(json.dumps({"id":"test","stages":stages}),encoding="utf-8")
            result=build(root,profile,"copy.json","qa.json","publication/test")
            self.assertEqual((root/"publication/test/subtitles-1.srt").read_bytes(),subtitle.read_bytes())
            self.assertEqual(result["derivative_checks"],"passed")
            self.assertEqual(digest(source),source_sha)
            self.assertNotEqual(digest(root/"publication/test/video-branded.mp4"),source_sha)
            self.assertEqual(probe(source),probe(root/"publication/test/video-branded.mp4"))
            self.assertTrue((root/"publication/test/cover-frame.png").is_file())
            self.assertTrue((root/"publication/test/youtube.txt").is_file())
            self.assertIn("https://example.org/sound",(root/"publication/test/youtube.txt").read_text(encoding="utf-8"))
            self.assertIn("Fixture creator",(root/"publication/test/audio-credits.txt").read_text(encoding="utf-8"))
            self.assertIn("audio-credits.txt",{x["file"] for x in result["files"]})
            self.assertEqual(result["platforms"]["youtube"]["video"], "youtube.mp4")
            self.assertEqual(digest(root/"publication/test/youtube.mp4"),digest(root/"publication/test/video-branded.mp4"))
            self.assertTrue(result["branding_enabled"])
            m["platforms"]["instagram"]={**m["platforms"]["youtube"],"title":"Instagram test","copy":"Different platform copy"}
            m["platforms"]["youtube_shorts"]={**m["platforms"]["youtube"],"title":"Shorts test","copy":"Short platform copy"}
            (root/"multi.json").write_text(json.dumps(m),encoding="utf-8")
            unbranded=build(root,base/"missing.json","multi.json","qa.json","publication/multi",platforms=list(m["platforms"]))
            self.assertFalse(unbranded["branding_enabled"])
            self.assertEqual(set(unbranded["platforms"]),set(m["platforms"]))
            for platform, artifacts in unbranded["platforms"].items():
                self.assertEqual(digest(root/"publication/multi"/artifacts["video"]),source_sha)
                self.assertTrue((root/"publication/multi"/artifacts["copy"]).is_file())
                self.assertEqual(artifacts["subtitles"],["subtitles-1.srt"])
            self.assertEqual(digest(source),source_sha)
            self.assertFalse(unbranded["uploaded"])
            self.assertFalse(unbranded["publication_ready"])
            override=build(root,profile,"copy.json","qa.json","publication/override",unbranded=True)
            self.assertFalse(override["branding_enabled"])
            self.assertEqual(digest(root/"publication/override/youtube.mp4"),source_sha)
            bad=json.loads((root/"copy.json").read_text())
            bad["platforms"]["youtube"]["hashtags"]=[]
            with self.assertRaisesRegex(ValueError,"hashtags"):
                validate_metadata(bad,read_profile(profile),set(),1)
            self.assertFalse(result["publication_ready"])
            self.assertFalse(result["uploaded"])
            with self.assertRaises(ValueError):
                build(root,profile,"copy.json","qa.json","publication/test")
            m["sources"]=["https://example.org/unverified"]
            with self.assertRaises(ValueError):
                validate_metadata(m,read_profile(profile),set(),1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
