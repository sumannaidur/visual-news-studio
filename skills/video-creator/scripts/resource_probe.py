"""Read-only resource snapshot for the current execution environment, not a hardware certification."""
import argparse
import ctypes
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import platform
import shutil


def memory():
    if os.name == "nt":
        class Status(ctypes.Structure):
            _fields_ = [("length", ctypes.c_ulong), ("load", ctypes.c_ulong)] + [
                (key, ctypes.c_ulonglong) for key in ("total", "available", "page_total",
                 "page_available", "virtual_total", "virtual_available", "extended")]
        status = Status()
        status.length = ctypes.sizeof(status)
        if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status)):
            raise OSError("GlobalMemoryStatusEx failed")
        return status.total, status.available, "GlobalMemoryStatusEx"
    if platform.system() == "Linux":
        return (*linux_memory(Path("/proc/meminfo").read_text()), "/proc/meminfo")
    raise OSError("memory probe unsupported on this platform")


def linux_memory(raw):
    info = {}
    for line in raw.splitlines():
        key, sep, value = line.partition(":")
        if sep and key in {"MemTotal", "MemAvailable"}:
            parts = value.split()
            if len(parts) != 2 or parts[1] != "kB":
                raise ValueError("invalid meminfo units")
            info[key] = int(parts[0]) * 1024
    return info["MemTotal"], info["MemAvailable"]


def disk_snapshot(target):
    requested = Path(target).expanduser().resolve()
    actual = requested
    while not actual.exists():
        if actual == actual.parent:
            raise OSError("no existing ancestor for target")
        actual = actual.parent
    if not actual.is_dir():
        raise OSError("disk target must be a directory")
    usage = shutil.disk_usage(actual)
    return dict(requested_path=str(requested), measured_path=str(actual),
                total_bytes=usage.total, free_bytes=usage.free)


def snapshot(project=None):
    system = platform.system()
    release = platform.release()
    wsl = system == "Linux" and ("microsoft" in release.lower() or bool(os.environ.get("WSL_DISTRO_NAME")))
    notes = ["Snapshot only; resource availability changes during production.",
             "Reported memory is OS-visible, not installed physical RAM.",
             "GPU availability, process peak memory, CPU quotas and safe workload size are not established."]
    total = available = method = None
    try:
        total, available, method = memory()
        if not (total > 0 and 0 <= available <= total):
            raise ValueError("invalid memory counters")
    except (OSError, ValueError, KeyError, AttributeError):
        total = available = method = None
        notes.append("Memory measurement unavailable.")
    # Affinity is useful on Linux, but not a CPU quota measurement.
    try:
        affinity = len(os.sched_getaffinity(0))
    except (AttributeError, OSError):
        affinity = None
    disk = None
    try:
        disk = disk_snapshot(project or Path.cwd())
    except (OSError, ValueError, RuntimeError):
        notes.append("Target disk measurement unavailable; no fallback to another volume.")
    if wsl:
        notes.append("WSL guest measurements do not establish Windows host headroom; measure both separately.")
    if system == "Linux":
        notes.append("Linux OS counters may exceed container/cgroup limits; effective limits are unverified.")
    return dict(schema="video-creator.resource-snapshot", version=1,
                captured_at=datetime.now(timezone.utc).isoformat(),
                environment=dict(os=system, release=release, architecture=platform.machine(),
                                 scope="wsl-guest" if wsl else "current-os"),
                cpu=dict(logical=os.cpu_count(), affinity_logical=affinity),
                memory=dict(total_bytes=total, available_bytes=available, method=method),
                disk=disk, limitations=notes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", help="target project directory, may not exist yet")
    args = parser.parse_args()
    report = snapshot(args.project)
    print(json.dumps(report, indent=2, ensure_ascii=True))
    return 0 if report["memory"]["available_bytes"] is not None and report["disk"] is not None else 1


if __name__ == "__main__":
    raise SystemExit(main())
