import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from audience import validate_observation,derive,record,summary,timing_report

def observation(platform="instagram",post="synthetic-fixture",when="2026-01-01",**metrics):
    return dict(schema="video-creator.audience-observation",version=1,platform=platform,post=post,
                source="synthetic test data only",period="since published",observed_at=when,
                duration_seconds=40,metrics=metrics or {"views":100,"viewers":80,"average_watch_seconds":20,"likes":4})

class AudienceTests(unittest.TestCase):
    def test_denominators_and_unknown(self):
        d=validate_observation(observation(views=100,viewers=80,likes=4,average_watch_seconds=20,shares=None))
        r=derive(d)
        self.assertEqual(r["watch_to_duration_pct"],50)
        self.assertEqual(r["likes_per_viewers_pct"],5)
        self.assertEqual(r["likes_per_views_pct"],4)
        self.assertNotIn("shares_per_views_pct",r)
        self.assertEqual(derive(validate_observation(observation(views=0,likes=0))),{})
    def test_replay_and_separate_snapshots(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"audience.sqlite3"
            self.assertFalse(summary(p)["available"])
            self.assertFalse(p.exists())
            self.assertEqual(record(p,observation())["status"],"recorded")
            self.assertEqual(record(p,observation())["status"],"already-recorded")
            record(p,observation(when="2026-01-02",views=120))
            record(p,observation(platform="youtube_shorts",views=3))
            record(p,observation(post="second",views=7))
            r=summary(p)["platforms"]
            self.assertEqual(len(r["instagram"]),2)
            self.assertEqual(r["instagram"][0]["metrics"]["views"],120)
            self.assertEqual(r["youtube_shorts"][0]["metrics"]["views"],3)
    def test_invalid_metrics(self):
        for m in ({"views":-1},{"likes":True},{"skip_rate":101},{"views":1.5},{"views":None},{"imagined_retention":5}):
            with self.subTest(m=m),self.assertRaises(ValueError):validate_observation(observation(**m))
    def test_timing_is_not_inferred(self):
        script={"segments":[{"id":"one","role":"hook"},{"id":"two","role":"mechanism"},{"id":"three","role":"resolution"}]}
        clock={"audio":{"sample_rate":1000},"segments":[{"id":"one","offset_samples":0,"sample_count":1000},{"id":"two","offset_samples":11000,"sample_count":2000},{"id":"three","offset_samples":28000,"sample_count":3000}]}
        self.assertEqual(timing_report(script,clock)["markers"],{})
        script["editorial"]={"hook_segment":"one","early_value_segment":"two","payoff_segment":"three"}
        r=timing_report(script,clock)
        self.assertEqual(r["markers"]["payoff_segment"]["start_seconds"],28)
        self.assertTrue(any("after 8s" in f for f in r["findings"]))
        self.assertTrue(any("after 16s" in f for f in r["findings"]))
        self.assertNotIn("passed",r)
    def test_no_owner_data_in_package(self):
        from audience import PACKAGE
        with self.assertRaises(ValueError):summary(PACKAGE/"private.sqlite3")

if __name__=="__main__":unittest.main()
