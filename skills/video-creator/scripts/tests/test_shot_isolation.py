import importlib.util
from pathlib import Path
import json
import unittest
from unittest.mock import patch
here=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("fixture",here/"test_revision_compare.py")
fixture=importlib.util.module_from_spec(spec);spec.loader.exec_module(fixture)
spec=importlib.util.spec_from_file_location("isolation",here.parent/"shot_isolation.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class IsolationTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture.ComparisonTests();self.f.setUp();self.addCleanup(self.f.doCleanups)
        self.parent=self.f.parent;self.child=self.f.child
        b=self.f.comp
        b["checkpoint"].update(rendered=90,reused=0)
        b["preflight"]={"binding":"fixture"}
        self.f.save()
        p=self.child/"preflight.json";doc=json.loads(p.read_text());doc["binding"]["sha256"]="fixture";p.write_text(json.dumps(doc))
        (self.child/"reference.json").write_text(json.dumps(b))
        self.x={i:dict(i=i,sha256=str(i),bytes=8,shot="a") for i in range(90)}
        self.y={i:dict(r) for i,r in self.x.items()}
    def call(self):
        with patch.object(m,"checkpoint",side_effect=[self.x,self.y]):
            return m.audit(self.parent,self.child,"preflight.json","reference.json")
    def test_local(self):
        self.y[30]["sha256"]="changed"
        r=self.call();self.assertEqual(r["status"],"isolation-observed")
        self.assertEqual(r["changed_inside"],[30]);self.assertFalse(r["frame_reuse_authorized"])
    def test_nonlocal(self):
        self.y[30]["sha256"]="changed";self.y[0]["sha256"]="changed"
        r=self.call();self.assertEqual(r["status"],"isolation-not-established")
        self.assertEqual(r["changed_outside"],[0])
    def test_state_change(self):
        self.y[0]["caption"]="different"
        self.assertEqual(self.call()["changed_outside"],[0])
    def test_no_change(self):
        self.assertEqual(self.call()["status"],"isolation-not-established")
    def test_reused_reference_refused(self):
        p=self.child/"reference.json";d=json.loads(p.read_text());d["checkpoint"]["reused"]=1;p.write_text(json.dumps(d))
        with self.assertRaisesRegex(ValueError,"fresh"):self.call()
    def test_missing_checkpoint_refused(self):
        with self.assertRaises((ValueError,KeyError)):m.audit(self.parent,self.child,"preflight.json","reference.json")
if __name__=="__main__":unittest.main(verbosity=2)
