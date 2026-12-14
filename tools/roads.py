"""Grade-separated OSM streets, paths, plazas, courts and land cover."""
from source import *
from shapely.ops import substring
import pickle
STREET={'residential','service','busway','primary','trunk','secondary','tertiary','unclassified'}
STREET.update(q+'_link' for q in list(STREET))
PATHS={'footway','pedestrian','cycleway','path','steps','bridleway'}
def width(t):
    k=t['highway'];name=t.get('name','')
    w=floatval(t,'width');n=floatval(t,'lanes')
    if w:return max(min(w,26),.60)
    oneway=t.get('oneway') in ('yes','-1')
    if k in PATHS:
        return dict(footway=1.88,cycleway=2.36,pedestrian=3.6,path=1.44,steps=2.32).get(k,1.5)
    if name=='自强大道':return 7.15
    if name in ('求是大道','学府路','桂园一路','弘毅大道'):return 7.85
    if name=='汉林西路':return 8.45
    if name=='学府东路' and oneway:return 4.9
    if name in ('环山北路','环山南路','珞珈山路','樱园西路','侧船山路'):return 5.85
    if name in ('文体路','樱花大道','人文路'):return 6.90
    if n:return max(n*3.34,3.2)
    if k=='service':return 3.55 if t.get('service') in ('parking_aisle','driveway') else 4.12
    if k.endswith('link'):return 4.3
    if k in ('primary','trunk','secondary'):return 9.6
    return 4.05 if oneway else 6.55
def cleanstreets(t,g,w):
    k=t.get('highway')
    return g.buffer(w/2,quad_segs=4,cap_style='round',join_style='round')
