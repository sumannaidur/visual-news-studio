import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch
import json

here=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("fixture",here/"test_cleanup_quarantine.py")
fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
spec=importlib.util.spec_from_file_location("purge",here.parent/"cleanup_purge.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class PurgeTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture.QuarantineTests()
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        self.root=self.f.root
        qa=json.loads((self.root/"qa.json").read_text())
        qa["technical"]["checks"].update({"artifact:"+k:{"status":"passed","detail":v} for k,v in {
            "video":"final.mp4","render-evidence":"render/video-evidence.json",
            "preflight":"render/video-evidence.json","mix-evidence":"render/video-evidence.json"}.items()})
        qa["technical"]["checks"]["captions"]={"status":"passed"}
        self.f.f.doc("qa.json",qa)
        self.f.f.ledger["stages"]["review-delivery"]["validation"]["evidence_sha256"]=self.f.f.sha("qa.json")
        self.f.f.save()
        r,p,self.h=self.f.prepare()
        self.q=Path(fixture.m.quarantine(self.root,r,p,self.h)["location"])
        self.proposal=m.propose(self.root,self.q,self.h)
        self.auth=m.planner.pin(self.proposal)
    def replay(self,root,inputs):
        s=m.inv.inventory(root)
        return dict(schema="video-creator.qa-replay",version=1,project_id=s["project_id"],
            ledger_sha256=s["ledger_sha256"],inventory_sha256=m.planner.pin(s),inputs=inputs,
            unchanged=True,report={"passed":True})
    def test_purge(self):
        before=m.inv.inventory(self.root)
        with patch.object(m,"live_qa",side_effect=self.replay):
            result=m.purge(self.root,self.q,self.h,self.auth)
        self.assertEqual(result["actual_removed_logical_bytes"],18)
        self.assertEqual(m.inv.inventory(self.root),before)
        self.assertEqual({p.name for p in self.q.iterdir()},{"journal.jsonl"})
        with self.assertRaisesRegex(ValueError,"purge already started"):
            m.propose(self.root,self.q,self.h)
    def test_wrong_authorization(self):
        with self.assertRaises(ValueError):m.purge(self.root,self.q,self.h,"wrong")
        self.assertTrue((self.q/"000000.jpg").exists())
    def test_failed_qa(self):
        with patch.object(m,"live_qa",side_effect=ValueError("QA failed")):
            with self.assertRaises(ValueError):m.purge(self.root,self.q,self.h,self.auth)
        self.assertTrue((self.q/"000000.jpg").exists())
    def test_corrupt_frame(self):
        (self.q/"000001.jpg").write_bytes(b"corrupt")
        with self.assertRaises(ValueError):m.purge(self.root,self.q,self.h,self.auth)
        self.assertTrue((self.q/"000000.jpg").exists())
    def test_changed_retained(self):
        (self.root/"final.mp4").write_bytes(b"changed")
        with self.assertRaises(ValueError):m.purge(self.root,self.q,self.h,self.auth)
    def test_interrupted_purge_no_retry(self):
        real=m.append_record
        def stop(journal,row):
            if row["event"]=="purged":raise OSError("simulated")
            real(journal,row)
        with patch.object(m,"live_qa",side_effect=self.replay),patch.object(m,"append_record",side_effect=stop):
            with self.assertRaises(ValueError):m.purge(self.root,self.q,self.h,self.auth)
        self.assertFalse((self.q/"000000.jpg").exists())
        self.assertTrue((self.q/"000001.jpg").exists())
        before=(self.q/"journal.jsonl").read_bytes()
        with self.assertRaisesRegex(ValueError,"purge already started"):
            m.purge(self.root,self.q,self.h,self.auth)
        from cleanup_restore import restore
        with self.assertRaisesRegex(ValueError,"purge already started"):
            restore(self.root,self.q,self.h)
        self.assertEqual((self.q/"journal.jsonl").read_bytes(),before)
        self.assertEqual((self.q/"000001.jpg").read_bytes(),b"frame two")
        self.assertFalse((self.root/"project.lock").exists())

if __name__=="__main__":
    unittest.main(verbosity=2)
