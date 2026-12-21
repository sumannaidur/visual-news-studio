"""Build checked local platform publication deliverables from a completed project.

This never uploads, changes the canonical video, or predicts audience performance.
Uses the existing local FFmpeg/FFprobe tools and Python standard library only.
"""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from fractions import Fraction
from datetime import datetime, timezone

PLATFORMS = {"youtube", "youtube_shorts", "instagram", "facebook", "tiktok", "x", "linkedin"}
PACKAGE = Path(__file__).resolve().parents[1]
SHORT_PLATFORMS = {"youtube_shorts", "instagram", "tiktok"}
SHORT_MASTER_BYTES = 50_000_000  # Decimal MB, local delivery budget.


def check_master_size(master, platforms):
    if SHORT_PLATFORMS.intersection(platforms) and master.stat().st_size > SHORT_MASTER_BYTES:
        raise ValueError("short-form master exceeds 50 MB; adjust encoding and recheck without trimming or reducing resolution or frame rate")


# RC.20 watermark contrast protection. "auto" (default) measures the actual video under the
# mark and adds a subtle rounded backing plate for the whole video only when part of the mark
# would lose contrast (for example white lettering over pale paper, sky or white backgrounds).
# "plate" always adds it; "none" keeps the bare mark.
WATERMARK_PROTECTION = ("auto", "plate", "none")
LIGHT_LUMA, DARK_LUMA = 170, 50            # mark pixel classes (0-255 luma): near-white, near-black
LIGHT_BACKGROUND, DARK_BACKGROUND = 150, 60   # background means that hide those classes


def default_platforms(media):
    # Channel-first portrait defaults; explicit targets and enabled profiles still win.
    # These are local target choices, not current platform API eligibility.
    return sorted({"youtube_shorts", "instagram"} if media["height"] > media["width"] else PLATFORMS - SHORT_PLATFORMS)


def select_platforms(media, profile=None, requested=None):
    selected = list(requested if requested is not None else (profile["platforms"] if profile else default_platforms(media)))
    if not selected or len(selected) != len(set(selected)) or not set(selected) <= PLATFORMS:
        raise ValueError("invalid selected platforms")
    if media["height"] <= media["width"] and set(selected) & SHORT_PLATFORMS:
        raise ValueError("short-form targets require a separately authored and QA-checked portrait revision under this local delivery policy; do not crop the canonical video")
    if "youtube_shorts" in selected:
        for field in ("duration", "audio_duration"):
            if field not in media:
                continue  # orientation-only legacy target queries
            seconds = media[field]
            if isinstance(seconds, bool) or not isinstance(seconds, (int,float)) or not math.isfinite(seconds) or not 0 < seconds <= 180:
                raise ValueError("YouTube Shorts requires video and audio duration at most 180 seconds; choose compatible targets or author a separate QA-checked Short, never silently trim")
    return selected


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def document(path):
    if not path.is_file() or path.stat().st_size > 4 * 1024 * 1024:
        raise ValueError("missing or oversized JSON: " + str(path))
    result = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(result, dict):
        raise ValueError("expected JSON object")
    return result


def local(root, name):
    if not isinstance(name, str) or not name or "\\" in name or ":" in name:
        raise ValueError("project-relative portable path required")
    parts = name.split("/")
    if any(x in ("", ".", "..") for x in parts):
        raise ValueError("unsafe path")
    p = root.joinpath(*parts)
    if not p.resolve().is_relative_to(root) or p.resolve() != p:
        raise ValueError("linked or escaping path")
    return p


def text(value, limit=6000):
    return isinstance(value, str) and 0 < len(value.strip()) <= limit


def profile_path():
    base = Path(os.environ.get("APPDATA") or os.environ.get("XDG_CONFIG_HOME") or (Path.home() / ".config"))
    return base / "video-creator" / "channel" / "profile.json"


def read_profile(path):
    path = path.resolve()
    p = document(path)
    if p.get("schema") != "video-creator.channel-profile" or p.get("version") != 1 or not isinstance(p.get("enabled"), bool):
        raise ValueError("invalid channel profile")
    if not text(p.get("name"), 120) or not text(p.get("tagline"), 120):
        raise ValueError("channel name and tagline required")
    platforms = p.get("platforms")
    if not isinstance(platforms, list) or not platforms or len(platforms) != len(set(platforms)) or not set(platforms) <= PLATFORMS:
        raise ValueError("invalid channel platforms")
    assets = p.get("assets")
    if not isinstance(assets, dict) or "watermark" not in assets or set(assets) - {"watermark", "avatar", "banner"}:
        raise ValueError("watermark asset required")
    for row in assets.values():
        f = local(path.parent, row["file"])
        if f.suffix.lower() not in (".png", ".webp") or f.stat().st_size > 5 * 1024 * 1024 or digest(f) != row["sha256"]:
            raise ValueError("invalid or changed branding asset")
    w = p.get("watermark", {})
    if w.get("corner") not in ("top-left", "top-right", "bottom-left", "bottom-right"):
        raise ValueError("invalid watermark corner")
    for k, lo, hi in (("fraction", .04, .14), ("opacity", .25, 1), ("margin_fraction", .02, .15)):
        if not isinstance(w.get(k), (float, int)) or isinstance(w[k], bool) or not lo <= w[k] <= hi:
            raise ValueError("invalid watermark " + k)
    if w.get("protection", "auto") not in WATERMARK_PROTECTION:
        raise ValueError("invalid watermark protection; use " + ", ".join(WATERMARK_PROTECTION))
    return p


