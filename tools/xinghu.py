"""Build the editable Xinghu pavilion, water sheet and web mesh using Blender 5.1."""
import gzip
import json
import math
import pathlib
import random
import struct
import sys

import bpy
import numpy as np
from mathutils import Vector

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = pathlib.Path(sys.argv[sys.argv.index('--') + 1]).resolve()
OUT.mkdir(parents=True, exist_ok=True)
rng = random.Random(7349)
pi, sin, cos = math.pi, math.sin, math.cos
V = Vector
up = V((0, 1, 0))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.world = bpy.data.worlds.new('East sky')
scene.world.use_nodes = True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value = (.44, .56, .73, 1)

def rgb(code):
    return tuple(((v / 255.0 + .055) / 1.055)**2.4 if v > 10 else v / 3294.6 for v in bytes.fromhex(code))

swatches = []
materials = []
def finish(name, code, roughness=.81):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*rgb(code), 1)
    node = mat.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value = mat.diffuse_color
    node.inputs['Roughness'].default_value = roughness
    swatches.append(code)
    materials.append(mat)
    return len(materials) - 1

stone = finish('Pale grey granite', 'b7b3a5')
edge = finish('Honed stone edges', 'cdc9bb')
shade = finish('Aged cement', '827f70')
damp = finish('Water stained stone', '575344')
moss = finish('Lichen', '474931')
wood = finish('Old lacquer', '502d24')
soffit = finish('Eave shadow', '321f1b')
blue = finish('Mineral green', '2c534e')
indigo = finish('Blue ground', '253f45')
gilt = finish('Painted ochre', 'bf925c')
ridge = finish('Fired ridge', 'ac4730', .45)
crest = finish('Glazed trim', 'c85c39', .37)
oxide = finish('Under tile', '652e26')
pans = [finish('Pan %02d' % i, c, .57) for i,c in enumerate(['a44936','ab4b34','983f2d','b55436','963f33','b24d31','a64632','a24a36'])]
rolls = [finish('Roll %02d' % i, c, .37) for i,c in enumerate(['c65c3b','b55231','bc573a','af4934','c3603c','bf4f2f','b84c30'])]

