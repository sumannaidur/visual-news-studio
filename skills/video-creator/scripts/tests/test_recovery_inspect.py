import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

here=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("fixture",here/"test_cleanup_restore.py")
fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
spec=importlib.util.spec_from_file_location("inspection",here.parent/"recovery_inspect.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class RecoveryTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture.RestoreTests()
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        self.root=self.f.root
        self.h=self.f.h
    def inspect(self,q):
        return m.inspect(self.root,q,self.h)
    def test_quarantine_read_only(self):
        q=self.f.quarantine()
        before=m.inv.inventory(self.root)
        journal=(q/"journal.jsonl").read_bytes()
        result=self.inspect(q)
        self.assertEqual(result["state"],"quarantined")
        self.assertEqual(result["recommended_action"],"eligible-for-guarded-restore")
        self.assertFalse(result["mutation_authorized"])
        self.assertEqual(m.inv.inventory(self.root),before)
        self.assertEqual((q/"journal.jsonl").read_bytes(),journal)
    def test_interrupted_quarantine(self):
        mod=fixture.fixture.m
        real=mod.append_record
        def stop(journal,row):
            if row["event"]=="moved":raise OSError("simulated")
            real(journal,row)
        with patch.object(mod,"append_record",side_effect=stop):
            with self.assertRaises(ValueError):self.f.quarantine()
        q=next(self.root.parent.glob(".vc-quarantine-*"))
        result=self.inspect(q)
        self.assertEqual(result["state"],"quarantine-interrupted")
        self.assertEqual({c["status"] for c in result["candidates"]},{"original","quarantined"})
    def test_interrupted_restore(self):
        q=self.f.quarantine()
        real=fixture.m.append_record
        def stop(journal,row):
            if row["event"]=="restored":raise OSError("simulated")
            real(journal,row)
        with patch.object(fixture.m,"append_record",side_effect=stop):
            with self.assertRaises(OSError):fixture.m.restore(self.root,q,self.h)
        result=self.inspect(q)
        self.assertEqual(result["state"],"restore-interrupted")
        self.assertTrue(any(c["restore_ack_pending"] for c in result["candidates"]))
    def test_restored(self):
        q=self.f.quarantine()
        fixture.m.restore(self.root,q,self.h)
        self.assertEqual(self.inspect(q)["recommended_action"],"no-action")
    def test_conflict(self):
        q=self.f.quarantine()
        self.f.f.f.write("render/frames/000001.jpg",b"other")
        self.assertEqual(self.inspect(q)["recommended_action"],"operator-review")
    def test_writer_lock(self):
        q=self.f.quarantine()
        (self.root/"project.lock").write_bytes(b"other")
        self.assertEqual(self.inspect(q)["recommended_action"],"operator-review")
        self.assertEqual((self.root/"project.lock").read_bytes(),b"other")
    def test_purge_marker(self):
        q=self.f.quarantine()
        fixture.m.append_record(q/"journal.jsonl",{"event":"purge-begin"})
        result=self.inspect(q)
        self.assertEqual(result["state"],"purge-interrupted")
        self.assertEqual(result["recommended_action"],"operator-review")
    def test_torn_journal(self):
        q=self.f.quarantine()
        with (q/"journal.jsonl").open("ab") as f:f.write(b'{"event":')
        with self.assertRaisesRegex(ValueError,"torn"):self.inspect(q)

if __name__=="__main__":
    unittest.main(verbosity=2)