def upload_description(m, row, audio_credits=()):
    return "\n\n".join(x for x in [row["copy"], " ".join(row["hashtags"]),
        "Sources:\n"+"\n".join(m["sources"]) if m["sources"] else "", m["disclosures"],
        "Audio credits:\n"+"\n".join(audio_credits)+"\n" if audio_credits else ""] if x)


def posting_status(m, now=None):
    """Validate dated, platform-specific advisory slots; missing/stale advice is never a film gate.
    Evidence is author-reported, not independently verified by the publisher.
    """
    now = now or datetime.now(timezone.utc)
    plan = m.get("posting_plan")
    plan = plan if isinstance(plan, dict) else {}
    result = {}
    def slot(value):
        if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})", value):
            raise ValueError("use an absolute ISO 8601 date/time with UTC offset")
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt <= now:
            raise ValueError("posting slot has passed")
        return dt
    for platform in m.get("platforms", {}):
        row = plan.get(platform)
        if not isinstance(row, dict):
            result[platform] = {"status": "unavailable", "reason": "No structured platform-specific posting recommendation supplied."}
            continue
        status = row.get("status")
        if status == "unavailable":
            result[platform] = {"status": status, "reason": row["reason"].strip() if text(row.get("reason"), 1000) else "No usable timing evidence supplied."}
            continue
        try:
            if status not in ("channel-data", "experiment"):
                raise ValueError("status must be channel-data, experiment or unavailable")
            primary, alternative = slot(row.get("recommended_at")), slot(row.get("alternative_at"))
            if primary == alternative:
                raise ValueError("recommendation and alternative must differ")
            fields = ("timezone", "reason", "evidence", "confidence", "measure")
            if not all(text(row.get(k), 1000) for k in fields):
                raise ValueError("timezone, reason, evidence, confidence and measurement plan required")
            result[platform] = {k: row[k].strip() for k in ("status", "recommended_at", "alternative_at", *fields)}
        except (ValueError, TypeError, OverflowError) as exc:
            result[platform] = {"status": "unavailable", "reason": str(exc)}
    return result


def posting_advice(m, statuses=None):
    statuses = posting_status(m) if statuses is None else statuses
    lines = ["POSTING RECOMMENDATION — advisory only, no schedule or upload",
             "Timing evidence is author-reported; no guaranteed reach or proven optimum.", ""]
    for platform, row in statuses.items():
        lines.append(platform + ": " + row["status"])
        for key, value in row.items():
            if key != "status":
                lines.append(key.replace("_", " ").capitalize() + ": " + value)
        lines.append("")
    if not statuses:
        lines.append("No channel-specific posting recommendation supplied.")
    return "\n".join(lines) + "\n"


def youtube_upload_details(m, row, platform, video, cover, thumbnail, subtitles, audio_credits=()):
    """Studio-ready text; never decide legal/audience or publication flags for the owner."""
    return "\n".join([
        "YOUTUBE STUDIO UPLOAD DETAILS — "+platform,
        "Upload video: "+video, "Thumbnail: "+(thumbnail or "not made; inspect/select a frame in Studio"),
        "Cover reference: "+cover, "Subtitles: "+(", ".join(subtitles) or "none delivered"),
        "", "TITLE (copy this line)", row["title"],
        "", "DESCRIPTION (copy this section)", upload_description(m,row,audio_credits),
        "", "TAGS (comma-separated)", ", ".join(row["keywords"]),
        "", "VIDEO LANGUAGE", m["locale"],
        "", "CATEGORY (suggestion; confirm)", row.get("category") or "Select appropriate category in Studio",
        "", "SUGGESTED PINNED COMMENT", row["pinned_comment"],
        "", "OWNER CONFIRMATION — DO NOT COPY THESE INTO DESCRIPTION",
        "Audience / made for kids: determine from actual content and intended audience.",
        "Altered/synthetic content: review actual realistic synthetic or reconstructed material and disclose as required.",
        "Paid promotion: confirm actual sponsorship or paid relationship.",
        "Playlist, age restriction, license/distribution, comments/remixing, caption certification: review and choose.",
        "Recording date/location: enter only if accurate and applicable; a reconstruction is not a location recording.",
        ("Shorts video elements: select a suitable actual frame/cover in the supported YouTube interface; add a related video if eligible. Do not rely on long-form end screens." if platform == "youtube_shorts" else "Video elements: add subtitles and eligible cards/end screens if appropriate; if classified as a Short, use the applicable Shorts controls."),
        "Visibility: private suggested for review; owner chooses public/unlisted/private or schedule and time zone.",
        "Review copyright checks, actual video and rights before publishing. No upload or publication approval performed.",
        "Current Studio instructions: https://support.google.com/youtube/answer/57407",
        ""
    ])


def copy_diagnostics(m, audio_credits=()):
    """Local preflight mirrors the existing uploader contract, not live platform policy."""
    rows={}
    for platform,row in m["platforms"].items():
        description=upload_description(m,row,audio_credits)
        errors=[]
        if platform in ("youtube","youtube_shorts"):
            if len(row["title"])>100 or len(description.encode("utf-8"))>5000 or any(x in row["title"]+description for x in "<>"):
                errors.append("YouTube title/description limit or unsupported characters")
            if sum(len(x)+3 for x in row["keywords"])>500:
                errors.append("YouTube tags exceed conservative limit")
        if platform == "instagram":
            if len(description) > 2200:
                errors.append("Instagram assembled caption exceeds local 2200-character limit (including sources, disclosures and credits)")
            if len(row["hashtags"]) > 5:
                errors.append("Instagram exceeds local five-hashtag policy")
        rows[platform]={"title_chars":len(row["title"]),"description_chars":len(description),"description_utf8_bytes":len(description.encode("utf-8")),
                        "errors":errors,"scope":"local uploader copy contract" if platform in ("youtube","youtube_shorts") else "local caption limits; verify at upload" if platform=="instagram" else "local package schema only; verify at upload"}
    if {"instagram", "youtube_shorts"} <= rows.keys():
        def normalized(value):
            return " ".join(value.casefold().split())
        if normalized(m["platforms"]["instagram"]["copy"]) == normalized(m["platforms"]["youtube_shorts"]["copy"]):
            for platform in ("instagram", "youtube_shorts"):
                rows[platform]["errors"].append("Shorts and Reels viewer-facing copy must be separately authored, not identical")
    return rows


