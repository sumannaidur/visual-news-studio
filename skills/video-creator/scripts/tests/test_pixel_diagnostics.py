import importlib.util
from pathlib import Path
import unittest
spec=importlib.util.spec_from_file_location("pixels",Path(__file__).with_name("pixel_diagnostics.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class MetricsTests(unittest.TestCase):
    def test_equal(self):
        self.assertEqual(m.measure(bytes(12),bytes(12),2,2)["changed_pixels"],0)
    def test_single_pixel(self):
        a=bytes(12);b=bytes([0]*9+[1,2,3])
        r=m.measure(a,b,2,2)
        self.assertEqual(r["bounds"],[1,1,1,1])
        self.assertEqual(r["changed_fraction"],.25)
        self.assertEqual(r["mean_absolute_channel_error"],.5)
        self.assertEqual(r["max_channel_error"],3)
    def test_invalid(self):
        with self.assertRaises(ValueError):m.measure(b"",b"",2,2)
if __name__=="__main__":unittest.main(verbosity=2)
