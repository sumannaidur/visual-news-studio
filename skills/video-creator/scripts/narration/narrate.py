"""Provider-independent narration and timing front end (system Python, standard library only).

  python narrate.py providers
  python narrate.py synth --project <dir> --provider kokoro-onnx --locale hi-IN --voice hf_alpha \
      --runtime <runtime.json> --text-file <utf8.txt> --id <segment-id> --out-dir narration/segments
  python narrate.py combine --project <dir> ...        (same arguments as combine_segments.py)
  python narrate.py validate --project <dir> <timeline.json> [...]

The runtime JSON lives outside the Skill package: {"python": <provider environment interpreter>, "model": <path>, "voices": <path>}.
Unsupported provider, locale or voice combinations fail with an explicit code; nothing falls back silently.
"""
import json
from pathlib import Path
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent
PACKAGE = HERE.parents[1]
sys.dont_write_bytecode = True  # never write caches into the (immutable) Skill package
sys.path.insert(0, str(HERE))
from timeline import validate  # noqa: E402
import runtimes  # noqa: E402


class NarrationError(Exception):
    def __init__(self, code, message):
        super().__init__(f"[{code}] {message}")
        self.code = code


def registry():
    data = json.loads((HERE / "providers" / "registry.json").read_text(encoding="utf-8"))
    return {k: v for k, v in data.items() if not k.startswith("_")}


def route(provider, locale, voice):
    providers = registry()
    entry = providers.get(provider) or _fail("unsupported-provider", f"Unknown narration provider {provider!r}; known: {', '.join(providers)}")
    if not entry.get("implementation"):
        _fail("provider-not-packaged", f"{provider} is {entry['status']}: {entry.get('note', 'no packaged implementation')}")
    loc = entry["locales"].get(locale) or _fail("unsupported-locale",
        f"{provider} has no route for {locale}; supported: {', '.join(entry['locales']) or 'none'}. No other provider or language is substituted.")
    if voice not in loc["voices"]:
        _fail("unsupported-voice", f"{provider}/{locale} supports voices {loc['voices']}, not {voice!r}")
    return entry, loc


def _fail(code, message):
    raise NarrationError(code, message)


def read_text(path, loc):
    """Same normalization as the tested Kokoro text-file input: UTF-8 (BOM allowed), whitespace collapsed, no other changes."""
    try:
        text = " ".join(Path(path).read_bytes().decode("utf-8-sig").split())
    except UnicodeDecodeError:
        _fail("invalid-text", "Text file is not valid UTF-8")
    if not text or len(text) > 2000:
        _fail("invalid-text", "Text must be 1–2000 characters")
    ranges = [(int(a, 16), int(b, 16)) for a, b in loc.get("script_ranges", [])]
    if ranges and not any(lo <= ord(ch) <= hi for ch in text for lo, hi in ranges):
        _fail("script-mismatch", "Text contains no characters of the locale's script")
    return text


