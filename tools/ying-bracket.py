"""Author the interlocking eave support in Blender and export a millimetre mesh."""
import bpy
import sys
import json
from pathlib import Path
from math import cos, sin, sqrt
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[1]
out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.render.resolution_x, scene.render.resolution_y = 800, 600
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new('Diffuse skylight')
scene.world.color = (.38, .43, .52)
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = str(out / 'ying-bracket.png')
colors = [(89,63,43), (132,96,62), (159,122,86), (184,153,109), (70,45,30)]
materials = []
for name, color in zip(['Heartwood','Arm','Saddle','End grain','Incut'], colors):
    m = bpy.data.materials.new(name)
    m.diffuse_color = tuple((x/255)**2.18 for x in color)+(1.,)
    m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = m.diffuse_color
    shader.inputs['Roughness'].default_value = .67
    materials.append(m)
parts = []

# Construction coordinates are X across the facade, Y up, Z out from the wall.
def prism(name, profile, centre, width, axis, tone, end=None):
    points = []
    for s in (-1,1):
        d = centre + s * width / 2
        for u,h in profile:
            x,z = (u,d) if axis == 'x' else (d,u)
            points.append((x,-z,h))
    n = len(profile)
    faces = [tuple(range(n)),tuple(reversed(range(n,2*n)))]
    for j in range(n):
        k = (j+1)%n
        faces.append((j,k,k+n,j+n))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    for mat in materials:
        mesh.materials.append(mat)
    for polygon in mesh.polygons:
        polygon.material_index = end if end is not None and -polygon.normal.y > .93 else tone
    mod = obj.modifiers.new('Worn arris', 'BEVEL')
    mod.width = .0065
    mod.segments = 2
    mod.limit_method = 'ANGLE'
    parts.append(obj)


def seat(x,h,z,w,d,t,tone=2):
    a,b = .5*w,.32*w
    prism('Flared bearing',[(x-b,h),(x+b,h),(x+a,h+t*.59),(x+a,h+t),
          (x-a,h+t),(x-a,h+t*.59)],z,d,'x',tone)


def arch(z,h,span,d):
    q = span*.5
    edge = [(0,0),(.38,.015),(.65,.066),(.75,.068),(.91,.117),(1,.117),(1,.198)]
    p = [(-u*q,h+y) for u,y in reversed(edge[1:])]+[(u*q,h+y) for u,y in edge]
    prism('Upswept transverse arm',p,z,d,'x',1)


def cantilever(x,h,z,span,w):
    p=[(-.16,0),(.31,.004),(.52,.026),(.62,.058),(.66,.093),(.76,.093),
       (.82,.110),(.89,.162),(.965,.171),(1,.191),(1,.246),(.954,.265),
       (.84,.256),(.32,.165),(-.16,.149)]
    prism('Rising cantilever',[(z+u*span,h+y) for u,y in p],x,w,'z',0,3)


seat(0,0,0,.45,.43,.194,1)
arch(.044,.172,.812,.179)
cantilever(0,.192,.06,.68,.178)
for side in (-1,1):
    seat(side*.33,.357,.044,.198,.273,.119)
    cantilever(side*.33,.452,.025,.838,.135)
    seat(side*.33,.671,.786,.221,.231,.138,2)
seat(0,.425,.56,.22,.283,.11)
arch(.565,.508,.941,.152)
cantilever(0,.638,.47,.667,.172)
seat(0,.863,1.05,.24,.239,.134,1)
# Stepped end-grain returns, a recessed cut and the upper bearing shoulders.
for side in (-1,1):
    x = .33 * side
    prism('Bearing shoulder',[(x-.116,.798),(x+.116,.798),(x+.116,.838),
           (x+.095,.853),(x-.095,.853),(x-.116,.838)],.786,.25,'x',1)
    prism('Notched end',[(x-.046,.651),(x+.046,.651),(x+.046,.688),
           (x,.702),(x-.046,.688)],.867,.018,'x',4)
prism('Central saddle', [(-.164,.974),(.164,.974),(.164,1.004),(.144,1.03),
       (-.144,1.03),(-.164,1.004)],1.05,.274,'x',2)
# Export planar cuts only. Rounded high-resolution edges stay editable in the master file.
vertices, faces, tones = [], [], []
for part in parts:
    mesh = part.data
    base = len(vertices)//3
    for vertex in mesh.vertices:
        x,y,z = vertex.co
        vertices.extend(round(v*1000) for v in (x,z,-y))
    mesh.calc_loop_triangles()
    for tri in mesh.loop_triangles:
        faces.extend(base+i for i in tri.vertices)
        tones.append(mesh.polygons[tri.polygon_index].material_index)
# Bake short-range occlusion in face corners so the browser needs neither
# additional textures nor a screen-space pass to shade these tight joints.
coords=[Vector(vertices[i:i+3])*.001 for i in range(0,len(vertices),3)]
tris=[faces[i:i+3] for i in range(0,len(faces),3)]
tree=BVHTree.FromPolygons(coords,tris,all_triangles=True)
occlusion=[]
for tri in tris:
    a,b,c=[coords[j] for j in tri]
    normal=(b-a).cross(c-a).normalized()
    assert normal.length > .99
    tangent=normal.orthogonal().normalized()
    bitangent=normal.cross(tangent)
    for pos in (a,b,c):
        origin=pos.lerp((a+b+c)/3,.16)+normal*.003
        dark=0
        for i in range(32):
            phi=i*2.39996323
            r=sqrt((i+.5)/32)
            ray=normal*sqrt(1.-r*r)+(tangent*cos(phi)+bitangent*sin(phi))*r
            hit=tree.ray_cast(origin,ray,.36)[3]
            if hit is not None:
                dark+=1-hit/.36
        occlusion.append(round(255*(1-.71*dark/32)))
asset = {'palette':colors,'mm':vertices,'tri':faces,'tone':tones,'ao':occlusion}
assert max(faces)<len(vertices)//3 and len(faces)<2100
(root / 'src/campus/ying-bracket.json').write_text(json.dumps(asset,separators=(',',':'))+'\n',encoding='utf-8')
for loc, power in [((-1.3,-2.4,3.2),240),((2.5,-1.3,1.2),72),((.4,1.8,2.2),168)]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    light=bpy.context.object
    light.data.energy = power
    light.data.shape = 'DISK'
    light.data.size = 2
    light.rotation_euler = (Vector((0,-.4,.48))-light.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(1.75,-3.,1.4))
cam=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=1.96
cam.rotation_euler=(Vector((0,-.47,.54))-cam.location).to_track_quat('-Z','Y').to_euler()
scene.camera=cam
bpy.ops.wm.save_as_mainfile(filepath=str(out/'ying-bracket.blend'), compress=True)
bpy.ops.render.render(write_still=True)
print('Bracket parts, vertices, triangles:',len(parts),len(vertices)//3,len(tones))