def cover_side(cover):
    side=cover.get("headline_side","auto")
    if side not in ("auto","left","right","top","bottom","overlay"):
        raise ValueError("invalid cover headline side")
    return side


def validate_cover(c, duration):
    if not isinstance(c, dict):
        raise ValueError("cover must be an object")
    when = c.get("time_seconds")
    if not isinstance(when, (int, float)) or isinstance(when, bool) or not math.isfinite(when) or not 0 <= when < duration or not text(c.get("headline"), 100) or not text(c.get("reason"), 500):
        raise ValueError("cover needs an actual video timestamp, headline and reason")
    cover_side(c)


def validate_metadata(m, p, source_urls, duration):
    if m.get("schema") != "video-creator.publication-copy" or m.get("version") != 1 or not text(m.get("locale"), 24):
        raise ValueError("invalid publication metadata")
    platforms = m.get("platforms")
    if not isinstance(platforms, dict) or set(platforms) != set(p["platforms"]):
        raise ValueError("metadata must cover each selected platform")
    for platform, row in platforms.items():
        if not isinstance(row, dict) or not all(text(row.get(k), limit) for k, limit in (("title", 150), ("copy", 6000), ("pinned_comment", 1000))):
            raise ValueError("missing platform-specific title/copy/comment: " + platform)
        if "category" in row and not text(row["category"], 80):
            raise ValueError("invalid suggested category: "+platform)
        if "cover" in row:
            validate_cover(row["cover"], duration)
        for k, maximum in (("hashtags", 12), ("keywords", 20)):
            a = row.get(k)
            if not isinstance(a, list) or not 1 <= len(a) <= maximum or not all(text(x, 100) for x in a) or len(set(a)) != len(a):
                raise ValueError("invalid " + k + ": " + platform)
        if any(not re.fullmatch(r"#[^\s#]+", x) for x in row["hashtags"]):
            raise ValueError("hashtags must be individual #tokens")
    urls = m.get("sources")
    if not isinstance(urls, list) or len(urls) > 64 or not all(isinstance(x, str) and x in source_urls for x in urls) or len(set(urls)) != len(urls):
        raise ValueError("source links must come from the retained claim ledger")
    if source_urls and not urls:
        raise ValueError("include actual verified sources")
    if not text(m.get("disclosures"), 1500):
        raise ValueError("record relevant reconstruction, synthetic media and uncertainty disclosures, or explain none")
    validate_cover(m.get("cover", {}), duration)
    return m


def run(args, timeout=1800):
    done = subprocess.run([str(a) for a in args], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
    if done.returncode:
        raise ValueError("media command failed: " + done.stderr[-600:])
    return done.stdout


def probe(path):
    d = json.loads(run(["ffprobe", "-v", "error", "-count_frames", "-show_streams", "-of", "json", path]))
    streams = d["streams"]
    videos = [s for s in streams if s["codec_type"] == "video"]
    audios = [s for s in streams if s["codec_type"] == "audio"]
    if len(videos) != 1 or len(audios) != 1:
        raise ValueError("expected one video and one audio stream")
    v, a = videos[0], audios[0]
    if v["codec_name"] != "h264" or a["codec_name"] != "aac" or v["pix_fmt"] != "yuv420p":
        raise ValueError("expected H.264/AAC yuv420p")
    return dict(width=v["width"], height=v["height"], fps=v["r_frame_rate"], frames=int(v["nb_read_frames"]), duration=float(v["duration"]), audio_duration=float(a["duration"]))


def audio_hash(path):
    return run(["ffmpeg", "-v", "error", "-i", path, "-map", "0:a:0", "-c", "copy", "-f", "hash", "-hash", "sha256", "-"]).strip()


def mark_tones(watermark):
    """Share of the mark's opaque pixels that are light or dark (decoded with FFmpeg)."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", str(watermark), "-frames:v", "1", "-vf", "scale=64:64:force_original_aspect_ratio=decrease,format=rgba",
                          "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1"], capture_output=True, timeout=120)
    if raw.returncode or not raw.stdout or len(raw.stdout) % 4:
        raise ValueError("watermark could not be decoded for contrast measurement")
    data, opaque, light, dark = raw.stdout, 0, 0, 0
    for i in range(0, len(data), 4):
        if data[i + 3] >= 128:
            opaque += 1
            luma = .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]
            light += luma >= LIGHT_LUMA
            dark += luma <= DARK_LUMA
    return (light / opaque, dark / opaque) if opaque else (0.0, 0.0)


def mark_box(watermark, size):
    d = json.loads(run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", watermark]))["streams"][0]
    k = min(size / d["width"], size / d["height"])
    return max(2, int(d["width"] * k) // 2 * 2), max(2, int(d["height"] * k) // 2 * 2)


def region_lumas(source, x, y, w, h):
    """Mean luma under the watermark area, sampled at 2 fps across the whole video."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", str(source), "-an", "-vf", f"fps=2,crop={w}:{h}:{x}:{y},scale=8:8,format=gray",
                          "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"], capture_output=True, timeout=1800)
    if raw.returncode or not raw.stdout:
        raise ValueError("watermark area could not be measured: " + raw.stderr.decode("utf-8", "replace")[-300:])
    return [sum(raw.stdout[i:i + 64]) / 64 for i in range(0, len(raw.stdout) - 63, 64)]