def synth(argv, batch=False):
    import argparse
    p = argparse.ArgumentParser(prog="narrate.py synth")
    for name in ("project", "provider", "locale", "voice", "runtime", "out-dir"):
        p.add_argument("--" + name, required=True)
    if batch:
        p.add_argument("--batch-file", required=True)
    else:
        p.add_argument("--text-file", required=True)
        p.add_argument("--id", required=True)
    a = p.parse_args(argv)
    entry, loc = route(a.provider, a.locale, a.voice)
    project = Path(a.project).resolve()
    if batch and a.provider != "mithi":
        _fail("unsupported-batch", "Only Mithi supports the shared model batch interface")
    rows = json.loads(Path(a.batch_file).read_text(encoding="utf-8")) if batch else [{"id":a.id,"text_file":a.text_file}]
    if not isinstance(rows,list) or not 1<=len(rows)<=8:
        _fail("invalid-batch","Expected 1–8 segments")
    texts=[]
    for row in rows:
        if not isinstance(row,dict) or not isinstance(row.get("id"),str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}",row["id"]) or not isinstance(row.get("text_file"),str):
            _fail("invalid-id","Invalid segment id or text file")
        path=Path(row["text_file"])
        texts.append((row["id"],read_text(path if path.is_absolute() else project/path,loc)))
    if len({x[0] for x in texts})!=len(texts):
        _fail("invalid-batch","Duplicate segment ids")
    runtime = json.loads(Path(a.runtime).read_text(encoding="utf-8"))
    try:
        argv, host = runtimes.command(entry, runtime, HERE / "providers" / entry["implementation"])
    except runtimes.RuntimeError_ as error:
        _fail(error.code, str(error).split("] ", 1)[1])
    paths = entry.get("runtime_paths", {"python": "file", "model": "file", "voices": "file"})
    for key, kind in paths.items():
        path = Path(runtime.get(key, "")).resolve()
        if not runtime.get(key) or not (path.is_dir() if kind == "dir" else path.is_file()):
            _fail("missing-runtime", f"Runtime {key} not found: {runtime.get(key)}")
    for key in ("python", "model", "voices"):
        if runtime.get(key) and Path(runtime[key]).resolve().is_relative_to(PACKAGE):
            _fail("invalid-runtime", "Models and environments must live outside the Skill package")
    common = dict(project=host(project), out_dir=a.out_dir, locale=a.locale, voice=a.voice,
                   model=host(runtime["model"]), voices=runtime.get("voices"), lang=loc.get("lang"),
                   kokoro_lang=loc.get("kokoro_lang"), espeak_lang=loc.get("espeak_lang"))
    requests = [dict(common,id=name,text=text) for name,text in texts]
    request = {"batch":requests} if batch else requests[0]
    env = {"ONNX_PROVIDER": "CPUExecutionProvider", "OMP_NUM_THREADS": "4", "HF_HUB_OFFLINE": "1", "PYTHONIOENCODING": "utf-8"}
    import os
    try:
        done = subprocess.run(argv, input=json.dumps(request), capture_output=True, text=True, encoding="utf-8",
                              env={**os.environ, **env}, timeout=900*len(requests))
    except (OSError, subprocess.TimeoutExpired) as error:
        _fail("provider-failed", f"{type(error).__name__}: {error}")
    if done.returncode:
        _fail("provider-failed", done.stderr.strip().splitlines()[-1] if done.stderr.strip() else f"exit {done.returncode}")
    result = json.loads(done.stdout.strip().splitlines()[-1])
    results=result["results"] if batch else [result]
    if not isinstance(results,list) or not results or len(results)>len(requests):
        _fail("provider-contract","Invalid result count")
    for row,expected in zip(results,requests):
        wanted=(Path(a.out_dir)/(expected["id"]+".timeline.json")).as_posix()
        if row["id"]!=expected["id"] or row["timeline"]!=wanted:
            _fail("provider-contract","Unexpected segment identity")
        timeline=json.loads((project/row["timeline"]).read_text(encoding="utf-8"))
        validate(timeline,project)
        if timeline["validation"]!="unreviewed" or timeline["audio"]["sha256"]!=row["sha256"] or timeline["run_id"]!=row["run_id"] or timeline["text"]["speech"]!=expected["text"]:
            _fail("provider-contract","Timeline differs from provider result")
    if batch and (len(results)!=len(requests) or not result.get("complete")):
        _fail("provider-contract","Incomplete batch; retained segment files are available for diagnosis")
    print(json.dumps(result, ensure_ascii=False))


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in {"providers", "synth", "batch", "combine", "validate"}:
        print(__doc__); sys.exit(2)
    command, rest = sys.argv[1], sys.argv[2:]
    try:
        if command == "providers":
            for name, entry in registry().items():
                print(json.dumps({"provider": name, "status": entry["status"], "timing": entry["timing_method"],
                                  "word_timing": entry.get("word_timing", True), "locales": list(entry["locales"])}))
        elif command in ("synth","batch"):
            synth(rest,batch=command=="batch")
        else:
            script = "combine_segments.py" if command == "combine" else "timeline.py"
            sys.exit(subprocess.run([sys.executable, "-I", str(HERE / script), *rest]).returncode)
    except NarrationError as error:
        print(error, file=sys.stderr); sys.exit(1)


if __name__ == "__main__":
    main()
