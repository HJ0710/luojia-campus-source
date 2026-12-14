"""Read a frozen public map extract. Local coordinates are metres east and south."""
from pathlib import Path
import sys, os, time, collections, re, math, json
from math import sin,cos,pi
import xml.etree.ElementTree as ET
import numpy as np
import shapely as s
from shapely.affinity import affine_transform
from shapely.ops import polygonize
from scipy import ndimage as nd
import cv2
root=Path(__file__).resolve().parent.parent
data=root/'research'/'gis'
cache=data/'work'
out=root/'public'/'survey'
for d in [cache,out]: d.mkdir(exist_ok=True,parents=True)
sys.path.insert(0,str(data))
from explore import xy,nodes,ways,coords,geom,ll,point
MINX,MINZ,MAXX,MAXZ=-960,-1920,1920,1344
WORLD=s.box(MINX,MINZ,MAXX,MAXZ)
CORE=s.box(-420,-1330,1600,918)
RES=.05
clock=time.monotonic()
def log(*args):print('%6.2f'%(time.monotonic()-clock),*args,flush=True)
def polys(g):
    if g.is_empty:return
    if g.geom_type=='Polygon':yield g
    elif hasattr(g,'geoms'):
        for sub in g.geoms:yield from polys(sub)
def lines(g):
    if g.is_empty:return
    if g.geom_type in ('LineString','LinearRing'):yield g
    elif hasattr(g,'geoms'):
        for sub in g.geoms:yield from lines(sub)
def clean(g):
    if g.is_empty:return s.Polygon()
    return s.make_valid(g) if not g.is_valid else g
def united(items):
    parts=[g for item in items for g in polys(clean(item))]
    if not parts:return s.Polygon()
    return s.union_all(parts,grid_size=RES)
def area(g):return united([g])
def combine(w):
    if not w:return s.Polygon()
    joined=s.line_merge(s.MultiLineString(w))
    return united(polygonize(joined))
def relation_geom(members,get_coords):
    shell=combine([get_coords(i) for i,role in members if role!='inner'])
    holes=combine([get_coords(i) for i,role in members if role=='inner'])
    if holes.is_empty:return shell
    return area(shell.difference(holes))
def members(r):
    return [(int(a.get('ref')),a.get('role')) for a in r.findall('member') if a.get('type')=='way']
def tags(el):return {x.get('k'):x.get('v') for x in el.findall('tag')}
def records():
    relations={};crossings={}
    for name in ['north','south']:
        elm=ET.parse(data/(name+'.osm')).getroot()
        for r in elm.findall('relation'):
            typ=tags(r)
            if typ.get('type') not in ('multipolygon','boundary','site'):continue
            i=int(r.get('id')); m=members(r)
            if m and all(a in ways for a,_ in m):relations[i]=(typ,m)
        for n in elm.findall('node'):
            k=int(n.get('id'))
            if len(n) and k in xy:
                t=tags(n)
                if t.get('highway')=='crossing' or 'crossing' in t:crossings[k]=t
    return relations,crossings
def lake():
    elm=ET.parse(data/'lake.osm').getroot()
    p={int(n.get('id')):point(float(n.get('lon')),float(n.get('lat'))) for n in elm.findall('node')}
    w={int(a.get('id')):[p[int(n.get('ref'))] for n in a.findall('nd')] for a in elm.findall('way')}
    return relation_geom(members(elm.find('relation')),w.get)
relations,crossings=records()
def rel(i):return relation_geom(relations[i][1],coords)
campuses={i:rel(i) for i in (7728026,20349097,20349098) if i in relations}
university=united(campuses.values())
waters={i:area(geom(i)).intersection(WORLD) for i,(t,c) in ways.items() if t.get('natural')=='water' and c[0]==c[-1] and (i not in (1476740535,103940154))}
waters[20174744]=lake().intersection(WORLD)
waters[20202472]=rel(20202472).intersection(WORLD)
water=united(waters.values())
def floatval(t,k,default=0):
    raw=t.get(k,'')
    n=re.search(r'[0-9]+(?:\.[0-9]+)?',raw)
    return float(n.group()) if n else default
def rings(p,digits=1):
    return [np.round(np.asarray(x.coords)[:-1],digits).tolist() for x in [p.exterior,*p.interiors]]
def transform(x,z,rot,g):
    c,d=cos(rot),sin(rot)
    return affine_transform(g,[c,d,-d,c,x,z])