def watermark_protection(source, watermark, options, original):
    """Decide one consistent treatment for the whole video (no flicker between scenes)."""
    short = min(original["width"], original["height"])
    size = max(2, round(short * options["fraction"] / 2) * 2)
    margin = max(2, round(short * options["margin_fraction"] / 2) * 2)
    mw, mh = mark_box(watermark, size)
    pad = max(4, round(size * .14 / 2) * 2)
    pw, ph = mw + 2 * pad, mh + 2 * pad
    corner = options["corner"]
    px = margin if corner.endswith("left") else original["width"] - pw - margin
    py = margin if corner.startswith("top") else original["height"] - ph - margin
    requested = options.get("protection", "auto")
    light, dark = mark_tones(watermark)
    lumas = region_lumas(source, max(0, px), max(0, py), min(pw, original["width"]), min(ph, original["height"])) if requested != "none" else []
    hidden_light = light >= .1 and any(v >= LIGHT_BACKGROUND for v in lumas)
    hidden_dark = dark >= .1 and any(v <= DARK_BACKGROUND for v in lumas)
    if requested == "none":
        applied = "none"
    elif requested == "plate" or hidden_light or hidden_dark:
        # A light-toned or mixed mark gets a dark plate; a purely dark mark gets a light plate.
        applied = "light-plate" if hidden_dark and not hidden_light and light < .1 else "dark-plate"
    else:
        applied = "none"
    return dict(requested=requested, applied=applied, mark_light_share=round(light, 3), mark_dark_share=round(dark, 3),
                background_luma_min=round(min(lumas), 1) if lumas else None, background_luma_max=round(max(lumas), 1) if lumas else None,
                samples=len(lumas), plate=dict(x=px, y=py, width=pw, height=ph, mark_width=mw, mark_height=mh) if applied != "none" else None)


def render_brand(source, watermark, dest, options, original, protection=None, *, budget=None):
    short = min(original["width"], original["height"])
    size = max(2, round(short * options["fraction"] / 2) * 2)
    margin = max(2, round(short * options["margin_fraction"] / 2) * 2)
    corner = options["corner"]
    x = str(margin) if corner.endswith("left") else f"main_w-overlay_w-{margin}"
    y = str(margin) if corner.startswith("top") else f"main_h-overlay_h-{margin}"
    mark = f"[1:v]format=rgba,scale={size}:{size}:force_original_aspect_ratio=decrease,colorchannelmixer=aa={options['opacity']}[mark]"
    plate = (protection or {}).get("plate")
    if plate:
        pw, ph = plate["width"], plate["height"]
        r = max(2, round(min(pw, ph) * .28))
        tone, alpha = ("255", .55) if protection["applied"] == "light-plate" else ("0", .42)
        a = round(255 * alpha * options["opacity"], 2)
        shape = f"{a}*clip({r}+0.5-hypot(max(0,abs(X-W/2)-(W/2-{r})),max(0,abs(Y-H/2)-(H/2-{r}))),0,1)"
        mx = plate["x"] + (pw - plate["mark_width"]) // 2
        my = plate["y"] + (ph - plate["mark_height"]) // 2
        filt = (f"color=c=black:s={pw}x{ph}:r={original['fps']},format=rgba,geq=r='{tone}':g='{tone}':b='{tone}':a='{shape}'[plate];{mark};"
                f"[0:v][plate]overlay=x={plate['x']}:y={plate['y']}:shortest=1[base];[base][mark]overlay=x={mx}:y={my}:eof_action=repeat:repeatlast=1,format=yuv420p[v]")
    else:
        filt = f"{mark};[0:v][mark]overlay=x={x}:y={y}:eof_action=repeat:repeatlast=1,format=yuv420p[v]"
    rate = []
    if budget:
        # Keep CRF for simple passages. Reserve space for the copied AAC,
        # mux overhead and a one-second VBV buffer. Verify actual bytes below.
        ceiling = int(budget * 8 * .96 / (original["duration"] + 1)) - 256_000
        if ceiling < 1:
            raise ValueError("duration incompatible with short-form byte budget")
        rate = ["-maxrate", str(ceiling), "-bufsize", str(ceiling)]
    run(["ffmpeg", "-hide_banner", "-v", "error", "-nostdin", "-n", "-filter_complex_threads", "1", "-i", source, "-i", watermark, "-filter_complex", filt, "-map", "[v]", "-map", "0:a:0", "-c:v", "libx264", "-threads", "2", "-preset", "fast", "-crf", "18", *rate, "-c:a", "copy", "-movflags", "+faststart", dest])
    new = probe(dest)
    tolerance = float(1 / Fraction(original["fps"])) + .03
    if any(new[k] != original[k] for k in ("width", "height", "fps", "frames")) or any(abs(new[k] - original[k]) > tolerance for k in ("duration", "audio_duration")) or audio_hash(source) != audio_hash(dest):
        raise ValueError("branded derivative changes frame count, dimensions, timing or audio packets")
    run(["ffmpeg", "-v", "error", "-xerror", "-i", dest, "-f", "null", "-"])
    return new


