"""P026.3: runtime-file discovery (narration/runtimes.py). No narration runtime needed.

python -I scripts/tests/test_runtime_discovery.py
"""
import os
from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "narration"))
import runtimes  # noqa: E402

with tempfile.TemporaryDirectory() as d:
    os.environ["VC_RUNTIMES"] = d
    assert runtimes.runtime_dir() == Path(d)
    assert runtimes.discover(["mithi", "kokoro-onnx"], {}) == {}, "nothing configured -> nothing found"
    (Path(d) / "mithi.json").write_text("{}", encoding="utf-8")
    assert runtimes.discover(["mithi", "kokoro-onnx"], {}) == {"mithi": str(Path(d) / "mithi.json")}, "conventional file found, others absent"
    assert runtimes.discover(["mithi"], {"mithi": "explicit.json"}) == {"mithi": "explicit.json"}, "explicit --runtime wins"
    (Path(d) / "sub").mkdir(); (Path(d) / "sub" / "kokoro-onnx.json").write_text("{}", encoding="utf-8")
    assert "kokoro-onnx" not in runtimes.discover(["kokoro-onnx"], {}), "no recursive search"
    del os.environ["VC_RUNTIMES"]
    os.environ["APPDATA"] = d
    assert runtimes.runtime_dir() == Path(d) / "video-creator" / "runtimes", "APPDATA fallback"
print("Runtime discovery fixtures passed.")

# Candidate menus are verified by bundle membership, not assumed from names.
import json
sys.dont_write_bytecode = True
scripts = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(scripts))
from doctor import voice_options, compatibility
from estimate import estimate
from types import SimpleNamespace
registry = json.loads((scripts / "narration/providers/registry.json").read_text(encoding="utf-8"))
mithi = registry["mithi"]
for loc, route in mithi["locales"].items():
    assert len(route["voices"]) == 10
    options = voice_options(mithi, loc, ["anirban", "vaidehi"])
    assert sum(v["gender"] == "male" for v in options) == 5
    assert sum(v["gender"] == "female" for v in options) == 5
    assert {v["id"] for v in options if v["in_bundle"] is True} == {"anirban", "vaidehi"}
    assert all(v["in_bundle"] is None for v in voice_options(mithi, loc, None))
    assert all(v["listening_status"] == "not-qualified-by-probe" for v in options)
    assert {v["id"] for v in options if v["technical_status"] == "previously-exercised"} == set(route["validated_voices"])

args = SimpleNamespace(style=None, locale="en-IN", provider="mithi", voice="nakul")
report = dict(styles={}, locales={"en-IN": {"routes": [dict(provider="mithi", status="available",
              word_timing=True, timing="native_durations", timing_review="unreviewed",
              voices=voice_options(mithi, "en-IN", ["anirban", "vaidehi"]))]}},
              tools={}, system={"disk_free_gib": 10})
assert not compatibility(args, report)["ready"]
args.voice = "vaidehi"
assert compatibility(args, report)["ready"]
try:
    estimate([{"id": "s1", "text": "test"}], "mithi/vaidehi", locale="en-IN")
except LookupError as exc:
    assert "insufficient-data" in str(exc)
else:
    raise AssertionError("a rate measured for another locale must not be reused")
print("Voice options, installed membership and locale-specific duration fixtures passed.")
