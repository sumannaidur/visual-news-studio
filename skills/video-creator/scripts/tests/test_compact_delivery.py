"""Disposable compact-copy and restore regression; not full production QA."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

S = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(S))
import compact_delivery as compact


class Package(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name).resolve()
        self.root = self.base / "source"
        self.root.mkdir()
        self.dest = self.base / "compact"
        self.pub = "publication/first/manifest.json"
        self.render = "visual/final/video-evidence.json"
        self.mix = "audio/mix.evidence.json"
        paths = ("inputs/topic.txt", "inputs/config.json", "inputs/provenance.json",
                 "visual/active.js", "plan/creative-plan.json", "script/script.json",
                 "audio/mix-spec.json", "audio/used.wav", "audio/unused.wav",
                 self.render, self.mix, "qa/qa-report.json", "publication/first/video.mp4",
                 "publication/first/instagram-caption.txt", "publication/first/youtube-shorts-description.txt",
                 "visual/final/frames/f-000001.jpg", "visual/final/canonical.mp4")
        for p in paths:
            self.write(p, p.encode())
        self.write(self.pub, dict(shared_video="video.mp4",
            platforms={x: {"video": "video.mp4"} for x in ("youtube_shorts", "instagram")},
            files=[{"file": p.rsplit("/", 1)[1]} for p in paths if p.startswith("publication/first/")]))
        self.write("project.json", dict(id="fixture", topic={"path": "inputs/topic.txt"},
            config={"file": "inputs/config.json"}, skill_provenance={"path": "inputs/provenance.json"},
            stages={"review-delivery": {"validation": {"evidence": "qa/qa-report.json"}}}))
        self.patch("delivery", lambda *_: {"artistic_review": {"status": self.review},
            "package": {"sha256": compact.inv.digest(self.root / self.pub)[0]}})
        self.patch("clean", lambda _: self.snapshot())
        self.patch("audit", lambda *_, **__: dict(extended_inputs_match=self.approved,
            inventory_sha256=compact.pin(self.snapshot()),
            ledger_sha256=self.snapshot()["ledger_sha256"],
            renderer_inputs=[dict(scope="project", path="visual/active.js")],
            extended_dependencies=[dict(key="audio-asset", path="audio/used.wav"),
                                   dict(key="mix-specification", path="audio/mix-spec.json")]))
        self.approved, self.review = True, "accepted"

    def patch(self, target, value):
        shim = patch.object(compact, target, side_effect=value)
        shim.start()
        self.addCleanup(shim.stop)

    def write(self, rel, data):
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(json.dumps(data).encode() if isinstance(data, dict) else data)

    def snapshot(self):
        files = []
        for p in sorted(self.root.rglob("*")):
            if p.is_file():
                sha, size = compact.inv.digest(p)
                files.append(dict(path=p.relative_to(self.root).as_posix(), bytes=size, sha256=sha, references=[]))
        return {"files": files, "ledger_sha256": compact.inv.digest(self.root / "project.json")[0]}

    def create(self, **kwargs):
        return compact.create(self.root, self.dest, self.pub, self.render, self.mix, **kwargs)

    def test_one_mp4_exact_budget_and_cli_restore(self):
        before = self.snapshot()
        result = self.create()
        self.assertEqual(result["status"], "compact-candidate")
        self.assertFalse(result["rebuild_verified"])
        self.assertFalse(result["source_cleanup_authorized"])
        self.assertEqual(result["logical_bytes"], sum(p.stat().st_size for p in self.dest.rglob("*") if p.is_file()))
        self.assertEqual([p.name for p in self.dest.rglob("*.mp4")], ["video.mp4"])
        self.assertEqual(self.snapshot(), before)
        self.assertTrue((self.dest / "edit/audio/used.wav").exists())
        self.assertFalse((self.dest / "edit/audio/unused.wav").exists())
        recovered = self.base / "recovered"
        cmd = [sys.executable, "-I", str(S / "compact_delivery.py"), "restore",
            str(self.dest), str(recovered), "--manifest-sha256", result["manifest_sha256"]]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual((recovered / "visual/active.js").read_bytes(), (self.root / "visual/active.js").read_bytes())
        self.assertFalse((recovered / "project.json").exists())
        self.assertFalse(any(recovered.rglob("*.mp4")))
        (recovered / "script/script.json").write_text('{"edit":true}')
        self.assertEqual(self.snapshot(), before)

    def test_over_budget_refuses_before_writing_or_adjusting_media(self):
        with (self.root / "audio/used.wav").open("wb") as p:
            p.truncate(compact.PROJECT_STORAGE_TARGET_BYTES)
        before = self.snapshot()
        with self.assertRaisesRegex(ValueError, "limit 50,000,000. Source preserved"):
            self.create()
        self.assertFalse(self.dest.exists())
        self.assertEqual(self.snapshot(), before)

    def test_manifest_bytes_count_at_the_exact_boundary(self):
        observed = self.create()["logical_bytes"]
        self.dest = self.base / "smaller"
        with patch.object(compact, "PROJECT_STORAGE_TARGET_BYTES", observed - 1):
            with self.assertRaisesRegex(ValueError, "Source preserved"):
                self.create()
        self.assertFalse(self.dest.exists())
        with patch.object(compact, "PROJECT_STORAGE_TARGET_BYTES", observed):
            self.assertEqual(self.create()["logical_bytes"], observed)

    def test_requires_dependencies_review_and_fresh_output(self):
        self.approved = False
        with self.assertRaisesRegex(ValueError, "dependencies"):
            self.create()
        self.approved, self.review = True, "candidate"
        with self.assertRaisesRegex(ValueError, "artistic review"):
            self.create()
        self.review = "accepted"
        self.dest = self.root / "compact"
        with self.assertRaisesRegex(ValueError, "destination must be fresh"):
            self.create()

    def test_modified_bundle_and_wrong_manifest_refuse_restore(self):
        self.create()
        recovery = self.base / "bad"
        with self.assertRaisesRegex(ValueError, "invalid compact manifest"):
            compact.restore(self.dest, recovery, expected_manifest="0" * 64)
        self.assertFalse(recovery.exists())
        (self.dest / "edit/visual/active.js").write_text("changed")
        with self.assertRaisesRegex(ValueError, "contents differ"):
            compact.restore(self.dest, recovery)
        self.assertFalse(recovery.exists())

    def test_second_mp4_or_unsafe_edit_input_refused(self):
        self.write("publication/first/other.mp4", b"also a video")
        doc = json.loads((self.root / self.pub).read_text())
        doc["files"].append({"file": "other.mp4"})
        self.write(self.pub, doc)
        with self.assertRaisesRegex(ValueError, "one MP4 only"):
            self.create()
        with self.assertRaisesRegex(ValueError, "unsafe relative path"):
            self.create(extra=["../outside.js"])
        self.assertFalse(self.dest.exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