def recorded_audio_credits(report):
    """Use declared provenance already carried by the pinned canonical QA."""
    assets=report.get("provenance",{}).get("audio_assets",{})
    if not isinstance(assets,dict):
        return []
    credits=[]
    for _,entry in sorted(assets.items()):
        if not isinstance(entry,dict) or "recording" not in entry:
            continue
        row=entry["recording"]
        keys=("title","creator","source_url","license_url","edits")
        if not isinstance(row,dict) or not all(text(row.get(k),2000) and not any(c in row[k] for c in "\r\n") for k in keys) or not text(entry.get("license"),2000):
            raise ValueError("incomplete recorded-audio credit in QA provenance")
        line=f'{row["title"]} — {row["creator"]}; {entry["license"]} ({row["license_url"]}); source: {row["source_url"]}; edits: {row["edits"]}.'
        if line not in credits:
            credits.append(line)
    return credits


def make_thumbnail(dest, m, media, *, filename="thumbnail.png", size=None, frame="cover-frame.png"):
    """RC.21: a headline thumbnail from the chosen cover frame, rendered by local Chromium (correct shaping for every
    supported locale). A missing browser or Node does not block the package; the manifest says why it was not made."""
    portrait = media["height"] > media["width"]
    w, h = size or ((1080, 1920) if portrait else (1280, 720))
    cmd = [shutil.which("node") or "node", str(Path(__file__).resolve().parent / "thumbnail.mjs"), "--frame", str(dest / frame),
           "--headline", m["cover"]["headline"], "--out", str(dest / filename), "--width", str(w), "--height", str(h), "--lang", m["locale"].split("-")[0]]
    cmd += ["--headline-side",cover_side(m["cover"])]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180)
    except (OSError, subprocess.TimeoutExpired) as e:
        (dest / filename).unlink(missing_ok=True)
        return {"status": "not-made", "reason": str(e)[:300]}
    if r.returncode not in (0, 1) or not (dest / filename).is_file():
        (dest / filename).unlink(missing_ok=True)
        return {"status": "not-made", "reason": (r.stderr or r.stdout).strip()[-300:] or "thumbnail renderer failed or produced no file"}
    try:
        info = json.loads(r.stdout.strip().splitlines()[-1])
        if not isinstance(info, dict) or r.returncode != 0 or info.get("fitted") is not True:
            raise ValueError("headline did not fit or thumbnail renderer failed")
    except (ValueError, IndexError) as e:
        (dest / filename).unlink(missing_ok=True)
        return {"status": "not-made", "reason": str(e)[:300]}
    return {"status": "made", "file": filename, "width": w, "height": h,
            "font_px": info.get("fontPx"), "headline_side":info.get("headlineSide"), "panel_overlap":info.get("panelOverlap"),
            "note": "Inspect actual subject, legibility and existing burned-in captions; layout is not artistic approval."}


def publication_targets(root, profile, requested=None):
    """Read-only local target decision, before authoring platform copy."""
    root = root.resolve()
    if root.is_relative_to(PACKAGE):
        raise ValueError("project must be outside skill")
    ledger = document(root / "project.json")
    cfg = ledger["config"]["effective"]
    # Use the same configured dimensions as the production; do not guess orientation.
    orientation = cfg.get("orientation")
    dimensions = {"vertical": (1080, 1920), "horizontal": (1920, 1080), "square": (1080, 1080)}
    if orientation not in dimensions:
        raise ValueError("resolve project orientation before selecting publication targets")
    width, height = dimensions[orientation]
    media = dict(width=width, height=height)
    if cfg.get("duration_seconds") is not None:
        media["duration"]=cfg["duration_seconds"]
    p = read_profile(profile) if profile.exists() else None
    enabled = p if p and p["enabled"] else None
    return dict(project=ledger["id"], orientation=orientation,
                platforms=select_platforms(media, enabled, requested),
                selection="explicit" if requested is not None else "owner-profile" if enabled else "orientation-default",
                eligibility="verify against actual canonical media and platform at upload",
                note="Use exactly these platform keys in publication-copy; build independently checks actual media.")