# Author in local x-east, y-up, z-south coordinates, then rotate into Blender's frame.
def xyz(q): return (q[0], -q[2], q[1])
def radial(t, r, y): return V((r*sin(t), y, r*cos(t)))
class Batch:
    def __init__(self):
        self.verts=[]
        self.faces=[]
        self.colours=[]
    def poly(self, pts, m):
        first=len(self.verts)
        self.verts.extend(map(xyz,pts))
        self.faces.append(tuple(range(first,first+len(pts))))
        self.colours.append(m)
    def tube(self,a,b,r,m,n=8,r2=None,cap=True):
        a,b=V(a),V(b)
        d=(b-a).normalized()
        u=d.orthogonal().normalized()
        w=d.cross(u)
        dirs=[u*cos(i*2*pi/n)+w*sin(i*2*pi/n) for i in range(n)]
        s=[a+v*r for v in dirs]
        e=[b+v*(r if r2 is None else r2) for v in dirs]
        for i in range(n): self.poly([s[i-1],s[i],e[i],e[i-1]],m)
        if cap:
            self.poly(e,m)
            self.poly(s[::-1],m)
    def beam(self,a,b,w,h,m):
        a,b=V(a),V(b)
        d=(b-a).normalized()
        side=d.cross(up).normalized() if abs(d.y)<.999 else V((1,0,0))
        v=d.cross(side).normalized()
        corners=[side*(i*w/2)+v*(j*h/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        s,e=[[x+q for q in corners] for x in [a,b]]
        for i in range(4): self.poly([s[i-1],s[i],e[i],e[i-1]],m)
        self.poly(e,m)
        self.poly(s[::-1],m)
    def box(self,x,y,z,w,h,d,m):
        self.beam((x-w/2,y,z),(x+w/2,y,z),d,h,m)
    def path(self,points,r,m,n=9):
        for a,b in zip(points,points[1:]): self.tube(a,b,r,m,n,cap=False)
    def save(self,name,turns):
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts,[],self.faces)
        for mat in materials: mesh.materials.append(mat)
        mesh.polygons.foreach_set('material_index',np.asarray(self.colours,dtype=np.int32))
        mesh.validate()
        mesh.update()
        for i in turns:
            ob=bpy.data.objects.new(name,mesh)
            scene.collection.objects.link(ob)
            ob.rotation_euler.z=i*pi/3
        mesh.calc_loop_triangles()
        # Millimetre precision. Reuse positions across faces and assign per-face finishes.
        lookup,pts,faces={},[],[]
        for tri in mesh.loop_triangles:
            face=[]
            for i in tri.vertices:
                v=mesh.vertices[i].co
                p=tuple(round(k*1000) for k in (v.x,v.z,-v.y))
                if p not in lookup:
                    lookup[p]=len(pts)
                    pts.append(p)
                face.append(lookup[p])
            if len(set(face))==3:
                faces.append((*face,mesh.polygons[tri.polygon_index].material_index))
        assert len(pts)<65535
        batches.append(dict(name=name,turns=list(turns),verts=len(pts),faces=len(faces)))
        payload.extend(b''.join(struct.pack('<3h',*p) for p in pts))
        payload.extend(b''.join(struct.pack('<3HB',*face) for face in faces))

batches,payload=[],bytearray()
all_sides=range(6)
# One bay lies across the +Z opening. The four benches leave both entrances clear.
b=Batch()
for low,high,r,m in [(-.31,-.16,3.07,shade),(-.16,-.045,3.19,stone),(-.045,0,3.20,edge),(2.92,3.04,2.84,soffit),(3.04,3.12,3.02,wood)]:
    a=[radial((i+.5)*pi/3,r,low) for i in range(6)]
    c=[p+up*(high-low) for p in a]
    for i in range(6): b.poly([a[i-1],a[i],c[i],c[i-1]],m)
    b.poly(a[::-1],m)
    b.poly(c,m)
# Lotus-shaped earthenware finial, with a rounded, restrained crown.
for (h,r),(y,q) in zip([(5.40,.262),(5.50,.19),(5.54,.135),(5.6,.12),(5.72,.156),(5.82,.14),(5.87,.093)],[(5.50,.19),(5.54,.135),(5.6,.12),(5.72,.156),(5.82,.14),(5.87,.093),(5.89,.012)]):
    b.tube((0,h,0),(0,y,0),r,crest,16,q)
b.save('Terrace and finial',[0])

b=Batch()
x,z=1.26,2.52*math.sqrt(.75)
for lo,hi,w,m in [(-2.55,-1.44,.443,damp),(-1.44,-1.32,.441,moss),(-1.32,-1.04,.44,damp),(-1.04,-.29,.441,shade),(-.49,-.285,.55,shade),(0,.135,.46,shade),(.135,.20,.413,edge),(.20,.82,.352,stone),(.82,.87,.366,edge)]:
    b.box(x,(lo+hi)*.5,z,w,hi-lo,w,m)
b.tube((x,.87,z),(x,2.80,z),.174,stone,22,.15)
for y,r,h,m in [(.9,.192,.058,edge),(2.60,.164,.047,wood),(2.68,.179,.062,blue),(2.735,.202,.055,gilt)]:
    b.tube((x,y,z),(x,y+h,z),r,m,20)
for h,w,d,m in [(2.81,.23,.31,indigo),(2.695,.046,.33,blue),(2.925,.036,.35,gilt),(2.95,.045,.39,wood),(2.997,.057,.414,blue)]:
    b.box(0,h,z,2.55,w,d,m)
for side in [-1,1]:
    for h in [2.732,2.89]: b.box(0,h,z+side*.157,2.42,.012,.006,gilt)
    b.box(0,2.81,z+side*.161,1.78,.108,.01,blue)
    for index in range(-4,5):
        px=index*.19
        b.poly([V((px+a,2.81+y,z+side*.17)) for a,y in [(0,.045),(-.072,0),(0,-.045),(.072,0)]],gilt)
    for j in range(3):
        b.box(side*(1.16-.05*j),2.535+.058*j,z,.225+.112*j,.064,.216,wood if j!=1 else blue)
for i in range(3): b.box(x,2.766+i*.103,z,.435+i*.114,.103,.436+.115*i,[wood,blue,wood][i])
b.save('Pier, column and painted lintel',all_sides)

b=Batch()
for h,d,w,m in [(.465,.404,.092,stone),(.512,.425,.034,edge),(.933,.125,.067,stone),(.973,.153,.022,edge)]:
    b.box(0,h,2.28 if h<.60 else 2.535,2.55,w,d,m)
for i in range(-5,6):
    x=i*.211
    b.beam((x,.491,2.372),(x,.924,2.537),.043,.051,shade)
    if i%2==0:
        b.box(x,.228,2.305,.066,.456,.14,shade)
        for s in [-1,1]: b.beam((x,.088,2.355),(x+.131*s,.259,2.355),.045,.042,shade)
    if i<5:
        b.beam((x,.802,2.49),(x+.21,.802,2.49),.037,.033,stone)
        b.beam((x,.589,2.405),(x+.21,.589,2.405),.031,.035,stone)
b.save('Lattice seating',[1,2,4,5])

b=Batch()
def eave(u,t):
    # Shallow centre, rising corners and a concave ridge line, fitted to the photographs.
    k=abs(2*u-1)
    return V(((u-.5)*3.74*t,3.138+2.331*(1-t)**2.34+.60*k**3.3*t**3,3.74*math.sqrt(.75)*t))
for i in range(22):
    a,c=i/22,(i+1)/22
    b.beam(eave(a,1)-up*.065,eave(c,1)-up*.065,.125,.124,wood)
    for j in range(10):
        lo,hi=max(.003,j/10),(j+1)/10
        b.poly([eave(a,lo)-up*.079,eave(a,hi)-up*.079,eave(c,hi)-up*.079,eave(c,lo)-up*.079],soffit)
    if not i%2: b.beam(eave(a,.69)-up*.13,eave(a,1)-up*.133,.067,.082,wood)
# Tile lips and rounded convex covers are geometry at the roof silhouette.
for i in range(18):
    u=i/18
    for j in range(13):
        lo=.036+.964*j/13
        hi=.036+.964*(j+1)/13
        mat=rng.choice(pans)
        def pt(f,t,h):
            return eave(u+f/18,t)+up*(h+.02*abs(f*2-1)**2)
        for a,c in [(0,.5),(.5,1)]:
            b.poly([pt(a,lo,-.002),pt(a,hi,.017),pt(c,hi,.017),pt(c,lo,-.002)],mat)
            b.poly([pt(a,hi,.017),pt(a,hi,-.009),pt(c,hi,-.009),pt(c,hi,.017)],oxide)
        if i and j>=1:
            r=.018+.038*hi
            b.tube(eave(u,lo)-up*.002,eave(u,hi)+up*.015,r,rng.choice(rolls),8,r+.007,False)
        if j==12:
            p=eave((i+.5)/18,1)
            b.tube(p-up*.084,p+up*.006,.015,oxide,6,.073)
            if i:
                p=eave(u,1)+up*.014
                b.tube(p,p+V((0,0,.036)),.065,crest,12)
                b.tube(p+V((0,0,.038)),p+V((0,0,.046)),.036,ridge,8)
# Hip cap, turned-up corner, ornamental stops and a timber flying rafter.
line=[eave(1,.022+.978*j/25)+up*.091 for j in range(26)]
line+= [line[-1]+V((.018,.057,.031)),line[-1]+V((.018,.123,.031)),line[-1]+V((.006,.163,.009))]
b.path(line,.076,ridge,9)
b.path([p+up*.056 for p in line],.044,crest,8)
for j in [16,18,20]:
    a=line[j]+up*.052
    b.tube(a,a+up*.126,.093,ridge,7,.044)
    b.tube(a+up*.10,a+up*.135+V((.023,0,.044)),.055,crest,7,.037)
for j in range(6):
    b.beam(eave(1,.61+.065*j)-up*.153,eave(1,.61+.065*(j+1))-up*.153,.15,.18,wood)
b.save('Curved eaves and glazed tiles',all_sides)

# Band-limited slope field in two channels. The stored image is used by both
# Blender's water shader and the web shader. Opposing travelling bands in the
# web pass remove the rigid-translation artefact of a single wave normal map.
n=192
noise=np.random.default_rng(1999).standard_normal((n,n))
u,v=np.meshgrid(np.fft.fftfreq(n)*n,np.fft.fftfreq(n)*n)
power=np.sqrt((u+.24*v)**2+(.80*u-1.67*v)**2)
freq=np.fft.fft2(noise)*np.exp(-((power-16)/25)**2)/(1+(power/12)**1.35)
freq*=1-np.exp(-power**2/16)
slopes=np.stack([np.fft.ifft2(freq*1j*k).real for k in (u,v)],axis=-1)
slopes/=slopes.std()
rg=np.clip(np.rint(128+37*slopes),0,255).astype('uint8')
rgba=np.ones((n,n,4),dtype='float32')
rgba[:,:,:2]=rg.astype('float32')/255
image=bpy.data.images.new('Xinghu capillary slopes',width=n,height=n,alpha=False)
image.colorspace_settings.name='Non-Color'
image.pixels.foreach_set(rgba.ravel())
image.pack()
# Decode the source survey in Blender without a GIS or third-party plugin.
raw=gzip.decompress((ROOT/'public'/'survey'/'relief.bin').read_bytes())
length=struct.unpack_from('<I',raw)[0]
head=json.loads(raw[4:4+length])
N,M=head['positions'],head['faces']
points=np.cumsum(np.frombuffer(raw,dtype='<u2',count=N*3,offset=4+length).reshape(3,N),axis=1)%65536
indices=np.frombuffer(raw,dtype='<i2' if head['ib']==2 else '<i4',count=M*3,offset=4+length+((6*N+3)//4)*4).reshape(3,M)
first=np.cumsum(indices[0])
ix=np.column_stack((first,first+indices[1],first+indices[2]))
start=0
for key,count in zip(head['tiles'],head['counts']):
    if head['classes'][key>>6]=='lake' and key%64==32: break
    start+=count
else: raise ValueError('Xinghu TIN group not found')
ids,remap=np.unique(ix[start:start+count].ravel(),return_inverse=True)
water_pos=np.column_stack((head['minX']+points[0,ids]*head['res'],points[2,ids]*.01,head['minZ']+points[1,ids]*head['res']))
assert np.max(np.abs(water_pos[:,1]-30.65))<.001 and len(ids)<255
mesh=bpy.data.meshes.new('Xinghu survey shoreline')
cs,sn=cos(-.304),sin(-.304)
mesh.from_pydata([xyz(((x-94.29)*cs-(z-593.16)*sn,y-32.12,(x-94.29)*sn+(z-593.16)*cs)) for x,y,z in water_pos],[],remap.reshape(-1,3).tolist())
mesh.update()
lake=bpy.data.objects.new('Xinghu | 30.65 m',mesh)
scene.collection.objects.link(lake)
water=bpy.data.materials.new('Lake | reflected sky and suspended sediment')
water.use_nodes=True
nodes=water.node_tree.nodes
bsdf=nodes.get('Principled BSDF')
bsdf.inputs['Base Color'].default_value=(.023,.034,.019,1)
bsdf.inputs['IOR'].default_value=1.333
bsdf.inputs['Roughness'].default_value=.064
tex=nodes.new('ShaderNodeTexImage')
tex.image=image
tex.location=(-530,-130)
coords=nodes.new('ShaderNodeTexCoord')
coords.location=(-960,-130)
scale=nodes.new('ShaderNodeVectorMath')
scale.operation='SCALE'
scale.inputs['Scale'].default_value=.139
scale.location=(-746,-130)
normal=nodes.new('ShaderNodeNormalMap')
normal.inputs['Strength'].default_value=.017
normal.space='OBJECT'
normal.location=(-226,-120)
for a,o,b,i in [(coords,'Object',scale,0),(scale,'Vector',tex,'Vector'),(tex,'Color',normal,'Color'),(normal,'Normal',bsdf,'Normal')]:
    water.node_tree.links.new(a.outputs[o],b.inputs[i])
mesh.materials.append(water)
# Keep the actual sampled lake footprint in the deliverable. It is independent
# of the shore grading and the campus LOD collapse map.
world_coords=[]
for vertex in mesh.vertices:
    x,z=vertex.co.x,-vertex.co.y
    world_coords.append([round(1000*(x*cs+z*sn)),round(1000*(-x*sn+z*cs))])
payload.extend(np.array(world_coords,dtype='<i4').tobytes())
payload.extend(remap.astype(np.uint8).tobytes())
payload.extend(rg.tobytes())
header=dict(version=1,batches=batches,palette=swatches,ripple=n,waterVertices=len(world_coords),waterFaces=count)
hdr=json.dumps(header,separators=(',',':')).encode()
packed=gzip.compress(struct.pack('<I',len(hdr))+hdr+payload,compresslevel=9,mtime=0)
(OUT/'xinghu.bin').write_bytes(packed)
(OUT/'mesh.json').write_text(json.dumps(header,indent=2),encoding='utf-8')
# Lighting and camera for inspecting the local assembly in the .blend file.
bpy.ops.object.light_add(type='SUN',location=(0,0,15))
sun=bpy.context.object
sun.data.energy=3.2
sun.data.angle=.06
sun.rotation_euler=(.38,-.63,-.6)
bpy.ops.object.camera_add(location=(-15,-7.5,2.5))
cam=bpy.context.object
cam.rotation_euler=(V((0,0,2.05))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=40
scene.camera=cam
scene.render.engine='CYCLES'
scene.cycles.samples=12
scene.render.resolution_x=1200
scene.render.resolution_y=740
scene.render.resolution_percentage=100
scene.render.filepath=str(OUT/'pavilion.png')
scene['campus_origin']=[94.29,32.12,593.16]
scene['campus_yaw']=-.304
scene['web_triangle_count']=sum(b['faces']*len(b['turns']) for b in batches)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'xinghu.blend'),compress=True)
print('Xinghu pavilion triangles',scene['web_triangle_count'],'water triangles',count,'web bytes',len(packed))
if '--render' in sys.argv:
    bpy.ops.render.render(write_still=True)
