"""Diagnostic RGB comparison of independently captured JPEG sequences (FFmpeg only)."""
import hashlib
import subprocess
from pathlib import Path
import json
import argparse

def measure(a,b,width,height):
    if len(a)!=len(b) or len(a)!=width*height*3:
        raise ValueError("unexpected RGB frame size")
    pixels=total=peak=0
    bounds=[width,height,-1,-1]
    for i in range(0,len(a),3):
        d=[abs(a[i+j]-b[i+j]) for j in range(3)]
        total+=sum(d);peak=max(peak,*d)
        if any(d):
            pixels+=1;x=(i//3)%width;y=(i//3)//width
            bounds=[min(bounds[0],x),min(bounds[1],y),max(bounds[2],x),max(bounds[3],y)]
    return dict(changed_pixels=pixels,changed_fraction=pixels/(width*height),
                mean_absolute_channel_error=total/len(a),max_channel_error=peak,
                bounds=bounds if pixels else None)

def decode(path,count,width,height):
    # Decode each complete sequence in one process; stream one frame at a time.
    return subprocess.Popen(["ffmpeg","-v","error","-nostdin","-threads","1",
        "-framerate","24","-start_number","0","-i",str(path/"%06d.jpg"),
        "-frames:v",str(count),"-threads","1","-f","rawvideo","-pix_fmt","rgb24","pipe:1"],
        stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)

def compare(a,b,count,width,height,boundary):
    a=Path(a);b=Path(b)
    if not 1<=count<=300 or not 0<=boundary<=count or not 1<=width<=1920 or not 1<=height<=1920:
        raise ValueError("diagnostic bounds exceeded")
    for p in (a,b):
        if any(not (p/f"{i:06d}.jpg").is_file() for i in range(count)):
            raise ValueError("missing diagnostic frame")
    processes=[]
    rows=[]
    try:
        processes.append(decode(a,count,width,height))
        processes.append(decode(b,count,width,height))
        size=width*height*3
        for i in range(count):
            x,y=[p.stdout.read(size) for p in processes]
            if len(x)!=size or len(y)!=size:raise ValueError("incomplete RGB decode")
            same=hashlib.sha256((a/f"{i:06d}.jpg").read_bytes()).digest()==hashlib.sha256((b/f"{i:06d}.jpg").read_bytes()).digest()
            if same and x==y:continue
            if x==y:
                metrics=dict(changed_pixels=0,changed_fraction=0,mean_absolute_channel_error=0,max_channel_error=0,bounds=None)
            else:metrics=measure(x,y,width,height)
            rows.append(dict(frame=i,jpeg_equal=same,**metrics))
        for p in processes:
            if p.stdout.read(1) or p.wait()!=0:raise ValueError("unexpected decode output or failure")
    finally:
        for p in processes:
            if p.poll() is None:p.kill()
            p.wait();p.stdout.close()
    def summary(lo,hi):
        r=[x for x in rows if lo<=x["frame"]<hi]
        return dict(frames=hi-lo,jpeg_different=sum(not x["jpeg_equal"] for x in r),
            rgb_different=sum(x["changed_pixels"]>0 for x in r),
            max_changed_fraction=max((x["changed_fraction"] for x in r),default=0),
            max_mean_error=max((x["mean_absolute_channel_error"] for x in r),default=0),
            max_channel_error=max((x["max_channel_error"] for x in r),default=0))
    return dict(before_boundary=summary(0,boundary),after_boundary=summary(boundary,count),differences=rows,
                diagnostic_only=True,frame_reuse_authorized=False)

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("a");p.add_argument("b");p.add_argument("--count",type=int,required=True)
    p.add_argument("--width",type=int,required=True);p.add_argument("--height",type=int,required=True)
    p.add_argument("--boundary",type=int,required=True)
    a=p.parse_args()
    print(json.dumps(compare(a.a,a.b,a.count,a.width,a.height,a.boundary),indent=2))
