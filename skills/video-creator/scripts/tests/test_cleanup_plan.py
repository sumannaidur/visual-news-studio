import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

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
    def test_storage_cli_exact_budget_and_unknown_files_preserved(self):
        base = m.inv.inventory(self.root)
        remainder = 50_000_000 - base["total_bytes"]
        self.assertGreater(remainder, 0)
        target = self.root / "unclassified" / "keep.bin"
        target.parent.mkdir()
        with target.open("wb") as stream:
            stream.truncate(remainder)
        script = Path(__file__).resolve().parents[1] / "production.py"

        def run_storage():
            proc = subprocess.run([sys.executable, "-I", str(script), "storage", str(self.root)],
                                  capture_output=True, text=True, encoding="utf-8", check=True)
            return json.loads(proc.stdout)

        at_target = m.inv.inventory(self.root)
        report = run_storage()
        self.assertEqual((report["status"], report["target_bytes"], report["logical_bytes"]),
                         ("within-target", 50_000_000, 50_000_000))
        self.assertEqual(report["referenced_bytes_floor"],
                         sum(row["bytes"] for row in base["files"] if row["references"]))
        self.assertEqual(report["top_groups"][0], {"path": "unclassified", "logical_bytes": remainder})
        self.assertEqual(at_target, m.inv.inventory(self.root))
        with target.open("ab") as stream:
            stream.write(b"!")
        report = run_storage()
        self.assertEqual((report["status"], report["logical_bytes"], report["over_target_bytes"]),
                         ("over-limit-preserved", 50_000_001, 1))
        self.assertTrue(report["reason"])
        self.assertEqual(target.stat().st_size, remainder + 1)

    def test_storage_unknown_when_inventory_is_incomplete_or_writer_active(self):
        import production

        self.write("render/render.lock", b"lock")
        locked = production.storage_report(self.root)
        self.assertEqual(locked["status"], "unknown")
        self.assertIsNone(locked["logical_bytes"])
        self.assertIn("lock", locked["reason"])
        (self.root / "render/render.lock").unlink()
        self.write("inputs/topic.txt", b"different")
        stale = production.storage_report(self.root)
        self.assertEqual(stale["status"], "unknown")
        self.assertGreater(stale["inventory_issues"], 0)
        self.assertIsNotNone(stale["observed_bytes"])
        self.assertIsNone(stale["over_target_bytes"])
        with patch("artifact_inventory.inventory", side_effect=OSError("fixture failure")):
            refused = production.storage_report(self.root)
        self.assertEqual(refused["status"], "unknown")
        self.assertIn("fixture failure", refused["reason"])

    def test_finish_reports_bytes_without_authorizing_mutation_or_ignoring_interruption(self):
        import production

        base = m.inv.inventory(self.root)
        admission = dict(canonical_video="final.mp4", video_sha256=self.sha("final.mp4"),
                         qa_sha256=self.sha("qa.json"), artistic_review={"status": "accepted"})
        with patch.object(production, "delivery", return_value=admission):
            report = production.finish(self.root)
            self.assertEqual(report["storage"]["logical_bytes"], base["total_bytes"])
            self.assertIn("no standing owner", report["cleanup"]["reason"])
            self.assertEqual(base, m.inv.inventory(self.root))

            with patch("cleanup_quarantine.quarantine", side_effect=OSError("simulated interruption")):
                report = production.finish(self.root, authorized=True, offline=True, dependencies_released=True)
        self.assertEqual(report["storage_before_cleanup"]["eligible_checkpoint_bytes"], 18)
        self.assertEqual(report["storage_before_cleanup"]["retained_floor_under_plan_bytes"], base["total_bytes"] - 18)
        self.assertEqual(report["cleanup"]["status"], "blocked-or-interrupted")
        self.assertEqual(report["storage"]["status"], "unknown")
        self.assertIn("sibling quarantine", report["storage"]["reason"])
        self.assertEqual(base, m.inv.inventory(self.root))

    def test_finish_actual_checkpoint_purge_counts_only_removed_bytes(self):
        import production

        qa = json.loads((self.root / "qa.json").read_text(encoding="utf-8"))
        inputs = {"video": "final.mp4", "render-evidence": "render/video-evidence.json",
                  "preflight": "render/video-evidence.json", "mix-evidence": "render/video-evidence.json"}
        qa["technical"]["checks"].update({"artifact:" + key: {"status": "passed", "detail": value}
                                          for key, value in inputs.items()})
        qa["technical"]["checks"]["captions"] = {"status": "passed"}
        self.doc("qa.json", qa)
        self.ledger["stages"]["review-delivery"]["validation"]["evidence_sha256"] = self.sha("qa.json")
        self.save()
        base = m.inv.inventory(self.root)
        with (self.root / "retained.bin").open("wb") as stream:
            stream.truncate(50_000_001 - base["total_bytes"])
        before = m.inv.inventory(self.root)
        admission = dict(canonical_video="final.mp4", video_sha256=self.sha("final.mp4"),
                         qa_sha256=self.sha("qa.json"), artistic_review={"status": "accepted"})

        def fixture_replay(root, qa_inputs):
            snapshot = m.inv.inventory(root)
            return dict(schema="video-creator.qa-replay", version=1, project_id=snapshot["project_id"],
                        ledger_sha256=snapshot["ledger_sha256"], inventory_sha256=m.pin(snapshot),
                        inputs=qa_inputs, unchanged=True, report={"passed": True})

        # Exercise actual quarantine and unlink with synthetic frame bytes. Only
        # delivery admission and audiovisual replay are simulated.
        with patch.object(production, "delivery", return_value=admission), patch("cleanup_purge.live_qa", side_effect=fixture_replay):
            report = production.finish(self.root, authorized=True, offline=True, dependencies_released=True)
        if report["cleanup"].get("journal_directory"):
            self.addCleanup(shutil.rmtree, Path(report["cleanup"]["journal_directory"]))
        self.assertEqual(report["storage_before_cleanup"]["status"], "over-limit-preserved")
        self.assertEqual(report["cleanup"]["actual_removed_logical_bytes"], 18)
        self.assertEqual(report["storage"]["status"], "within-target")
        self.assertEqual(report["storage"]["logical_bytes"], 49_999_983)
        remaining = {"render/frames/000000.jpg", "render/frames/000001.jpg"}
        self.assertEqual(m.inv.inventory(self.root)["files"], [f for f in before["files"] if f["path"] not in remaining])

    def test_wrong_delivery(self):
        r=self.release();r["delivery"]=self.filepin("inputs/topic.txt")
        self.assertEqual(m.plan(self.root,r)["candidates"],[])

if __name__=="__main__":
    unittest.main(verbosity=2)
