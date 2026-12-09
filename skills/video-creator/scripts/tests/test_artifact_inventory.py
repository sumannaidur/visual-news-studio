import hashlib
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec=importlib.util.spec_from_file_location("inventory",Path(__file__).resolve().parents[1]/"artifact_inventory.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class InventoryTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name).resolve()
        self.write("inputs/topic.txt",b"topic")
        self.ledger=dict(schema="video-creator.project",version=1,id="fixture",
            topic=dict(path="inputs/topic.txt",sha256=self.sha("inputs/topic.txt")),
            stages={s:dict(state="pending",outputs=[],declared_inputs=[],validation=None) for s in m.STAGES})
        self.save()

    def write(self,p,b):
        f=self.root/p
        f.parent.mkdir(parents=True,exist_ok=True)
        f.write_bytes(b)

    def sha(self,p):
        return hashlib.sha256((self.root/p).read_bytes()).hexdigest()

    def save(self):
        self.write("project.json",json.dumps(self.ledger).encode())

    def output(self,stage,p):
        self.ledger["stages"][stage]["outputs"].append(dict(path=p,sha256=self.sha(p)))

    def test_read_only_and_unknown(self):
        self.write("frames/000000.jpg",b"unknown")
        before=self.sha("project.json")
        a=m.inventory(self.root)
        self.assertEqual(a,m.inventory(self.root))
        self.assertEqual(before,self.sha("project.json"))
        self.assertFalse(a["cleanup_authorized"])
        self.assertEqual(next(f for f in a["files"] if f["path"].endswith(".jpg"))["classes"],["unknown"])

    def test_ledger_protection_and_changed_hash(self):
        self.write("source.js",b"source")
        self.output("visual-production","source.js")
        self.save()
        self.write("source.js",b"changed")
        report=m.inventory(self.root)
        self.assertTrue(any(x["reason"]=="reference hash mismatch" for x in report["issues"]))
        self.assertEqual(next(f for f in report["files"] if f["path"]=="source.js")["retention"],"preserve")

    def test_qa_dependencies(self):
        for p in ("audio/mix.wav","audio/mix.bed.wav","audio/render.mp4"):
            self.write(p,b"media")
        self.write("audio/mix.wav.evidence.json",json.dumps({"output":{"path":"mix.wav"},"video":{"input":"render.mp4"}}).encode())
        self.output("sound","audio/mix.wav.evidence.json")
        self.save()
        report=m.inventory(self.root)
        for p in ("audio/mix.wav","audio/mix.bed.wav","audio/render.mp4"):
            self.assertIn("verification-dependency",next(f for f in report["files"] if f["path"]==p)["classes"])

    def test_mixer_sibling_reference(self):
        self.write("audio/mix.wav",b"mixed")
        self.write("render/final/video.mp4",b"video")
        self.write("audio/mix.evidence.json",json.dumps({
            "output":{"path":"mix.wav"},"video":{"input":"../render/final/video.mp4"}}).encode())
        self.output("sound","audio/mix.evidence.json")
        self.save()
        report=m.inventory(self.root)
        self.assertEqual(report["issues"],[])
        item=next(f for f in report["files"] if f["path"]=="render/final/video.mp4")
        self.assertIn("verification-dependency",item["classes"])

    def test_mixer_escape_blocked(self):
        self.write("audio/mix.wav",b"mixed")
        self.write("audio/mix.evidence.json",json.dumps({
            "output":{"path":"mix.wav"},"video":{"input":"../../outside.mp4"}}).encode())
        self.output("sound","audio/mix.evidence.json")
        self.save()
        report=m.inventory(self.root)
        self.assertTrue(any(x["reason"]=="unsafe or unresolved mixer input" for x in report["issues"]))
        self.assertFalse(report["cleanup_authorized"])

    def test_missing_reference(self):
        self.ledger["stages"]["research"]["declared_inputs"]=[["missing.txt","0"*64]]
        self.save()
        self.assertTrue(any(x["path"]=="missing.txt" for x in m.inventory(self.root)["issues"]))

    def test_scandir_cached_metadata_not_used_for_link_count(self):
        self.write("regular.txt",b"data")
        scan=os.scandir
        class Entry:
            def __init__(self,entry):
                self.path=entry.path
            def stat(self,**kwargs):
                raise AssertionError("cached DirEntry metadata must not decide hardlink safety")
        class Scan:
            def __init__(self,path):
                self.inner=scan(path)
            def __enter__(self):
                return (Entry(e) for e in self.inner.__enter__())
            def __exit__(self,*args):
                return self.inner.__exit__(*args)
        with patch.object(m.os,"scandir",side_effect=Scan):
            report=m.inventory(self.root)
        self.assertEqual(report["excluded"],[])
        self.assertEqual({f["path"] for f in report["files"]},
                         {"project.json","inputs/topic.txt","regular.txt"})
        self.assertEqual(report["issues"],[])

    def test_hardlink_excluded(self):
        self.write("a",b"data")
        os.link(self.root/"a",self.root/"b")
        self.assertEqual({x["path"] for x in m.inventory(self.root)["excluded"]},{"a","b"})

    def test_unsafe_paths(self):
        for p in ("../x","a/../b","C:/x","a\\b","a//b","CON.txt","x."):
            with self.assertRaises(ValueError):
                m.portable(p)

    def test_duplicate_report_is_read_only_and_preserves_references(self):
        self.write("audio/score.wav", b"same")
        self.write("audio/repeated.wav", b"same")
        self.write("audio/other.wav", b"other")
        self.output("sound","audio/score.wav")
        self.save()
        snapshot=m.inventory(self.root)
        result=m.duplicate_report(snapshot)
        self.assertEqual(result["duplicate_groups"],1)
        self.assertEqual(result["duplicate_logical_bytes"],4)
        self.assertEqual(result["actual_reclaimed_bytes"],0)
        self.assertFalse(result["cleanup_authorized"])
        self.assertEqual(result["groups"][0]["paths"],[
            {"path":"audio/repeated.wav","referenced":False},
            {"path":"audio/score.wav","referenced":True}])
        self.assertEqual(snapshot,m.inventory(self.root))

    def test_repository_refused(self):
        (self.root/".git").mkdir()
        with self.assertRaises(ValueError):
            m.inventory(self.root)


if __name__=="__main__":
    unittest.main(verbosity=2)
