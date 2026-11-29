import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

here=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("fixture",here/"test_artifact_inventory.py")
fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
spec=importlib.util.spec_from_file_location("source_restore",here.parent/"source_restore.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class RestoreSourceTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture.InventoryTests()
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        self.root=self.f.root
        self.rel="source/topic.js"
        self.f.write(self.rel,b"editable source")
        self.f.output("visual-production",self.rel)
        self.f.save()
        self.sha=self.f.sha(self.rel)
        (self.root/self.rel).unlink()
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.copy=Path(self.tmp.name).resolve()/"backup.js"
        self.copy.write_bytes(b"editable source")
    def restore(self,sha=None):
        return m.restore_source(self.root,self.rel,self.copy,sha or self.sha)
    def test_restore(self):
        ledger=self.f.sha("project.json")
        result=self.restore()
        self.assertTrue(result["restored"])
        self.assertEqual(self.f.sha(self.rel),self.sha)
        self.assertEqual(self.f.sha("project.json"),ledger)
        self.assertEqual(m.inv.inventory(self.root)["issues"],[])
    def test_wrong_bytes(self):
        self.copy.write_bytes(b"wrong")
        with self.assertRaises(ValueError):self.restore()
        self.assertFalse((self.root/self.rel).exists())
    def test_wrong_authorization(self):
        with self.assertRaises(ValueError):self.restore("0"*64)
        self.assertFalse((self.root/self.rel).exists())
    def test_no_overwrite(self):
        self.f.write(self.rel,b"existing")
        with self.assertRaises(ValueError):self.restore()
        self.assertEqual((self.root/self.rel).read_bytes(),b"existing")
    def test_unrelated_issue(self):
        self.f.ledger["stages"]["research"]["declared_inputs"]=[["absent.txt","0"*64]]
        self.f.save()
        with self.assertRaises(ValueError):self.restore()
    def test_unknown_pin(self):
        self.f.ledger["stages"]["visual-production"]["outputs"]=[]
        self.f.save()
        with self.assertRaises(ValueError):self.restore()
    def test_existing_lock(self):
        self.f.write("project.lock",b"other writer")
        with self.assertRaises(ValueError):self.restore()
        self.assertEqual((self.root/"project.lock").read_bytes(),b"other writer")
    def test_publish_conflict(self):
        def conflict(src,dst):
            Path(dst).write_bytes(b"other writer")
            raise FileExistsError("simulated conflict")
        with patch.object(m.os,"link",side_effect=conflict):
            with self.assertRaises(FileExistsError):self.restore()
        self.assertEqual((self.root/self.rel).read_bytes(),b"other writer")
        self.assertFalse((self.root/"project.lock").exists())

if __name__=="__main__":
    unittest.main(verbosity=2)
