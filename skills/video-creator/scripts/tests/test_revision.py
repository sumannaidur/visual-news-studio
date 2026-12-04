import importlib.util
from pathlib import Path
import tempfile
import unittest

here=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("fixture",here/"test_edit_impact.py")
fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
spec=importlib.util.spec_from_file_location("revision",here.parent/"revision.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class RevisionTests(unittest.TestCase):
    def setUp(self):
        self.f=fixture.ImpactTests()
        self.f.setUp()
        self.addCleanup(self.f.doCleanups)
        self.parent=self.f.root
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dest=Path(tmp.name).resolve()
        f=self.f.f
        d=f.ledger
        d["config"]={"effective":{"locale":"en-IN"},"source":{}}
        d["approvals"]={"human_review":{"status":"approved"},"publication":{"status":"approved"}}
        for stage in m.REUSABLE:
            f.write(stage+"/source.txt",stage.encode())
            f.doc(stage+"/evidence.json",{"passed":True})
            s=d["stages"][stage]
            s["outputs"]=[f.filepin(stage+"/source.txt")]
            s["validation"]={"passed":True,"evidence":stage+"/evidence.json","evidence_sha256":f.sha(stage+"/evidence.json")}
            s["inputs_fingerprint"]=m.ledger.expected_fingerprint(d,stage,s["declared_inputs"])
        f.save()
    def prepare(self,kinds):
        r=self.f.request(kinds)
        p=m.impact.analyze(self.parent,r)
        return r,p,m.pin(p)
    def test_local_revision(self):
        before=m.inv.inventory(self.parent)
        r,p,h=self.prepare(["artwork"])
        result=m.create_revision(self.parent,r,p,h,self.dest)
        child=Path(result["project"])
        d=m.ledger.load(child/"project.json")
        self.assertEqual(result["reused_stages"],list(m.REUSABLE))
        self.assertEqual(result["next_stage"]["stage"],"creative-plan")
        self.assertEqual(d["approvals"]["human_review"]["status"],"pending")
        self.assertEqual(d["approvals"]["publication"]["status"],"not-approved")
        self.assertNotEqual(d["id"],"test")
        self.assertFalse((child/"final.mp4").exists())
        self.assertFalse((child/"render").exists())
        self.assertEqual(m.inv.inventory(self.parent),before)
    def subject_neutral(self, valid=True):
        f=self.f.f
        d=f.ledger
        d["production_policy"]="preview-review-v3"
        d["scene_contract"]="subject-neutral-v1"
        if valid:
            snapshot="research/snapshots/source.txt"
            f.write(snapshot,b"Water pressure increases with depth.")
            f.doc("research/claims.json",dict(schema="video-creator.claims",version=1,
                claims=[dict(id="pressure",text="Water pressure increases with depth.",status="verified",
                    sources=[dict(url="https://example.org/report/one",title="Synthetic fixture",accessed="2026-01-01",
                        excerpt="Water pressure increases with depth.",snapshot=dict(kind="text",path=snapshot,sha256=f.sha(snapshot)))])]))
            f.write("research/sources.md",b"Synthetic fixture: source context reviewed for test only.")
            d["stages"]["research"]["outputs"]=[f.filepin(x) for x in ("research/claims.json","research/sources.md",snapshot)]
            for stage in m.REUSABLE:
                s=d["stages"][stage]
                s["inputs_fingerprint"]=m.ledger.expected_fingerprint(d,stage,s["declared_inputs"])
        f.save()

    def test_subject_neutral_revision_retains_contract(self):
        self.subject_neutral()
        before=m.inv.inventory(self.parent)
        r,p,h=self.prepare(["artwork"])
        result=m.create_revision(self.parent,r,p,h,self.dest)
        child=Path(result["project"])
        d=m.ledger.load(child/"project.json")
        self.assertEqual(d["production_policy"],"preview-review-v3")
        self.assertEqual(d["scene_contract"],"subject-neutral-v1")
        self.assertNotIn("claim_review_policy",d)
        self.assertNotIn("scene_direction_policy",d)
        self.assertNotIn("pose_case_policy",d)
        self.assertEqual(result["reused_stages"],list(m.REUSABLE))
        self.assertEqual(m.ledger.verify_research_outputs(child,d["stages"]["research"]["outputs"])["passed"],True)
        self.assertEqual(m.inv.inventory(self.parent),before)

    def test_subject_neutral_incomplete_research_refused_before_child_creation(self):
        self.subject_neutral(valid=False)
        before=m.inv.inventory(self.parent)
        r,p,h=self.prepare(["artwork"])
        with self.assertRaisesRegex(ValueError,"parent research cannot be reused"):
            m.create_revision(self.parent,r,p,h,self.dest)
        self.assertEqual(list(self.dest.iterdir()),[])
        self.assertEqual(m.inv.inventory(self.parent),before)

    def test_facts_reuses_no_stages(self):
        r,p,h=self.prepare(["facts"])
        result=m.create_revision(self.parent,r,p,h,self.dest)
        self.assertEqual(result["reused_stages"],[])
        self.assertEqual(result["next_stage"]["stage"],"research")
    def test_voice_reuses_research_script(self):
        r,p,h=self.prepare(["voice"])
        result=m.create_revision(self.parent,r,p,h,self.dest)
        self.assertEqual(result["reused_stages"],["research","script"])
        self.assertEqual(result["next_stage"]["stage"],"narration")
    def test_wrong_authorization(self):
        r,p,h=self.prepare(["artwork"])
        with self.assertRaisesRegex(ValueError,"authorization"):m.create_revision(self.parent,r,p,"wrong",self.dest)
        self.assertEqual(list(self.dest.iterdir()),[])
    def test_stale_parent(self):
        r,p,h=self.prepare(["artwork"])
        self.f.f.write("new.txt",b"new")
        with self.assertRaises(ValueError):m.create_revision(self.parent,r,p,h,self.dest)
        self.assertEqual(list(self.dest.iterdir()),[])
    def test_nested_destination(self):
        r,p,h=self.prepare(["artwork"])
        with self.assertRaisesRegex(ValueError,"inside parent"):m.create_revision(self.parent,r,p,h,self.parent)
    def test_bad_stage_fingerprint(self):
        self.f.f.ledger["stages"]["script"]["inputs_fingerprint"]="wrong"
        self.f.f.save()
        r,p,h=self.prepare(["artwork"])
        with self.assertRaisesRegex(ValueError,"fingerprint"):m.create_revision(self.parent,r,p,h,self.dest)
        self.assertEqual(list(self.dest.iterdir()),[])

if __name__=="__main__":
    unittest.main(verbosity=2)
