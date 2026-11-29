"""Advisory resource budget from a fresh snapshot and explicit workload assumptions."""
import argparse
import json
from pathlib import Path
import sys

GIB = 2**30
MIB = 2**20


def integer(value, name, minimum=0, maximum=2**63-1):
    if type(value) is not int or not minimum <= value <= maximum:
        raise ValueError(f"invalid {name}: expected integer {minimum}..{maximum}")
    return value


def budget(snapshot, width, height, frames, pending=None, frame_bytes=None,
           measured_peak=None, memory_reserve=GIB, disk_reserve=2*GIB,
           extra_disk=None):
    if not isinstance(snapshot,dict) or snapshot.get("schema")!="video-creator.resource-snapshot" or type(snapshot.get("version")) is not int or snapshot["version"]!=1:
        raise ValueError("unsupported resource snapshot")
    width=integer(width,"width",1,8192)
    height=integer(height,"height",1,8192)
    frames=integer(frames,"frames",1,10_000_000)
    pending=frames if pending is None else integer(pending,"pending frames",0,frames)
    memory_reserve=integer(memory_reserve,"memory reserve",1)
    disk_reserve=integer(disk_reserve,"disk reserve",1)
    memory=snapshot.get("memory")
    disk=snapshot.get("disk")
    if not isinstance(memory,dict) or (disk is not None and not isinstance(disk,dict)):
        raise ValueError("invalid snapshot counters")
    def available(total,free):
        if total is None and free is None:
            return None
        total=integer(total,"total bytes",1)
        return integer(free,"available bytes",0,total)
    ram=available(memory.get("total_bytes"),memory.get("available_bytes"))
    free=available(disk.get("total_bytes"),disk.get("free_bytes")) if disk is not None else None
    usable_ram=None if ram is None else max(0,ram-memory_reserve)
    usable_disk=None if free is None else max(0,free-disk_reserve)
    # Match the current renderer's heuristic, with exact integer rounding.
    # Pending frames only consume new space; encoding allowance covers the entire range.
    sample=(width*height+1)//2 if frame_bytes is None else integer(frame_bytes,"frame bytes",1)
    estimate=(pending*sample*15 + frames*sample*2 + 9)//10 + 64*MIB
    peak=None if measured_peak is None else integer(measured_peak,"measured incremental peak",1)
    extras=None if extra_disk is None else integer(extra_disk,"extra disk bytes")
    # Peak is incremental demand over the idle snapshot, not process RSS or installed memory.
    # Add 25% margin, rounded upward; no peak estimate is fabricated.
    ram_need=None if peak is None else (peak*5+3)//4
    disk_need=None if extras is None else estimate+extras
    def assess(have,need):
        if have is None:
            return "unknown"
        if have==0 or (need is not None and have<need):
            return "insufficient"
        return "unknown" if need is None else "estimated-fit"
    ram_state=assess(usable_ram,ram_need)
    disk_state=assess(usable_disk,disk_need)
    if usable_disk is not None and usable_disk<estimate:
        disk_state="insufficient"
    return dict(schema="video-creator.resource-budget",version=1,
                snapshot_captured_at=snapshot.get("captured_at"),
                environment=snapshot.get("environment"),target_disk=disk,
                workload=dict(width=width,height=height,frames=frames,pending_frames=pending),
                memory=dict(available_bytes=ram,reserve_bytes=memory_reserve,
                            budget_bytes=usable_ram,measured_incremental_peak_bytes=peak,
                            estimated_required_bytes=ram_need,status=ram_state),
                disk=dict(available_bytes=free,reserve_bytes=disk_reserve,budget_bytes=usable_disk,
                          frame_bytes=sample,frame_bytes_basis="renderer-heuristic" if frame_bytes is None else "caller-supplied",
                          renderer_estimate_bytes=estimate,extra_disk_bytes=extras,
                          estimated_required_bytes=disk_need,status=disk_state),
                status="insufficient" if "insufficient" in (ram_state,disk_state) else
                       "estimated-fit" if ram_state==disk_state=="estimated-fit" else "unknown",
                limitations=["Advisory estimates only; no workload is admitted or launched.",
                             "Reserves and 25% memory margin are initial planning policy, not validated hardware limits.",
                             "Frame storage estimate is not an upper bound; verify checkpoint counts and actual sizes.",
                             "Extra disk must cover non-render artifacts and other concurrent disk demand.",
                             "Peak must come from comparable measured incremental workload demand; no evidence is verified here.",
                             "Use a fresh snapshot from each actual execution environment; quotas and host/guest overlap are not established."])


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("snapshot",type=Path)
    for key in ("width","height","frames"):
        p.add_argument("--"+key,type=int,required=True)
    for key in ("pending","frame-bytes","measured-peak","memory-reserve","disk-reserve","extra-disk"):
        p.add_argument("--"+key,type=int)
    a=p.parse_args()
    try:
        options={k:v for k,v in vars(a).items() if k!="snapshot" and v is not None}
        with a.snapshot.open(encoding="utf-8-sig") as f:
            report=budget(json.load(f),**options)
        print(json.dumps(report,ensure_ascii=True,indent=2))
        return 0
    except (ValueError,OSError) as error:
        print(f"resource budget: {error}",file=sys.stderr)
        return 1


if __name__=="__main__":
    raise SystemExit(main())
