import importlib.util
from pathlib import Path
import json
import unittest
here=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("fixture",here/"test_revision_compare.py")
fixture=importlib.util.module_from_spec(spec);spec.loader.exec_module(fixture)
spec=importlib.util.spec_from_file_location("seed",here.parent/"revision_seed.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class SeedTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture.ComparisonTests();self.f.setUp();self.addCleanup(self.f.doCleanups)
        self.parent=self.f.parent;self.child=self.f.child
        (self.child/"output").mkdir()
    def call(self,auth=None):
        r=m.compare(self.parent,self.child,"preflight.json")
        return m.seed(self.parent,self.child,"preflight.json",auth or m.pin(r),"output")
    def identical(self):
        v=self.f.comp["inputs"]["topic"];p=Path(v["path"]);p.write_text("topic")
        v["sha256"]=m.inv.digest(p)[0];self.f.save()
    def test_changed_topic_fallback(self):
        self.assertEqual(self.call()["status"],"full-render-required")
        self.assertFalse((self.child/"output/frames").exists())
    def test_wrong_authorization(self):
        with self.assertRaisesRegex(ValueError,"authorization"):self.call("wrong")
    def test_bad_manifest(self):
        self.identical()
        # Comparison fixture has a checkpoint manifest with unrelated frame count.
        with self.assertRaisesRegex(ValueError,"configuration"):self.call()
    def test_seed_exact_and_missing(self):
        self.identical()
        # Parent fixture provenance pins the inventory; simulate an already verified
        # parent snapshot containing a matching manifest and one valid JPEG.
        ev=json.loads((self.parent/"render/video-evidence.json").read_text())
        base=self.parent/"render/frames"
        data=b"\xff\xd8test\xff\xd9"
        (base/"000000.jpg").write_bytes(data)
        (base/"000001.jpg").unlink()
        row=dict(i=0,sha256=m.inv.digest(base/"000000.jpg")[0],bytes=len(data),shot="a")
        (base/"frames.jsonl").write_text(json.dumps(row)+"\n")
        (base/"manifest.json").write_text(json.dumps(dict(version=1,configHash=ev["checkpoint"]["configHash"],
            frames=ev["frames"],settings=ev["settings"],browser=ev["browser"],inputs=ev["inputs"])))
        # Update the fixture's provenance exactly as creation would have pinned it.
        old=m.clean(self.parent)
        p=self.child/"revision.json";prov=json.loads(p.read_text())
        prov["parent_inventory_sha256"]=m.pin(old)
        prov["edit_request"]["parent_inventory_sha256"]=m.pin(old)
        prop=fixture.m.analyze(self.parent,prov["edit_request"])
        prov["impact_sha256"]=m.pin(prop);p.write_text(json.dumps(prov))
        r=self.call()
        self.assertEqual(r["copied_frames"],1)
        self.assertEqual(r["remaining_frames"],89)
        self.assertEqual((self.child/"output/frames/000000.jpg").read_bytes(),data)
        self.assertEqual(m.clean(self.parent),old)
        self.assertEqual(json.loads((self.child/"output/frames/manifest.json").read_text())["configHash"],ev["checkpoint"]["configHash"])
    def test_global_change_fallback(self):
        self.identical();self.f.comp["settings"]["width"]=1920;self.f.save()
        self.assertEqual(self.call()["status"],"full-render-required")
if __name__=="__main__":unittest.main(verbosity=2)
