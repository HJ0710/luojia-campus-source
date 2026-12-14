"""Turn the public campus model into a height-only input for a Slurm job.

No map tags, photographs, machine details, or other projects are copied.
The fixed grid covers the same extent and pixels as public/survey/ambient.jpg.
"""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import cv2
import numpy as np

ROOT=Path(__file__).resolve().parents[2]
DATA=ROOT/'public'/'survey'
WORK=ROOT/'research'/'gis'/'work'
# Absolute roof levels in metres, approximated from the custom models.
ROOFS={
    103940629:84,255651925:84,169548677:62,103751588:56,103752732:53,
    103753734:50,103753737:92,103753740:77,103940632:69,104108001:54,
    104219274:46,306407524:50,505746697:101,953298302:44,953298303:44,
    1058069940:38,1383419887:60,1383419888:60,1389860246:33.9,
    1480400146:42,1488493449:79,1492683408:63,1492683409:63,
    1444076090:75,1444076093:65,
    **{i:73 if i<1389536028 else 69.2 for i in range(1389536025,1389536032)}
}

def prepare(destination):
    cv2.setNumThreads(1)
    height_file=WORK/'elevation.npy'
    if not height_file.exists():
        raise SystemExit('Missing elevation.npy. Run tools/mesh.py --update first.')
    h=np.load(height_file,allow_pickle=False,mmap_mode='r')
    if h.shape!=(1633,1441): raise ValueError('Unexpected DEM extent')
    M,N=3265,2881
    ground=np.empty((M,N),dtype=np.uint16)
    ground[::2,::2]=np.rint(h*100)
    ground[::2,1::2]=np.rint((h[:,1:]+h[:,:-1])*50)
    ground[1::2]=((ground[::2][:-1]+ground[::2][1:]+1)//2)
    opaque=ground.copy()
    def roof(rings,alt):
        contours=[np.rint(np.asarray(r)+[960,1920]).astype('i') for r in rings]
        l,t,w,d=cv2.boundingRect(contours[0])
        x,z=max(l,0),max(t,0)
        roi=opaque[z:min(t+d,M),x:min(l+w,N)]
        if not roi.size or l+w<=0 or t+d<=0:return
        mask=np.zeros_like(roi)
        cv2.fillPoly(mask,contours,round(alt*100),offset=(-x,-z))
        np.maximum(mask,roi,out=roi)
    a=json.loads(gzip.decompress((DATA/'atlas.bin').read_bytes()))
    for i,kind,height,_,y,_,_,poly,_ in a['buildings']:
        if kind!=5:roof(poly,y+height)
    for ident,poly in a['custom']:roof(poly,ROOFS.get(ident,65))
    for cx,cz,theta,car in a.get('parking',[]):
        if not car:continue
        c,s=np.cos(theta),np.sin(theta)
        outline=[[cx+u*c+v*s,cz-u*s+v*c] for u,v in [(-.89,-2.1),(.89,-2.1),(.89,2.1),(-.89,2.1)]]
        roof([outline],ground[round(cz+1920),round(cx+960)]*.01+1.48)
    for cx in (199.,318.84):
        roof([[[cx-3.63,673],[cx+3.63,673],[cx+3.63,697.7],[cx-3.63,697.7]]],61.8)
    # Rounded foliage crowns. Top and bottom are encoded separately so the
    # distant low sun can filter through the space below a canopy.
    crown=np.zeros_like(ground)
    tree_bytes=gzip.decompress((DATA/'groves.bin').read_bytes())
    count=len(tree_bytes)//6
    xy=np.frombuffer(tree_bytes,dtype='<u2',count=count*2).reshape(2,-1)
    heights=np.frombuffer(tree_bytes,dtype='u1',offset=count*4,count=count)
    lut={}
    for cx,cz,h in zip(*np.rint(xy*.1).astype('int32'),heights):
        h=int(h)*10
        radius=max(2,min(7,round(h*.0035)))
        if radius not in lut:
            z,x=np.mgrid[-radius:radius+1,-radius:radius+1]
            r2=(x*x+z*z)/(radius+.12)**2
            lut[radius]=np.where(r2<1,.7+.3*np.sqrt(np.maximum(0.,1-r2)),0).astype(np.float32)
        if radius<=cz<M-radius and radius<=cx<N-radius:
            roi=crown[cz-radius:cz+radius+1,cx-radius:cx+radius+1]
            np.maximum(roi,(lut[radius]*h).astype('uint16'),out=roi)
    dst=destination.resolve()
    dst.parent.mkdir(exist_ok=True,parents=True)
    np.savez_compressed(dst,ground=ground,opaque=opaque,crown=crown)
    print('Input',dst.name,'pixels',N,M,'SHA256',hashlib.sha256(dst.read_bytes()).hexdigest())

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--out',type=Path,default=WORK/'surface.npz')
    prepare(p.parse_args().out)
