import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

here=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("quarantine_fixture",here/"test_cleanup_quarantine.py")
fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
spec=importlib.util.spec_from_file_location("restore",here.parent/"cleanup_restore.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class RestoreTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture.QuarantineTests()
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        self.root=self.f.root
        self.before=m.inv.inventory(self.root)
        self.r,self.p,self.h=self.f.prepare()
    def quarantine(self):
        return Path(fixture.m.quarantine(self.root,self.r,self.p,self.h)["location"])
    def test_full_restore_and_retry(self):
        q=self.quarantine()
        self.assertEqual(m.restore(self.root,q,self.h)["restored_now"],2)
        self.assertEqual(m.inv.inventory(self.root),self.before)
        self.assertEqual(m.restore(self.root,q,self.h)["restored_now"],0)
    def test_interrupted_quarantine(self):
        real=fixture.m.append_record
        def stop(journal,row):
            if row["event"]=="moved":raise OSError("simulated")
            real(journal,row)
        with patch.object(fixture.m,"append_record",side_effect=stop):
            with self.assertRaises(ValueError):fixture.m.quarantine(self.root,self.r,self.p,self.h)
        q=next(self.root.parent.glob(".vc-quarantine-*"))
        self.assertEqual(m.restore(self.root,q,self.h)["restored_now"],1)
        self.assertEqual(m.inv.inventory(self.root),self.before)
    def test_conflict_no_mutation(self):
        q=self.quarantine()
        self.f.f.write("render/frames/000001.jpg",b"new")
        with self.assertRaisesRegex(ValueError,"conflict"):m.restore(self.root,q,self.h)
        self.assertTrue((q/"000000.jpg").exists())
        self.assertEqual((self.root/"render/frames/000001.jpg").read_bytes(),b"new")
    def test_corrupt_quarantine(self):
        q=self.quarantine()
        (q/"000001.jpg").write_bytes(b"corrupt")
        with self.assertRaises(ValueError):m.restore(self.root,q,self.h)
        self.assertTrue((q/"000000.jpg").exists())
    def test_wrong_authorization(self):
        q=self.quarantine()
        with self.assertRaises(ValueError):m.restore(self.root,q,"wrong")
        self.assertTrue((q/"000000.jpg").exists())
    def test_interrupted_restore_ack(self):
        q=self.quarantine()
        real=m.append_record
        def stop(journal,row):
            if row["event"]=="restored":raise OSError("simulated")
            real(journal,row)
        with patch.object(m,"append_record",side_effect=stop):
            with self.assertRaises(OSError):m.restore(self.root,q,self.h)
        self.assertEqual(m.restore(self.root,q,self.h)["restored_now"],1)
        self.assertEqual(m.inv.inventory(self.root),self.before)
    def test_torn_journal(self):
        q=self.quarantine()
        with (q/"journal.jsonl").open("ab") as f:f.write(b'{"event":')
        with self.assertRaisesRegex(ValueError,"torn"):m.restore(self.root,q,self.h)
        self.assertTrue((q/"000000.jpg").exists())

if __name__=="__main__":
    unittest.main(verbosity=2)
