"""Build four editable flowering sprays for the campus. Run in Blender background mode."""
import bpy
import math
import random
import sys
from pathlib import Path
from mathutils import Vector as V
from math import sin, cos, tau

out = Path(sys.argv[sys.argv.index('--')+1]).resolve()
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = False
scene.render.resolution_x = scene.render.resolution_y = 1536
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Diffuse spring sky')
scene.world.color = (.69,.735,.81)
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.69,.735,.81,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .92
scene.render.filepath = str(out / 'cherry.png')
cam = bpy.data.cameras.new('Orthographic projection')
cam.type = 'ORTHO'
cam.ortho_scale = 2
scene.camera = bpy.data.objects.new(cam.name,cam)
scene.collection.objects.link(scene.camera)
scene.camera.location = (0,0,4)
sun = bpy.data.lights.new('Diffuse daylight','AREA')
sun.shape = 'DISK'
sun.energy = 17
sun.size = 3.4
sun.color = (1,.94,.89)
light = bpy.data.objects.new(sun.name,sun)
scene.collection.objects.link(light)
light.location = (-.8,1.6,3.7)
light.rotation_euler = (-light.location).to_track_quat('-Z','Y').to_euler()
material = bpy.data.materials.new('Spring | cupped petals, buds and twigs')
material.use_nodes = True
nodes=material.node_tree.nodes
color = nodes.new('ShaderNodeVertexColor')
color.layer_name = 'Pigment'
shader = nodes['Principled BSDF']
material.node_tree.links.new(color.outputs['Color'],shader.inputs['Base Color'])
material.node_tree.links.new(color.outputs['Color'],shader.inputs['Emission Color'])
shader.inputs['Emission Strength'].default_value=.165
shader.inputs['Roughness'].default_value=.72
rng = random.Random(20260322)
r = rng.uniform
up = V((0,0,1))
wood = (.175,.074,.05)
rose = (.72,.193,.268)

def vertex(p,c):
    verts.append(tuple(p))
    pigments.extend((*c,1))
    return len(verts)-1

def stick(a,b,w,c,tip=.48,n=4):
    d=(b-a).normalized()
    u=d.orthogonal().normalized()*w
    v=d.cross(u)
    start=len(verts)
    for i in range(n):
        off=u*cos(tau*i/n)+v*sin(tau*i/n)
        vertex(a+off,c)
        vertex(b+off*tip,c)
        j=start+i*2
        k=start+(i+1)%n*2
        faces.append((j,k,k+1,j+1))

# Petals have a folded centre, a small terminal notch and a darker attachment.
def flower(p,rad):
    normal=V((r(-.97,.97),r(-.93,.93),r(.34,1.46))).normalized()
    x=normal.orthogonal().normalized()
    y=normal.cross(x)
    rotation=r(0,tau)
    peach=r(.60,.89)
    tip=(.988,peach,peach*.58+.385)
    for k in range(5):
        a=rotation+k*tau/5+r(-.13,.13)
        f=(x*cos(a)+y*sin(a))*rad*r(.84,1.1)
        v=normal.cross(f)*r(.39,.55)
        upturn=r(.13,.47)
        start=len(verts)
        for j,(reach,width,dye) in enumerate(((.02,.045,rose),(.38,.63,(.96,peach*.78,.79)),(.74,1.,tip),(.985,.56,tip))):
            for u in (-1,0,1):
                notch=.09 if j==3 and not u else 0
                height=reach*reach*upturn+abs(u)*.105*width+r(-.026,.026)
                vertex(p+f*(reach-notch)+v*width*u+normal*height*rad,dye)
                if j and u!=-1:
                    i=len(verts)-1
                    faces.append((i-4,i-1,i,i-3))
    for j in range(6):
        a=tau*j/6+rotation
        q=p+((x*cos(a)+y*sin(a))*r(.12,.34)+normal*r(.25,.46))*rad
        stick(p,q,rad*.023,(.82,.48,.25),.62,3)
        stick(q,q+normal*rad*.105,rad*.065,(.9,.49,.071),.78,3)

for tile in range(4):
    verts,faces,pigments=[],[],[]
    base=V((r(-.07,.07),-.27,-.09))
    count=0
    for k in range(7):
        a=-1.35+k*.45+r(-.14,.14)
        end=V((.377*sin(a)+r(-.033,.033),.563*cos(a)-.185+r(-.041,.036),r(-.055,.08)))
        knee=base.lerp(end,.45)+V((r(-.075,.075),.016,r(-.04,.02)))
        stick(base,knee,.0051,wood,.6,6)
        stick(knee,end,.0032,wood,.29,5)
        for j in range(9):
            t=(j+.1)/8.25
            origin=knee.lerp(end,t) if j>2 else base.lerp(knee,.39+.19*j)
            side=(-1 if j%2 else 1)
            branch=origin+V((side*r(.037,.117),r(.005,.119),r(-.008,.103)))
            if max(abs(branch.x),abs(branch.y))>.39: continue
            stick(origin,branch,.00165,wood,.46)
            for b in range(rng.randint(3,5)):
                p=branch+V((r(-.064,.064),r(-.052,.056),r(-.03,.04)))
                if max(abs(p.x),abs(p.y))>.427: continue
                stick(branch,p,.00102,(.36,.19,.11),.52,3)
                if rng.random()<.072:
                    stick(p,p+V((.005,.014,.004)),.009,(.715,.148,.258),.72,6)
                else:
                    flower(p,r(.024,.044))
                    count+=1
    mesh=bpy.data.meshes.new('Flowering cherry %02d' % tile)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    mesh.materials.append(material)
    attr=mesh.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
    attr.data.foreach_set('color',pigments)
    obj=bpy.data.objects.new(mesh.name,mesh)
    obj.location=((tile%2)-.5,(tile//2)-.5,0)
    scene.collection.objects.link(obj)
    obj['flowers']=count
    print(obj.name,count,'flowers',len(faces),'faces')
scene.render.use_file_extension=True
bpy.ops.wm.save_as_mainfile(filepath=str(out/'cherry.blend'), compress=True)
try:
    preferences=bpy.context.preferences.addons['cycles'].preferences
    preferences.compute_device_type='CUDA'
    preferences.get_devices()
    for device in preferences.devices: device.use=device.type=='CUDA'
    if any(d.use for d in preferences.devices): scene.cycles.device='GPU'
except (RuntimeError,TypeError):
    scene.cycles.device='CPU'
bpy.ops.render.render(write_still=True)
