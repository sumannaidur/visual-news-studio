"""Prepare only explicitly authored audio needs; keep immutable project-local generated recipes.

No scene inference, downloading, deletion, or new acceptance gate. Outputs use
the existing mixer asset manifest and never copy existing recordings/scores.
"""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import wave

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE))
import artifact_inventory as inv
import make_procedural_assets as proc
import compose_music as score
from mix_audio import asset_provenance


def canonical(value):
    return (json.dumps(value, sort_keys=True, ensure_ascii=True, allow_nan=False,
                       separators=(",", ":")) + "\n").encode("utf-8")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def directory(path, create=False):
    if create and not path.exists():
        path.mkdir()
    s = path.lstat()
    if inv.linked(s) or not stat.S_ISDIR(s.st_mode) or path.resolve() != path:
        raise ValueError("unsafe directory: " + str(path))
    return path


def local(root, name, *, audio=False, create_parents=False):
    parts = inv.portable(name).split("/")
    if audio and (len(parts) < 2 or parts[0] != "audio"):
        raise ValueError("output must be inside project audio/")
    for part in parts[:-1]:
        root = directory(root / part, create_parents)
    return root / parts[-1]


def root_for(project):
    root = Path(os.path.abspath(project))
    for p in (root, *root.parents):
        directory(p)
    if root.is_relative_to(inv.PACKAGE) or inv.PACKAGE.is_relative_to(root) or (root / ".git").exists():
        raise ValueError("project must be outside the Skill and repository root")
    doc, _ = inv.document(root / "project.json")
    if doc.get("schema") != "video-creator.project" or doc.get("version") != 1 or not doc.get("id"):
        raise ValueError("expected video-creator project ledger")
    return root


def seconds(value):
    if type(value) not in (int, float) or not math.isfinite(value) or not .1 <= value <= 600:
        raise ValueError("asset duration must be 0.1..600 seconds")
    return float(value)


def procedural_recipe(row, runtime):
    name = row["procedural"]
    # Build recipe descriptions only. Nothing is synthesized by this lookup.
    duration = seconds(row["seconds"]) if "seconds" in row else None
    table = proc.assets(duration or 1.0, duration or 1.0, True)
    for env in proc.ENVIRONMENTS:
        for key, value in proc.assets(duration or 1.0, duration or 1.0, False, env).items():
            if value.get("environment") == env:
                table[key] = value
    if name not in table:
        raise ValueError("unknown procedural asset: " + str(name))
    spec = table[name]
    variable = name == "music-pad" or spec["kind"] == "ambience" or (
        spec.get("environment") == "space" and spec["kind"] == "music")
    if variable != (duration is not None):
        raise ValueError("explicit seconds required for sustained assets only: " + name)
    command = ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
               *spec["args"], "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", "<file>"]
    metadata = dict(kind=spec["kind"], seconds=spec["seconds"], license=proc.LICENSE,
                    command=command, **{k: spec[k] for k in ("environment", "diegetic", "note") if k in spec})
    return dict(type="procedural", source=name, runtime=runtime, metadata=metadata)


def score_recipe(root, row):
    path = local(root, row["score"])
    plan, digest = inv.document(path)
    count, _ = score.validate(plan)
    recipe = dict(type="score", score_sha256=digest,
                  generator_sha256=inv.digest(HERE / "compose_music.py")[0],
                  runtime=[sys.version, sys.platform, sys.byteorder],
                  metadata=dict(kind="music", seconds=count/score.RATE, license=score.LICENSE,
                                score_sha256=digest, generator="compose_music.py v1"))
    return recipe, plan, path


