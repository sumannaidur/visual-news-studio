"""P001.4 original static 3D specimen; no external assets or production claims.
Run with --self-test in ordinary Python, or via run-p001-4-study.py in Blender.
The analytic skeleton preserves declared lengths; it is not a skinning/animation rig.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import sys
import time

def add(a,b): return tuple(x+y for x,y in zip(a,b))
def sub(a,b): return tuple(x-y for x,y in zip(a,b))
def mul(a,s): return tuple(x*s for x in a)
def dot(a,b): return sum(x*y for x,y in zip(a,b))
def length(a): return math.sqrt(dot(a,a))
def unit(a):
    n=length(a)
    if n < 1e-9: raise ValueError("degenerate vector")
    return mul(a,1/n)

UPPER, LOWER = .285, .255

def elbow(shoulder,wrist,bend):
    """Solve a fixed-length triangle in 3D, with explicit elbow bend plane."""
    delta=sub(wrist,shoulder)
    d=length(delta)
    if not abs(UPPER-LOWER)+1e-6 < d < UPPER+LOWER-1e-6:
        raise ValueError("unreachable arm target")
    axis=unit(delta)
    normal=unit(sub(bend,mul(axis,dot(bend,axis))))
    along=(UPPER**2-LOWER**2+d*d)/(2*d)
    height=math.sqrt(max(0,UPPER**2-along**2))
    return add(shoulder,add(mul(axis,along),mul(normal,height)))

def skeleton(pose):
    if pose not in ("reading","resting"): raise ValueError("unknown pose")
    out={}
    for side,s in (("left",1),("right",-1)):
        shoulder=(s*.187,.015,1.065)
        wrist=(s*.145,-.355,.90) if pose=="reading" else (s*.145,-.295,.70)
        joint=elbow(shoulder,wrist,(s*.8,.05,-1))
        out[side]={"shoulder":shoulder,"elbow":joint,"wrist":wrist,
          "hip":(s*.105,.015,.575),"knee":(s*.115,-.385,.52),
          "ankle":(s*.125,-.415,.11)}
    return out

def measurements(joints):
    return {side:{name:length(sub(j[b],j[a])) for name,a,b in
      (("upper_arm","shoulder","elbow"),("forearm","elbow","wrist"),
       ("thigh","hip","knee"),("shin","knee","ankle"))} for side,j in joints.items()}

def self_test():
    a=measurements(skeleton("reading")); b=measurements(skeleton("resting"))
    for side in a:
        for name in a[side]:
            assert abs(a[side][name]-b[side][name])<1e-9
        assert abs(a[side]["upper_arm"]-UPPER)<1e-9
        assert abs(a[side]["forearm"]-LOWER)<1e-9
    assert skeleton("reading")["left"]["elbow"] != skeleton("resting")["left"]["elbow"]
    for target in [(0,0,0),(0,0,1)]:
        try: elbow((0,0,0),target,(1,0,0))
        except ValueError: pass
        else: raise AssertionError("unreachable target accepted")
    print("P001.4 fixed-length pose math passed; no Blender or visual test")

def render(args):
    import bpy
    from mathutils import Vector
    out=Path(args.out).resolve()
    if not out.is_dir(): raise ValueError("launcher must create output directory")
    if any((out/name).exists() for name in ("frame.png","geometry.json","scene.blend")):
        raise FileExistsError("refuse existing artifacts")
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    sc=bpy.context.scene
    joints=skeleton(args.pose)
    def mat(name, rgb, rough=.8, paper=False):
        m=bpy.data.materials.new(name)
        m.diffuse_color=(*rgb,1)
        m.use_nodes=True
        nt=m.node_tree
        bs=nt.nodes.get("Principled BSDF")
        bs.inputs["Base Color"].default_value=(*rgb,1)
        bs.inputs["Roughness"].default_value=rough
        if paper and args.finish=="paper":
            noise=nt.nodes.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value=145
            noise.inputs["Detail"].default_value=2
            bump=nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value=.16; bump.inputs["Distance"].default_value=.0008
            nt.links.new(noise.outputs["Fac"],bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"],bs.inputs["Normal"])
        return m
    # Neutral changes only finish; never hide anatomy or change mesh geometry.
    def paint(name,rgb,neutral=(.42,.42,.42),rough=.82,paper=True):
        return mat(name,neutral if args.finish=="neutral" else rgb,rough,paper)
    skin=paint("skin",(.60,.34,.20),(.56,.56,.56))
    skinshade=paint("skin shadow",(.38,.19,.11),(.42,.42,.42))
    hair=paint("hair",(.055,.031,.020),(.18,.18,.18))
    hairlight=paint("hair relief",(.13,.073,.043),(.23,.23,.23))
    coat=paint("ochre cardigan",(.53,.24,.075),(.39,.39,.39))
    coatshade=paint("knit folds",(.34,.13,.045),(.29,.29,.29))
    collar=paint("linen",(.78,.65,.45),(.65,.65,.65))
    pants=paint("indigo trousers",(.085,.15,.21),(.30,.30,.30))
    shoe=paint("charcoal shoe",(.038,.045,.047),(.20,.20,.20))
    sole=paint("sole",(.39,.32,.22),(.32,.32,.32))
    seat=paint("teal upholstery",(.065,.27,.29),(.48,.48,.48))
    seam=paint("seat piping",(.15,.36,.35),(.54,.54,.54))
    metal=paint("seat frame",(.12,.15,.16),(.30,.30,.30),rough=.5)
    floor=paint("paper floor",(.52,.43,.31),(.63,.63,.63))
    ticketmat=paint("ticket stock",(.92,.82,.60),(.77,.77,.77))
    ink=paint("ticket stripe",(.11,.30,.30),(.36,.36,.36))
    eye=paint("eye sclera",(.78,.70,.55),(.70,.70,.70),paper=False)
    pupil=paint("iris",(.035,.025,.021),(.12,.12,.12),paper=False)
    def assign(o,name,m,smooth=False):
        o.name=name; o.data.materials.append(m)
        if smooth:
            for p in o.data.polygons: p.use_smooth=True
        return o
    def ell(name,c,r,m):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,location=c)
        o=bpy.context.object; o.scale=r
        return assign(o,name,m,True)
    def box(name,c,size,m,bevel=.015,rot=(0,0,0)):
        bpy.ops.mesh.primitive_cube_add(size=1,location=c)
        o=bpy.context.object; o.dimensions=size
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        o.rotation_euler=rot
        if bevel:
            mod=o.modifiers.new("rounded edges","BEVEL"); mod.width=bevel; mod.segments=3
            o.modifiers.new("weighted normals","WEIGHTED_NORMAL")
        return assign(o,name,m)
    def mesh(name,verts,faces,m,smooth=True):
        data=bpy.data.meshes.new(name); data.from_pydata(verts,[],faces); data.update()
        o=bpy.data.objects.new(name,data); sc.collection.objects.link(o)
        return assign(o,name,m,smooth)
    def tube(name,sections,m,n=24):
        """Continuous garment volume through authored ring centers and widths."""
        verts=[]
        for i,(center,r1,r2) in enumerate(sections):
            p=Vector(center)
            prev=Vector(sections[max(0,i-1)][0]); nxt=Vector(sections[min(len(sections)-1,i+1)][0])
            tangent=(nxt-prev).normalized()
            ref=Vector((1,0,0))
            if abs(tangent.dot(ref))>.93: ref=Vector((0,1,0))
            a=(ref-tangent*ref.dot(tangent)).normalized(); b=tangent.cross(a).normalized()
            for k in range(n):
                t=2*math.pi*k/n
                verts.append(tuple(p+a*(r1*math.cos(t))+b*(r2*math.sin(t))))
        faces=[tuple(reversed(range(n)))]
        for i in range(len(sections)-1):
            for k in range(n):
                q=(k+1)%n
                faces.append((i*n+k,i*n+q,(i+1)*n+q,(i+1)*n+k))
        faces.append(tuple(range((len(sections)-1)*n,len(sections)*n)))
        o=mesh(name,verts,faces,m)
        mod=o.modifiers.new("soft garment contour","SUBSURF"); mod.levels=1; mod.render_levels=1
        return o
    def lerp(a,b,t): return add(a,mul(sub(b,a),t))
    def stroke(name,coords,r,m):
        curve=bpy.data.curves.new(name,"CURVE"); curve.dimensions="3D"; curve.resolution_u=8
        curve.bevel_depth=r; curve.bevel_resolution=2
        spl=curve.splines.new("BEZIER"); spl.bezier_points.add(len(coords)-1)
        for p,co in zip(spl.bezier_points,coords):
            p.co=co; p.handle_left_type="AUTO"; p.handle_right_type="AUTO"
        o=bpy.data.objects.new(name,curve); sc.collection.objects.link(o); o.data.materials.append(m)
        return o
    # Supporting surfaces with actual thickness and contact shadows from lighting.
    box("floor",(0,0,-.045),(200,200,.09),floor,0)
    box("seat cushion",(0,-.105,.423),(.55,.51,.094),seat,.043)
    box("seat back",(0,.16,.81),(.56,.125,.72),seat,.055,(math.radians(-9),0,0))
    box("headrest",(0,.196,1.20),(.46,.14,.22),seam,.065,(math.radians(-9),0,0))
    box("seat cross rail",(0,-.10,.345),(.51,.35,.05),metal,.012)
    for s in (-1,1):
        for y in (-.285,.075):
            box("seat leg",(s*.215,y,.165),(.055,.055,.33),metal,.008)
            box("seat foot",(s*.215,y,.016),(.10,.11,.032),metal,.009)
        box("armrest support",(s*.302,-.08,.54),(.048,.06,.24),metal,.008)
        box("armrest",(s*.302,-.18,.665),(.066,.39,.048),seam,.017)
    # Garments and pelvis. Each leg uses an authored rounded bend.
    ell("pelvis",(0,.015,.57),(.185,.13,.126),pants)
    for side,j in joints.items():
        h,k,a=j["hip"],j["knee"],j["ankle"]
        tube(side+" trouser",[(h,.091,.102),(lerp(h,k,.28),.102,.105),
            (lerp(h,k,.78),.085,.085),(k,.074,.079),
            (lerp(k,a,.25),.067,.075),(lerp(k,a,.70),.055,.064),(a,.047,.051)],pants)
        s=1 if side=="left" else -1
        # Bottom of sole is z=0. No contact-force or cloth simulation.
        ell(side+" shoe upper",(s*.125,-.475,.061),(.071,.136,.054),shoe)
        box(side+" sole",(s*.125,-.475,.016),(.138,.252,.032),sole,.014)
        stroke(side+" toe seam",[(s*.125-.044,-.532,.095),(s*.125,-.552,.102),(s*.125+.044,-.532,.095)],.0025,sole)
    tube("torso",[((0,.022,.595),.168,.115),((0,.015,.69),.172,.115),
      ((0,.025,.84),.169,.106),((0,.028,.99),.207,.104),
      ((0,.023,1.075),.192,.092),((0,.018,1.12),.094,.071)],coat,32)
    ell("neck",(0,.015,1.145),(.061,.062,.087),skin)
    # Overlapping collar and central seam follow the torso, not screen axes.
    stroke("collar left",[(-.085,-.047,1.09),(-.052,-.074,1.04),(0,-.081,1.00)],.016,collar)
    stroke("collar right",[(.085,-.047,1.09),(.052,-.074,1.04),(0,-.081,1.00)],.016,collar)
    stroke("cardigan seam",[(0,-.081,1.00),(0,-.086,.83),(0,-.097,.69)],.005,coatshade)
    for z in (.96,.88,.80,.72): ell("button",(0,-.086,z),(.010,.006,.010),collar)
    # Head: shaped continuous volume plus modest sculpted facial features.
    tube("head",[((0,.013,1.16),.046,.052),((0,.008,1.19),.077,.075),
      ((0,.005,1.25),.095,.091),((0,.012,1.32),.102,.096),
      ((0,.022,1.39),.086,.083),((0,.025,1.425),.048,.048),
      ((0,.026,1.439),.012,.012)],skin,40)
    for s in (-1,1):
        ell("ear",(s*.092,.008,1.278),(.022,.026,.038),skin)
        ell("ear inner",(s*.102,-.007,1.278),(.009,.013,.021),skinshade)
        ell("eye",(s*.039,-.075,1.302),(.023,.015,.012),eye)
        ell("iris",(s*.039+.003,-.087,1.301),(.009,.006,.009),pupil)
        stroke("brow",[(s*.039-.021,-.075,1.325),(s*.039,-.085,1.331),(s*.039+.019,-.075,1.326)],.004,hair)
    ell("nose bridge",(0,-.083,1.282),(.019,.025,.035),skin)
    ell("nose tip",(0,-.103,1.265),(.021,.020,.014),skin)
    stroke("mouth",[(-.027,-.077,1.226),(0,-.085,1.220),(.026,-.077,1.226)],.0035,skinshade)
    # A closed sculpted hair cap, with a lower hairline at the rear.
    verts=[(0,.025,1.465)]; n=48; rings=10
    for i in range(1,rings+1):
        t=i/rings
        for k in range(n):
            az=2*math.pi*k/n
            # front is -Y: shorter cap above face; back wraps lower.
            polar=t*(1.55+.45*math.sin(az))
            verts.append((.109*math.sin(polar)*math.cos(az),.022+.104*math.sin(polar)*math.sin(az),
                          1.334+.131*math.cos(polar)))
    faces=[(0,1+k,1+(k+1)%n) for k in range(n)]
    for i in range(rings-1):
        for k in range(n):
            a=1+i*n+k; b=1+i*n+(k+1)%n
            faces.append((a,a+n,b+n,b))
    faces.append(tuple(reversed(range(1+(rings-1)*n,1+rings*n))))
    mesh("sculpted hair cap",verts,faces,hair)
    for x in (-.065,-.025,.018,.055):
        stroke("hair relief",[(x,-.047,1.41),(x*.8,-.005,1.455),(x*.7,.058,1.443)],.0028,hairlight)
    # Arm lengths are fixed by the analytic skeleton; garment rings follow the joints.
    for side,j in joints.items():
        s=1 if side=="left" else -1
        sh,el,wr=j["shoulder"],j["elbow"],j["wrist"]
        tube(side+" sleeve",[(sh,.072,.073),(lerp(sh,el,.22),.073,.072),
          (lerp(sh,el,.75),.058,.056),(el,.055,.052),
          (lerp(el,wr,.25),.049,.048),(lerp(el,wr,.72),.043,.041),(wr,.034,.034)],coat)
        ell(side+" cuff",wr,(.037,.037,.037),collar)
        palm=add(wr,(-s*.016,-.033,-.008))
        ell(side+" palm",palm,(.035,.039,.023),skin)
        for i in range(3):
            p=add(palm,(-s*(.017+.011*i),-.021-.002*i,-.004))
            o=ell(side+" finger",p,(.016,.028,.010),skin)
            o.rotation_euler.z=s*.25
        ell(side+" thumb",add(palm,(s*.018,-.016,.016)),(.014,.025,.012),skin)
    if args.pose=="reading":
        tc=(0,-.397,.897); angle=math.radians(8)
    else:
        tc=(0,-.333,.682); angle=math.radians(76)
    rot=(angle,0,0)
    box("boarding pass",tc,(.25,.005,.105),ticketmat,.002,rot)
    off=(0,-.004*math.cos(angle)-.031*math.sin(angle),-.004*math.sin(angle)+.031*math.cos(angle))
    box("boarding pass stripe",add(tc,off),(.233,.001,.013),ink,.0004,rot)
    # Fixed cameras and actual illumination. Geometry is identical across finishes.
    loc=(2.55,-3.7,1.90) if args.view=="oblique" else (4.45,-.36,1.72)
    def aim(o,target): o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler()
    bpy.ops.object.camera_add(location=loc)
    camera=bpy.context.object; aim(camera,(0,-.12,.76)); camera.data.lens=80
    camera.data.sensor_fit="VERTICAL"; camera.data.sensor_height=32
    sc.camera=camera
    def area(name,loc,power,size,color):
        bpy.ops.object.light_add(type="AREA",location=loc)
        o=bpy.context.object; o.name=name; o.data.energy=power; o.data.shape="DISK"; o.data.size=size
        o.data.color=color; aim(o,(0,-.08,.76))
    area("warm key",(2.0,-2.3,3.2),420,2.0,(1,.83,.66))
    area("soft fill",(-2.0,-1.0,2.1),150,2.5,(.77,.87,1))
    area("rim",(-.4,1.8,2.7),250,1.5,(1,.92,.77))
    sc.world.use_nodes=True
    bg=sc.world.node_tree.nodes.get("Background"); bg.inputs[0].default_value=(.35,.35,.35,1); bg.inputs[1].default_value=.35
    sc.render.engine="CYCLES"; sc.cycles.device="CPU"; sc.cycles.samples=args.samples
    sc.cycles.use_denoising=True
    sc.render.threads_mode="FIXED"; sc.render.threads=args.threads
    sc.render.resolution_x=args.width; sc.render.resolution_y=args.height
    sc.render.resolution_percentage=100
    sc.render.image_settings.file_format="PNG"; sc.render.image_settings.color_mode="RGB"
    sc.render.film_transparent=False
    sc.render.filepath=str(out/"frame.png")
    bpy.context.view_layer.update()
    # Geometry digest records authored mesh/control data and transforms, not shader values.
    geo=[]
    for o in sorted(sc.objects,key=lambda item:item.name):
        if o.type not in ("MESH","CURVE"): continue
        row={"name":o.name,"matrix":[[round(float(v),8) for v in r] for r in o.matrix_world],
             "modifiers":[(m.name,m.type) for m in o.modifiers]}
        if o.type=="MESH":
            row["vertices"]=[[round(float(v),8) for v in p.co] for p in o.data.vertices]
            row["faces"]=[list(p.vertices) for p in o.data.polygons]
        else:
            row["points"]=[[[round(float(v),8) for v in p.co] for p in spl.bezier_points] for spl in o.data.splines]
            row["bevel_depth"]=o.data.bevel_depth
        geo.append(row)
    digest=hashlib.sha256(json.dumps(geo,sort_keys=True,separators=(",",":")).encode()).hexdigest()
    evidence={"schema":"vns.p001.4.geometry","pose":args.pose,"finish":args.finish,"view":args.view,
        "joints":joints,"lengths_m":measurements(joints),"geometry_sha256":digest,
        "mesh_curve_objects":len(geo),"camera_matrix":[list(r) for r in camera.matrix_world],
        "size":[args.width,args.height],"samples":args.samples,"threads":args.threads,
        "engine":sc.render.engine,"device":"CPU","blender":bpy.app.version_string,
        "limitations":["analytic fixed-length arm joints, not skinned animation rig",
          "declared geometry is not collision, contact-force or anatomy validation",
          "static procedural character specimen; artistic quality pending human review"]}
    bpy.ops.wm.save_as_mainfile(filepath=str(out/"scene.blend"))
    t=time.perf_counter()
    bpy.ops.render.render(write_still=True)
    evidence["render_seconds"]=round(time.perf_counter()-t,3)
    (out/"geometry.json").write_text(json.dumps(evidence,indent=2),encoding="utf-8")
    print("VNS-P0014-DONE",digest,flush=True)

def main():
    if sys.argv[1:]==["--self-test"]: self_test(); return
    p=argparse.ArgumentParser()
    p.add_argument("--out",required=True); p.add_argument("--pose",choices=("reading","resting"),required=True)
    p.add_argument("--finish",choices=("neutral","paper"),required=True)
    p.add_argument("--view",choices=("oblique","profile"),default="oblique")
    p.add_argument("--width",type=int,choices=(540,1080),required=True)
    p.add_argument("--height",type=int,choices=(960,1920),required=True)
    p.add_argument("--samples",type=int,choices=(16,32),required=True)
    p.add_argument("--threads",type=int,choices=(1,2,3,4),required=True)
    args=p.parse_args(sys.argv[sys.argv.index("--")+1:])
    if args.width*16 != args.height*9: p.error("portrait size required")
    render(args)

if __name__=="__main__": main()
