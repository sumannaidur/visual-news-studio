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
from publish import check_master_size, publication_targets, build, validate_metadata, read_profile, probe, digest, default_platforms, select_platforms, recorded_audio_credits, watermark_protection, render_brand, copy_diagnostics, cover_side, inspect_package, recover_package


class StyleTests(unittest.TestCase):
    def test_short_master_bytes(self):
        with tempfile.TemporaryDirectory() as folder:
            master = Path(folder) / "video.mp4"
            with master.open("wb") as f:
                f.truncate(50_000_000)
            check_master_size(master, ["instagram"])
            with master.open("ab") as f:
                f.write(b"x")
            check_master_size(master, ["youtube"])
            with self.assertRaisesRegex(ValueError, "50 MB"):
                check_master_size(master, ["youtube", "youtube_shorts"])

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
    def test_copy_preflight_and_cover_layout(self):
        row=dict(title="A"*101,copy="Test",hashtags=["#Test"],keywords=["test"],pinned_comment="Question")
        m=dict(platforms={"youtube":row},sources=[],disclosures="Fixture")
        self.assertTrue(copy_diagnostics(m)["youtube"]["errors"])
        row["title"]="Test"
        self.assertFalse(copy_diagnostics(m)["youtube"]["errors"])
        self.assertTrue(copy_diagnostics(m,["é"*2600])["youtube"]["errors"])
        self.assertEqual(cover_side({}),"auto")
        self.assertEqual(cover_side({"headline_side":"overlay"}),"overlay")
        with self.assertRaises(ValueError):
            cover_side({"headline_side":"diagonal"})

    def test_posting_advice_and_copy(self):
        from datetime import datetime, timezone
        from publish import posting_advice, posting_status, upload_description
        row=dict(title="Fixture",copy="Actual viewer-facing copy",hashtags=["#Test"],keywords=["internal tags"],pinned_comment="Question")
        now=datetime(2026,12,11,12,tzinfo=timezone.utc)
        experiment=dict(status="experiment",recommended_at="2026-12-12T18:30+05:30",alternative_at="2026-12-13T18:30+05:30",timezone="Asia/Kolkata",reason="Topic freshness",evidence="No channel history",confidence="low",measure="Compare 24h retention")
        m=dict(sources=["https://example.org/source"],disclosures="Illustration",platforms={"instagram":row,"youtube_shorts":row},posting_plan={"instagram":experiment,"youtube_shorts":{"status":"unavailable","reason":"No data"}})
        status=posting_status(m,now)
        self.assertEqual(status["instagram"]["status"],"experiment")
        self.assertEqual(status["youtube_shorts"]["status"],"unavailable")
        self.assertIn("2026-12-12T18:30+05:30",posting_advice(m,status))
        self.assertIn("no schedule or upload",posting_advice(m,status))
        for missing in (None, 12, "", "Yesterday at lunch"):
            self.assertEqual(posting_status({**m,"posting_plan":missing},now)["instagram"]["status"],"unavailable")
        for bad in ("Yesterday at lunch", "2026-12-10T18:30+05:30", "2026-12-12T18:30"):
            self.assertEqual(posting_status({**m,"posting_plan":{"instagram":{**experiment,"recommended_at":bad}}},now)["instagram"]["status"],"unavailable")
        self.assertEqual(posting_status({**m,"posting_plan":{"instagram":{**experiment,"status":"channel-data"}}},now)["instagram"]["status"],"channel-data")
        copy=upload_description(m,row)
        self.assertIn("#Test",copy)
        self.assertIn(m["sources"][0],copy)
        self.assertNotIn("internal tags",copy)
        self.assertNotIn("posting recommendation",copy)

    def test_short_copy_limits_and_distinction(self):
        row=dict(title="Fixture",copy="Same words",hashtags=["#Test"],keywords=["test"],pinned_comment="Question")
        m=dict(platforms={"instagram":row,"youtube_shorts":{**row,"copy":" SAME   WORDS "}},sources=[],disclosures="Fixture")
        self.assertTrue(copy_diagnostics(m)["instagram"]["errors"])
        self.assertTrue(copy_diagnostics(m)["youtube_shorts"]["errors"])
        m["platforms"]["youtube_shorts"]["copy"]="A genuinely different introduction"
        self.assertFalse(copy_diagnostics(m)["instagram"]["errors"])
        m["platforms"]["instagram"]["copy"]="x"*2199
        self.assertTrue(copy_diagnostics(m)["instagram"]["errors"])
        m["platforms"]["instagram"]["copy"]="Distinct short caption"
        self.assertTrue(copy_diagnostics(m,["x"*2200])["instagram"]["errors"])
        m["platforms"]["instagram"]["hashtags"]=["#a","#b","#c","#d","#e","#f"]
        self.assertTrue(copy_diagnostics(m)["instagram"]["errors"])

    def test_incomplete_review_reports_actual_coverage(self):
        from qa import artistic_review
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root/"visual").mkdir()
            (root/"project.json").write_text(json.dumps({"review_evidence_policy":"clean-first-v1"}))
            packet = {"semanticWindows":[{"window":i} for i in range(1,46)]}
            (root/"packet.json").write_text(json.dumps(packet))
            pin = digest(root/"packet.json")
            (root/"render.json").write_text(json.dumps({"reviewPacket":{"packetPath":"packet.json","packetSha256":pin}}))
            review = {"packet":{"sha256":pin},"evaluationPolicy":"clean-first-v1","verdict":"revise",
                      "semanticCoverage":{"complete":True},"semanticReview":[],"defects":[{"description":"Repeated pose"}]}
            (root/"visual/independent-review.json").write_text(json.dumps(review))
            result = artistic_review(root,"render.json")
            self.assertEqual(result["status"],"candidate")
            self.assertIn("0/45",result["detail"])
            self.assertEqual(result["defects"],review["defects"])

    def test_review_path_spelling(self):
        from qa import artistic_review
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            (root/"visual").mkdir()
            (root/"audio").mkdir()
            video=root/"audio/final.mp4";video.write_bytes(b"fixture")
            (root/"audio/other.mp4").write_bytes(b"fixture")
            def write(path,data):
                (root/path).write_text(json.dumps(data),encoding="utf-8")
            row={"video":"audio/final.mp4","videoSha256":digest(video),"evidence":"audio/final.mp4","evidenceSha256":digest(video)}
            write("packet.json",{"files":[],"preview":row,"blind":row})
            pin=digest(root/"packet.json")
            write("project.json",{"review_evidence_policy":"clean-first-v1"})
            write("render.json",{"reviewPacket":{"packetPath":"packet.json","packetSha256":pin}})
            review={"packet":{"sha256":pin},"evaluationPolicy":"clean-first-v1","status":"accepted","verdict":"accept","defects":[],"reviewer":{"kind":"external"},"finalReview":{"video":"./audio/final.mp4","videoSha256":digest(video),"audio":"listened","visual":"continuous-playback"}}
            write("visual/independent-review.json",review)
            self.assertEqual(artistic_review(root,"render.json","audio/final.mp4")["status"],"accepted")
            review["finalReview"]["video"]="audio/other.mp4"
            write("visual/independent-review.json",review)
            self.assertEqual(artistic_review(root,"render.json","audio/final.mp4")["status"],"candidate")
            review["finalReview"]["video"]="audio/final.mp4"
            write("visual/independent-review.json",review)
            video.write_bytes(b"changed")
            self.assertEqual(artistic_review(root,"render.json","audio/final.mp4")["status"],"candidate")

    def test_recording_credits(self):
        row={"title":"Synthetic recording metadata fixture","creator":"Fixture creator","source_url":"https://example.org/sound","license_url":"https://example.org/license","edits":"trimmed"}
        entry={"license":"fixture license","recording":row}
        report={"provenance":{"audio_assets":{"one.wav":entry,"two.wav":entry}}}
        self.assertEqual(len(recorded_audio_credits(report)),1)
        self.assertIn(row["source_url"],recorded_audio_credits(report)[0])
        self.assertEqual(recorded_audio_credits({}),[])
        with self.assertRaises(ValueError):
            recorded_audio_credits({"provenance":{"audio_assets":{"one.wav":{"recording":{}}}}})

    def test_readonly_targets(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            ledger=root/"project.json"
            ledger.write_text(json.dumps(dict(id="test",config=dict(effective=dict(orientation="vertical")))),encoding="utf-8")
            before=ledger.read_bytes()
            result=publication_targets(root,root/"missing.json",["youtube"])
            self.assertEqual(result["platforms"],["youtube"])
            self.assertEqual(result["selection"],"explicit")
            self.assertEqual(ledger.read_bytes(),before)
            self.assertFalse((root/"publication").exists())

    def test_shorts_duration_and_studio_fields(self):
        from publish import youtube_upload_details
        portrait={"width":1080,"height":1920,"duration":180,"audio_duration":180}
        self.assertEqual(select_platforms(portrait,requested=["youtube_shorts"]),["youtube_shorts"])
        for field in ("duration","audio_duration"):
            with self.assertRaisesRegex(ValueError,"180 seconds"):
                select_platforms({**portrait,field:180.01},requested=["youtube_shorts"])
        self.assertEqual(select_platforms({**portrait,"duration":181},requested=["youtube"]),["youtube"])
        row=dict(title="Fixture",copy="Fixture",hashtags=["#Test"],keywords=["test"],pinned_comment="Question")
        meta=dict(locale="en-IN",sources=[],disclosures="Fixture")
        short=youtube_upload_details(meta,row,"youtube_shorts","video.mp4","cover.png",None,[])
        self.assertIn("related video if eligible",short)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            (root/"project.json").write_text(json.dumps(dict(id="test",config=dict(effective=dict(orientation="vertical",duration_seconds=181)))),encoding="utf-8")
            with self.assertRaisesRegex(ValueError,"180 seconds"):
                publication_targets(root,root/"missing.json",["youtube_shorts"])

    def test_defaults_and_format_policy(self):
        portrait = {"width": 1080, "height": 1920}
        landscape = {"width": 1920, "height": 1080}
        self.assertEqual(set(default_platforms(portrait)), {"instagram", "youtube_shorts"})
        self.assertEqual(select_platforms(portrait, requested=["tiktok"]), ["tiktok"])
        self.assertEqual(select_platforms(portrait, {"platforms": ["instagram", "facebook"]}), ["instagram", "facebook"])
        self.assertNotIn("instagram", default_platforms(landscape))
        self.assertEqual(select_platforms(portrait, {"platforms": ["youtube"]}), ["youtube"])
        with self.assertRaisesRegex(ValueError, "portrait revision"):
            select_platforms(landscape, requested=["instagram"])
        with self.assertRaises(ValueError):
            select_platforms(portrait, requested=["youtube", "youtube"])


def png(pixel=b"\xff\x00\x00\xaa"):
    def chunk(k, d):
        return struct.pack(">I", len(d)) + k + d + struct.pack(">I", zlib.crc32(k + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 16, 16, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress((b"\0" + pixel * 16) * 16)) + chunk(b"IEND", b"")


def gray_at(video, x, y, w, h):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-frames:v", "1", "-vf", f"crop={w}:{h}:{x}:{y},format=gray", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    return sum(raw) / len(raw)


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "FFmpeg/FFprobe not available")
class WatermarkContrastTests(unittest.TestCase):
    """RC.20: a light mark over a light video gets a measured backing plate; dark videos stay bare."""
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name).resolve()
        self.options = {"corner": "top-left", "fraction": .1, "opacity": .9, "margin_fraction": .04}

    def tearDown(self):
        self.tmp.cleanup()

    def video(self, name, color):
        path = self.base / name
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"color=c={color}:s=320x568:r=24:d=1", "-f", "lavfi", "-i", "sine=frequency=440:duration=1",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", str(path)], check=True)
        return path

    def mark(self, name, pixel):
        path = self.base / name
        path.write_bytes(png(pixel))
        return path

    def test_light_mark_on_light_video_gets_plate(self):
        source, mark = self.video("white.mp4", "white"), self.mark("white-mark.png", b"\xff\xff\xff\xff")
        media = probe(source)
        decision = watermark_protection(source, mark, self.options, media)
        self.assertEqual(decision["applied"], "dark-plate")
        self.assertGreaterEqual(decision["background_luma_max"], 150)
        out = self.base / "branded.mp4"
        self.assertEqual(render_brand(source, mark, out, self.options, media, decision, budget=50_000_000), media)
        plate = decision["plate"]
        # The plate ring around the mark is visibly darker than the open white background.
        ring = gray_at(out, plate["x"] + plate["width"] // 2 - 2, plate["y"] + 2, 4, 3)
        open_area = gray_at(out, 200, 300, 20, 20)
        self.assertLess(ring, open_area - 40)
        self.assertEqual(watermark_protection(source, mark, {**self.options, "protection": "none"}, media)["applied"], "none")

    def test_red_mark_on_dark_video_stays_bare(self):
        source, mark = self.video("blue.mp4", "blue"), self.mark("red-mark.png", b"\xff\x00\x00\xaa")
        decision = watermark_protection(source, mark, self.options, probe(source))
        self.assertEqual(decision["applied"], "none")
        self.assertIsNone(decision["plate"])
        self.assertEqual(watermark_protection(source, mark, {**self.options, "protection": "plate"}, probe(source))["applied"], "dark-plate")

    def test_dark_mark_on_dark_video_gets_light_plate(self):
        source, mark = self.video("black.mp4", "black"), self.mark("black-mark.png", b"\x10\x10\x10\xff")
        self.assertEqual(watermark_protection(source, mark, self.options, probe(source))["applied"], "light-plate")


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
            self.assertIn("artistic_review",result)
            self.assertIn("Artistic review", (root/"publication/test/review-before-upload.md").read_text(encoding="utf-8"))
            self.assertEqual(digest(source),source_sha)
            self.assertNotEqual(digest(root/"publication/test/video-branded.mp4"),source_sha)
            self.assertEqual(probe(source),probe(root/"publication/test/video-branded.mp4"))
            self.assertTrue((root/"publication/test/cover-frame.png").is_file())
            # RC.21 headline thumbnail: made with local Chromium when available, otherwise reported (never silently absent).
            thumb=result["thumbnail"]
            self.assertIn(thumb["status"],("made","not-made"))
            if thumb["status"]!="not-made":
                self.assertTrue((root/"publication/test/thumbnail.png").is_file())
                self.assertLess(thumb["panel_overlap"],1)
            else:
                self.assertTrue(thumb["reason"])
                self.assertFalse((root/"publication/test/thumbnail.png").exists())
                self.assertTrue(thumb["reason"])
            yt=result["youtube_thumbnail"]
            if yt["status"]=="made":
                self.assertEqual(result["platforms"]["youtube"]["thumbnail"],"thumbnail-youtube.png")
                self.assertEqual((yt["width"],yt["height"]),(1280,720))
                self.assertLess(yt["panel_overlap"],1)
            else:
                self.assertNotIn("thumbnail",result["platforms"]["youtube"])
            print("thumbnail:",thumb["status"],"youtube landscape:",yt["status"])
            self.assertFalse(result["copy_diagnostics"]["youtube"]["errors"])
            self.assertTrue((root/"publication/test/youtube.txt").is_file())
            self.assertIn("https://example.org/sound",(root/"publication/test/youtube.txt").read_text(encoding="utf-8"))
            self.assertIn("Fixture creator",(root/"publication/test/audio-credits.txt").read_text(encoding="utf-8"))
            self.assertIn("audio-credits.txt",{x["file"] for x in result["files"]})
            self.assertEqual(result["platforms"]["youtube"]["video"], "video-branded.mp4")
            details=root/"publication/test/youtube-upload-details.txt"
            self.assertIn("Synthetic test",details.read_text(encoding="utf-8"))
            self.assertIn("https://example.org/sound",details.read_text(encoding="utf-8"))
            self.assertIn("Audience / made for kids:",details.read_text(encoding="utf-8"))
            self.assertIn("youtube-upload-details.txt",{x["file"] for x in result["files"]})
            self.assertEqual(result["platforms"]["youtube"]["upload_details"],details.name)
            self.assertEqual(len(list((root/"publication/test").glob("*.mp4"))),1)
            self.assertTrue(result["branding_enabled"])
            self.assertEqual(result["watermark_protection"]["applied"], "none")
            self.assertEqual(result["watermark_protection"]["requested"], "auto")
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
            self.assertEqual(len(list((root/"publication/multi").glob("*.mp4"))),1)
            self.assertEqual(unbranded["platforms"]["youtube_shorts"]["upload_details"],"youtube_shorts-upload-details.txt")
            from publish import upload_description
            for platform, name in (("instagram","instagram-caption.txt"),("youtube_shorts","youtube-shorts-description.txt")):
                row=unbranded["platforms"][platform]
                self.assertEqual(row["copy"],name)
                self.assertEqual(row["notes"],platform+".txt")
                actual=(root/"publication/multi"/row["copy"]).read_text(encoding="utf-8")
                self.assertEqual(actual, upload_description(m, m["platforms"][platform], recorded_audio_credits(q)) + "\n")
                self.assertIn(row["cover_status"],("made","not-made"))
                self.assertEqual(unbranded["posting_advice"][platform]["status"],"unavailable")
            self.assertEqual(unbranded["posting_plan"],"posting-plan.txt")
            self.assertTrue(inspect_package(root,"publication/multi/manifest.json",digest(root/"publication/multi/manifest.json"))["passed"])
            # Exercise the actual CLI for a two-target metadata-only refresh.
            old_package = root / "publication/multi"
            retained = {f: digest(f) for f in (
                source, qa, root / "project.json", subtitle, *old_package.iterdir()
            ) if f.is_file()}
            pair = {**m, "platforms": {
                "youtube_shorts": {**m["platforms"]["youtube_shorts"], "copy": "Revised Shorts description",
                    "cover": {"time_seconds": .2, "headline": "Shorts question", "reason": "Actual opening frame"}},
                "instagram": {**m["platforms"]["instagram"], "copy": "Revised Reels caption",
                    "cover": {"time_seconds": .6, "headline": "Reels answer", "reason": "Actual later frame", "headline_side": "overlay"}},
            }, "cover": {**m["cover"], "headline": "Updated cover"}}
            (root/"pair.json").write_text(json.dumps(pair), encoding="utf-8")
            revised = json.loads(subprocess.check_output([
                sys.executable, str(Path(__file__).resolve().parents[1] / "publish.py"),
                "build", "--project", str(root), "--metadata", "pair.json", "--qa", "qa.json",
                "--out", "publication/v2", "--platforms", "youtube_shorts", "instagram", "--unbranded",
            ], encoding="utf-8"))
            out = root / "publication/v2"
            self.assertEqual(set(revised["platforms"]), {"youtube_shorts", "instagram"})
            self.assertEqual(revised["canonical_sha256"], source_sha)
            self.assertEqual(revised["canonical_qa_sha256"], retained[qa])
            self.assertEqual({f: digest(f) for f in retained}, retained)
            for target, expected in (("youtube_shorts", "Revised Shorts description"), ("instagram", "Revised Reels caption")):
                row = revised["platforms"][target]
                self.assertEqual(digest(out / row["video"]), source_sha)
                self.assertEqual((out / row["copy"]).read_text(encoding="utf-8").splitlines()[0], expected)
            self.assertEqual(len(list(out.glob("*.mp4"))), 1)
            self.assertNotEqual(revised["platforms"]["youtube_shorts"]["cover"], revised["platforms"]["instagram"]["cover"])
            for target in ("youtube_shorts", "instagram"):
                row = revised["platforms"][target]
                self.assertEqual(row["cover_selection"], "platform-specific")
                self.assertTrue((out / row["cover"]).is_file())
                self.assertIn("Cover: " + row["cover"], (out / row["notes"]).read_text(encoding="utf-8"))
                if row["cover_status"] == "made":
                    self.assertTrue((out / row["thumbnail"]).is_file())
                else:
                    self.assertTrue(row["cover_reason"])
            self.assertIn(revised["platforms"]["youtube_shorts"]["cover"],
                (out / revised["platforms"]["youtube_shorts"]["upload_details"]).read_text(encoding="utf-8"))
            self.assertTrue(inspect_package(root, "publication/v2/manifest.json", digest(out / "manifest.json"))["passed"])
            bad_cover = {**pair, "platforms": {**pair["platforms"], "instagram": {**pair["platforms"]["instagram"], "cover": {"time_seconds": 99, "headline": "Wrong", "reason": "Out of range"}}}}
            with self.assertRaisesRegex(ValueError, "actual video timestamp"):
                validate_metadata(bad_cover, {"platforms": list(pair["platforms"])}, set(), 1)
            self.assertFalse(revised["uploaded"])
            pair["platforms"]["instagram"]={**pair["platforms"]["youtube_shorts"]}
            (root/"bad-pair.json").write_text(json.dumps(pair),encoding="utf-8")
            with self.assertRaisesRegex(ValueError,"not identical"):
                build(root,base/"missing.json","bad-pair.json","qa.json","publication/bad-pair",platforms=["youtube_shorts","instagram"])
            self.assertFalse((root/"publication/bad-pair").exists())
            self.assertFalse(unbranded["uploaded"])
            self.assertFalse(unbranded["publication_ready"])
            override=build(root,profile,"copy.json","qa.json","publication/override",unbranded=True)
            self.assertFalse(override["branding_enabled"])
            self.assertEqual(digest(root/"publication/override/video-unbranded.mp4"),source_sha)
            p["watermark"]["protection"]="sometimes"
            profile.write_text(json.dumps(p), encoding="utf-8")
            with self.assertRaisesRegex(ValueError,"protection"):
                read_profile(profile)
            p["watermark"]["protection"]="auto"
            profile.write_text(json.dumps(p), encoding="utf-8")
            bad=json.loads((root/"copy.json").read_text())
            bad["platforms"]["youtube"]["hashtags"]=[]
            with self.assertRaisesRegex(ValueError,"hashtags"):
                validate_metadata(bad,read_profile(profile),set(),1)
            manifest="publication/test/manifest.json"
            manifest_sha=digest(root/manifest)
            self.assertTrue(inspect_package(root,manifest,manifest_sha)["passed"])
            target=root/"publication/test/youtube.txt"
            backup=base/"backup-copy.txt";backup.write_bytes(target.read_bytes())
            target.unlink()
            self.assertFalse(inspect_package(root,manifest,manifest_sha)["passed"])
            with self.assertRaises(ValueError):
                recover_package(root,manifest,manifest_sha,"youtube.txt",source)
            self.assertTrue(recover_package(root,manifest,manifest_sha,"youtube.txt",backup)["inspection"]["passed"])
            with self.assertRaises(ValueError):
                recover_package(root,manifest,manifest_sha,"youtube.txt",backup)
            self.assertEqual(digest(root/manifest),manifest_sha)
            self.assertFalse(result["publication_ready"])
            self.assertFalse(result["uploaded"])
            with self.assertRaises(ValueError):
                build(root,profile,"copy.json","qa.json","publication/test")
            m["sources"]=["https://example.org/unverified"]
            with self.assertRaises(ValueError):
                validate_metadata(m,read_profile(profile),set(),1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
