import importlib.util
from pathlib import Path
import unittest

here=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("fixture",here/"test_cleanup_plan.py")
fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
spec=importlib.util.spec_from_file_location("impact",here.parent/"edit_impact.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class ImpactTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture.PlanTests()
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        self.root=self.f.root
        self.render=dict(frames=90,duration=3,settings=dict(fps=30),failures=[],
            checkpoint=dict(configHash="fixture"),shots=[
                dict(id="a",start=0,end=1,transition=dict(type="fade",**{"from":.8,"to":1.2})),
                dict(id="b",start=1,end=2,transition=dict(type="fade",**{"from":1.8,"to":2.2})),
                dict(id="c",start=2,end=3)])
        self.save_render()
    def save_render(self):
        self.f.doc("render/video-evidence.json",self.render)
        self.f.ledger["stages"]["visual-production"]["outputs"]=[self.f.filepin("render/video-evidence.json")]
        self.f.save()
    def request(self,kinds,shots=None):
        return dict(schema="video-creator.edit-request",version=1,parent_inventory_sha256=m.pin(m.inv.inventory(self.root)),
            qa="qa.json",render_evidence="render/video-evidence.json",kinds=kinds,shots=shots or [],shared_or_timing_change=False)
    def test_local_advisory_read_only(self):
        before=m.inv.inventory(self.root)
        r=m.analyze(self.root,self.request(["artwork"],["b"]))
        self.assertEqual(r["candidate_local_ranges"][0]["start"],24)
        self.assertEqual(r["candidate_local_ranges"][0]["end"],67)
        self.assertEqual(r["required_visual_ranges"],[dict(start=0,end=90)])
        self.assertFalse(r["frame_reuse_authorized"])
        self.assertEqual(before,m.inv.inventory(self.root))
    def test_sound_downstream(self):
        r=m.analyze(self.root,self.request(["sound"]))
        self.assertEqual(r["affected_stages"],["sound","review-delivery"])
        self.assertEqual(r["required_visual_ranges"],[])
    def test_orientation_global(self):
        r=m.analyze(self.root,self.request(["orientation"],["b"]))
        self.assertEqual(r["affected_stages"][0],"creative-plan")
        self.assertEqual(r["required_visual_ranges"],[dict(start=0,end=90)])
    def test_unknown_falls_back(self):
        self.assertEqual(m.analyze(self.root,self.request(["unknown"]))["affected_stages"],list(m.inv.STAGES))
    def test_combined_earliest(self):
        self.assertEqual(m.analyze(self.root,self.request(["sound","voice"]))["affected_stages"][0],"narration")
    def test_stale_pin(self):
        r=self.request(["sound"]);self.f.write("new.txt",b"new")
        with self.assertRaisesRegex(ValueError,"pin mismatch"):m.analyze(self.root,r)
    def test_unknown_shot(self):
        with self.assertRaisesRegex(ValueError,"unknown shot"):m.analyze(self.root,self.request(["camera"],["x"]))
    def test_bad_transition(self):
        self.render["shots"][0]["transition"]["to"]=3
        self.save_render()
        with self.assertRaisesRegex(ValueError,"transition"):m.analyze(self.root,self.request(["artwork"],["b"]))
    def test_lock(self):
        self.f.write("project.lock",b"writer")
        with self.assertRaisesRegex(ValueError,"locks"):m.analyze(self.root,self.request(["sound"]))
    def test_partial_render(self):
        self.render["window"]={"frames":[0,30]}
        self.save_render()
        with self.assertRaisesRegex(ValueError,"full render"):m.analyze(self.root,self.request(["camera"],["a"]))

if __name__=="__main__":
    unittest.main(verbosity=2)
