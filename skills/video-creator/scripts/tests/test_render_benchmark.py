"""Small actual FFmpeg fixture for decoded parity and metadata distinction."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from render_benchmark import media,compare,render_metrics,LedgerError


def ff(*args):
    subprocess.run(["ffmpeg","-hide_banner","-v","error","-y",*map(str,args)],check=True)


with tempfile.TemporaryDirectory(prefix="vc-benchmark-") as temp:
    root=Path(temp)
    a,b,c=root/"a.mp4",root/"b.mp4",root/"c.mp4"
    def create(path,color):
        ff("-f","lavfi","-i",f"color={color}:s=64x64:r=5:d=1",
           "-f","lavfi","-i","sine=frequency=440:sample_rate=24000:duration=1",
           "-c:v","libx264","-threads","1","-pix_fmt","yuv420p","-c:a","aac","-shortest",path)
    create(a,"red")
    ff("-i",a,"-map","0","-c","copy","-metadata","title=metadata-only change",b)
    create(c,"blue")
    x,y,z=map(media,(a,b,c))
    equal=compare(x,y)
    assert not equal["same_container"] and equal["same_decoded_av"],equal
    different=compare(x,z)
    assert not different["same_decoded_video"] and different["first_different_frame"]==0,different
    assert different["same_decoded_pcm"],different
    evidence=root/"render-evidence.json"
    evidence.write_text(json.dumps(dict(failures=[],frames=5,media={"sha256":x["container_sha256"]},
       renderWallSeconds=2,checkpoint={"rendered":3,"reused":2},browser="fixture",settings={"fps":5})),encoding="utf-8")
    metrics=render_metrics(evidence,x)
    assert metrics["output_frames_per_wall_second"]==2.5 and metrics["host_tokens"] is None
    try:
        render_metrics(evidence,z)
    except LedgerError:
        pass
    else:
        raise AssertionError("wrong media admitted")
    print("PASS decoded video and PCM parity, metadata distinction, changed pixels and bound render metrics")