def roadscan():
    roads=[]; major=[];minor=[];trails=[];side=[];courts=[];cross=[];paths=[];squares=[];parking=[];beds=[];wood=[];sports=[];trees=[];passes=[];stepdata=[];names=[];streets={}
    waterlines=[]
    for i,(t,c) in ways.items():
        h=t.get('highway');n=t.get('name','')
        if h in (STREET|PATHS) and i not in SKIPROAD:
            if ('tunnel'in t and t.get('tunnel') not in ('building_passage','no','false')) or (float(t.get('layer',0) or 0)<0 and t.get('tunnel')!='building_passage') or t.get('location')=='underground' or t.get('indoor')=='yes' or t.get('access')=='private' and h=='footway':continue
            if t.get('area')=='yes' and len(c)>3 and c[0]==c[-1]:
                squares.append(geom(i));continue
            w=width(t);line=s.LineString(coords(i))
            if not line.intersects(WORLD):continue
            paved=cleanstreets(t,line,w)
            above=t.get('bridge','no')!='no'
            if above and paved.intersects(water):waterlines.append((i,w,line))
            if t.get('tunnel')=='building_passage':passes.append(paved.buffer(.27))
            if h in STREET:
                minorroad=h=='service' and w<5.5
                (minor if minorroad else major).append(paved)
                if not minorroad:
                    if n not in ('环山北路','环山南路','樱花大道') and i not in (1442751121,1442751122,1442751123,1442751125,1442751126,1442753305,1442753306):
                        side.append(line.buffer(w/2+(1.63 if w<8 else 2.06),quad_segs=4))
                    for j,node in enumerate(c):
                        if node not in crossings:continue
                        x,z=xy[node]
                        a,b=xy[c[max(0,j-1)]],xy[c[min(len(c)-1,j+1)]]
                        heading=math.atan2(b[0]-a[0],b[1]-a[1])
                        cross.append([round(x,2),round(z,2),round(heading,4),w])
                roads.append((i,n,w,line,minorroad,h,t.get('oneway','') in ('yes','-1')))
                if n:streets.setdefault(n,[]).append((i,line))
            else:
                if h=='path' or t.get('surface') in ('dirt','earth','ground','unpaved','fine_gravel'):trails.append(paved)
                else:paths.append(paved)
                if h=='steps' and not above:stepdata.append((i,w,line))
            continue
        if c[0]!=c[-1] or len(c)<4:continue
        if t.get('leisure')=='pitch':
            p=clean(geom(i));sport=t.get('sport','')
            if p.area>20 and p.within(WORLD):courts.append((i,sport,p))
            continue
        if t.get('landuse')=='flowerbed' or t.get('leisure')=='garden' or t.get('natural')=='scrub':beds.append(geom(i))
        if t.get('natural')=='wood' or t.get('landuse')=='forest':wood.append(geom(i))
        if t.get('leisure')=='sports_centre' and not t.get('building'):sports.append(geom(i))
        if t.get('amenity')=='parking' and t.get('parking') not in ('multi-storey','underground') and t.get('location')!='underground' and not 'building' in t:parking.append(geom(i))
        if t.get('place')=='square' or t.get('area:highway') in ('pedestrian','footway','steps'):squares.append(geom(i))
    squares.extend([shape(GATE,-11.55,-82.3,11.55,42.8),shape(GATE,-16.3,39.5,15.8,47.1),
                    shape(YING,-110,-68,108,-34.8),shape(YING,-108,-10,108,9.7),
                    shape(ADMIN,-43,-23,43,10.6),shape(ADMIN,-5.6,16,5.6,32.3),
                    shape(INFO,-42,7.5,42,46),shape(INFO,-45,-19.8,45,10.2)])
    # Keep the grass medians between the divided roadways. Restrict automatic pavements to the outside of the boulevard.
    divider=[i for i,n,w,l,m,h,o in roads if n=='自强大道']
    spine=united([s.LineString(coords(i)).buffer(4.75,quad_segs=4) for i in divider])
    grass=united(beds)
    log('unifying road polygons',len(roads),len(cross),len(stepdata))
    trunk=united(major)
    minor=united(minor)
    areas=united(squares)
    foot=united(paths)
    def trim(g):return area(g.intersection(WORLD))
    def vanish(g,d=.135):
        return g.simplify(d,preserve_topology=True)
    def bedcut(g):return area(g.difference(grass))
    paved=united([trunk,minor])
    # Carriageway edges are vector widths. A narrow granite strip resolves
    # corners cleanly at forks, instead of stacking two z-fighting strips.
    coreRoad=trunk.intersection(s.box(-455,-1475,1800,954))
    rim=coreRoad.buffer(.185,quad_segs=2,join_style='mitre',mitre_limit=1.72)
    walk=united([united(side).difference(spine),areas,foot])
    # Explicit hard surfaces take priority over generalized verge outlines.
    apron=united([p for i,t,p in all_buildings if t.get('building') not in ('roof','carport','grandstand') and p.area>50]).buffer(1.55,quad_segs=1,join_style='mitre')
    toponymy={}
    for n,b in streets.items():
        toponymy[n]=[i for i,l in b]
    deck=united([p for i,sp,p in courts if p.area>45])
    sport=united(sports)
    roadmask=united([paved,foot,united(trails)])
    flat=united([walk,apron,united(parking),paved])
    # Categories are in decreasing drawing priority and are made disjoint during triangulation.
    layers=[
        ('lake',trim(water)),
        ('asphalt',trim(vanish(trunk,.085))),
        ('service',trim(vanish(minor,.14))),
        ('edge',trim(vanish(rim,.085))),
        ('bed',trim(vanish(grass,.1))),
        ('path',trim(vanish(walk,.115))),
        ('cinder',trim(sport)),
        ('dirt',trim(vanish(united(trails),.1))),
        ('parking',trim(vanish(united(parking),.24))),
        ('concrete',trim(vanish(apron,.21))),
        ('woodland',trim(vanish(united(wood),.45)))]
    clean_layers=[]
    for name,g in layers:
        clean_layers.append((name,s.set_precision(area(g),RES)))
    return dict(layers=clean_layers,courts=courts,sports=sport,roads=roads,walk=walk,paths=foot,areas=areas,major=trunk,minor=minor,covered=roadmask,grass=grass,passes=united(passes),bridges=waterlines,steps=stepdata,cross=cross,streets=toponymy,deck=deck)
def getroads(force=False):
    f=cache/'roads.bin'
    if not force and f.is_file():return pickle.loads(f.read_bytes())
    d=roadscan()
    f.write_bytes(pickle.dumps(d))
    log('roads saved',len(d['courts']),len(d['bridges']))
    return d
if __name__=='__main__':
    a=getroads(True)
    for k,v in a['layers']:print(k,round(v.area),s.get_num_coordinates(v))
    print('bridges',[(i,w,round(l.length)) for i,w,l in a['bridges']])