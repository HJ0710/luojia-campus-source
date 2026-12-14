"""Generate a continuous elevation field. All calibrated pads and grade controls
are modelling assumptions in metres. The output is not engineering survey data.
"""
from source import *
from roads import getroads
from scipy.interpolate import PchipInterpolator
DX=2.
axisX=np.arange(MINX,MAXX+1,DX)
axisZ=np.arange(MINZ,MAXZ+1,DX)
X,Z=np.meshgrid(axisX,axisZ)
def raw_height():
    raw=np.load(data/'gedtm.npz'); d=raw['dem'].astype('float64')
    # GEDTM is pixel-centred. Suppress isolated residual roof peaks, without
    # smoothing away Luojia Hill or filling the East Lake basin.
    a=nd.gaussian_filter(d,.86);b=nd.gaussian_filter(d,1.46)
    terrain=(.58*a+.42*b)-np.maximum(a-b,0)*.21
    lon,lat=ll(X,Z)
    return nd.map_coordinates(terrain,[(raw['top']-lat)/raw['res'],(lon-raw['left'])/raw['res']],order=3,mode='nearest')
def sample(y,x,z,order=1):
    return nd.map_coordinates(y,[(np.atleast_1d(z)-MINZ)/DX,(np.atleast_1d(x)-MINX)/DX],order=order,mode='nearest')
def fade(t):
    a=np.clip(t,0,1);return a*a*(3-2*a)
def apply(y,mask,target):y[:]+=mask*(target-y)
def grade(H,r):
    # Longitudinal grade profiles interpolate terrain and platform control
    # points. Avoid humps at every overhanging tree and at tall housing blocks.
    stamps=np.zeros_like(H);weight=stamps.copy();radius=stamps.copy()
    for i,name,width,curve,minor,h,oneway in r['roads']:
        if minor or curve.length<3.2 or not curve.intersects(CORE.buffer(50)):continue
        L=curve.length
        pts=s.get_coordinates(s.line_interpolate_point(curve,np.linspace(0,L,2+int(L/1.45))))
        x,z=pts.T
        val=sample(H,x,z)
        if L>14:val=nd.gaussian_filter1d(val,11.,mode='nearest')
        def profile(t,pairs):
            a,b=np.array(pairs).T
            return PchipInterpolator(a,b)(np.clip(t,a[0],a[-1]))
        conf=.65
        if name=='自强大道':
            val=profile(-z+x*.24,[(120,26.6),(144,27.2),(221,29.3),(306,30.4),(403,32.4),(465,33.3),(513,33.8),(565,35.15),(625,36.15)]);conf=3
        if name in ('汉林西路','学府东路') or i==1383203262:
            val=profile(-z, [(-23,26.95),(24,25.25),(70,25.7),(125,27.04),(135,27.24)]);conf=2.5
        if name=='求是大道':
            val=profile(z+x*.047,[(29,26.98),(86,29.0),(188,30.3),(259,31.85),(320,33.34),(380,34.2)]);conf=2.8
        if name in ('求是一路','求是二路'):
            val=profile(z,[(318,33.6),(432,33.15),(487,33.4),(536,34.4 if name=='求是一路' else 33.8),(580,34.38 if name=='求是一路' else 33.75),(661,34.56),(730,33.50),(880,33.5)]);conf=2.2
        if name=='学府路':
            val=profile(x,[(358,36.3),(455,35.5),(504,38.10),(584,44.92),(691,49.7),(728,50.3),(809,50.3),(850,51.9)]);conf=2.7
        if name=='桂园路':
            val=profile(x,[(-17,31.2),(121,30.75),(212,32.4),(283,36.75),(335,37.2),(386,39.75)]);conf=2.
        if name=='文体路':
            val=profile(x,[(378,36.6),(447,37.95),(549,40.6),(646,42.95),(665,43.4),(688,46.35),(713,50.1)]);conf=2.7
        if name=='樱花大道':
            val=profile(x+.27*(-z-672),[(349,36.56),(385,42.35),(424,47.57),(466,52.08),(499,53.5),(633,53.5),(747,50.34),(860,51.15)]);conf=3.55
        if name=='人文路':val=profile(-z,[(560,51.90),(680,49.4),(795,51.25)]);conf=2.6
        if name=='东湖南路':val=21.7+.48*np.sin(.009*x);conf=2.6
        if name=='科技路':
            val=profile(-z,[(154,32.1),(314,34.4),(410,34.6),(535,36.35)]);conf=2.4
        if name=='环山南路':
            val=profile(x,[(550,64.5),(679,72.6),(899,77.7),(1130,80.5),(1383,76.3),(1560,72.5)]);conf=2.2
        if name=='环山北路':
            val=profile(x,[(550,64.5),(680,65.6),(810,61.5),(855,59.1),(981,64.3),(1133,72.6),(1299,77.4),(1442,74.3),(1560,72.5)]);conf=2.1
        if name=='珞珈山路' and i in (103639121,1480172613):
            val=profile(z,[(-490,35.5),(-406,38.75),(-318,44.61),(-224,49.69),(-146,49.7),(-25,44.7),(5,38.79)]);conf=2
        J=np.rint((z-MINZ)/DX).astype(int);I=np.rint((x-MINX)/DX).astype(int)
        ok=(I>=0)&(J>=0)&(I<H.shape[1])&(J<H.shape[0])
        ij=(J[ok],I[ok])
        np.add.at(weight,ij,conf)
        np.add.at(stamps,ij,np.broadcast_to(val,ok.shape)[ok]*conf)
        np.add.at(radius,ij,(width*.5+1.25)*conf)
    valid=weight>0
    smooth=nd.gaussian_filter(weight,2.35)
    center=nd.gaussian_filter(stamps,2.35)/np.maximum(smooth,1.e-5)
    R=nd.gaussian_filter(radius,2.35)/np.maximum(smooth,1.e-5)
    D,N=nd.distance_transform_edt(~valid,return_indices=True)
    base=center[tuple(N)]
    fall=1-fade((D*DX-R[tuple(N)]+1.7)/16.5)
    # Relax the quantized nearest-neighbour profile particularly at bends.
    for sigma in (1.25,1.45,1.85):
        base=nd.gaussian_filter(base*fall,sigma)/np.maximum(.001,nd.gaussian_filter(fall,sigma))
    apply(H,nd.gaussian_filter(fall,1.6),base)
