"""Derive simplified LoD1 roofs, street lines, sports areas and map features."""
from mesh import *
from pyproj import Transformer
from shapely import STRtree
from functools import lru_cache
import random
ADDITIONAL={953298302,953298303,103940632,*range(1444076090,1444076096),1444076128,1444076129}
EXCLUDE=MANUAL|ADDITIONAL
SLAB={
 103753737:22.9,103753740:27,103751588:22,103752732:26,103753734:14,
 104108001:23,104219274:11.5,306407524:16.6,505746697:70,169548677:29,1389860246:8.4,
 127025729:27.25,953298302:17.9,953298303:17.85,1183572949:34,103752735:18.35,103749307:21.4,
}
# Height and floor overrides for small buildings hidden by tree crowns or
# mistaken for their larger neighbours at the 10 m sampling scale. Roof
# height includes the ridge. Hydraulic laboratory tender HBSJ-202501FJ-012001001.
HILLSIDE={
  103752743:(12.53,2),1383419891:(9.9,2),1382740439:(7.25,2),
  103751600:(12.8,3),1268336182:(10.5,3),1445901385:(5.1,1),
  1445906649:(6.6,1),1446606543:(7.65,2),1493545715:(8.6,2),
}
def roofsource():
    f=data/'cnbh.npz'
    if not f.exists():return lambda *args:0.
    b=np.load(f)
    tr=Transformer.from_crs(int(b['epsg']),4326,always_xy=True)
    h=b['height'];j,i=np.where((h>3)&(h<180))
    x,z=pointarray(*tr.transform(b['left']+10*i,b['top']-10*j))
    pt=s.points(x,z);tree=STRtree(pt)
    def get(p):
        a=tree.query(p,predicate='contains')
        if len(a)<1:a=tree.query(p.buffer(3.2),predicate='intersects')
        if not len(a):return 0
        vals=h[j[a],i[a]]
        return float(np.quantile(vals,.64))
    return get
def pointarray(lon,lat):
    from explore import proj
    x,y=proj.transform(lon,lat)
    return x,-y
def building_class(t,p):
    name=t.get('name','');b=t.get('building','')
    if b in ('roof','carport') or name=='流芳廊':return 5
    if b in ('grandstand','greenhouse','pavilion','sports_hall','sports_centre','bungalow'):return 6
    if b in ('dormitory','International_Students_Dormitory') or re.search(r'舍$|公寓|宿舍|斋$',name):return 1
    if b in ('university','library','hospital','school','kindergarten','college','museum') or re.search(r'学院|研究|中心|书馆|实验|医院|教学|大学|小学|中学',name):return 2
    if b in ('commercial','office','hotel','supermarket','retail'):return 3
    return 0
def dimensions(i,t,typ,p,hsrc):
    if i in HILLSIDE:return *HILLSIDE[i],'local'
    a=p.area
    lv=floatval(t,'building:levels');height=floatval(t,'height')
    if i in SLAB:height=SLAB[i]
    if i==1444077815:height=5.86
    b=t.get('building','')
    typical=[3.08,3.31,3.95,3.89,3.45,3.33,3.95][typ]
    source='tag'
    if not height and lv:height=lv*typical+.43
    if not height:
        source='typology'
        if typ==5:height=3.36 if a<300 else 5.8
        elif typ==6:height=2.15 if b=='grandstand' else (9.4 if a>680 else 4.2)
        elif a<68:height=3.55
        elif b in ('house','bungalow','mansion'):height=7.1
        else:
            predicted=hsrc(p)
            if b=='retail' and a<200:predicted=4
            if predicted>3:
                source='CNBH'
                low=[8,16,9,7,9][typ] if a>254 else 4.5
                maxh=[104,37,48,132,45][typ]
                if university.contains(p.centroid) and typ not in (3,):maxh=34
                height=float(np.clip(predicted,low,maxh))
                if typ==1 and height<20.4:height=19.92
            else:
                height=typical*(2 if a<135 else 4 if a<275 else 6 if typ in (1,0) else 5)
            lv=max(1,round(height/typical));height=typical*lv+.5
    if not lv:lv=max(1,round(height/typical))
    return round(height,2),int(lv),source
def building_features(r,H):
    hs=roofsource()
    models=[];others=[];counts=collections.Counter()
    for i,t,p in all_buildings:
        if i in EXCLUDE:continue
        typ=building_class(t,p)
        h,n,method=dimensions(i,t,typ,p,hs)
        geoms=[p]
        if typ not in (5,6) and p.intersects(r['passes']):
            geoms=list(polys(p.difference(r['passes'])))
        for piece in geoms:
            if piece.area<5:continue
            piece=piece.simplify(.097,preserve_topology=True)
            xz=s.get_coordinates(s.segmentize(piece.exterior,6.7))
            hy=sample(H,*xz.T)
            base=round(float(np.quantile(hy,.6)),2);low=round(float(np.min(hy)-.79),2)
            if typ==5 or h<=6.0:base=round(float(np.max(hy)),2)
            style=typ
            if typ==0 and h>37:style=4
            c=piece.centroid
            # The campus roof palette is based on the building's use and district.
            # Avoid assigning a traditional roof to an entire old residential estate.
            roof=0
            if typ==2 and ((c.y<-140 and c.y>-960 and c.x>80 and c.x<1300) or c.distance(s.Point(-29.1,-76.8))<195):roof=1
            if i in {127025729,1183572949,103749307}:roof=0
            if typ==0 and piece.area>215 and h<26 and i%5==1:roof=2
            if typ==1 and i%5==3:roof=2
            if typ==6 or i in (953298303,1337114127,103752735,1444619752):roof=1
            if i in (1383419891,1445901385,1445906649):roof=0
            q=[i,style,h,n,base,low,roof,rings(piece,2),t.get('name','') if university.contains(c) else '']
            models.append(q);counts[method]+=1;others.append((i,typ,p,base,h))
    log('building masses',len(models),counts)
    return models,others
