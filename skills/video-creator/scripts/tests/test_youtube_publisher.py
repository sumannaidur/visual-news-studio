import json
from datetime import timedelta
from pathlib import Path
import tempfile
import unittest
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import youtube_publisher as y
import discovery as d

CH="UC"+"a"*22
VID="b"*11

class PublisherTests(unittest.TestCase):
    def test_schedule(self):
        pkg=dict(title="Title",description="Description",tags=["tag"],locale="en-IN")
        future=(d.now()+timedelta(hours=1)).isoformat()
        b=y.plan(pkg,CH,"private",future,False,True,"27")
        self.assertIn("publishAt",b["status"])
        self.assertTrue(b["status"]["containsSyntheticMedia"])
        with self.assertRaises(ValueError): y.plan(pkg,CH,"public",future,False,False,"27")
        with self.assertRaises(ValueError): y.future("2020-01-01T00:00:00+00:00")
        with self.assertRaises(ValueError): y.future("2030-01-01T00:00:00")
    def test_durable_duplicate_and_unknown(self):
        with tempfile.TemporaryDirectory() as tmp:
            db=y.store(Path(tmp))
            try:
                pkg=dict(project="p",manifest_sha="m",video_sha="v")
                y.reserve(db,CH,pkg,{})
                y.record(db,CH,"p","outcome-unknown")
                with self.assertRaises(ValueError): y.reserve(db,CH,pkg,{})
                with self.assertRaises(ValueError): y.reserve(db,CH,dict(pkg,project="other"),{})
            finally: db.close()
    def test_remote_status(self):
        class API:
            def videos(self): return self
            def list(self,**kw): return self
            def execute(self,**kw):
                return {"items":[{"snippet":{"channelId":CH,"title":"Test"},"status":{"privacyStatus":"private","uploadStatus":"processed","publishAt":(d.now()+timedelta(hours=2)).isoformat()}}]}
        self.assertEqual(y.remote_status(API(),CH,VID)["state"],"scheduled")
        with self.assertRaises(ValueError): y.remote_status(API(),"UC"+"x"*22,VID)

if __name__=="__main__": unittest.main()