def maskpatch(H,P,y,blend=10):
    lx,lz,hx,hz=P.bounds
    i=max(0,int((lx-MINX-blend-7)/DX));j=max(0,int((lz-MINZ-blend-7)/DX))
    a=H[j:int((hz-MINZ+blend+7)/DX),i:int((hx-MINX+blend+7)/DX)]
    if not a.size:return
    m=np.zeros(a.shape,np.uint8);fill(m,P,1,i*DX+MINX,j*DX+MINZ,DX)
    d=nd.distance_transform_edt(~m.astype(bool))*DX;apply(a,1-fade(d/blend),y)
def patch(H,ank,x0,z0,x1,z1,blend,value=None):
    # Run local calculations only on a bounding rectangle.
    ax,az,rot,datum=ank[:4]
    radius=max(abs(x0),abs(z0),abs(x1),abs(z1))*1.48+blend+4
    sel=np.s_[max(0,int((az-radius-MINZ)/DX)):int((az+radius-MINZ)/DX),max(0,int((ax-radius-MINX)/DX)):int((ax+radius-MINX)/DX)]
    u,v=local(ank,X[sel],Z[sel])
    dx=np.maximum(0,np.maximum(x0-u,u-x1));dz=np.maximum(0,np.maximum(z0-v,v-z1))
    target=datum if value is None else value(u,v) if callable(value) else value
    apply(H[sel],1-fade(np.hypot(dx,dz)/blend),target)
