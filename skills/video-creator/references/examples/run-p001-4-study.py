"""Run one explicitly authorized, bounded P001.4 local Blender diagnostic.
No dependency installation, no production ledger changes, no automatic retries.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import time

PACKAGE=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(PACKAGE/"scripts"))
from blender_layers import detect
from resource_probe import snapshot
GIB=1024**3

def sha(path):
    h=hashlib.sha256()
    with path.open("rb") as fh:
        for block in iter(lambda:fh.read(65536),b""): h.update(block)
    return h.hexdigest()

def resource(path):
    r=snapshot(path)
    mem=r["memory"]["available_bytes"]
    disk=(r["disk"] or {}).get("free_bytes")
    return r,mem,disk

def png_size(path):
    with path.open("rb") as f: h=f.read(24)
    if len(h)!=24 or h[:8]!=b"\x89PNG\r\n\x1a\n" or h[12:16]!=b"IHDR":
        raise ValueError("missing PNG header")
    return list(struct.unpack(">II",h[16:24]))

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out",required=True,help="new attempt directory outside skill package")
    p.add_argument("--pose",choices=("reading","resting"),required=True)
    p.add_argument("--finish",choices=("neutral","paper"),required=True)
    p.add_argument("--view",choices=("oblique","profile"),default="oblique")
    p.add_argument("--size",choices=("preview","full"),default="preview")
    p.add_argument("--scene-source",help="optional trusted original project-local standalone Python scene, same CLI/evidence contract")
    a=p.parse_args()
    out=Path(a.out).expanduser().resolve()
    if out==PACKAGE or PACKAGE in out.parents or out.exists():
        p.error("output must be new and outside installed package")
    original=Path(a.scene_source).expanduser().resolve() if a.scene_source else Path(__file__).with_name("p001-4-scene.py")
    if not original.is_file(): p.error("scene source missing")
    out.mkdir(parents=True,exist_ok=False)
    src=out/"source.py"; shutil.copyfile(original,src)
    w,h,samples,timeout=(540,960,16,300) if a.size=="preview" else (1080,1920,32,600)
    report={"schema":"vns.p001.4.attempt","status":"blocked","source_sha256":sha(src),
        "launcher_sha256":sha(Path(__file__).resolve()),"size":[w,h],"pose":a.pose,
        "finish":a.finish,"view":a.view,"samples":samples,"timeout_seconds":timeout,
        "minimum_free_memory_bytes":2*GIB,"minimum_free_disk_bytes":2*GIB,
        "limitations":["OS resource counters sampled at 1 second intervals; not a hard memory cap",
          "system available memory is not process peak RSS or incremental workload memory",
          "PNG header and hashes are not full visual/decoded-image inspection"]}
    t=time.monotonic()
    proc=None
    try:
        initial,mem,disk=resource(out); report["initial_resources"]=initial
        if mem is None or disk is None or min(mem,disk)<2*GIB:
            raise RuntimeError("insufficient or unknown initial resources")
        blender=detect(); report["blender"]=blender
        if blender["status"]!="available": raise RuntimeError("existing Blender unavailable; do not install")
        cmd=[blender["path"],"-b","--factory-startup","--disable-autoexec","--python-exit-code","2",
             "--threads","4","--python",str(src),"--","--out",str(out),"--pose",a.pose,
             "--finish",a.finish,"--view",a.view,"--width",str(w),"--height",str(h),
             "--samples",str(samples),"--threads","4"]
        report["command"]=cmd; report["status"]="running"
        start=time.monotonic(); min_mem=mem; min_disk=disk
        with (out/"blender.log").open("wb") as log:
            proc=subprocess.Popen(cmd,stdout=log,stderr=subprocess.STDOUT,cwd=out)
            while proc.poll() is None:
                elapsed=time.monotonic()-start
                _,mem,disk=resource(out)
                if mem is not None: min_mem=min(min_mem,mem)
                if disk is not None: min_disk=min(min_disk,disk)
                report["sampled_min_available_memory_bytes"]=min_mem
                report["sampled_min_free_disk_bytes"]=min_disk
                if elapsed>=timeout: raise TimeoutError("bounded Blender render timed out")
                if mem is None or disk is None or min(mem,disk)<2*GIB:
                    raise RuntimeError("resource reserve breached or counter unavailable")
                time.sleep(1)
        report["exit_code"]=proc.returncode
        if proc.returncode!=0: raise RuntimeError("Blender failed; inspect blender.log")
        frame=out/"frame.png"; geometry=out/"geometry.json"; blend=out/"scene.blend"
        if png_size(frame)!=[w,h]: raise ValueError("unexpected PNG dimensions")
        g=json.loads(geometry.read_text(encoding="utf-8"))
        if any(g.get(key)!=value for key,value in (("pose",a.pose),("finish",a.finish),("view",a.view),
                ("size",[w,h]),("engine","CYCLES"),("device","CPU"),("samples",samples))):
            raise ValueError("geometry metadata disagrees with requested case")
        if not blend.is_file() or blend.stat().st_size==0 or sha(src)!=report["source_sha256"]:
            raise ValueError("missing editable scene or source changed")
        report["artifacts"]={path.name:{"sha256":sha(path),"bytes":path.stat().st_size}
            for path in (src,frame,geometry,blend)}
        report["status"]="rendered-pending-visual-review"
    except BaseException as e:
        report["status"]="failed-or-blocked"
        report["error"]=f"{type(e).__name__}: {e}"
    finally:
        if proc is not None and proc.poll() is None:
            proc.kill()
            proc.wait()
        report["wall_seconds"]=round(time.monotonic()-t,3)
        (out/"attempt.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
        print(json.dumps(report,indent=2))
    return 0 if report["status"]=="rendered-pending-visual-review" else 1

if __name__=="__main__": sys.exit(main())