def world(anchor,x,z):
    a,b,r=anchor[:3]
    return (a+cos(r)*x+sin(r)*z,b-sin(r)*x+cos(r)*z)
def local(anchor,x,z):
    a,b,r=anchor[:3]
    return (cos(r)*(x-a)-sin(r)*(z-b),sin(r)*(x-a)+cos(r)*(z-b))
def shape(anchor,x0,z0,x1,z1):return transform(*anchor[:3],s.box(x0,z0,x1,z1))
# OSM way ID -> x, z, rotation about Three.js Y, ground level of model origin.
GATE=(-29.1,-76.8,-.9066,25.5)
YING=(514.70,-750.50,.231215636,55.81)
ADMIN=(757.91846,-546.13609,-3.03245610,53.10)
INFO=(259.286,395.029,-.002416,33.15)
STAND=(312.357,551.914,-1.571982,32.60)
GYM=(369.563,551.164,-1.5717,34.40)
# Running-track centres (x,z,yaw,elevation,half of straight,inner radius,lanes).
FIELDS={
    'september':(743.80,-667.68,.1293,43,42.195,36.50,8),
    'bamboo':(259.9,551.4,-.004,32.60,42.195,36.50,8),
    'osmanthus':(202.4,-591.3,.162,30.45,40.00,35.10,8),
    'engineering':(909.80,-1201.10,.109,24.4,42.195,36.50,8),
}
def oval(f,extra=0):
    x,z,yaw,_,length,r,n=f
    return transform(x,z,yaw,s.LineString([(0,-length),(0,length)]).buffer(r+n*1.22+extra,quad_segs=32))
stadia=united([oval(f,1.70) for f in FIELDS.values()])
MANUAL={
    1389860246, # gate
    103753737,1389536025,1389536026,1389536027,1389536028,1389536029,1389536030,1389536031,255651925,103940629,1488493449,1393746474,
    103753740,1383419887,1383419888,1492683408,1492683409,
    1445859797,1445859799,1445854281,1445854289,1447522300,1491524638,
    104108001,664756697,104219274,
    103751588,103752732,103753734,169548677,306407524,505746697,1480400146,1058069940,
}
SKIPROAD={1382747092,1382747093,1382747094,1382747095,1382747096,1382747097,1382747099,1382747100,1382747101,1443573670,1443573671,1443573672,1443573673,1444035482,1443586571,1444035477,1444035493,*range(1446613773,1446613777),*range(1445877075,1445877085)}
def model_areas():
    skip=set()
    for i,(t,m) in relations.items():
        if 'building' not in t: continue
        p=rel(i)
        if p.is_empty:continue
        skip.update(k for k,_ in m)
        outer=next(k for k,role in m if role!='inner')
        for q in polys(p):
            if q.area>5 and q.intersects(WORLD):yield outer,{**ways[outer][0],**t},q
    for i,(t,c) in ways.items():
        if (i in skip or 'building' not in t or t['building'] in ('no','construction','ruins') or c[0]!=c[-1] or len(c)<4):continue
        for p in polys(clean(geom(i))):
            if p.area>4 and p.intersects(WORLD):yield i,t,p
all_buildings=list(model_areas())
def to_u8(x):return np.clip(x,0,255).astype(np.uint8)
def fill(arr,g,val=1,x0=MINX,z0=MINZ,unit=1.,padding=0):
    def pts(r):
        a=(np.array(r.coords)-[x0,z0])*(16/unit)
        return np.rint(a).astype('int32')
    if padding:g=g.buffer(padding,quad_segs=3)
    for p in polys(g):
        if p.area>.001:
            cv2.fillPoly(arr,[pts(b) for b in [p.exterior,*p.interiors]],val,shift=4)
def raster(g,unit=1.,pad=0):
    a=np.zeros((round((MAXZ-MINZ)/unit)+1,round((MAXX-MINX)/unit)+1),np.uint8)
    fill(a,g,unit=unit,padding=pad)
    return a
if __name__=='__main__':
    log('crossings',len(crossings),'buildings',len(all_buildings))
    for k,v in campuses.items():print(k,round(v.area),v.bounds)
    for k,v in waters.items():
        if not v.is_empty:print(k,round(v.area),v.bounds)
    print('manually replaced',sorted(MANUAL.difference([i for i,_,_ in all_buildings])))
    print([(i,round(p.area)) for i,t,p in all_buildings if i in MANUAL])