"""Synthetic FFmpeg regression for actual decoded storyboard frames."""
import importlib.util
import json
import subprocess
import tempfile
from pathlib import Path

source = Path(__file__).resolve().parents[1] / 'preview-storyboard.py'
spec = importlib.util.spec_from_file_location('preview_storyboard', source)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


def rejects(fn, message):
    try:
        fn()
    except (ValueError, FileExistsError) as e:
        assert message in str(e), str(e)
    else:
        raise AssertionError('expected rejection: '+message)


with tempfile.TemporaryDirectory() as directory:
    root = Path(directory)
    video, evidence, out = root/'test.mp4', root/'evidence.json', root/'storyboard'
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-f', 'lavfi', '-i',
                    'testsrc2=size=160x90:rate=30:duration=12', '-an', '-c:v', 'libx264',
                    '-threads', '1', '-pix_fmt', 'yuv420p', str(video)], check=True, timeout=60)
    # More than 150 selected frames: regress the long-expression parser failure.
    phrases = [dict(start=i/5, end=(i+1)/5, text='ಪರೀಕ್ಷೆ <&>') for i in range(60)]
    ev = dict(duration=12, frames=360, settings=dict(fps=30), phrases=phrases,
              failures=[], actionBeats=[dict(id='fixture-action',start=.5,end=1.5)], media=dict(sha256=m.digest(video)))
    evidence.write_text(json.dumps(ev), encoding='utf-8')
    report = m.generate(video, evidence, out)
    assert report['status'] == 'captured-not-reviewed'
    assert report['windows'] == 60 and len(report['pages']) == 20
    assert len(report['actionPages']) == 1
    assert report['actionPages'][0]['rows'][0]['beat'] == 'fixture-action'
    assert m.digest(out/report['actionPages'][0]['file']) == report['actionPages'][0]['sha256']
    assert len({s['frame'] for p in report['pages'] for r in p['rows'] for s in r['samples']}) > 150
    assert all(m.digest(out/p['file']) == p['sha256'] for p in report['pages'])
    assert 'ಪರೀಕ್ಷೆ &lt;&amp;&gt;' in (out/'index.html').read_text(encoding='utf-8')
    assert report['videoSha256'] == m.digest(video)
    assert report['evidenceSha256'] == m.digest(evidence)
    rejects(lambda: m.generate(video,evidence,out), 'exists')
    ev['media']['sha256'] = '0'*64
    evidence.write_text(json.dumps(ev), encoding='utf-8')
    rejects(lambda: m.generate(video,evidence,root/'bad'), 'matching')
    assert not (root/'bad').exists()
    rows = m.windows([dict(start=.01,end=.02,text='short'),dict(start=.2,end=9,text='long')],10)
    assert rows[0]['phrase'] is None and rows[-1]['phrase'] is None
    assert all(r['end']-r['start'] <= 4+1e-8 for r in rows)
    rejects(lambda: m.windows([dict(start=1,end=2,text='a'),dict(start=1.5,end=3,text='b')],3), 'invalid phrase')
print('Storyboard: decoded 180 samples; 20 pages, hash validation, UTF-8, timing and stale-output rejection passed')