def flatline(line,d=1):return np.round(s.get_coordinates(line),d).ravel().tolist()
def line_geom(roads):
    # Shared OSM nodes and the foot approaches to the gate. The public map is
    # rendered locally from the same lines used to construct the 3D view.
    out=[]; keys={};nodeset=collections.defaultdict(set);xx=[]
    for i,n,w,l,m,h,o in roads:
        for key in ways[i][1]:nodeset[key].add(i)
    for i,n,w,l,m,h,o in roads:
        cleaned=l.intersection(WORLD)
        for arc in lines(cleaned):
            if arc.length<.3:continue
            out.append([i,n,round(w,2),int(m),int(o),flatline(arc)])
        if m:continue
        for key in ways[i][1]:
            if len(nodeset[key])>=2 and key not in keys:
                # Suppress paint at junctions. Degree two continuations have
                # no extra geometry and therefore need no separator.
                degree=sum(1+(key not in (ways[k][1][0],ways[k][1][-1])) for k in nodeset[key])
                if degree>=3:
                    keys[key]=1;xx.append([*np.round(xy[key],1),round(w,1)])
    return out,xx
def sports(r,H):
    pitches=[]
    for i,sport,p in r['courts']:
        if p.area<65 or sport not in ('soccer','basketball','volleyball','tennis','badminton','pickleball','swimming'):continue
        if i in (84245486,570831591,570834623,664756696):continue
        q=p.oriented_envelope
        edges=np.diff(np.array(q.exterior.coords),axis=0)
        lengths=np.linalg.norm(edges,axis=1);u=edges[np.argmax(lengths)]
        az=math.atan2(u[0],u[1])
        if az>pi/2:az-=pi
        if az<-pi/2:az+=pi
        x,z=q.centroid.coords[0]
        if max(lengths)>50 and sport not in ('soccer','swimming'):continue
        pitches.append([i,sport,*np.round([x,z],2),round(az,5),float(round(min(lengths),2)),float(round(max(lengths),2))])
    return pitches
def bridges(r,H):
    spans=[]
    for i,w,l in r['bridges']:
        if l.length>800 or not l.intersects(CORE):continue
        steps=s.get_coordinates(l.segmentize(2.5))
        h=sample(H,*steps.T)
        u=np.linspace(0,1,len(steps))
        ramp=np.linspace(h[0],h[-1],len(steps))+.87*np.sin(u*pi)
        if i==1495928520:ramp[:]=31.25
        elif i in [122625902,1495928519]:
            phase=1-u if i==122625902 else u
            ramp=h[0]*(1-phase)+31.25*phase+.39*np.sin(pi*phase)
        a=np.round(np.c_[steps,np.maximum(h+.085,ramp if i in (1495928520,122625902,1495928519) else ramp+.085)],2)
        spans.append([i,w,a.tolist()])
    return spans
def features(r,H):
    buildings,other=building_features(r,H)
    roads,junctions=line_geom(r['roads'])
    squares=[rings(p.simplify(.31)) for p in polys(r['areas'].intersection(CORE)) if p.area>150]
    grass=[rings(p.simplify(.14)) for p in polys(r['grass'].intersection(CORE)) if p.area>26]
    watermap=[rings(p.simplify(.66)) for p in polys(water)]
    areas={k:[rings(p.simplify(.33)) for p in polys(g)] for k,g in campuses.items()}
    pitches=sports(r,H)
    track=[flatline(geom(i).exterior,2) for i in (1382740445,1382683958,737191905,737191895)]
    grandstands=[[i,flatline(geom(i).exterior,2)] for i in [1445854281,1445854289,1447522300,1445859797,1445859799,1491524638]]
    foot=[flatline(g) for i,(t,c) in ways.items() if t.get('highway') in ('footway','path','steps','pedestrian','cycleway') and not t.get('area')=='yes' and not t.get('tunnel')=='yes' and i not in SKIPROAD for g in [s.LineString(coords(i))] if g.intersects(CORE)]
    othersteps=[[i,w,flatline(l,2)] for i,w,l in r['steps'] if l.length>2 and l.intersects(CORE) and l.length<60]
    b=bridges(r,H)
    from parking import bays
    slots=bays(r,H)
    gateS=s.Polygon([world(GATE,x,z) for x,z in ((-11.52,-80),(11.52,-80),(11.52,43),(-11.52,43))])
    custom=[[i,rings(p,1)] for i,t,p in all_buildings if i in EXCLUDE and t.get('building')!='grandstand']
    obj=dict(parking=slots,buildings=buildings,roads=roads,junctions=junctions,paths=foot,crossings=r['cross'],beds=grass,squares=squares,water=watermap,campuses=areas,
             pitches=pitches,tracks=track,stands=grandstands,custom=custom,bridge=b,steps=othersteps,gate=rings(gateS),
             origin=[114.353,30.535],projection='AEQD WGS84',source='© OpenStreetMap contributors, ODbL 1.0 · GEDTM30 · CNBH-10m')
    compress('atlas.bin',stringify(obj))
    log('map data',len(roads),'roads,',len(foot),'foot paths',len(squares),'squares,',len(pitches),'pitches',len(b),'bridges')
    return obj
if __name__=='__main__':
    a=features(getroads(),getheights())
    print('campus height stats',np.percentile([q[2] for q in a['buildings']],[5,25,50,75,90,95,99]))
