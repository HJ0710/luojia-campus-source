"""Sparse parking along mapped lots; no speculative through traffic."""
from source import *
from relief import sample

def bays(r,H):
    rng=np.random.default_rng(7812)
    parking=dict(r['layers'])['parking']
    buildings=s.STRtree([p for i,t,p in all_buildings if t.get('building')!='roof'])
    reserved=[r['covered'],water]
    for mask in reserved:s.prepare(mask)
    positions=[]
    for part in polys(parking):
        center=part.centroid
        if part.area<106 or not CORE.contains(center):continue
        if min(center.distance(s.Point(x,z))for x,z in [(-31,-79),(236,-421),(740,-666),(238,555),(-159,622),(396,-728)])>345:continue
        rect=part.minimum_rotated_rectangle
        pts=s.get_coordinates(rect)
        edges=pts[1:]-pts[:-1]
        lengths=np.linalg.norm(edges,axis=1)
        if min(lengths)<4.58:continue
        idx=np.argmax(lengths)
        ux,uz=edges[idx]/lengths[idx]
        vx,vz=-uz,ux
        length,width=max(lengths),min(lengths)
        if width<14.95:
            rows=[(0.,1)] if width<8.4 else [(-width/2+2.91,1)]
        else:
            rows=[(-width/2+2.98,1),(width/2-2.98,-1)]
            if width>28:rows.extend([(2.66,1),(-2.66,-1)] if width>31.82 else [(0.,-1)])
        s.prepare(part)
        for v,sign in rows:
            n=math.floor((length-.95)/2.68)
            for j in range(n):
                u=(j-(n-1)/2)*2.68
                x=rect.centroid.x+u*ux+v*vx;z=rect.centroid.y+u*uz+v*vz
                a=-math.atan2(uz,ux)+(0 if sign>0 else pi)
                geom=shape((x,z,a),-1.14,-2.26,1.14,2.26)
                if not part.covers(geom) or any(mask.intersects(geom) for mask in reserved) or buildings.query(geom,predicate='intersects').size:continue
                pts=s.get_coordinates(geom)
                heights=sample(H,*pts.T)
                if max(heights)-min(heights)>.42:continue
                # Lane markings cover all accepted stalls. Some stalls stay empty.
                car=0 if rng.random()<.46 else int(rng.choice([1,1,2,3,4,5,6,7]))
                if rng.random()<.44:a+=pi
                positions.append([round(x,2),round(z,2),round(a,5),car])
    log('parking bays',len(positions),'vehicles',sum(p[-1]!=0 for p in positions))
    return positions
