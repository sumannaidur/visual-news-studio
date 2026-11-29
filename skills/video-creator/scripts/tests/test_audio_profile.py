"""Focused P035.7 profiling fixtures; uses existing FFmpeg dependency."""
import importlib.util
import math
from pathlib import Path
import tempfile
import unittest
import wave
import struct

spec = importlib.util.spec_from_file_location('profile_audio', Path(__file__).resolve().parents[1]/'audio/profile_audio.py')
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)

class ProfileTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name)/'fixture.wav'

    def write(self, frames, channels=1):
        with wave.open(str(self.path), 'wb') as w:
            w.setparams((channels, 2, 8000, 0, 'NONE', 'not compressed'))
            w.writeframes(struct.pack('<'+'h'*len(frames), *frames))

    def test_level_duration_hash_and_repeatability(self):
        self.write([8192,-8192]*4000)
        original = self.path.read_bytes()
        a = p.profile(self.path)
        self.assertEqual(a, p.profile(self.path))
        self.assertEqual(a['native']['frames'], 8000)
        self.assertEqual(a['native']['seconds'], 1)
        self.assertAlmostEqual(a['native']['rms_dbfs'], -12.041, places=3)
        self.assertEqual(a['native']['sample_peak_dbfs'], a['native']['rms_dbfs'])
        self.assertEqual(a['sha256'], p.digest(self.path))
        self.assertEqual(self.path.read_bytes(), original)

    def test_silence(self):
        self.write([0]*8000)
        a = p.profile(self.path)
        self.assertTrue(a['native']['digitally_silent'])
        self.assertIsNone(a['native']['rms_dbfs'])
        self.assertIsNone(a['native']['sample_peak_dbfs'])

    def test_stereo_cancellation(self):
        self.write([8192,-8192]*8000, 2)
        a = p.profile(self.path)
        self.assertFalse(a['native']['digitally_silent'])
        self.assertTrue(a['mono']['digitally_silent'])
        self.assertEqual(a['channels'], 2)

    def test_spatial_estimate(self):
        self.assertAlmostEqual(p.estimated_spatial_rms(-45.7,-30,2),-84.731,places=3)
        self.assertIsNone(p.estimated_spatial_rms(None,0,1))
        for gain,distance in [(1,1),(-81,1),(0,0),(0,101),(float('nan'),1)]:
            with self.assertRaises(ValueError):
                p.estimated_spatial_rms(-20,gain,distance)

    def tone(self, frequency, frames=8000, amplitude=8192):
        return [round(amplitude * math.sin(2 * math.pi * frequency * i / 8000))
                for i in range(frames)]

    def test_detailed_contract_and_temporal_silence(self):
        self.write(self.tone(250, 2000) + [0]*4000 + self.tone(250, 1000))
        basic = p.profile(self.path)
        detailed = p.detailed_profile(self.path)
        detail = detailed.pop('detail')
        self.assertEqual(detailed, basic)
        temporal = detail['temporal']
        self.assertEqual(temporal['window_samples'], 2000)
        self.assertEqual(temporal['digitally_silent_window_intervals'],
                         [{'start_sample': 2000, 'end_sample': 6000}])
        self.assertEqual(temporal['windows'][-1]['end_sample'], 7000)
        self.assertIsNone(temporal['windows'][1]['rms_dbfs'])
        self.assertAlmostEqual(temporal['windows'][0]['rms_dbfs'], -15.051, places=2)
        self.assertEqual(detail['octave_native']['dominant_center_hz'], 250)
        self.assertEqual(basic, p.profile(self.path))

    def test_octave_discrimination_and_nyquist(self):
        for frequency in (125, 1000, 2000):
            with self.subTest(frequency=frequency):
                self.write(self.tone(frequency))
                spectrum = p.octave_profile(self.path, 1, 8000)
                self.assertEqual(spectrum['dominant_center_hz'], frequency)
                self.assertEqual(spectrum['omitted_centers_hz'], [4000, 8000, 16000])
                by_center = {b['center_hz']: b['rms_dbfs'] for b in spectrum['bands']}
                distant = 2000 if frequency == 125 else 125
                self.assertGreater(by_center[frequency] - by_center[distant], 12)

    def test_detailed_stereo_phase_cancellation(self):
        samples = self.tone(500)
        self.write([value for x in samples for value in (x, -x)], 2)
        detail = p.detailed_profile(self.path)['detail']
        self.assertEqual(detail['octave_native']['dominant_center_hz'], 500)
        self.assertIsNone(detail['octave_mono']['dominant_center_hz'])
        self.assertTrue(all(b['rms_dbfs'] is None for b in detail['octave_mono']['bands']))
        self.assertEqual(detail['temporal']['digitally_silent_window_intervals'], [])

    def test_loudness_silent_short_and_active(self):
        for samples, reason in (([0]*8000, 'digital silence'),
                                (self.tone(1000, 800), 'shorter than 400 ms integration block'),
                                ([1]*8000, 'below or at absolute loudness gate')):
            with self.subTest(reason=reason):
                self.write(samples)
                loudness = p.loudness_profile(self.path, p.profile(self.path)['native'])
                self.assertIsNone(loudness['integrated_lufs'])
                self.assertEqual(loudness['integrated_unavailable_reason'], reason)
        self.write(self.tone(1000))
        loudness = p.loudness_profile(self.path, p.profile(self.path)['native'])
        self.assertIsNone(loudness['integrated_unavailable_reason'])
        self.assertAlmostEqual(loudness['integrated_lufs'], -15, delta=1)
        self.assertAlmostEqual(loudness['true_peak_dbtp'], -12.04, delta=.3)

    def test_temporal_invalid_window_and_limit(self):
        self.write(self.tone(250))
        for seconds in (0, 0.01, 11, float('nan')):
            with self.assertRaises(ValueError):
                p.temporal_profile(self.path, 1, 8000, seconds)
        old = p.MAX_WINDOWS
        try:
            p.MAX_WINDOWS = 1
            with self.assertRaisesRegex(ValueError, 'Too many windows'):
                p.temporal_profile(self.path, 1, 8000, .25)
        finally:
            p.MAX_WINDOWS = old

    def test_non_audio_rejected(self):
        self.path.write_text('not audio')
        with self.assertRaises(Exception):
            p.profile(self.path)

if __name__ == '__main__':
    unittest.main(verbosity=2)
