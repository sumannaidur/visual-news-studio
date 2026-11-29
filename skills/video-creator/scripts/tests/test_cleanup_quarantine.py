import importlib.util
import json
from pathlib import Path
import shutil
import unittest
from unittest.mock import patch

here=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("plan_fixture",here/"test_cleanup_plan.py")
fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
spec=importlib.util.spec_from_file_location("quarantine",here.parent/"cleanup_quarantine.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class QuarantineTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture.PlanTests()
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        # Keep the sibling quarantine inside the temporary fixture's parent.
        outer=self.f.root
        root=outer/"project"
        root.mkdir()
        for p in list(outer.iterdir()):
            if p!=root:
                p.rename(root/p.name)
        self.f.root=root
        self.root=root

    def prepare(self):
        r=self.f.release()
        p=m.planner.plan(self.root,r)
        return r,p,m.planner.pin(p)

    def test_quarantine_retains_bytes(self):
        r,p,h=self.prepare()
        result=m.quarantine(self.root,r,p,h)
        self.assertEqual(result["actual_reclaimed_bytes"],0)
        self.assertTrue(result["retained_hashes_verified"])
        self.assertFalse(result["purge_authorized"])
        q=Path(result["location"])
        self.assertEqual((q/"000000.jpg").read_bytes(),b"frame one")
        self.assertEqual((q/"000001.jpg").read_bytes(),b"frame two")
        self.assertFalse((self.root/"render/frames/000000.jpg").exists())
        self.assertEqual((self.root/"render/frames/unknown.jpg").read_bytes(),b"unknown")
        self.assertEqual((self.root/"final.mp4").read_bytes(),b"delivery")
        self.assertFalse((self.root/"project.lock").exists())
        events=[json.loads(line)["event"] for line in (q/"journal.jsonl").read_text().splitlines()]
        self.assertEqual(events,["begin","intent","moved","intent","moved","verified"])

    def test_bad_authorization(self):
        r,p,h=self.prepare()
        with self.assertRaises(ValueError):m.quarantine(self.root,r,p,"bad")
        self.assertTrue((self.root/"render/frames/000000.jpg").exists())

    def test_stale_plan(self):
        r,p,h=self.prepare()
        self.f.write("new.txt",b"new")
        with self.assertRaises(ValueError):m.quarantine(self.root,r,p,h)

    def test_existing_lock_preserved(self):
        r,p,h=self.prepare()
        self.f.write("project.lock",b"other")
        with self.assertRaises(ValueError):m.quarantine(self.root,r,p,h)
        self.assertEqual((self.root/"project.lock").read_bytes(),b"other")

    def test_interruption_preserves_intent_and_bytes(self):
        r,p,h=self.prepare()
        real=m.append_record
        def stop(journal,record):
            if record["event"]=="moved":raise OSError("simulated failure after rename")
            real(journal,record)
        with patch.object(m,"append_record",side_effect=stop):
            with self.assertRaisesRegex(ValueError,"preserve"):m.quarantine(self.root,r,p,h)
        q=next(self.root.parent.glob(".vc-quarantine-*"))
        self.assertEqual((q/"000000.jpg").read_bytes(),b"frame one")
        self.assertEqual((self.root/"render/frames/000001.jpg").read_bytes(),b"frame two")
        self.assertIn('"event": "intent"',(q/"journal.jsonl").read_text())
        self.assertFalse((self.root/"project.lock").exists())

if __name__=="__main__":
    unittest.main(verbosity=2)
