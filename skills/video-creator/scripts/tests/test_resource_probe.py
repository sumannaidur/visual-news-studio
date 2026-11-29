"""Focused resource snapshot tests; no model or renderer needed."""
import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("resource_probe", Path(__file__).resolve().parents[1]/"resource_probe.py")
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)


class ResourceTests(unittest.TestCase):
    def test_linux_memory(self):
        self.assertEqual(r.linux_memory("MemTotal: 8192 kB\nMemAvailable: 0 kB\n"), (8388608, 0))
        with self.assertRaises(KeyError):
            r.linux_memory("MemTotal: 8192 kB\n")
        with self.assertRaises(ValueError):
            r.linux_memory("MemTotal: 8192 B\n")

    def test_target_ancestor_no_creation(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp)/"not-created"/"project"
            disk = r.disk_snapshot(target)
            self.assertEqual(disk["measured_path"], str(Path(tmp).resolve()))
            self.assertFalse(target.exists())
            self.assertGreaterEqual(disk["free_bytes"], 0)

    def test_disk_file_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp)/"file"
            target.touch()
            with self.assertRaises(OSError):
                r.disk_snapshot(target)

    def test_zero_available_is_valid(self):
        with patch.object(r,"memory",return_value=(8192,0,"fixture")):
            self.assertEqual(r.snapshot()["memory"]["available_bytes"],0)

    def test_invalid_memory_and_disk_unknown(self):
        with patch.object(r,"memory",return_value=(8192,9000,"fixture")), patch.object(r,"disk_snapshot",side_effect=OSError):
            report=r.snapshot()
            self.assertIsNone(report["memory"]["available_bytes"])
            self.assertIsNone(report["disk"])

    def test_wsl_scope(self):
        with patch.object(r.platform,"system",return_value="Linux"), patch.object(r.platform,"release",return_value="6.6-microsoft-standard-WSL2"):
            report=r.snapshot()
            self.assertEqual(report["environment"]["scope"],"wsl-guest")
            self.assertTrue(any("Windows host" in x for x in report["limitations"]))

    def test_live_snapshot(self):
        report=r.snapshot()
        self.assertEqual(report["schema"],"video-creator.resource-snapshot")
        self.assertIsNotNone(report["disk"])
        self.assertTrue(report["limitations"])


if __name__=="__main__":
    unittest.main(verbosity=2)