def existing(root, row):
    path = local(root, row["manifest"])
    doc, manifest_pin = inv.document(path)
    entry = doc["assets"][row["asset"]]
    if not isinstance(entry, dict) or entry.get("kind") not in ("music", "ambience", "sfx", "foley"):
        raise ValueError("invalid existing sound asset")
    if not isinstance(entry.get("license"), str) or not entry["license"].strip():
        raise ValueError("existing sound asset requires license")
    length = entry["seconds"]
    if type(length) not in (int, float) or not math.isfinite(length) or length <= 0:
        raise ValueError("existing audio requires positive finite duration")
    asset_provenance(entry)
    rel = inv.spec_relative(root, PurePosixPath(path.parent.relative_to(root).as_posix()), entry["file"])
    audio = local(root, rel)
    if inv.digest(audio)[0] != entry["sha256"]:
        raise ValueError("existing audio hash mismatch")
    return dict(entry), audio, dict(manifest=row["manifest"], manifest_sha256=manifest_pin, asset=row["asset"])


def validate_wave(path, metadata):
    with wave.open(str(path), "rb") as w:
        if (w.getnchannels(), w.getsampwidth(), w.getframerate()) != (2, 2, 48000):
            raise ValueError("generated audio format mismatch")
        if w.getnframes() + 1 < math.ceil(metadata["seconds"] * 48000):
            raise ValueError("generated audio shorter than request")


def materialize(cache, recipe, plan=None):
    key = sha(canonical(recipe))
    folder = cache / key
    def checked():
        directory(folder)
        stored, _ = inv.document(folder / "recipe.json")
        if stored.get("recipe") != recipe:
            raise ValueError("cached recipe changed: " + key)
        entry = stored["entry"]
        audio = folder / "asset.wav"
        if entry.get("file") != "asset.wav" or any(entry.get(k) != v for k, v in recipe["metadata"].items()):
            raise ValueError("cached provenance changed")
        if inv.digest(audio)[0] != entry["sha256"]:
            raise ValueError("cached audio changed: " + key)
        validate_wave(audio, entry)
        return entry, audio
    if folder.exists() or folder.is_symlink():
        entry, audio = checked()
        return entry, audio, key, False
    stage = Path(tempfile.mkdtemp(prefix=".pending-", dir=cache))
    try:
        audio = stage / "asset.wav"
        entry = dict(recipe["metadata"], file="asset.wav")
        if recipe["type"] == "procedural":
            subprocess.run(entry["command"][:-1] + [str(audio)], check=True)
        else:
            metrics = score.synthesize(plan, audio)
            if metrics["clipped_samples"] or not metrics["peak"]:
                raise ValueError("score is clipped or silent; revise note layers")
            entry.update(metrics)
        validate_wave(audio, entry)
        entry["sha256"] = inv.digest(audio)[0]
        (stage / "recipe.json").write_bytes(canonical(dict(recipe=recipe, entry=entry)))
        # No overwrites of completed nonempty directories. A competing writer
        # must publish the same recipe and pass the exact checks before reuse.
        try:
            if folder.exists() or folder.is_symlink():
                raise FileExistsError(str(folder))
            stage.rename(folder)
            generated = True
        except OSError:
            if not folder.is_dir():
                raise
            generated = False
        result, audio = checked()
        return result, audio, key, generated
    finally:
        if stage.exists():
            shutil.rmtree(stage)