def pads(H,r):
    for i,sport,p in r['courts']:
        if p.area<75 or p.intersects(stadia) or sport in ('athletics','swimming') or p.area>15500:continue
        x,z=p.centroid.coords[0];h=sample(H,x,z)[0]
        maskpatch(H,p.buffer(.85),h,8.6)
    for i,h,b in [(103751588,34.30,14),(169548677,35.1,18),(103752732,34.4,10.5),(103753734,36.3,12.0),(1495639562,38,10.5),(306407524,33.5,10.2),(505746697,31.20,13.2),(953298302,25.65,11.7),(953298303,25.65,12.1)]:
        p=geom(i).buffer(4.3 if i!=169548677 else 6.25,quad_segs=3)
        maskpatch(H,p,h,b)
    maskpatch(H,geom(1443573669),36.30,8.)
    maskpatch(H,geom(1444076093).buffer(4.8),53.40,15.)
    maskpatch(H,geom(103940632).buffer(5.1),50.65,12.)
    patch(H,(725.23,-819.25,.1385,53.4),-22,14,22,40,8,lambda u,v:np.interp(v,[14,28.44,31.15,40.7],[53.38,53.38,52.61,52.61]))
    patch(H,(899.51,-704.08,-1.4567,50.65),-32,24,31,40,9)
    patch(H,(440.6,-430,0,34.4),-46,-43,-17,40,7.5)
    patch(H,(168.85,618.77,1.5707963,33.5),-14,10,-6,23,8)
    patch(H,(-257.889,591.491,1.5707963,31.2),-12,14,-3,27,7)
    maskpatch(H,geom(1444044387),25.65,7.5)
    maskpatch(H,geom(1472534529),34.30,10.)
    maskpatch(H,geom(1442863289),35.1,11.0)
    patch(H,(260.4,878.2,0,33.5),-19,-22,22,11,17)
    patch(H,(-257.9,591.5,0,31.20),-28,-26,32,29,14)
    patch(H,(277.65,-376.25,-.229,34.3),-48,-4,48,24,18)
    patch(H,(364.95,-291.55,-1.781,35.1),-54,-23,60,14.5,11)
    patch(H,GATE,-13.1,-63.6,13.1,44.2,18)
    patch(H,INFO,-65,-91,62,44,35,lambda u,v:33.15+.63*fade((-v-20)/70))
    patch(H,INFO,-47.3,-20.7,47.3,49,17.2)
    patch(H,GYM,-37,-15,37,24,13)
    patch(H,(259.1,685.,0,34.55),-72,-19,72,19,19)
    for name,f in FIELDS.items():
        if name=='september':continue
        margin={'bamboo':1.9,'engineering':2.7,'osmanthus':2.4}[name]
        p=oval(f,margin)
        if name=='bamboo':
            p=s.box(210.2,462.1,307.4,644.3)
        maskpatch(H,p,f[3],15.5)
    # Keep a level lane at the outside of the information campus grandstand.
    patch(H,STAND,-22,-7,22,6,5.9,lambda u,v:32.6+1.80*fade((3.1-v)/6.55))
    patch(H,STAND,-26,4.34,26,17,2.7)
    # Cherry Avenue, dormitory stairs, rooftop and library terrace are separate
    # playable surfaces. The terrain stays just below the masonry.
    patch(H,YING,-110,-92,109,19,28,lambda u,v:np.interp(v,[-95,-66,-50.6,-46,-41,-37,-27,-14,-9.4,0,9.7,21],[71.01,71.08,71.06,69.02,68.97,68.96,64.21,60.1,58.46,55.23,53.49,53.50]))
    patch(H,YING,-32,-106,31,-64,13,71.04)
    # Nine-twelve stadium is cut into the saddle below the old college.
    q=FIELDS['september']
    p=united([geom(1382740445),oval(q,1.16)])
    maskpatch(H,p,43.0,14.3)
    def admin_grade(u,v):
        yy=np.interp(v,[-53,-23,-13,-8,-1,2,10,19.5,22.7,26.7,32],[52.72,52.55,50.25,50.20,50.26,50.25,50.30,50.30,46.22,44.23,43])
        yy=np.where((np.abs(u)<16.7)&(v<-.58),np.interp(v,[-22,-6,-2.3,-.58],[52.67,52.62,50.24,50.20]),yy)
        cut=np.interp(np.abs(u),[0,11.5,15,20,25,32,38,44,48.0],[30.95,31.1,31.9,32.7,34.3,37.7,41.35,46.4,49.45])
        ramp=43+np.clip((cut-v-.35)*.52,0,2.15)
        ramp+=np.maximum(0,50.3-(43+np.clip((cut-v-.35)*.52,0,2.15)))*fade((cut-v-4.7)/np.maximum(2.3,cut-24))
        return np.where((v>19.5)&(np.abs(u)>16),ramp,yy)
    patch(H,ADMIN,-44.5,-48,44.5,49,12.9,admin_grade)
    patch(H,ADMIN,-49,10.1,49,18.97,4.,50.30)
    maskpatch(H,oval(q,.78),43.,1.7)
    # Water is horizontal. Shore transitions remain outside the lake polygon.
    for i,p in waters.items():
        if p.is_empty:continue
        h={20174744:19.50,20202472:19.95,103751593:33.98,295111844:30.65,1443606750:34.98,122747058:19.50}.get(i)
        if h is None:h=sample(H,*p.representative_point().coords[0])[0]-.5
        maskpatch(H,p.buffer(1.05),h,8.0 if i==20174744 else 4.3)
    center=(1115,-215)
    for k,t in nodes.items():
        if t.get('name')=='珞珈山' and t.get('ele')=='118.5':center=xy[k]
    summit=np.hypot(X-center[0],Z-center[1]);peak=sample(H,*center)[0]
    H+=(118.5-peak)*np.exp(-(summit/63)**2)
    return H
def getheights(force=False,r=None):
    file=cache/'elevation.npy'
    if not force and file.exists():return np.load(file)
    if r is None:r=getroads()
    H=raw_height()
    log('base DTM',H.shape,H.min(),H.max())
    grade(H,r)
    log('grade complete')
    H=pads(H,r);np.save(file,H.astype('float32'))
    log('pad heights',H.min(),H.max())
    return H
if __name__=='__main__':
    H=getheights(True)
    for a in [GATE,YING,ADMIN,INFO,STAND,GYM,*FIELDS.values()]:
        u=np.zeros(10);v=np.array([-70,-41,-22,-8,0,10,18,27,33,45])
        print(a[:2],np.round(sample(H,*world(a,u,v)),2))
    cv2.imwrite(str(cache/'heights.png'),cv2.applyColorMap(to_u8((H-12)*2.45),cv2.COLORMAP_TURBO))
