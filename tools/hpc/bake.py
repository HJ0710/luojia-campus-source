"""Optional offline terrain lighting, designed for a Slurm V100.

Inputs are three single-channel centimetre grids in NPZ format. There is no
network access. A tile and halo stay on the selected torch device. Results are
uint8 RGB visibility masks, not rendered photos. A CPU draft uses fewer rays.
"""
from pathlib import Path
import argparse
import hashlib
import math
import os
import time
import numpy as np
import torch


def load_grid(handle,name,row0,row1,col0,col1):
    a=handle[name]
    if a.dtype!=np.uint16 or a.shape!=(3265,2881):
        raise ValueError(name+' has incorrect dimensions or type')
    return a[row0:row1,col0:col1].copy()


def offsets(angle,radii):
    prev=(0,0)
    for t in radii:
        dx,dz=round(t*math.cos(angle)),round(t*math.sin(angle))
        if (dx,dz)==prev:continue
        prev=dx,dz
        yield dx,dz,math.hypot(dx,dz)


@torch.inference_mode()
def shade(floor,opaque,leaf,device,quality,tile,rect):
    # "draft" is a quick validation of the data flow, "full" is the V100 bake.
    full=quality=='full'
    beam=(np.r_[np.arange(1,81),np.arange(81,185,2),np.arange(185,310,4)] if full else
          np.r_[np.arange(1,39,2),np.arange(39,90,4),np.arange(90,188,8)])
    dome=(np.r_[np.arange(1,13),np.geomspace(13,94,16)] if full else [1,3,5,8,13,21,32,52])
    bundles=((-1,-.5,0,.5,1) if full else (0,))
    directions=32 if full else 8
    reach=math.ceil(max(beam))+1
    h,w=floor.shape
    x0,z0,x1,z1=rect
    result=np.empty((z1-z0,x1-x0,3),dtype='uint8')
    start=time.monotonic()
    # Keep absolute world coordinates in metres to match the WebGL light.
    # End padding is only used outside the complete 2.88 x 3.264 km domain.
    for r in range(z0,z1,tile):
        n=min(tile,z1-r)
        a,b,c,d=r-reach,r+n+reach,x0-reach,x1+reach
        def block(grid):
            src=grid[max(0,a):min(h,b),max(0,c):min(w,d)]
            padded=np.pad(src,((max(0,-a),max(0,b-h)),(max(0,-c),max(0,d-w))),mode='edge')
            return torch.from_numpy(padded.astype('float32')).to(device).mul_(.01)
        base=block(floor)
        roof=block(opaque)
        tree=block(leaf)
        top=base+tree
        bole=base+tree*.33
        def at(matrix,dx=0,dz=0):
            i,j=reach+dz,reach+dx
            return matrix[i:i+n,j:j+x1-x0]
        y=at(base)+.18
        # Solid-angle horizon over many azimuths. Light passing through leaves
        # attenuates with a lower opacity than that of a masonry facade.
        sky=torch.zeros_like(y)
        for index in range(directions):
            horizon=torch.zeros_like(y)
            for dx,dz,dist in offsets((index+.5)*math.tau/directions,dome):
                solid=(at(roof,dx,dz)-y)/dist
                soft=(at(top,dx,dz)-y)/dist
                torch.maximum(horizon,torch.maximum(solid,soft.clamp_(max=1.42)*.58),out=horizon)
            sx=horizon.square()
            sky.add_(sx/(1+sx))
        sky=1.-(sky/directions).clamp_(0,1)
        def sun(sx,sy,sz):
            altitude=sy/math.hypot(sx,sz)
            accum=torch.zeros_like(y)
            for offset in bundles:
                shadow=torch.zeros_like(y)
                for dx,dz,dist in offsets(math.atan2(sz,sx)+offset*.028,beam):
                    ray=y+dist*(altitude+offset*.017)
                    radius=.62+dist*.013
                    solid=((at(roof,dx,dz)-ray)/radius+.5).clamp_(0.,1.)
                    foliage=((at(top,dx,dz)-ray)/radius+.5).clamp_(0.,1.)
                    low=((ray-at(bole,dx,dz))/radius+.5).clamp_(0.,1.)
                    torch.maximum(shadow,torch.maximum(solid,foliage*low*.69),out=shadow)
                accum.add_(shadow)
            return 1.-accum/len(bundles)
        day=sun(-.72,1.,.67)
        dusk=sun(.94,.405,-.36)
        values=torch.stack((day,sky,dusk),dim=2).mul_(255.).round_().to(torch.uint8)
        result[r-z0:r-z0+n]=values.cpu().numpy()
        print(f'{r-z0+n}/{z1-z0} rows, {time.monotonic()-start:.1f}s',flush=True)
    return result


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--input',type=Path,default=Path('surface.npz'))
    p.add_argument('--output',type=Path,default=Path('light.npz'))
    p.add_argument('--device',choices=['cpu','cuda'],default='cuda')
    p.add_argument('--quality',choices=['draft','full'],default='full')
    p.add_argument('--tile',type=int,default=192)
    p.add_argument('--crop',type=int,nargs=4,metavar=('X0','Z0','X1','Z1'))
    args=p.parse_args()
    if args.device=='cuda' and (not torch.cuda.is_available() or not os.getenv('SLURM_JOB_ID')):
        p.error('GPU mode must run inside the allocated compute job.')
    if not 16<=args.tile<=1024:p.error('tile height must be 16..1024')
    torch.set_num_threads(1 if args.device=='cpu' else 2)
    if args.device=='cuda':print('GPU',torch.cuda.get_device_name(0),flush=True)
    x0,z0,x1,z1=args.crop or [0,0,2881,3265]
    if not (0<=x0<x1<=2881 and 0<=z0<z1<=3265):p.error('crop outside domain')
    l=max(0,x0-320);u=max(0,z0-320)
    digest=hashlib.sha256(args.input.read_bytes()).hexdigest()
    with np.load(args.input,allow_pickle=False) as inputs:
        grids=[load_grid(inputs,name,u,z1+320,l,x1+320) for name in ('ground','opaque','crown')]
    image=shade(*grids,args.device,args.quality,args.tile,(x0-l,z0-u,x1-l,z1-u))
    if not np.isfinite(image).all():raise ValueError('Non-finite result')
    output=args.output
    tmp=output.with_suffix('.tmp.npz')
    np.savez_compressed(tmp,rgb=image,source_hash=digest,quality=args.quality,
                        rectangle=[x0,z0,x1,z1],device=args.device)
    tmp.replace(output)
    print('Complete',output.name,image.shape,'visibility',image.mean(axis=(0,1)),flush=True)
    if args.device=='cuda':print('Peak allocated MiB',torch.cuda.max_memory_allocated()/1048576)

if __name__=='__main__':main()