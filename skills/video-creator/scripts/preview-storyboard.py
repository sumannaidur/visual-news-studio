"""Decode a hash-bound full preview into contact sheets and a UTF-8 phrase index.

Uses Python standard library and existing FFmpeg/FFprobe only. PNG pages do not
add transcript labels; any captions already baked into the video remain visible.
This is visual evidence for review, not automatic artistic approval.
"""
import argparse
import hashlib
import html
import json
import math
import subprocess
from pathlib import Path


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def windows(phrases, duration):
    if not math.isfinite(duration) or duration <= 0 or not phrases:
        raise ValueError("expected narration duration and phrases")
    rows = []

    def add(a, b, text, phrase):
        if b - a <= 1e-9:
            return
        n = math.ceil((b - a) / 4)
        if len(rows) + n > 400:
            raise ValueError("storyboard exceeds 400 windows; use a shorter production")
        for i in range(n):
            rows.append(dict(start=a+(b-a)*i/n, end=a+(b-a)*(i+1)/n,
                             phrase=phrase, text=text))

    cursor = 0.0
    for i, p in enumerate(phrases, 1):
        a, b, text = p["start"], p["end"], p["text"]
        if not all(math.isfinite(v) for v in (a, b)) or a < cursor-1e-8 or b <= a or b > duration+1e-8 or not isinstance(text, str) or not text.strip():
            raise ValueError("invalid phrase timeline")
        add(cursor, a, "", None)
        add(a, min(b, duration), text, i)
        cursor = b
    add(cursor, duration, "", None)
    return rows