def build(root, profile, metadata, qa, out, platforms=None, unbranded=False):
    root = root.resolve()
    if root.is_relative_to(PACKAGE):
        raise ValueError("project must be outside skill")
    profile = profile.resolve()
    p = read_profile(profile) if profile.exists() else None
    branding = bool(p and p["enabled"] and not unbranded)
    ledger_path = root / "project.json"
    ledger = document(ledger_path)
    ledger_sha = digest(ledger_path)
    stages = ledger["stages"]
    if any(s["state"] != "completed" for s in stages.values()):
        raise ValueError("complete canonical QA first")
    pins = {o["path"]: o["sha256"] for s in stages.values() for o in s["outputs"]}
    qa_path = local(root, qa)
    report = document(qa_path)
    validation = stages["review-delivery"]["validation"]
    if validation.get("evidence") != qa or validation.get("evidence_sha256") != digest(qa_path) or report.get("passed") is not True or report.get("schema") != "video-creator.qa-report" or report.get("project") != ledger["id"]:
        raise ValueError("current completed canonical QA report required")
    # Verify separate validation evidence too, not only output artifacts.
    for name, stage in stages.items():
        v = stage.get("validation") or {}
        if v.get("evidence") and digest(local(root, v["evidence"])) != v.get("evidence_sha256"):
            raise ValueError("stale stage validation evidence: " + name)
    # All recorded output pins must still match. Do not relabel the derivative as canonical QA.
    for name, expected in pins.items():
        if digest(local(root, name)) != expected:
            raise ValueError("stale ledger output: " + name)
    video_rel = report["deliverables"]["video"]
    source = local(root, video_rel)
    source_sha = digest(source)
    if pins.get(video_rel) != source_sha:
        raise ValueError("canonical video not pinned")
    claims_path = root / "research" / "claims.json"
    urls = set()
    if claims_path.exists():
        if pins.get("research/claims.json") != digest(claims_path):
            raise ValueError("claim ledger is not a current output")
        for c in document(claims_path)["claims"]:
            if c.get("status") == "verified":
                urls.update(s["url"] for s in c["sources"])
    media = probe(source)
    m_path = local(root, metadata)
    selected = select_platforms(media, p if p and p["enabled"] else None, platforms)
    if not branding:
        check_master_size(source, selected)
    m = validate_metadata(document(m_path), {"platforms": selected}, urls, media["duration"])
    metadata_sha, profile_sha = digest(m_path), digest(profile) if branding else None
    audio_credits=recorded_audio_credits(report)
    diagnostics=copy_diagnostics(m,audio_credits)
    failures=[platform+": "+error for platform,row in diagnostics.items() for error in row["errors"]]
    if failures:
        raise ValueError("publication copy preflight: "+"; ".join(failures))
    locale=ledger.get("config",{}).get("effective",{}).get("locale")
    if locale and m["locale"]!=locale:
        raise ValueError("publication metadata locale differs from canonical project")
    # Validate subtitle pins before expensive encoding or creating any output.
    subtitles = []
    for i, name in enumerate(report["deliverables"].get("subtitles", [])):
        path = local(root, name)
        if path.suffix.lower() in (".srt", ".vtt"):
            if pins.get(name) != digest(path):
                raise ValueError("subtitle missing current output pin; complete canonical QA with the current captions")
            subtitles.append((path, f"subtitles-{i+1}{path.suffix.lower()}"))
    dest = local(root, out)
    if dest.exists():
        raise ValueError("fresh publication directory required")
    if not dest.is_relative_to(root / "publication"):
        raise ValueError("publication output must be under publication/")
    dest.mkdir(parents=True)
    if branding:
        watermark = local(profile.parent, p["assets"]["watermark"]["file"])
        shutil.copyfile(profile, dest / "profile.json")
        for row in p["assets"].values():
            shutil.copyfile(local(profile.parent, row["file"]), dest / row["file"])
            if digest(dest / row["file"]) != row["sha256"]:
                raise ValueError("branding changed while copying")
        if digest(dest / "profile.json") != profile_sha:
            raise ValueError("profile changed while copying")
        master = dest / "video-branded.mp4"
        protection = watermark_protection(source, dest / watermark.name, p["watermark"], media)
        new = render_brand(source, dest / watermark.name, master, p["watermark"], media, protection,
                           budget=SHORT_MASTER_BYTES if SHORT_PLATFORMS.intersection(selected) else None)
        check_master_size(master, selected)
    else:
        protection = None
        # Independent copy: never hard-link an export to canonical media.
        master = dest / "video-unbranded.mp4"
        shutil.copyfile(source, master)
        if digest(master) != source_sha:
            raise ValueError("unbranded export differs from canonical video")
        new = probe(master)
        if new != media:
            raise ValueError("unbranded export media mismatch")
        run(["ffmpeg", "-v", "error", "-xerror", "-i", master, "-f", "null", "-"])
    run(["ffmpeg", "-v", "error", "-nostdin", "-n", "-ss", str(m["cover"]["time_seconds"]), "-i", master, "-frames:v", "1", "-threads", "1", dest / "cover-frame.png"])
    if not (dest / "cover-frame.png").is_file():
        raise ValueError("cover frame not extracted")
    # Cache covers by actual frame time and design, not by platform name.
    # Retain the default cover for compatibility; explicit platform choices
    # use the same immutable master and never rerender the film.
    base_cover = m["cover"]
    portrait = media["height"] > media["width"]
    native_size = (1080, 1920) if portrait else (1280, 720)
    frames_by_time = {base_cover["time_seconds"]: "cover-frame.png"}
    designs = {}
    def design_key(c, size):
        return (c["time_seconds"], c["headline"], cover_side(c), size)
    def choose_cover(c, platform, size, filename):
        key = design_key(c, size)
        if key in designs:
            return designs[key]
        frame = frames_by_time.get(c["time_seconds"])
        if frame is None:
            frame = "cover-" + platform + "-frame.png"
            run(["ffmpeg", "-v", "error", "-nostdin", "-n", "-ss", str(c["time_seconds"]), "-i", master, "-frames:v", "1", "-threads", "1", dest / frame])
            if not (dest / frame).is_file():
                raise ValueError("platform cover frame not extracted: " + platform)
            frames_by_time[c["time_seconds"]] = frame
        chosen = make_thumbnail(dest, {**m, "cover": c}, media, filename=filename, size=size, frame=frame)
        designs[key] = (frame, chosen)
        return frame, chosen
    _, thumbnail = choose_cover(base_cover, "default", native_size, "thumbnail.png")
    youtube_thumb = choose_cover(base_cover, "youtube", (1280, 720), "thumbnail-youtube.png")[1] if portrait and "youtube" in selected else None
    (dest / "metadata.json").write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if audio_credits:
        (dest / "audio-credits.txt").write_text("\n".join(audio_credits)+"\n",encoding="utf-8")
    platform_deliverables = {}
    paste_names = {"instagram": "instagram-caption.txt", "youtube_shorts": "youtube-shorts-description.txt"}
    for platform, row in m["platforms"].items():
        # One immutable checked master for all compatible targets.
        video_name = master.name
        copy_name = platform + ".txt"
        c = row.get("cover", base_cover)
        size = (1280, 720) if platform == "youtube" else native_size
        frame, chosen = choose_cover(c, platform, size, "thumbnail-" + platform.replace("_", "-") + ".png")
        content = [row["title"], "", row["copy"], "", " ".join(row["hashtags"]), "", "Keywords: " + ", ".join(row["keywords"]), "", "Suggested comment:", row["pinned_comment"], "", "Sources:", *m["sources"], "", "Disclosures:", m["disclosures"], "", "Video file: " + video_name, "Cover: " + frame]
        if audio_credits:
            content += ["", "Audio credits (verify applicable license obligations before uploading):", *audio_credits]
        (dest / copy_name).write_text("\n".join(content) + "\n", encoding="utf-8")
        platform_deliverables[platform] = {"video": video_name, "copy": paste_names.get(platform, copy_name), "notes": copy_name, "cover": frame,
            "cover_selection": "platform-specific" if "cover" in row else "shared-default",
            "cover_status": chosen["status"], **({"thumbnail": chosen["file"]} if chosen.get("file") else {"cover_reason": chosen["reason"]}),
            "subtitles": [name for _, name in subtitles]}
        if platform in ("youtube","youtube_shorts"):
            name=platform+"-upload-details.txt"
            (dest/name).write_text(youtube_upload_details(m,row,platform,video_name,frame,
                chosen.get("file"),[n for _,n in subtitles],audio_credits),encoding="utf-8")
            platform_deliverables[platform]["upload_details"]=name
    # Copy-ready platform text, separate from internal upload notes and keyword lists.
    for platform, filename in paste_names.items():
        if platform in m["platforms"]:
            (dest / filename).write_text(upload_description(m, m["platforms"][platform], audio_credits) + "\n", encoding="utf-8")
    timing = posting_status(m)
    (dest / "posting-plan.txt").write_text(posting_advice(m, timing), encoding="utf-8")
    for path, name in subtitles:
        shutil.copyfile(path, dest / name)
        if digest(dest / name) != digest(path):
            raise ValueError("subtitle changed during copy")
    art = report.get("artistic_review") or {"status": "unverified"}
    review_note = "Artistic review — " + str(art.get("status")) + ". " + str(art.get("detail", ""))
    for issue in art.get("defects", []):
        review_note += "\n- " + str(issue.get("severity")) + " — " + str(issue.get("description"))
    (dest / "review-before-upload.md").write_text("# Publication review — pending human approval\n\n"
        + review_note + "\n\n" +
        "- [ ] Watch actual exported video with sound; check hook, progression, payoff and pronunciation.\n"
        "- [ ] Inspect watermark (if present) over the lightest and darkest scenes, caption and cover placement at phone size and in each platform's upload preview; manifest.json records the measured watermark protection.\n"
        "- [ ] Check factual claims, direct sources, rights and synthetic/reconstruction disclosures.\n"
        "- [ ] Review native-language platform copy; edit only truthfully. Verify format/platform eligibility at upload time.\n"
        "- [ ] Obtain human approval. No upload performed; no guaranteed reach or audience metrics.\n\n"
        "Compatible platform mappings share one checked immutable MP4. Verify actual format, duration, upload eligibility and overlays at upload. Different aspect ratios require separately reviewed canonical revisions.\n\n"
        "Cover frames are extracted from the actual video. See each target's cover, cover_selection and cover_status; not-made means raw cover only, not an inspected designed thumbnail. Inspect actual covers and use a fresh publication directory for metadata/cover repairs; no canonical film rerender is needed.\n"
        "Use manifest platforms.copy for Shorts/Reels paste-ready text, not platforms.notes. Posting advice is advisory; unavailable means no usable recommendation.\n", encoding="utf-8")
    if digest(source) != source_sha or digest(ledger_path) != ledger_sha or digest(m_path) != metadata_sha:
        raise ValueError("canonical source or metadata changed during export")
    files = [{"file": x.name, "bytes": x.stat().st_size, "sha256": digest(x)} for x in sorted(dest.iterdir()) if x.is_file()]
    result = dict(schema="video-creator.publication-package", version=1, thumbnail=thumbnail, youtube_thumbnail=youtube_thumb, copy_diagnostics=diagnostics, posting_plan="posting-plan.txt", posting_advice=timing, project=ledger["id"], canonical_video=video_rel, canonical_sha256=source_sha, canonical_qa_sha256=digest(qa_path), profile_sha256=profile_sha, metadata_input_sha256=metadata_sha, media=new, files=files, branding_enabled=branding, watermark_protection=protection, platforms=platform_deliverables, shared_video=master.name, platform_eligibility="verify-at-upload", derivative_checks="passed", artistic_review=art, human_review="pending", publication_ready=False, uploaded=False)
    (dest / "manifest.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    return result


def package_inventory(root, manifest, expected_manifest_sha):
    """Inspect an immutable manifest by an independently retained hash."""
    root=Path(root).resolve()
    if root.is_relative_to(PACKAGE):
        raise ValueError("project must be outside skill")
    path=local(root,manifest)
    if not path.is_relative_to(root/"publication") or not re.fullmatch(r"[a-f0-9]{64}",expected_manifest_sha or "") or digest(path)!=expected_manifest_sha:
        raise ValueError("publication manifest identity mismatch")
    m=document(path)
    if m.get("schema")!="video-creator.publication-package" or m.get("version")!=1 or m.get("derivative_checks")!="passed":
        raise ValueError("invalid publication manifest")
    ledger=document(root/"project.json")
    if m.get("project")!=ledger.get("id"):
        raise ValueError("publication project identity mismatch")
    rows=m.get("files")
    if not isinstance(rows,list) or not 1<=len(rows)<=256:
        raise ValueError("invalid publication inventory")
    inventory={}
    for row in rows:
        name=row["file"]
        if not isinstance(name,str) or Path(name).name!=name or "/" in name or "\\" in name or ":" in name or name in inventory or name=="manifest.json" or not re.fullmatch(r"[a-f0-9]{64}",row["sha256"]) or type(row["bytes"]) is not int or row["bytes"]<1:
            raise ValueError("invalid publication inventory row")
        local(path.parent,name)
        inventory[name]=row
    required={"metadata.json","cover-frame.png","review-before-upload.md",m["shared_video"]}
    if m.get("branding_enabled"): required.add("profile.json")
    if not isinstance(m.get("platforms"),dict) or not m["platforms"] or not set(m["platforms"])<=PLATFORMS:
        raise ValueError("invalid publication platform mapping")
    for item in m["platforms"].values():
        required.update([item["video"],item["copy"],item["cover"],*item["subtitles"]])
        if item.get("thumbnail"): required.add(item["thumbnail"])
        if item.get("upload_details"): required.add(item["upload_details"])
        if item.get("notes"): required.add(item["notes"])
    if m.get("posting_plan"): required.add(m["posting_plan"])
    if not required<=inventory.keys():
        raise ValueError("publication inventory incomplete")
    return path,m,inventory


def inspect_package(root,manifest,expected_manifest_sha):
    path,m,inventory=package_inventory(root,manifest,expected_manifest_sha)
    rows=[]
    for name,row in inventory.items():
        f=local(path.parent,name)
        state="missing" if not f.exists() else "verified" if f.is_file() and f.stat().st_size==row["bytes"] and digest(f)==row["sha256"] else "changed"
        rows.append(dict(file=name,state=state,sha256=row["sha256"],bytes=row["bytes"]))
    return dict(schema="video-creator.publication-inspection",version=1,project=m["project"],manifest_sha256=expected_manifest_sha,
                passed=all(r["state"]=="verified" for r in rows),files=rows,
                scope="manifest inventory integrity only; does not revalidate canonical QA or authorize publication")


def recover_package(root,manifest,expected_manifest_sha,name,source):
    path,m,inventory=package_inventory(root,manifest,expected_manifest_sha)
    if name not in inventory: raise ValueError("artifact not in original publication inventory")
    row=inventory[name];target=local(path.parent,name);source=Path(source).resolve()
    if target.exists() or target.is_symlink(): raise ValueError("recovery never overwrites an existing artifact")
    if not source.is_file() or source.stat().st_size!=row["bytes"] or digest(source)!=row["sha256"]:
        raise ValueError("backup does not match original publication pin")
    fd,tmp=tempfile.mkstemp(prefix=".publication-recover-",dir=path.parent)
    try:
        with os.fdopen(fd,"wb") as out,source.open("rb") as inp:
            shutil.copyfileobj(inp,out,1024*1024);out.flush();os.fsync(out.fileno())
        if digest(Path(tmp))!=row["sha256"] or digest(path)!=expected_manifest_sha:
            raise ValueError("backup or manifest changed during recovery")
        os.link(tmp,target)
    finally:
        Path(tmp).unlink(missing_ok=True)
    return dict(restored=True,file=name,sha256=row["sha256"],manifest_changed=False,publication_authorized=False,
                inspection=inspect_package(root,manifest,expected_manifest_sha))


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("command", choices=("profile", "targets", "build", "inspect", "recover"))
    ap.add_argument("--profile", type=Path, default=profile_path())
    ap.add_argument("--project", type=Path)
    ap.add_argument("--metadata", default="publication-input.json")
    ap.add_argument("--qa", default="qa/qa-report.json")
    ap.add_argument("--out", default="publication/first")
    ap.add_argument("--platforms", nargs="+", choices=sorted(PLATFORMS), help="explicit platform targets; otherwise enabled profile or orientation defaults")
    ap.add_argument("--unbranded", action="store_true", help="omit owner watermark even with enabled profile")
    ap.add_argument("--manifest")
    ap.add_argument("--manifest-sha256")
    ap.add_argument("--artifact")
    ap.add_argument("--source",type=Path)
    ap.add_argument("--offline",action="store_true")
    a = ap.parse_args()
    try:
        if a.command == "profile":
            if not a.profile.exists():
                print(json.dumps({"enabled": False, "reason": "no configured channel profile"}))
                return 0
            result = read_profile(a.profile)
        else:
            if a.project is None:
                raise ValueError("--project required")
            if a.command in ("inspect","recover"):
                if not a.manifest or not a.manifest_sha256: raise ValueError("original manifest path and independently retained SHA-256 required")
                if a.command=="recover":
                    if not a.offline or not a.artifact or not a.source: raise ValueError("recovery requires --offline, --artifact and --source")
                    result=recover_package(a.project,a.manifest,a.manifest_sha256,a.artifact,a.source)
                else: result=inspect_package(a.project,a.manifest,a.manifest_sha256)
            else:
                result = publication_targets(a.project, a.profile, a.platforms) if a.command == "targets" else build(a.project, a.profile, a.metadata, a.qa, a.out, a.platforms, a.unbranded)
        print(json.dumps(result, ensure_ascii=True, indent=2))
        return 0
    except (ValueError, OSError, KeyError, TypeError, AttributeError, subprocess.TimeoutExpired) as e:
        print("publication refused or incomplete; preserve any output for inspection: " + str(e), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
