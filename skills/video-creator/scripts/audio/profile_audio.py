"""Read-only audio asset profiling; JSON to stdout, no asset modifications.

    python -I profile_audio.py asset.wav [--detailed] [--window-seconds 0.25]

Levels are full-scale sample RMS and sample peak, not LUFS or true peak.
Measure all decoded channels and a separate FFmpeg mono fold for spatial assets.
"""
import argparse
import array
import hashlib
import json
import math
import re
from pathlib import Path
import subprocess
import sys


def db(value):
    return round(20 * math.log10(value), 3) if value > 0 else None


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def levels(path, channels, rate, mono=False, audio_filter=None):
    args = ['ffmpeg', '-nostdin', '-v', 'error', '-i', str(path),
            '-map', '0:a:0', '-vn', '-sn', '-dn']
    if mono:
        args += ['-ac', '1']
    if audio_filter:
        args += ['-af', audio_filter]
    args += ['-c:a', 'pcm_f32le', '-f', 'f32le', '-']
    count = 0
    energy = peak = 0.0
    with subprocess.Popen(args, stdout=subprocess.PIPE) as proc:
        while True:
            raw = proc.stdout.read(65536)
            if not raw:
                break
            samples = array.array('f')
            samples.frombytes(raw)
            if sys.byteorder != 'little':
                samples.byteswap()
            if not all(math.isfinite(x) for x in samples):
                raise ValueError('Non-finite decoded audio sample')
            count += len(samples)
            energy += math.fsum(x*x for x in samples)
            peak = max(peak, max(map(abs, samples)))
        if proc.wait():
            raise RuntimeError('FFmpeg audio decode failed')
    if not count or count % channels:
        raise ValueError('Empty or incomplete decoded audio')
    return dict(rms_dbfs=db(math.sqrt(energy/count)), sample_peak_dbfs=db(peak),
                frames=count//channels, seconds=round(count/channels/rate, 9),
                digitally_silent=peak == 0)


def profile(path):
    path = Path(path).resolve(strict=True)
    before = digest(path)
    info = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-select_streams', 'a:0',
        '-show_entries', 'stream=sample_rate,channels', '-of', 'json', str(path)]))
    if not info.get('streams'):
        raise ValueError('No audio stream')
    stream = info['streams'][0]
    rate, channels = int(stream['sample_rate']), int(stream['channels'])
    native = levels(path, channels, rate)
    mono = levels(path, 1, rate, mono=True) if channels != 1 else native.copy()
    if digest(path) != before:
        raise ValueError('Source changed during profiling')
    return dict(schema='video-creator.audio-profile', version=1, sha256=before,
                sample_rate=rate, channels=channels, native=native, mono=mono)


def estimated_spatial_rms(mono_rms_dbfs, gain_db, distance):
    """Constant distance, equal-power pan; stereo RMS averaged over channels.

    Excludes fades, trimming, ducking, master processing and other layers.
    Returns None for digital silence. Not a perceptual quality threshold.
    """
    if not math.isfinite(gain_db) or not -80 <= gain_db <= 0:
        raise ValueError('Spatial gain outside -80..0 dB')
    if not math.isfinite(distance) or not 1 <= distance <= 100:
        raise ValueError('Distance outside 1..100')
    if mono_rms_dbfs is None:
        return None
    if not math.isfinite(mono_rms_dbfs):
        raise ValueError('Non-finite source level')
    return round(mono_rms_dbfs + gain_db - 20*math.log10(distance) - 10*math.log10(2), 3)



# Nominal octave centers; the filters are approximate, overlapping measurements,
# not a standards-certified filter bank or an additive partition of energy.
OCTAVE_CENTERS = (63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000)
MAX_WINDOWS = 10000


