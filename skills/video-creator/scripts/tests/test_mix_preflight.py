"""Preflight diagnostics fixtures; no output media required."""
import importlib.util
import json
import math
from pathlib import Path
import struct
import tempfile
import unittest
import wave

spec=importlib.util.spec_from_file_location("analyze_mix",Path(__file__).resolve().parents[1]/"audio/analyze_mix.py")
a=importlib.util.module_from_spec(spec)
spec.loader.exec_module(a)

class PreflightTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base=Path(self.tmp.name)
        for name,freq,amp in [("voice",1000,8192),("wind",125,128),("score",125,8192)]:
            path=self.base/(name+".wav")
            with wave.open(str(path),"wb") as w:
                w.setparams((1,2,8000,0,"NONE","not compressed"))
                values=[round(amp*math.sin(2*math.pi*freq*i/8000)) for i in range(8000)]
                w.writeframes(struct.pack("<"+"h"*len(values),*values))
        self.manifest={"assets":{n:{"sha256":a.prof.digest(self.base/(n+".wav")),"license":"original fixture","kind":"music" if n=="score" else "ambience"} for n in ["wind","score"]}}
        (self.base/"manifest.json").write_text(json.dumps(self.manifest))
        self.spec={"narration":"voice.wav","manifest":"manifest.json","music":{"file":"score.wav"},
                   "ambience":[{"file":"wind.wav","start":0,"end":1,"gain_db":-30,"positions":[[0,0,2]]}]}
        self.path=self.base/"mix.json"

    def run_spec(self,intent=None):
        self.path.write_text(json.dumps(self.spec))
        return a.analyze(self.path,intent)

    def test_masking_and_attenuation(self):
        result=self.run_spec({"speech":[[0,.5]],"background_rests":[[.75,1]]})
        music,wind=result["layers"]
        self.assertGreater(result["pairs"][0]["spectral_shape"]["shape_overlap"],.95)
        self.assertLess(wind["estimated_rms_range_dbfs"][1],-80)
        self.assertEqual(wind["speech_overlap_seconds"],.5)
        self.assertTrue(wind["potential_background_rest_conflict"])
        self.assertEqual(result["maximum_scheduled_background_layers"],2)
        self.assertEqual(set(p.name for p in self.base.iterdir()),{"voice.wav","wind.wav","score.wav","manifest.json","mix.json"})

    def test_no_intent_and_narration_only(self):
        self.spec.pop("music")
        self.spec.pop("ambience")
        result=self.run_spec()
        self.assertEqual(result["layers"],[])
        self.assertEqual(result["maximum_scheduled_background_layers"],0)
        self.assertFalse(result["speech_intervals_supplied"])

    def test_provenance_rejected(self):
        self.manifest["assets"]["wind"]["license"]=""
        (self.base/"manifest.json").write_text(json.dumps(self.manifest))
        with self.assertRaisesRegex(ValueError,"provenance"):
            self.run_spec()

    def test_interval_contract(self):
        for values in ([[.5,.7],[.6,.8]],[[0,2]],[[0,0]],[[0,float("nan")]]):
            with self.assertRaises(ValueError):
                a.intervals({"speech":values},"speech",1)
        self.assertEqual(a.overlap([0,.5],[.5,1]),0)

    def test_shape_uses_common_bands_and_silence(self):
        def bands(values):
            return {"bands":[{"center_hz":k,"rms_dbfs":v} for k,v in values]}
        x=bands([(125,-10),(1000,-50),(8000,-1)])
        y=bands([(125,-50),(1000,-10)])
        self.assertLess(a.band_comparison(x,y)["shape_overlap"],.01)
        self.assertIsNone(a.band_comparison(x,bands([(125,None)])))

if __name__=="__main__":
    unittest.main(verbosity=2)
