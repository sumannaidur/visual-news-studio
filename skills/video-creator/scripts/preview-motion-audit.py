"""Advisory low-change scan, not a semantic or artistic quality classifier."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path


def audit(video):
    width, height, rate = 96, 96, 5
    frame_size = width * height
    cmd = ['ffmpeg', '-nostdin', '-v', 'error', '-i', str(video), '-an',
           '-vf', 'fps=5,crop=iw:ih*0.68:0:ih*0.08,scale=96:96,format=gray',
           '-f', 'rawvideo', '-pix_fmt', 'gray', '-threads', '1', 'pipe:1']
    count = low = 0
    runs = []
    start = None
    previous = None
    with subprocess.Popen(cmd, stdout=subprocess.PIPE) as proc:
        while True:
            frame = proc.stdout.read(frame_size)
            if not frame:
                break
            if len(frame) != frame_size:
                raise RuntimeError('Incomplete decoded frame')
            if previous is not None:
                delta = [abs(a-b) for a, b in zip(frame, previous)]
                quiet = sum(delta) / frame_size < 0.5 and sum(d > 12 for d in delta) / frame_size < 0.01
                if quiet:
                    low += 1
                    if start is None:
                        start = (count-1) / rate
                elif start is not None:
                    end = (count-1) / rate
                    if end-start >= 1.5:
                        runs.append({'start': start, 'end': end})
                    start = None
            previous = frame
            count += 1
        if proc.wait():
            raise RuntimeError('FFmpeg motion scan failed')
    if count < 2:
        raise RuntimeError('Insufficient decoded frames')
    end = (count-1) / rate
    if start is not None and end-start >= 1.5:
        runs.append({'start': start, 'end': end})
    digest = hashlib.sha256()
    with video.open('rb') as source:
        for chunk in iter(lambda: source.read(1024*1024), b''):
            digest.update(chunk)
    return {'schema': 'video-creator.preview-motion-audit', 'version': 1,
            'videoSha256': digest.hexdigest(), 'sampleRate': rate,
            'region': 'central 68% of frame height, starting 8% from top',
            'comparisonCount': count-1, 'lowChangeFraction': low/(count-1),
            'reviewIntervals': runs, 'status': 'advisory-only',
            'limitations': 'Pixel differences do not establish meaningful action, factual accuracy, or artistic quality. Review intentional stills and all essential actions separately.'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('video', type=Path)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    if args.video.resolve() == args.out.resolve():
        parser.error('Output must not overwrite video')
    report = audit(args.video)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(report, indent=2))
