"""Read-only audit of the entire tracked repository; not a semantic or visual review."""
import ast
import hashlib
import json
from pathlib import Path
import re
import subprocess
from collections import defaultdict
from urllib.parse import unquote, urlsplit
import wave

root = Path(__file__).resolve().parents[2]
files = [Path(p) for p in subprocess.check_output(["git", "ls-files", "-z"], cwd=root).decode().split("\0") if p]
digests = defaultdict(list)
errors = []
counts = defaultdict(int)
links = re.compile(r'(?<!!)\[[^\]\n]+\]\(([^)\n]+)\)')
def is_sensitive_path(rel):
    """Filename-only guard; does not prove that other files contain no secrets."""
    name = rel.name.casefold()
    if name in {".env.example", ".env.sample", ".env.template"}:
        return False
    return (
        name == ".env" or name.startswith(".env.")
        or Path(name).suffix in {".pem", ".key", ".p12", ".pfx"}
        or name in {"id_rsa", "id_dsa", "id_ecdsa", "id_ed25519",
                    "credentials.json", "token.json", "oauth-token.json", "oauth_token.json"}
        or (name.endswith(".json") and name.startswith(("client_secret", "client-secret")))
    )

for rel in files:
    if is_sensitive_path(rel):
        errors.append(f"{rel}: sensitive credential filename must not be tracked")
        continue
    # Production exports, archives, logs and transient caches belong outside the tracked source.
    if rel.suffix.lower() in {".zip", ".mp4", ".mov", ".log", ".tmp", ".pyc", ".pyo"} or any(
        part in {"__pycache__", ".pytest_cache", "node_modules"} for part in rel.parts
    ) or (len(rel.parts) == 1 and re.fullmatch(r"RC.*-CHANGE-REPORT\.md", rel.name, re.IGNORECASE)):
        errors.append(f"{rel}: generated artifact must not be tracked")
    path = root / rel
    if not path.is_file() or path.is_symlink():
        errors.append(f"{rel}: expected ordinary file")
        continue
    data = path.read_bytes()
    digests[hashlib.sha256(data).hexdigest()].append(str(rel))
    ext = path.suffix.lower()
    counts[ext or "(no extension)"] += 1
    try:
        if ext == ".wav":
            with wave.open(str(path), "rb") as audio:
                assert audio.getnframes() > 0
            if "scripts/tests/fixtures/" not in rel.as_posix():
                errors.append(f"{rel}: unexpected bundled audio")
            continue
        source = data.decode("utf-8-sig")
        if ext == ".py":
            ast.parse(source, filename=str(rel))
        elif ext == ".json":
            json.loads(source)
        elif ext in (".js", ".mjs"):
            p = subprocess.run(["node", "--check", str(path)], capture_output=True, text=True)
            if p.returncode:
                errors.append(f"{rel}: {p.stderr.strip()}")
        elif ext == ".md":
            fenced = False
            for n, line in enumerate(source.splitlines(), 1):
                if re.match(r"^\s*(\x60{3,}|~{3,})", line):
                    fenced = not fenced
                    continue
                if fenced:
                    continue
                for match in links.finditer(line):
                    target = match[1].strip().split(' "')[0].strip("<>")
                    if not target or target.startswith("#"):
                        continue
                    parsed = urlsplit(target)
                    if parsed.scheme or parsed.netloc or not parsed.path:
                        continue
                    candidate = (path.parent / unquote(parsed.path)).resolve()
                    if not candidate.is_relative_to(root) or not candidate.exists():
                        errors.append(f"{rel}:{n}: missing relative link {target}")
    except (UnicodeError, ValueError, SyntaxError, OSError, AssertionError, wave.Error) as exc:
        errors.append(f"{rel}: {exc}")
# Check all active package version labels against the descriptor.
version_patterns = [
    ("skills/video-creator/SKILL.md", r"^\s+version:\s*(\S+)\s*$"),
    ("README.md", r"^\*\*Development version:\*\*\s+(\S+)\.\s"),
    ("skills/video-creator/README.md", r"^# Video Creator (\S+)\s*$"),
    ("skills/video-creator/RELEASE-NOTES.md", r"^## (\S+) —"),
]
versions = [re.search(pattern, (root / name).read_text(encoding="utf-8-sig"), re.M)
            for name, pattern in version_patterns]
if any(v is None for v in versions) or len({v.group(1) for v in versions if v}) != 1:
    errors.append("development version mismatch in descriptor, README or release notes")
license_paths = {"LICENSE", "skills/video-creator/LICENSE"}
# The root license is for repository discovery; the package copy must remain
# available in standalone installations. Only this exact pair may be identical.
if not all((root / name).is_file() for name in license_paths):
    errors.append("Root and package LICENSE files must both be present")
elif (root / "LICENSE").read_bytes() != (root / "skills/video-creator/LICENSE").read_bytes():
    errors.append("Root and package LICENSE files must be byte-identical")
for group in digests.values():
    if len(group) > 1 and set(group) != license_paths:
        errors.append(f"Identical tracked files: {', '.join(group)}")
print(json.dumps({"tracked_files":len(files),"files_read":sum(counts.values()),"by_extension":dict(counts),"errors":errors},indent=2))
raise SystemExit(bool(errors))
