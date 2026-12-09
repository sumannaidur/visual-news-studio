import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec=importlib.util.spec_from_file_location("cleanup_plan",Path(__file__).resolve().parents[1]/"cleanup_plan.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class PlanTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name).resolve()
        self.write("inputs/topic.txt",b"topic")
        self.write("final.mp4",b"delivery")
        self.write("render/frames/000000.jpg",b"frame one")
        self.write("render/frames/000001.jpg",b"frame two")
        self.write("render/frames/unknown.jpg",b"unknown")
        self.doc("render/frames/manifest.json",dict(version=1,frames=2,configHash="fixture"))
        self.write("render/frames/frames.jsonl",("\n".join(json.dumps(dict(i=i,sha256=self.sha(f"render/frames/{i:06d}.jpg"),bytes=9)) for i in range(2))+"\n").encode())
        self.doc("render/video-evidence.json",dict(frames=2,failures=[],checkpoint=dict(configHash="fixture")))
        self.doc("qa.json",dict(schema="video-creator.qa-report",version=1,project="test",passed=True,
            technical=dict(status="passed",blocking=[],checks={"fixture":{"status":"passed"}}),
            deliverables=dict(video="final.mp4",supporting=["render/video-evidence.json"])))
        self.ledger=dict(schema="video-creator.project",version=1,id="test",
            topic=self.filepin("inputs/topic.txt"),
            stages={s:dict(state="completed",outputs=[],declared_inputs=[],validation=None) for s in m.inv.STAGES})
        self.ledger["stages"]["visual-production"]["outputs"]=[self.filepin("render/video-evidence.json")]
        self.ledger["stages"]["sound"]["outputs"]=[self.filepin("final.mp4")]
        self.ledger["stages"]["review-delivery"]["validation"]=dict(evidence="qa.json",evidence_sha256=self.sha("qa.json"))
        self.save()

    def write(self,p,data):
        f=self.root/p; f.parent.mkdir(parents=True,exist_ok=True); f.write_bytes(data)
    def doc(self,p,data):
        self.write(p,json.dumps(data).encode())
    def sha(self,p):
        return m.inv.digest(self.root/p)[0]
    def filepin(self,p):
        return dict(path=p,sha256=self.sha(p))
    def save(self):
        self.doc("project.json",self.ledger)
    def release(self):
        snap=m.inv.inventory(self.root)
        return dict(schema="video-creator.checkpoint-release",version=1,project_id="test",
            ledger_sha256=snap["ledger_sha256"],inventory_sha256=m.pin(snap),
            reviewer="fixture",review_released=True,external_references_checked=True,writers_stopped=True,regeneration_inputs_retained=True,
            delivery=self.filepin("final.mp4"),qa=self.filepin("qa.json"),
            checkpoints=[dict(directory="render/frames",config_hash="fixture",
                manifest_sha256=self.sha("render/frames/manifest.json"),journal_sha256=self.sha("render/frames/frames.jsonl"),
                render_evidence=self.filepin("render/video-evidence.json"))])
    def test_checkpoint_release_discovery(self):
        from production import checkpoint_release
        snap=m.inv.inventory(self.root)
        admission=dict(canonical_video="final.mp4",video_sha256=self.sha("final.mp4"),qa_sha256=self.sha("qa.json"))
        release=checkpoint_release(self.root,admission,snap)
        self.assertEqual(release["checkpoints"],self.release()["checkpoints"])
        self.assertEqual(len(m.plan(self.root,release)["candidates"]),2)

    def test_plan_read_only(self):
        before=m.inv.inventory(self.root)
        result=m.plan(self.root,self.release())
        self.assertEqual(result["projected_bytes"],18)
        self.assertEqual(len(result["candidates"]),2)
        self.assertEqual(result["actual_reclaimed_bytes"],0)
        self.assertFalse(result["cleanup_authorized"])
        self.assertEqual(before,m.inv.inventory(self.root))
    def test_modes(self):
        for mode in ("all","checkpoints"):
            self.assertEqual(m.plan(self.root,self.release(),mode)["candidates"],[])
    def test_assertions_and_incomplete(self):
        r=self.release();r["external_references_checked"]=False
        self.assertEqual(m.plan(self.root,r)["candidates"],[])
        self.ledger["stages"]["sound"]["state"]="failed";self.save()
        self.assertEqual(m.plan(self.root,self.release())["candidates"],[])
    def test_protected_and_retained(self):
        self.ledger["stages"]["visual-production"]["outputs"].append(self.filepin("render/frames/000000.jpg"));self.save()
        r=self.release();r["retain"]=["render/frames/000001.jpg"]
        self.assertEqual(m.plan(self.root,r)["candidates"],[])
    def test_stale_inventory(self):
        r=self.release();self.write("new.txt",b"new")
        with self.assertRaises(ValueError):m.plan(self.root,r)
    def test_changed_frame(self):
        self.write("render/frames/000000.jpg",b"corrupted")
        with self.assertRaises(ValueError):m.plan(self.root,self.release())
    def test_writer_lock(self):
        self.write("render/render.lock",b"lock")
        self.assertEqual(m.plan(self.root,self.release())["candidates"],[])
    def test_wrong_delivery(self):
        r=self.release();r["delivery"]=self.filepin("inputs/topic.txt")
        self.assertEqual(m.plan(self.root,r)["candidates"],[])

if __name__=="__main__":
    unittest.main(verbosity=2)