def prepare(project, request, output):
    root = root_for(project)
    request_path = local(root, request)
    doc, request_pin = inv.document(request_path)
    if doc.get("schema") != "video-creator.audio-demand" or doc.get("version") != 1:
        raise ValueError("expected audio-demand v1")
    rows = doc.get("assets")
    if not isinstance(rows, list) or not 0 <= len(rows) <= 128:
        raise ValueError("audio demand requires 0..128 explicit assets")
    if not output.startswith("audio/") or output.startswith("audio/generated/") or not output.endswith(".json"):
        raise ValueError("output must be an audio/ manifest outside generated cache")
    inv.portable(output)
    names, work, runtime = set(), [], None
    # Validate the complete request and all referenced bytes before synthesis.
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get("name"), str) or not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}", row["name"]):
            raise ValueError("invalid audio asset name")
        name = row["name"]
        if name in names:
            raise ValueError("duplicate audio asset name")
        names.add(name)
        keys = set(row)
        if keys in ({"name", "procedural"}, {"name", "procedural", "seconds"}):
            if not isinstance(row["procedural"], str):
                raise ValueError("invalid procedural name")
            if runtime is None:
                run = subprocess.run(["ffmpeg", "-version"], capture_output=True, text=True, check=True, timeout=20)
                runtime = dict(ffmpeg=run.stdout, generator_sha256=inv.digest(HERE / "make_procedural_assets.py")[0])
            work.append((row, procedural_recipe(row, runtime), None, None))
        elif keys == {"name", "score"}:
            recipe, plan, path = score_recipe(root, row)
            work.append((row, recipe, plan, path))
        elif keys == {"name", "manifest", "asset"}:
            work.append((row, None, existing(root, row), None))
        else:
            raise ValueError("choose exactly one procedural, score or existing manifest route")
    target = local(root, output, audio=True, create_parents=True)
    if os.name == "nt" and max(len(str(target)),len(str(root/"audio/generated"/("a"*64)/"recipe.json"))) > 240:
        raise ValueError("audio path exceeds portable Windows budget; use a shorter project root")
    if target.exists() or target.is_symlink():
        raise ValueError("manifest already exists; keep prior evidence and choose a fresh name")
    assets, sources, seen = {}, {}, {}
    generated = reused = referenced = 0
    unique = {}
    cache = None
    for row, recipe, data, path in work:
        name = row["name"]
        if recipe is None:
            entry, audio, provenance = data
            referenced += 1
        else:
            if cache is None:
                cache = directory(root / "audio" / "generated", True)
            entry, audio, key, fresh = materialize(cache, recipe, data)
            generated += int(fresh)
            reused += int(not fresh)
            recipe_file = cache / key / "recipe.json"
            provenance = dict(recipe_sha256=key, recipe=recipe_file.relative_to(root).as_posix(),
                              recipe_file_sha256=inv.digest(recipe_file)[0])
            if path is not None:
                if inv.digest(path)[0] != recipe["score_sha256"]:
                    raise ValueError("score changed during synthesis")
                provenance.update(score=path.relative_to(root).as_posix(), score_sha256=recipe["score_sha256"])
        # Keep existing entry metadata including recording rights and edits.
        entry = dict(entry, file=Path(os.path.relpath(audio, target.parent)).as_posix())
        # Mixer resolves by SHA, so conflicting licenses/kinds/recording
        # metadata for identical bytes cannot be safely represented together.
        metadata = asset_provenance(entry)
        digest = entry["sha256"]
        if digest in seen and seen[digest] != metadata:
            raise ValueError("conflicting provenance for identical audio bytes")
        seen[digest] = metadata
        assets[name], sources[name] = entry, provenance
        unique[audio] = entry["sha256"]
    for p, expected in unique.items():
        if inv.digest(p)[0] != expected:
            raise ValueError("audio changed before manifest publication")
    for p in sources.values():
        for name, digest in (("manifest", "manifest_sha256"), ("score", "score_sha256"), ("recipe", "recipe_file_sha256")):
            if name in p and inv.digest(local(root, p[name]))[0] != p[digest]:
                raise ValueError("source changed before manifest publication")
    if inv.digest(request_path)[0] != request_pin:
        raise ValueError("audio demand changed during preparation")
    manifest = dict(assets=assets, demand=dict(schema="video-creator.audio-demand", version=1,
        path=request, sha256=request_pin, sources=sources))
    with target.open("xb") as f:
        f.write(canonical(manifest))
    return dict(manifest=output, manifest_sha256=inv.digest(target)[0], assets=len(assets),
                generated=generated, reused=reused, referenced=referenced, unique_files=len(unique),
                unique_asset_bytes=sum(inv.digest(p)[1] for p in unique),
                limitation="Selected assets only; no listening, rights verification, mix acceptance or cleanup authorization.")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("project")
    p.add_argument("--request", required=True)
    p.add_argument("--out", required=True)
    a = p.parse_args()
    try:
        print(json.dumps(prepare(a.project, a.request, a.out)))
        return 0
    except (OSError, ValueError, KeyError, TypeError, AttributeError, subprocess.SubprocessError, wave.Error) as exc:
        print("audio preparation refused: " + str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
