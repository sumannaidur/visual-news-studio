import importlib.util
from pathlib import Path
import json
import unittest

here=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("fixture",here/"test_revision.py")
fixture=importlib.util.module_from_spec(spec);spec.loader.exec_module(fixture)
spec=importlib.util.spec_from_file_location("comparison",here.parent/"revision_compare.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class ComparisonTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture.RevisionTests();self.f.setUp();self.addCleanup(self.f.doCleanups)
        self.parent=self.f.parent
        render=self.f.f.render
        render["browser"]="fixture"
        inputs={}
        for key in ("renderer","topic","timeline","audio"):
            path="source/"+key+".txt"
            self.f.f.f.write(path,key.encode())
            inputs[key]={"path":str(self.parent/path),"sha256":m.inv.digest(self.parent/path)[0]}
        render["inputs"]=inputs
        self.f.f.save_render()
        req=self.f.f.request(["artwork"],["b"])
        prop=m.analyze(self.parent,req)
        result=fixture.m.create_revision(self.parent,req,prop,m.pin(prop),self.f.dest)
        self.child=Path(result["project"])
        self.comp=json.loads(json.dumps(render))
        for key,v in self.comp["inputs"].items():
            path=self.child/"source"/(key+".txt")
            path.parent.mkdir(exist_ok=True);path.write_text("edited" if key=="topic" else key)
            v.update(path=str(path),sha256=m.inv.digest(path)[0])
        self.save()
    def save(self):
        b=self.comp;h={k:v["sha256"] for k,v in b["inputs"].items()}
        doc=dict(schema="video-creator.preflight",version=1,status="passed",passed=True,defects=[],
            checks={"frame-cadence":{"status":"passed"}},comparison=b,
            binding=dict(topic=h["topic"],timeline=h["timeline"],plan=h.get("plan"),browser=b["browser"],
                         settings=dict(b["settings"],scale=None,quality=None)),
            frames=dict(inspected=b["frames"],duration=b["duration"],fps=b["settings"]["fps"]))
        (self.child/"preflight.json").write_text(json.dumps(doc))
    def compare(self):return m.compare(self.parent,self.child,"preflight.json")
    def test_local_candidate_read_only(self):
        before=m.clean(self.child)
        r=self.compare()
        self.assertTrue(r["candidate_local_ranges"])
        self.assertFalse(r["frame_reuse_authorized"])
        self.assertEqual(r["required_visual_ranges"],[dict(start=0,end=90)])
        self.assertEqual(before,m.clean(self.child))
    def test_global_change(self):
        self.comp["settings"]["width"]=1920;self.save()
        self.assertFalse(self.compare()["candidate_local_ranges"])
    def test_changed_audio(self):
        v=self.comp["inputs"]["audio"];p=Path(v["path"]);p.write_text("new audio")
        v["sha256"]=m.inv.digest(p)[0];self.save()
        self.assertIn("global or unresolved dependency: audio",self.compare()["blockers"])
    def test_stale_preflight_input(self):
        Path(self.comp["inputs"]["topic"]["path"]).write_text("new")
        self.assertIn("unresolved current input: topic",self.compare()["blockers"])
    def test_stale_parent(self):
        (self.parent/"new.txt").write_text("new")
        with self.assertRaisesRegex(ValueError,"provenance"):self.compare()
    def test_missing_comparison(self):
        p=self.child/"preflight.json";d=json.loads(p.read_text());del d["comparison"];p.write_text(json.dumps(d))
        with self.assertRaises(KeyError):self.compare()
    def test_transition_change(self):
        self.comp["shots"][0]["transition"]["to"]=1.3;self.save()
        self.assertIn("changed shots",self.compare()["blockers"])
    def test_external_input_not_opened(self):
        self.comp["inputs"]["topic"]["path"]=str(self.parent/"source/topic.txt");self.save()
        self.assertIn("unresolved current input: topic",self.compare()["blockers"])
if __name__=="__main__":unittest.main(verbosity=2)
