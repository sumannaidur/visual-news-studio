"""RC.21 environment sound sets (FFmpeg lavfi, procedural approximations, provenance recorded).

Checks generation, manifest fields, audible levels and the space rule (non-diegetic only). It cannot judge realism;
listening remains a human step.
"""
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

S = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(S / "audio"))
from make_procedural_assets import ENVIRONMENTS  # noqa: E402

if not shutil.which("ffmpeg"):
    print("SKIP ffmpeg not available"); sys.exit(0)
results = []
def check(name, ok, **extra):
    results.append(ok); print(("PASS " if ok else "FAIL ") + name, json.dumps(extra))
work = Path(tempfile.mkdtemp(prefix="vc-env-sound-"))
try:
    for env, entries in ENVIRONMENTS.items():
        out = work / env
        r = subprocess.run([sys.executable, str(S / "audio/make_procedural_assets.py"), str(out), "--music-seconds", "2", "--ambience-seconds", "3",
                            "--environment", env, "--only", *[e[0] for e in entries]], capture_output=True, text=True)
        man = json.loads((out / "assets-manifest.json").read_text()) if r.returncode == 0 else {"assets": {}}
        levels = {}
        for name in man["assets"]:
            v = subprocess.run(["ffmpeg", "-nostats", "-i", str(out / f"{name}.wav"), "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
            levels[name] = float(v.split("mean_volume: ")[1].split(" dB")[0])
        check(f"{env}: every asset generated with environment provenance", r.returncode == 0 and set(man["assets"]) == {e[0] for e in entries}
              and all(a["environment"] == env and isinstance(a["diegetic"], bool) and a["note"] for a in man["assets"].values()), err=r.stderr[-200:])
        check(f"{env}: audible but not clipping", all(-48 < v < -3 for v in levels.values()), levels=levels)
    check("space set is non-diegetic only (no sound in vacuum)", all(e[5] is False for e in ENVIRONMENTS["space"]))
    check("railway distinguishes welded rolling from jointed clacks", {"rail-roll", "rail-clack"} <= {e[0] for e in ENVIRONMENTS["railway"]})
    r = subprocess.run([sys.executable, str(S / "audio/make_procedural_assets.py"), str(work / "x"), "--environment", "kitchen"], capture_output=True, text=True)
    check("environment sets need an ambience length", r.returncode != 0 and "--ambience-seconds" in (r.stdout + r.stderr))
finally:
    shutil.rmtree(work, ignore_errors=True)
print(f"{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
