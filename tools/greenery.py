"""Locate trees from the open canopy-height map, plus planted rows.
Also bake two soft light masks, ground contact and a metre-scale walking graph.
"""
from features import *
from scipy.spatial import cKDTree
import cv2
def canopy_map():
    g=np.load(data/'canopy.npz')
    tr=Transformer.from_crs(4326,3857,always_xy=True)
    xs,zs=np.arange(MINX,MAXX+1),np.arange(MINZ,MAXZ+1)
    # The reprojection is smooth over this 3 km block. Use a dense 32 m grid
    # for remap coordinates and evaluate it at every destination pixel.
    XX,ZZ=np.meshgrid(xs[::32],zs[::32]);U,V=tr.transform(*ll(XX,ZZ))
    I=(U-g['x0'])/g['res'];J=(g['y0']-V)/g['res']
    from scipy.interpolate import RectBivariateSpline
    def up(a):return RectBivariateSpline(zs[::32],xs[::32],a,kx=2,ky=2)(zs,xs).astype('float32')
    return cv2.remap(g['h'],up(I),up(J),cv2.INTER_LINEAR)
def grow(a,r,H):
    rng=random.Random(766169)
    rdm=rng.random
    N,W=MAXZ-MINZ+1,MAXX-MINX+1
    def blank():return np.zeros((N,W),np.uint8)
    cover=canopy_map()
    # Keep ground cover in a second image for colour modulation on forest floors.
    cv2.imwrite(str(cache/'canopy-warp.png'),to_u8(cover.astype(float)*12))
    built=blank();openSpace=blank();hard=blank()
    for i,t,p in all_buildings:fill(built,p,1)
    for p in [r['major'],r['minor'],r['paths'],r['deck'],water,r['sports'],stadia]:fill(hard,p,1)
    # Farther back than the columns, on either side of the old library.
    clearings=[shape(YING,-109,-108,110,3.6),shape(ADMIN,-43,-49,42,33),shape(GATE,-12.1,-84,12.1,47),shape(INFO,-45,-21,45,51),
        shape(GYM,-36,-16,35,22),shape(STAND,-24,-7,25,7),
        s.box(211,461,311,647),s.box(243,850,285,890),s.box(160,590,194,650),
        geom(1495639562).buffer(-2),geom(1472534529),geom(1443573669),
        shape((725.23,-819.25,.1385),-20,16,20,40.2),shape((899.51,-704.08,-1.4567),-10,26,10,45),
        shape((440.6,-430,0),-54,-45,34,42)]
    for p in clearings:fill(openSpace,p)
    fixed=(cv2.dilate(built,np.ones((5,5),np.uint8))|openSpace|hard)
    invalid=(cv2.dilate(fixed,np.ones((3,3),np.uint8)))
    fill(invalid,r['areas']);fill(invalid,r['walk'])
    campus=raster(university)
    woods=raster(dict(r['layers'])['woodland'])
    maskwalk=raster(r['walk'])
    broad=raster(r['major'])
    can=cv2.GaussianBlur(cover,(0,0),1.42).astype(float)
    grid=collections.defaultdict(list)
    trees=[]
    def place(x,z,height,kind=0,priority=0,space=4.2):
        u,v=int(round(x-MINX)),int(round(z-MINZ))
        if u<3 or v<3 or u>=W-3 or v>=N-3:return False
        if priority<2 and (fixed[v,u] or (priority<1 and invalid[v,u])):return False
        if priority==1 and broad[v,u]:return False
        if priority==2 and (built[v,u] or hard[v,u]):return False
        # Preserve openings at footpaths and key lines of sight.
        if 374<x<680 and -810<z<-678:
            xx,zz=local(YING,x,z)
            if -109<xx<109 and 0<zz<20 and min(abs(xx-m) for m in (-54,0,55))<3.9:return False
        if 702<x<830 and -630<z<-515:
            xx,zz=local(ADMIN,x,z)
            if abs(xx)<18 and zz>0:return False
        if 212<x<309 and 416<z<476 and abs(x-259.)<10:return False
        k,l=math.floor(x/7),math.floor(z/7)
        for ii in range(k-1,k+2):
            for jj in range(l-1,l+2):
                for xc,zc,sp in grid.get((ii,jj),()):
                    if (x-xc)**2+(z-zc)**2<min(7.,(sp+space)*.5)**2:return False
        grid[k,l].append((x,z,space))
        trees.append([round(x,1),round(z,1),round(max(4.4,min(24.8,height)),1),kind])
        return True
    # Characteristic camphor avenues and Yoshino cherries. OSM supplies the
    # centre lines, the side offsets / spacing / species are landscape design.
    for side in [-1,1]:
        for z in np.arange(40.,-80,-6.72):
            if abs(z+24.5)<2.7:continue
            x,wz=world(GATE,side*(13.25+rdm()*.57),z+rdm()*.91)
            place(x,wz,9.6+2.9*rdm(),0,3,4.7)
        for z in np.arange(48.,-87,-7.85):
            x,wz=world(GATE,side*(19.77+2.1*rdm()),z+rdm()*2.4)
            place(x,wz,12.2+rdm()*5.1,0,1,5.4)
    for name,f in FIELDS.items():
        if name in ('september','bamboo'):
            if name=='bamboo':
                for x in np.arange(216,310,7.1):
                    for z in (455.5,650.45):
                        place(x,z+rdm(),8.3+rdm()*4,0,1)
                for x in (205.1,324.7):
                    for z in np.arange(466,640,8.3):
                        if 531<z<577 and x>300:continue
                        place(x+rdm()*.54,z,10+rdm()*3.5,0,1)
            else:
                for dx in [-1,1]:
                    for z in np.arange(-39,42,7.15):
                        x,wz=world(f,dx*(72.55+rdm()*2.1),z)
                        place(x,wz,9.2+rdm()*5,0,1)
    for i,name,w,line,minor,h,oneway in sorted(r['roads'],key=lambda a:(a[1]!='樱花大道',a[1]!='自强大道',a[4])):
        if minor or not line.intersects(CORE) or not name or line.length<16 or h=='trunk':continue
        cherry=name=='樱花大道'
        important=name in ('学府路','汉林西路','自强大道','求是大道','桂园路','弘毅大道','桂园一路','樱花大道','求是一路','求是二路','科技路','星湖路','文体路','樱园西路')
        for side in (-1,1):
            spacing=5.68 if cherry else 7.85 if important else 10.34
            for d in np.arange(3.4,line.length-2.8,spacing):
                if not important and rdm()<.32:continue
                c=line.interpolate(d);p=line.interpolate(d+1.)
                norm=math.hypot(p.x-c.x,p.y-c.y)
                shift=side*(w/2+(1.44 if cherry else 2.03)+rdm()*.72)/max(.08,norm)
                x=c.x+(p.y-c.y)*shift;z=c.y-(p.x-c.x)*shift
                if not MINX+3<x<MAXX-3 or not MINZ+3<z<MAXZ-3:continue
                h0=can[round(z-MINZ),round(x-MINX)]
                if not campus[round(z-MINZ),round(x-MINX)] and h0<2.1 and rdm()<.63:continue
                if cherry:
                    place(x,z,6.75+rdm()*2.4,2,1,4.3)
                else:place(x,z,max(h0*.88,8.15+rdm()*4.36),int(rdm()>.81),1,4.93)
    log('avenue trees',len(trees))
    # Detect clumps using a staggered, jittered approximately 6 m lattice. The
    # local maximum in each cell selects height; this is not a surveyed tree list.
    density=cv2.dilate(cover,np.ones((5,5),np.uint8))
    for j,v in enumerate(range(4,N-4,6)):
        for u in range(4+3*(j%2),W-4,6):
            if not (woods[v,u] or campus[v,u] or density[v,u]>2):continue
            du,dv=int(rdm()*5-2.5),int(rdm()*5-2.5)
            vx=v+dv;ux=u+du
            if invalid[vx,ux]:continue
            zi=MINZ+vx+rdm()-.5;xi=MINX+ux+rdm()-.5
            ch=can[vx,ux]
            hi=max(ch*.96,float(density[vx,ux])*.88)
            wooded=woods[v,u] or (xi>600 and xi<1520 and -480<zi<-80)
            if hi<2.5 and rdm()>(.73 if wooded else .158 if campus[v,u] else 0.):continue
            if ch<3.3 and not wooded and not campus[v,u] and rdm()<.55:continue
            if ch<1.9 and not wooded and rdm()<.41:continue
            kind=1 if rdm()<.19 else 0
            if 280<xi<696 and -780<zi<-575 and rdm()<.098:kind=2
            ht=max(hi,9.6+rdm()*4.45 if wooded else 6.6+rdm()*4.76)
            place(xi,zi,ht if kind!=2 else 6.41+rdm()*2.35,kind,0,4.5)
    # The four wings enclose small landscaped gardens, open at the centre.
    # Add trees here last so the sampling elsewhere is independent of them.
    before=len(trees)
    rng=random.Random(936)
    for side in (-1,1):
        for u,v,h in ((20.95,4.1,7.3),(22.5,-2.4,8.25),(19.8,-8.1,7.46),
                      (22.7,-13.8,9.9),(19.4,-20.2,8.8),(21.4,-26.4,8.5),
                      (23.9,-33,6.2),(15.1,-36,11.4),(6.8,-36.1,8.9)):
            px,pz=world(ADMIN,side*u,v)
            place(px,pz,h,0,2,4.8)
        for u,v,h in ((20.8,24.5,9.9),(25.7,26.6,7.6),(29.7,23,9.3),
                      (34,28.9,9.25),(38.4,24.3,11.6),(42.8,26.6,7.4),
                      (45.3,33.7,11.1),(48.4,27.9,9.2)):
            px,pz=world(ADMIN,side*u,v)
            place(px,pz,h,1 if u==29.7 else 0,2,4.35)
    # Photographs from above the south stand show blossoming trees at the
    # junction with Renwen Road. Use the two actual curbs as guides.
    for tree in trees:
        x,z,h,k=tree
        if 824<x<864 and -595<z<-402 and rng.random()<.84:
            tree[2]=round(6.8+rng.random()*2.4,1);tree[3]=2
    for i in (103938248,1443545627):
        lane=next((g for k,n,w,g,*_ in r['roads'] if i==k),None)
        if lane is None:continue
        for d in np.arange(2,lane.length-1,5.8):
            c=lane.interpolate(d)
            for dx in (-5.24,5.24):
                place(c.x+dx,c.y,7.3+1.35*rng.random(),2,2,4.2)
    log('additional trees near administration',len(trees)-before)
    log('all canopy',len(trees))
    return trees,cover,built