def temporal_profile(path, channels, rate, window_seconds):
    """Native-channel windows and contiguous fully silent windows (sample-exact bounds)."""
    if not math.isfinite(window_seconds) or not 0.1 <= window_seconds <= 10:
        raise ValueError('Window seconds must be in 0.1..10')
    frames_per_window = max(1, round(rate * window_seconds))
    args = ['ffmpeg', '-nostdin', '-v', 'error', '-i', str(path),
            '-map', '0:a:0', '-vn', '-sn', '-dn', '-c:a', 'pcm_f32le', '-f', 'f32le', '-']
    windows, silence = [], []
    start = 0
    with subprocess.Popen(args, stdout=subprocess.PIPE) as proc:
        try:
            while True:
                raw = proc.stdout.read(frames_per_window * channels * 4)
                if not raw:
                    break
                if len(windows) >= MAX_WINDOWS:
                    raise ValueError('Too many windows; choose a larger window or profile an excerpt')
                if len(raw) % (channels * 4):
                    raise ValueError('Incomplete decoded audio frame')
                samples = array.array('f')
                samples.frombytes(raw)
                if sys.byteorder != 'little':
                    samples.byteswap()
                if not all(math.isfinite(x) for x in samples):
                    raise ValueError('Non-finite decoded audio sample')
                end = start + len(samples) // channels
                peak = max(map(abs, samples))
                windows.append(dict(start_sample=start, end_sample=end,
                                    rms_dbfs=db(math.sqrt(math.fsum(x*x for x in samples)/len(samples))),
                                    sample_peak_dbfs=db(peak)))
                if peak == 0:
                    if silence and silence[-1]['end_sample'] == start:
                        silence[-1]['end_sample'] = end
                    else:
                        silence.append(dict(start_sample=start, end_sample=end))
                start = end
        except BaseException:
            proc.kill()
            raise
        if proc.wait():
            raise RuntimeError('FFmpeg temporal decode failed')
    if not windows:
        raise ValueError('Empty decoded audio')
    return dict(window_samples=frames_per_window, sample_rate=rate, windows=windows,
                digitally_silent_window_intervals=silence)


def octave_profile(path, channels, rate, mono=False):
    bands = []
    for center in OCTAVE_CENTERS:
        low, high = center / math.sqrt(2), center * math.sqrt(2)
        if high >= rate / 2:
            continue
        # Use floating-point filtering, and the same downmix as the spatial asset profile.
        filters = ['aformat=sample_fmts=fltp']
        if mono and channels != 1:
            filters.append('aformat=channel_layouts=mono')
        filters.extend([f'highpass=f={low:.6f}:p=2', f'lowpass=f={high:.6f}:p=2'])
        measured = levels(path, 1 if mono else channels, rate, mono=mono,
                          audio_filter=','.join(filters))
        bands.append(dict(center_hz=center, low_hz=round(low, 3), high_hz=round(high, 3),
                          rms_dbfs=measured['rms_dbfs']))
    active = [b for b in bands if b['rms_dbfs'] is not None]
    return dict(method='approximate overlapping two-pole highpass/lowpass filters',
                channels='mono fold' if mono else 'native', bands=bands,
                omitted_centers_hz=[c for c in OCTAVE_CENTERS if c not in {b['center_hz'] for b in bands}],
                dominant_center_hz=max(active, key=lambda b: b['rms_dbfs'])['center_hz'] if active else None)


def loudness_profile(path, native):
    """FFmpeg EBU R128 integrated loudness and true peak; gated/short loudness is null."""
    result = subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-nostats', '-v', 'info',
                             '-i', str(path), '-map', '0:a:0', '-vn', '-sn', '-dn',
                             '-af', 'ebur128=peak=true:framelog=verbose', '-f', 'null', '-'],
                            capture_output=True, text=True, encoding='utf-8', errors='replace', check=True)
    summary = result.stderr.rsplit('Summary:', 1)[-1]
    def value(pattern):
        match = re.search(pattern, summary)
        if not match:
            raise RuntimeError('FFmpeg loudness summary unavailable')
        number = float(match.group(1))
        return number if math.isfinite(number) else None
    integrated = value(r'I:\s+(-?\d+(?:\.\d+)?|-inf) LUFS')
    peak = value(r'Peak:\s+(-?\d+(?:\.\d+)?|-inf) dBFS')
    reason = None
    if native['digitally_silent']:
        reason, peak = 'digital silence', None
    elif native['seconds'] < .4:
        reason = 'shorter than 400 ms integration block'
    elif integrated is None or integrated <= -70:
        reason = 'below or at absolute loudness gate'
    return dict(method='FFmpeg EBU R128', integrated_lufs=None if reason else integrated,
                integrated_unavailable_reason=reason, true_peak_dbtp=peak)


def detailed_profile(path, window_seconds=.25):
    path = Path(path).resolve(strict=True)
    result = profile(path)
    rate, channels = result['sample_rate'], result['channels']
    result['detail'] = dict(temporal=temporal_profile(path, channels, rate, window_seconds),
                            octave_native=octave_profile(path, channels, rate),
                            loudness=loudness_profile(path, result['native']))
    if channels != 1:
        result['detail']['octave_mono'] = octave_profile(path, channels, rate, mono=True)
    if digest(path) != result['sha256']:
        raise ValueError('Source changed during detailed profiling')
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('asset', type=Path)
    parser.add_argument('--detailed', action='store_true')
    parser.add_argument('--window-seconds', type=float, default=.25)
    args = parser.parse_args()
    result = detailed_profile(args.asset, args.window_seconds) if args.detailed else profile(args.asset)
    print(json.dumps(result, indent=2, allow_nan=False))


if __name__ == '__main__':
    main()