def generate(video, evidence, out):
    ev = json.loads(evidence.read_text(encoding="utf-8"))
    video_hash, evidence_hash = digest(video), digest(evidence)
    if ev.get("window") is not None or ev.get("batch") is not None or ev.get("failures") != [] or ev.get("media", {}).get("sha256") != video_hash:
        raise ValueError("requires matching successful complete render evidence")
    fps, count = ev["settings"]["fps"], ev["frames"]
    if not isinstance(fps, int) or not 1 <= fps <= 60 or not isinstance(count, int) or count <= 0:
        raise ValueError("invalid render frame clock")
    stream = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=r_frame_rate,avg_frame_rate,nb_frames,start_time,duration",
        "-of", "json", str(video)], timeout=60))["streams"][0]
    from fractions import Fraction
    if (Fraction(stream["r_frame_rate"]) != fps or Fraction(stream["avg_frame_rate"]) != fps
            or int(stream["nb_frames"]) != count or abs(float(stream["start_time"])) > 1e-6
            or abs(float(stream["duration"])-count/fps) > 1/fps):
        raise ValueError("encoded stream does not match render clock")
    duration = ev["duration"]
    if abs(duration-count/fps) > 1/fps+1e-6:
        raise ValueError("narration and encoded duration mismatch")
    rows = windows(ev["phrases"], duration)
    for row in rows:
        a, b = row["start"], row["end"]
        requested = [a+(b-a)*u for u in (.05, .5, .95)]
        indices = [max(0, min(count-1, math.floor(t*fps))) for t in requested]
        row["samples"] = [dict(requestedSeconds=t, frame=i, frameSeconds=i/fps)
                          for t, i in zip(requested, indices)]
        row["distinctFrames"] = len(set(indices))
    # An output directory is created exclusively, so no existing evidence is overwritten.
    out.mkdir(parents=True, exist_ok=False)
    def capture_rows(rows, prefix):
        if not rows:
            return []
        ids = sorted({s["frame"] for row in rows for s in row["samples"]})
        width = height = 320
        size = width * height * 3
        # The filter script avoids platform command-line length limits.
        filterfile = out / "select.filter"
        def select_expression(items):
            if len(items) == 1:
                return "eq(n\\,%d)" % items[0]
            mid = len(items)//2
            return "(" + select_expression(items[:mid]) + "+" + select_expression(items[mid:]) + ")"
        selector = select_expression(ids)
        filterfile.write_text("select="+selector+",scale=320:320:force_original_aspect_ratio=decrease,pad=320:320:(ow-iw)/2:(oh-ih)/2:color=black,format=rgb24", encoding="ascii")
        # FFmpeg 9 removed the legacy filter_script and vsync options. Modern generic
        # option-file syntax also keeps the long select expression off the command line.
        import re
        version = subprocess.check_output(["ffmpeg", "-version"], text=True, encoding="utf-8", errors="replace", timeout=60).splitlines()[0]
        major = re.search(r"ffmpeg version (?:n)?(\d+)", version)
        help_text = subprocess.run(["ffmpeg", "-hide_banner", "-h", "full"], capture_output=True, text=True, encoding="utf-8", errors="replace", check=True, timeout=60).stdout
        # The generic "-/option file" syntax exists from FFmpeg 7.0. FFmpeg 6.x only accepts the
        # legacy -filter_script, and later releases that removed the legacy option need the generic form.
        modern = bool(major and int(major.group(1)) >= 7) or "-filter_script" not in help_text
        filter_args = ["-/filter:v", str(filterfile)] if modern else ["-filter_script:v", str(filterfile)]
        sync_args = ["-fps_mode", "passthrough"] if "-fps_mode" in help_text else ["-vsync", "0"]
        command = ["ffmpeg", "-nostdin", "-v", "error", "-threads", "1", "-i", str(video), "-an",
                   "-filter_threads", "1", *filter_args, *sync_args,
                   "-pix_fmt", "rgb24", "-threads", "1", "-f", "rawvideo", "pipe:1"]
        pages = []
        with subprocess.Popen(command, stdout=subprocess.PIPE) as proc:
            try:
                last_id, last_frame, cursor = -1, None, 0
                for offset in range(0, len(rows), 3):
                    page = rows[offset:offset+3]
                    # Requests are monotonic. Retain only the most recent decoded frame.
                    tiles = []
                    for row in page:
                        for sample in row["samples"]:
                            target = sample["frame"]
                            if target != last_id:
                                if cursor >= len(ids) or ids[cursor] != target:
                                    raise RuntimeError("storyboard frame order mismatch")
                                last_frame = proc.stdout.read(size)
                                if len(last_frame) != size:
                                    raise RuntimeError("incomplete decoded storyboard frame")
                                last_id = target
                                cursor += 1
                            tiles.append(last_frame)
                    stride = width*3
                    raw = b"".join(b"".join(tiles[3*r+c][y*stride:(y+1)*stride]
                                          for c in range(3))
                                   for r in range(len(page)) for y in range(height))
                    name = prefix + "-%03d.png" % (len(pages)+1)
                    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-f", "rawvideo",
                        "-pixel_format", "rgb24", "-video_size", "%dx%d" % (width*3,height*len(page)),
                        "-i", "pipe:0", "-frames:v", "1", "-threads", "1", str(out/name)],
                        input=raw, check=True, timeout=60)
                    pages.append(dict(file=name, sha256=digest(out/name), rows=page))
                if cursor != len(ids) or proc.stdout.read(1) or proc.wait(timeout=60):
                    raise RuntimeError("unexpected decoder output")
            finally:
                if proc.poll() is None:
                    proc.kill()
                    proc.wait()
        filterfile.unlink()
        return pages
    pages = capture_rows(rows, "sheet")
    action_rows = []
    for beat in ev.get("actionBeats", []):
        a, b = beat["start"], beat["end"]
        if not isinstance(beat.get("id"), str) or not 0 <= a < b <= duration + 1e-6 or len(action_rows) >= 512:
            raise ValueError("invalid action beat for storyboard")
        # Three exact encoded frames inside the measured beat, independent of phrase windows.
        indices = [max(0, min(count-1, math.floor((a+(b-a)*u)*fps))) for u in (.05,.5,.95)]
        if len(set(indices)) != 3:
            raise ValueError("action beat too short to review at encoded frame rate: " + beat["id"])
        action_rows.append(dict(beat=beat["id"],start=a,end=b,samples=[dict(frame=i,frameSeconds=i/fps) for i in indices]))
    action_pages = capture_rows(action_rows, "action")
    if digest(video) != video_hash or digest(evidence) != evidence_hash:
        raise RuntimeError("input changed during storyboard capture")
    report = dict(schema="video-creator.preview-storyboard", version=1, status="captured-not-reviewed",
                  videoSha256=video_hash, evidenceSha256=evidence_hash, fps=fps, frames=count,
                  windows=len(rows), pages=pages, actionPages=action_pages, limitations="Frames are sampled, not playback; baked-in captions remain. Short windows may share frames.")
    parts = ['<!doctype html><meta charset="utf-8"><title>Preview storyboard</title>',
             '<style>body{font:16px system-ui;margin:24px;max-width:1000px}img{max-width:100%;height:auto}li{margin:.8em 0}section{margin-bottom:32px}</style>',
             '<h1>Preview storyboard — captured, not reviewed</h1><p>Each row: early, middle, late. Times are encoded frame times; short windows can share a frame.</p>']
    for page in pages:
        parts.append('<section><img src="'+page["file"]+'" alt="Sampled preview frames"><ol>')
        for row in page["rows"]:
            label = "Pause" if row["phrase"] is None else "Phrase %d" % row["phrase"]
            times = ", ".join("%.3fs" % s["frameSeconds"] for s in row["samples"])
            parts.append("<li>"+label+" ("+times+"): "+html.escape(row["text"])+"</li>")
        parts.append("</ol></section>")
    for page in action_pages:
        parts.append('<section><h2>Measured action states</h2><img src="'+page["file"]+'" alt="Before, during, after"><ol>')
        for row in page["rows"]:
            parts.append("<li>"+html.escape(row["beat"])+": "+", ".join("%.3fs" % s["frameSeconds"] for s in row["samples"])+"</li>")
        parts.append("</ol></section>")
    (out/"index.html").write_text("\n".join(parts), encoding="utf-8")
    (out/"storyboard.json").write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    report = generate(args.video, args.evidence, args.out)
    print("Captured %d review windows across %d pages; not artistically reviewed." % (report["windows"], len(report["pages"])))