def lighting(trees,a,can,built):
    # Soft, far-field grounding outside the real-time shadow frustum. Stored
    # in RGB as visibility, undirected ambient contact and late sun visibility.
    W,N=MAXX-MINX+1,MAXZ-MINZ+1
    ao=np.zeros_like(can);daily=ao.copy();dusk=ao.copy()
    for i,style,h,n,base,low,roof,poly,name in a['buildings']:
        if style==5:continue
        p=s.Polygon(poly[0],poly[1:])
        if not p.is_valid:p=clean(p)
        for dst,shift in [(daily,(.66,-.57)),(dusk,(-1.72,.62))]:
            dx,dz=shift
            h=min(70,h)
            for j in range(1,6):
                fill(dst,p,220,x0=MINX-dx*h*j/5,z0=MINZ-dz*h*j/5)
    for x,z,h,k in trees:
        u,v=round(x-MINX),round(z-MINZ)
        rr=max(2,round(min(6.8,h*.381)))
        cv2.circle(ao,(u,v),rr,175,-1)
        cv2.circle(daily,(round(u+.41*h),round(v-.39*h)),rr,193,-1)
        cv2.ellipse(dusk,(round(u-1.42*h),round(v+.45*h)),(int(rr*1.52),rr),-18.,0,360,181,-1)
    ao=cv2.GaussianBlur(np.maximum(ao,can*6),(0,0),2.8)
    ao=np.maximum(ao,cv2.GaussianBlur(built*251,(0,0),2.0))
    daily=cv2.GaussianBlur(daily,(0,0),1.76)
    dusk=cv2.GaussianBlur(dusk,(0,0),2.29)
    mask=cv2.merge((255-dusk,255-ao,255-daily))
    cv2.imwrite(str(out/'ambient.jpg'),mask,[cv2.IMWRITE_JPEG_QUALITY,86])
    log('ambient atlas',mask.shape)

