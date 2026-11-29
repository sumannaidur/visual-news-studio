"""P037.2 arithmetic and conservative unknown-state tests."""
import importlib.util
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location("resource_budget",Path(__file__).resolve().parents[1]/"resource_budget.py")
r=importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)


def fixture(ram=4*r.GIB,disk=20*r.GIB):
    return dict(schema="video-creator.resource-snapshot",version=1,
                memory=dict(total_bytes=8*r.GIB,available_bytes=ram),
                disk=dict(total_bytes=100*r.GIB,free_bytes=disk))


class BudgetTests(unittest.TestCase):
    def test_renderer_formula(self):
        out=r.budget(fixture(),1920,1080,1800)
        self.assertEqual(out["disk"]["renderer_estimate_bytes"],3172608000+64*r.MIB)
        self.assertEqual(out["status"],"unknown")

    def test_verified_pending_counts_reduce_new_space(self):
        full=r.budget(fixture(),1920,1080,1800)
        resumed=r.budget(fixture(),1920,1080,1800,pending=0)
        self.assertEqual(full["disk"]["renderer_estimate_bytes"]-resumed["disk"]["renderer_estimate_bytes"],2799360000)

    def test_measured_fit(self):
        out=r.budget(fixture(),1920,1080,1800,measured_peak=2*r.GIB,extra_disk=r.GIB)
        self.assertEqual(out["memory"]["budget_bytes"],3*r.GIB)
        self.assertEqual(out["memory"]["estimated_required_bytes"],5*r.GIB//2)
        self.assertEqual(out["status"],"estimated-fit")

    def test_insufficient_memory(self):
        out=r.budget(fixture(ram=r.GIB),1920,1080,1800,measured_peak=1)
        self.assertEqual(out["status"],"insufficient")

    def test_insufficient_disk_without_extras(self):
        out=r.budget(fixture(disk=3*r.GIB),1920,1080,1800)
        self.assertEqual(out["disk"]["status"],"insufficient")

    def test_missing_counters(self):
        snap=fixture(); snap["memory"]={"total_bytes":None,"available_bytes":None}; snap["disk"]=None
        self.assertEqual(r.budget(snap,1920,1080,30)["status"],"unknown")

    def test_no_silent_quality_change(self):
        out=r.budget(fixture(),1080,1920,900,frame_bytes=50000)
        self.assertEqual(out["workload"]["width"],1080)
        self.assertEqual(out["workload"]["height"],1920)
        self.assertEqual(out["disk"]["frame_bytes_basis"],"caller-supplied")

    def test_bad_inputs(self):
        for kwargs in ({"pending":31},{"frame_bytes":0},{"measured_peak":True},{"memory_reserve":0},{"extra_disk":-1}):
            with self.subTest(kwargs=kwargs),self.assertRaises(ValueError):
                r.budget(fixture(),1920,1080,30,**kwargs)
        with self.assertRaises(ValueError):
            r.budget(fixture(ram=9*r.GIB),1920,1080,30)

if __name__=="__main__":
    unittest.main(verbosity=2)
