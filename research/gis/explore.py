from pathlib import Path
import os,collections,json,re,sys
import numpy as np
import shapely as S
from pyproj import Transformer
sys.stdout.reconfigure(encoding='utf-8')
D=Path(__file__).resolve().parent
lng0,lat0=114.353,30.535
proj=Transformer.from_crs('EPSG:4326',f'+proj=aeqd +lat_0={lat0} +lon_0={lng0} +ellps=WGS84 +units=m +no_defs',always_xy=True)
def point(lon,lat):
    x,y=proj.transform(lon,lat)
    return (x,-y)
def ll(x,z):
    return proj.transform(x,-z,direction='INVERSE')
raw=json.loads((D/'overpass.json').read_bytes())
lls={e['id']:(e['lon'],e['lat']) for e in raw['elements'] if e['type']=='node'}
xy={k:point(*pt) for k,pt in lls.items()}
nodes={e['id']:e.get('tags') for e in raw['elements'] if e['type']=='node' and e.get('tags')}
ways={e['id']:(e.get('tags',{}),e['nodes']) for e in raw['elements'] if e['type']=='way' and len(e['nodes'])>1}
def coords(i):return [xy[k] for k in ways[i][1]]
def geom(i):
    p=coords(i)
    if len(p)>3 and p[0]==p[-1]:return S.Polygon(p)
    return S.LineString(p)
def info(i,showpoints=False):
    t=ways[i][0];g=geom(i);b=g.oriented_envelope
    spans=np.linalg.norm(np.diff(np.array(b.exterior.coords),axis=0),axis=1)[:2] if b.geom_type=='Polygon' else np.array([b.length,0.])
    print(i, t.get('name',''),t.get('building',t.get('highway','')),t.get('leisure',t.get('sport','')),np.round(g.centroid.coords[0],1),np.round(spans,1),np.round(ll(*g.centroid.coords[0]),7),t.get('height',''),t.get('building:levels',''))
    if showpoints:
        print(t)
        print(np.round(coords(i),1).tolist())
if __name__=='__main__':
    print(raw['osm3s']); print(len(lls),len(nodes),len(ways))
    print('highways',collections.Counter(t.get('highway') for t,_ in ways.values()).most_common(26))
    print('buildings',collections.Counter(t.get('building') for t,_ in ways.values()).most_common(17))
    key='牌坊|樱|珈门|操场|运动场|九一二|九·一二|行政楼|斋舍|樱顶|老图|图书馆|工学院|体育场|自强|求是大道|珞珈山路|文学[院部]|万林|星湖门|文理学部|信息学部|校园南门|鲲鹏|狮子山|珞珈山$'
    for i,(t,c) in ways.items():
        if re.search(key,t.get('name','')) or t.get('leisure')=='track' or t.get('sport')=='athletics':info(i)
    for i,t in nodes.items():
        if re.search(key,t.get('name','')):print('node',i,t.get('name'),np.round(xy[i],2),lls[i])
