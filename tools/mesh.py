"""Constrained TIN for the entire campus with shared boundaries at junctions."""
from relief import *
import triangle
import struct,gzip
def compress(name,b):
    raw=gzip.compress(b,compresslevel=7,mtime=0)
    (out/name).write_bytes(raw)
    log(name,'%.2f MiB'% (len(raw)/(1024*1024)))
def stringify(obj):return json.dumps(obj,separators=(',',':'),ensure_ascii=False).encode()
def make_tin(r,H):
    # Node ALL boundaries together after centimetric snapping, so a bend,
    # a median and a branch meet at a shared vertex without surface overlap.
    layers=r['layers']
    linework=[g.boundary for n,g in layers if not g.is_empty]+[WORLD.boundary]
    for key,f in FIELDS.items():linework.append(oval(f,.4).boundary)
    linework.extend([shape(GATE,-12,-61,12,42).boundary,shape(INFO,-46,-20,46,47).boundary,
                     shape(ADMIN,-48,10,48,19).boundary,shape(YING,-110,8,110,18).boundary])
    merged=s.union_all(linework,grid_size=RES)
    # Introduce extra points on long road edges. Renode after snap to eliminate
    # micro-intersections in the input to Shewchuk's constrained triangulator.
    merged=s.union_all(s.get_parts(s.segmentize(merged,5.8)),grid_size=RES)
    ed,feat=s.get_coordinates(s.get_parts(merged),return_index=True)
    edge_idx=np.flatnonzero(np.diff(feat)==0)
    corner=np.array([MINX,MINZ])
    q=np.rint((ed-corner)/RES).astype(np.int32)
    log('boundaries noded',len(q),len(edge_idx))
    # Adaptive sampling. Flat urban roofs and dense path networks need fewer
    # sites, hill slopes use a finer lattice. One metre near landmark stairs.
    curv=np.hypot(*np.gradient(nd.gaussian_filter(H,1)))
    curv2=np.abs(nd.laplace(H))
    dist=raster(water,unit=DX).astype(bool)
    rr,cc=np.indices(H.shape,dtype=np.int32)
    detail=(X>=-225)&(X<=935)&(Z>=-942)&(Z<=905)
    sub=(X>=-460)&(X<=1640)&(Z>=-1450)&(Z<=944)
    essential=(curv>.18)|(curv2>.055)
    every=np.where(detail,np.where(essential,2,3),np.where(sub,np.where(essential,3,5),7))
    every=np.where(curv2>.15,1,every)
    each=((rr%every)==0)&((cc%every)==0)&~dist
    g=np.c_[X[each],Z[each]]
    extra=[(g-corner)/RES]
    for a,box,spacing in [(ADMIN,(-50,-18,50,48),.94),(YING,(-110,-57,110,21),1.45),(STAND,(-26,-9,26,10),1.05),(GATE,(-16,-89,16,-58),2.3)]:
        x0,z0,x1,z1=box;u,v=np.meshgrid(np.arange(x0,x1,spacing),np.arange(z0,z1,spacing))
        x,z=world(a,u.ravel(),v.ravel())
        extra.append((np.c_[x,z]-corner)/RES)
    inp=np.concatenate([q,np.rint(np.concatenate(extra)).astype(np.int32)])
    v,reverse=np.unique(inp,axis=0,return_inverse=True)
    reverse=reverse.ravel()
    edges=np.c_[reverse[edge_idx],reverse[edge_idx+1]].astype(np.int32)
    edges=edges[edges[:,0]!=edges[:,1]]
    log('input',len(v),'sites,',len(edges),'constraints')
    mesh=triangle.triangulate({'vertices':v.astype('float64'),'segments':edges},'pQ')
    u=mesh['vertices'];idx=mesh['triangles']
    log('constrained',len(u),'vertices,',len(idx),'faces')
    err=np.abs(u-np.rint(u)).max()
    if err>1.e-5:log('additional vertices',err,len(u)-len(v))
    pos=np.rint(u).astype('int32')*RES+corner
    mid=pos[idx].mean(axis=1)
    codes=np.full(len(mid),len(layers),dtype=np.uint8)
    for code,(_,p) in enumerate(layers):
        if p.is_empty:continue
        ii=np.flatnonzero(codes==len(layers))
        s.prepare(p)
        ok=s.contains_xy(p,mid[ii,0],mid[ii,1])
        codes[ii[ok]]=code
    y=sample(H,*pos.T)
    # Lock water vertices independent of triangulation density.
    for i,p in waters.items():
        if p.is_empty:continue
        minx,minz,maxx,maxz=p.bounds
        sub=np.flatnonzero((pos[:,0]>=minx-.2)&(pos[:,0]<=maxx+.2)&(pos[:,1]>=minz-.2)&(pos[:,1]<=maxz+.2))
        near=p.buffer(.12,quad_segs=1)
        s.prepare(near)
        hit=sub[s.contains_xy(near,*pos[sub].T)]
        h=sample(H,*p.representative_point().coords[0])[0]
        y[hit]=h
    for name,f in FIELDS.items():
        shape1=oval(f,.52)
        s.prepare(shape1)
        y[s.contains_xy(shape1,*pos.T)]=f[3]
    # Lock the four corners of low thresholds to avoid a protruding face.
    for a,x0,z0,x1,z1,h in [(GATE,-12.4,-61,12.4,42,25.50),(ADMIN,-48,10,48,19.5,50.30),(INFO,-46,-20,46,47,33.15),(YING,-109,9.6,110,18.74,53.50)]:
        x,z=local(a,*pos.T)
        y[(x>=x0)&(x<=x1)&(z>=z0)&(z<=z1)]=h
    # At the three vaulted passages, let the stair mesh be the walking surface.
    u,v=local(YING,*pos.T)
    for center,hi in [(-53.79,-41.26),(-.05,-37.29),(54.88,-39.08)]:
        region=(np.abs(u-center)<4.2)&(v>=hi-1.0)&(v<9.5)
        stair=np.interp(v,[hi,-27,-20,-14,-9.3,0,9.5],[68.85,64.25,62.07,60,58.37,55.34,53.2])
        y[region]=np.minimum(stair[region],y[region])
    u,v=local(ADMIN,*pos.T)
    # Beneath the south stand masonry. Leave a thin margin below concrete treads.
    x=np.abs(u+.56)
    region=(x<15.7)&(v>=19.7)&(v<=32.)
    top=np.interp(x,[0,3.8,5,8,11,14.5,16],[46.1,46.1,46.1,47,48.12,49.49,50.2])
    y[region]=np.minimum(y[region],np.where(v>25.93,43,top)[region])
    # Recess the earth behind the undercroft. The arched doors are
    # at v=25.56, under the UPPER landing and behind the outer wall.
    undercroft=(x<4.90)&(v>23.10)&(v<27.46)
    y[undercroft]=np.minimum(y[undercroft],42.84)
    # Store coordinates in z-major order and faces as local vertex differences.
    h=np.rint(y*100).astype(np.int32)
    xz=np.rint((pos-corner)/RES).astype(np.int32)
    seq=np.lexsort((xz[:,0],xz[:,1]));inv=np.empty_like(seq)
    inv[seq]=np.arange(len(seq))
    idx=inv[idx]
    labels=[n for n,_ in layers]+['grass']
    # Signed cross product: counter-clockwise in the XY plane maps to -Y in XZ.
    a,b,c=pos[seq][idx].transpose(1,0,2)
    det=(b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(b[:,1]-a[:,1])*(c[:,0]-a[:,0])
    valid=np.abs(det)>1.e-6;idx[det>0]=idx[det>0][:,[0,2,1]]
    idx=idx[valid];mid=mid[valid];codes=codes[valid]
    # Tiles and materials are sorted on disk. The runtime binds contiguous
    # ranges of the same buffer to a tile without copying per-tile positions.
    cell=480
    tx=np.floor((mid[:,0]-MINX)/cell).astype('int32')
    tz=np.floor((mid[:,1]-MINZ)/cell).astype('int32')
    key=tx+tz*6+codes.astype(np.int32)*64
    order=np.lexsort((idx[:,0],key))
    idx=idx[order];key=key[order];codes=codes[order]
    tiles,counts=np.unique(key,return_counts=True)
    meta=dict(minX=MINX,minZ=MINZ,maxX=MAXX,maxZ=MAXZ,res=RES,axis=[114.353,30.535],cell=cell,
        positions=len(seq),faces=len(idx),classes=labels,tiles=tiles.tolist(),counts=counts.tolist(),fields=FIELDS)
    vb=np.stack([xz[seq,0],xz[seq,1],h[seq]])
    # Difference encoding improves gzip compression, especially on level plazas.
    vd=np.diff(vb,axis=1,prepend=0).astype('<u2')
    diffs=np.stack([np.diff(idx[:,0],prepend=0),idx[:,1]-idx[:,0],idx[:,2]-idx[:,0]])
    bits=2 if np.max(np.abs(diffs))<=32767 else 4
    meta['ib']=bits;ib=diffs.astype('<i'+str(bits))
    header=stringify(meta);header+=b' '*(-len(header)%4)
    payload=struct.pack('<I',len(header))+header+vd.tobytes()+b' '*(-vd.nbytes%4)+ib.tobytes()
    compress('relief.bin',payload)
    np.savez(cache/'ground.npz',pos=pos[seq].astype('float32'),h=h[seq].astype('float32')/100,idx=idx.astype('int32'),codes=codes)
    log('materials',dict(zip(labels,np.bincount(codes).tolist())))
    print('TIN tiles:',len(tiles),'vertices per sq km:',round(len(seq)/WORLD.area*1e6),'degenerate faces',sum(~valid))
if __name__=='__main__':
    r=getroads()
    make_tin(r,getheights('--update' in sys.argv,r))