def costs(r,a,trees,H):
    # 0 is hard obstacle. 10..76 indicate route cost per metre. For first
    # person manual motion the range above zero is freely walkable.
    C=np.full((MAXZ-MINZ+1,MAXX-MINX+1),52,np.uint8)
    for n,p in reversed(r['layers']):
        if n=='lake':continue
        fill(C,p,dict(asphalt=16,service=14,edge=15,bed=74,path=11,cinder=13,dirt=15,parking=20,concrete=20,woodland=72)[n])
    fill(C,r['areas'],11)
    fill(C,r['deck'],15)
    fill(C,r['paths'],10)
    fill(C,stadia,13)
    fill(C,water,0)
    for i,w,L in r['bridges']:fill(C,L.buffer(w/2),11)
    for i,style,h,n,base,low,roof,poly,name in a['buildings']:
        if style==5 or i==1444077815:continue
        fill(C,s.Polygon(poly[0],poly[1:]),0)
    for i,t,p in all_buildings:
        if i in EXCLUDE and i not in (1389860246,1445859797,1445859799,1445854281,1445854289,1447522300,1491524638,664756697):
            fill(C,p,0)
    for x,z,rotation,car in a.get('parking',[]):
        if car:fill(C,shape((x,z,rotation),-.94,-2.21,.94,2.21),0)
    fill(C,shape(GATE,-11.5,-83.5,11.5,42.5),10)
    fill(C,shape(GATE,-2.87,-55.2,2.87,-18.1),0)
    for x in (-6.9875,-3.795,3.795,6.9875):fill(C,shape(GATE,x-.54,-1.77,x+.54,1.77),0)
    for x in (-53.8,0,54.9):fill(C,shape(YING,x-1.78,-51,x+1.78,14),10)
    fill(C,shape(YING,-4,-65.32,4,-49),10)
    fill(C,shape(YING,-96,-42.6,106,-39.5),11)
    fill(C,shape(ADMIN,-17.3,2.0,17.3,9.9),0)
    fill(C,shape(ADMIN,-45,18.95,45,31.15),0)
    for sg in (-1,1):
        line=[(sg*15.,18.),(sg*15.,22.),(sg*3.48,22.),(sg*3.38,25.85),(sg*6,28.52),(sg*7.4,28.52),(sg*11.,30.92),(sg*11.6,34)]
        fill(C,s.LineString([world(ADMIN,u,v) for u,v in line]).buffer(1.17),10)
        fill(C,shape(ADMIN,sg*6.84-1.26,1,sg*6.84+1.26,10),10)
    for x,z,h,k in trees:
        u,v=int(round(x-MINX)),int(round(z-MINZ))
        C[v,u]=0
    compress('walking.bin',C.tobytes())
    cv2.imwrite(str(cache/'walking.png'),to_u8(C.astype(float)*3.3))
def get_all(a=None,regen=True):
    r=getroads();H=getheights()
    if a is None:a=json.loads(gzip.decompress((out/'atlas.bin').read_bytes()))
    f=cache/'trees.json'
    if regen or not f.exists():
        trees,can,built=grow(a,r,H)
        f.write_bytes(stringify(trees))
        g=np.array(trees); seq=np.lexsort((g[:,0],g[:,1]))
        pts=np.rint((g[seq,:2]-[MINX,MINZ])*10).astype('<u2')
        meta=np.c_[np.rint(g[seq,2]*10),g[seq,3]].astype('uint8')
        compress('groves.bin',pts.T.tobytes()+meta.T.tobytes())
    else:
        trees=json.loads(f.read_bytes());can=canopy_map();built=np.zeros_like(can)
        for i,t,p in all_buildings:fill(built,p)
    if '--keep-atlas' not in sys.argv:lighting(trees,a,can,built)
    costs(r,a,trees,H)
if __name__=='__main__':get_all(regen='--reuse' not in sys.argv)
