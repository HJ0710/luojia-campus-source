// Run with node scripts/ying-check.mjs. All distances below use the site's local metres.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {isMainThread, parentPort, Worker} from 'node:worker_threads';
import * as T from 'three';
import {yingHeightAt, YING_SITE} from '../src/campus/ying.js';
import {decodeGeography, surveyFiles} from '../src/terrain-decode.js';
import {createSampler} from '../src/terrain-data.js';

const landmark = '老斋舍与老图书馆';
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const close = (a, b, tolerance = 1e-4) => Number.isFinite(a) && Math.abs(a - b) < tolerance;
const round = n => Number.isFinite(n) ? +n.toFixed(4) : n;

// Use the actual worker handler, transferable buffers, factory decoder and fallback.
// Node has no 2D canvas. Both builds use the normal headless material swatches.
if (!isMainThread) {
  globalThis.self = {postMessage: (data, transfer) => parentPort.postMessage(data, transfer)};
  await import('../src/landmark-worker.js');
  parentPort.on('message', data => self.onmessage({data}));
}

class LandmarkThread extends Worker {
  constructor() {
    super(new URL(import.meta.url));
    this.on('message', data => this.onmessage?.({data}));
    this.on('messageerror', error => this.onmessageerror?.(error));
    this.on('error', error => this.onerror?.({message:error.stack, preventDefault(){}}));
  }
}

async function run() {
  const hook = registerHooks({resolve(id, context, next) {
    if (!id.endsWith('?worker&inline')) return next(id, context);
    return {shortCircuit:true, url:'data:text/javascript,export default class { constructor(){ return new globalThis.Worker() } }'};
  }});
  const {initNavigation, YING} = await import('../src/navigation.js');
  const {uvToWorld, localXY} = await import('../src/geo.js');
  const {buildNav} = await import('../src/path.js');
  const {modelFactory} = await import('../src/models.js');
  hook.deregister();

  const raw = {};
  for (const name of surveyFiles) {
    const folder = ['relief','overview'].includes(name) ? 'terrain' : 'survey';
    raw[name] = readFileSync(new URL(`../public/${folder}/${name}.bin`, import.meta.url));
  }
  const {tin, atlas, cost} = decodeGeography(raw);
  const {header:h} = tin, width = h.maxX-h.minX+1, depth = h.maxZ-h.minZ+1;
  const grid = (x,z) => Math.round(z-h.minZ)*width + Math.round(x-h.minX);
  const nav = {cost,width,depth,grid, at:(x,z)=>cost[grid(x,z)]||0,
    px:n=>h.minX+n%width, pz:n=>h.minZ+Math.floor(n/width)};
  const world = {tin,nav,fields:h.fields,atlas,ground:createSampler(tin),visualUpdates:[]};
  initNavigation(world);
  const router = buildNav(world);
  const point = (u,v) => {
    const [x,z] = uvToWorld(YING,u,v);
    return {x,z};
  };
  const walk = (u,v) => world.walkable(...uvToWorld(YING,u,v));
  const height = (u,v) => world.elevation(...uvToWorld(YING,u,v))-YING.y;
  const paths = [
    {name:'鸣岗门', x:-53.79, levels:[15.21,12.70,-.39,-9.66,-14.55,-20.95,-27.61,-41.26,-44.82,-49.52,-51.90]},
    {name:'志德门', x:-.05, levels:[12.41,9.69,0,-9.30,-13.97,-20.29,-27.04,-37.29,-43.90,-48.74,-63.83,-66.61]},
    {name:'如丰门', x:54.88, levels:[12.42,9.68,.36,-8.97,-13.38,-19.59,-26.47,-39.08,-43.04,-47.93,-50.40]},
  ];
  const elevations = [-2.31,-2.31,0,3.30,4.785,6.93,9.075,13.365,13.365,15.345,15.345,16.83];
  const counts = [0,0,14,20,9,13,13,26,0,12,0,9];
  const stairProbes = [];
  for (const {name,x,levels} of paths) {
    const start = point(x,levels[0]-.25), end = point(x,levels[10]+.26);
    const route = router.route(start,end);
    check(route?.length>=2, `${name} route missing`);
    let length = 0;
    for (let i=1; i<(route?.length??0); i++) {
      const a = route[i-1], b = route[i];
      check(Number.isFinite(router.segment(a,b,'deck')), `${name} route crossed an obstacle`);
      check(Math.abs(localXY(YING,b.x,b.z)[0]-x)<3.5, `${name} route used a different gate`);
      length += Math.hypot(a.x-b.x,a.z-b.z);
    }
    check(length<1.15*Math.hypot(start.x-end.x,start.z-end.z), `${name} route detoured`);
    let samples=0, maxSlope=0, blockedSamples=0, firstBlocked, firstDiscontinuity;
    for (let i=1; i<levels.length; i++) {
      const u = name==='志德门' && i>=9 ? .49 : x;
      const z0=levels[i-1], z1=levels[i], y0=elevations[i-1], y1=elevations[i];
      const landing = i>=4 && i<=6 ? .86 : 0;
      const rise = y1-y0, run = z0-z1-landing;
      check(close(yingHeightAt(u,z1),y1), `${name} wrong elevation at z=${z1}`);
      for (const offset of [-1,0,1]) {
        const count = Math.ceil((z0-z1)/.05);
        let previous=y0;
        for (let j=1; j<=count; j++) {
          // Keep the world-to-local round trip just inside the final boundary.
          // The exact local endpoint is independently checked above.
          const z = j===count ? z1+1e-6 : z0-(z0-z1)*j/count, px=u+offset;
          const actual=height(px,z), expected=y0+rise*Math.min(1,(z0-z)/run);
          if (!walk(px,z)) { blockedSamples++; firstBlocked ??= [px,round(z)]; }
          if (!close(actual,expected,.002)) firstDiscontinuity ??= [px,round(z),round(actual),round(expected)];
          maxSlope=Math.max(maxSlope,Math.abs(actual-previous)*count/(z0-z1));
          previous=actual;
          samples++;
        }
      }
      for (let j=0; j<counts[i]; j++) {
        const z=z0-run*(j+.5)/counts[i], y=y0+rise*(j+1)/counts[i];
        stairProbes.push({name,x:u,z,y});
      }
    }
    check(!firstBlocked, `${name} blocked at ${firstBlocked}`);
    check(!firstDiscontinuity, `${name} x,z,actual,expected = ${firstDiscontinuity}`);
    console.log(name,{samples,routeMetres:round(length),maxSlope:round(maxSlope),blockedSamples,firstBlocked});
  }
  for (const {name,x,levels} of paths) {
    const z=(levels[2]+levels[3])/2;
    for (const sign of [-1,1]) check(!walk(x+sign*4.2,z),`${name} can enter side wall`);
  }
  for (const x of [.49,.60]) {
    const blocked = [-66.61,-66.63,-66.75,-67.7,-68.8,-69.6].filter(z=>!walk(x,z));
    check(!blocked.length, `Porch x=${x} blocked at z=${blocked.join(',')}`);
    check(Number.isFinite(router.segment(point(x,-63),point(x,-69.6),'deck')), 'Stair to porch disconnected');
    check(!walk(x,-70.38), 'Closed door permits entry');
    check(!walk(x,-71.5), 'Library interior permits entry');
    const approach = router.route(point(x,-63),point(x,-69.6));
    check(approach?.length>=2 && approach.slice(1).every((b,i)=>
      Number.isFinite(router.segment(approach[i],b,'deck'))), 'Stair to porch route is disconnected');
  }
  for (const x of [-1.4,2.4]) check(!walk(x,-68.8),`Porch side wall clearance escaped at x=${x}`);
  for (const x of [-2.8,-3.93,4,5.13,-14.96,16.16]) check(!walk(x,-66.86),`Unblocked pier or wing x=${x}`);
  check(Math.abs(height(.49,-66.61)-height(.49,-66.62))<.1,
    'Stair to porch height discontinuity');
  check(walk(.49,-66.61), 'Top landing corridor is blocked');

  for (const low of [true,false]) {
    const grain = new T.Texture();
    const opts = {low,grain,assets:{}};
    const fallback = modelFactory(opts);
    const originalWorker=globalThis.Worker, originalCanvas=globalThis.OffscreenCanvas;
    globalThis.Worker=LandmarkThread;
    // Only enable the worker capability check, leaving the exporter in headless mode.
    globalThis.OffscreenCanvas=class {};
    const threaded=modelFactory(opts);
    delete globalThis.OffscreenCanvas;
    try {
      const pending=threaded.make(landmark);
      const main=await fallback.make(landmark), remote=await pending;
      assert(!fallback.stats().worker && threaded.stats().worker && !threaded.stats().fallbacks,
        'Worker failed or silently used the fallback');
      const stats=compareGeometry(main,remote);
      main.updateMatrixWorld(true);
      const model=main.getObjectByName('老图书馆'), access=main.getObjectByName('百步梯与樱顶平台');
      const bounds=new T.Box3().setFromObject(model);
      check(bounds.max.z < -62 && bounds.min.z > -108,`Library z range ${round(bounds.min.z)}..${round(bounds.max.z)}`);
      check(bounds.max.z < -60,`Library geometry leaked onto avenue, max z=${round(bounds.max.z)}`);
      const avenueRay=new T.Raycaster();
      for (const x of [-18.15,19.17]) {
        avenueRay.set(new T.Vector3(x,19,3),new T.Vector3(0,-1,0)); avenueRay.far=5;
        const hit=avenueRay.intersectObject(model,true)[0];
        check(!hit,`Unexpected plinth at avenue x=${x}, z=${round(hit?.point.z)}`);
      }
      const roofRay=new T.Raycaster();
      for (const [x,z] of [[-15,-64.8],[10,-64.8],[-10,-75],[10,-75]]) {
        roofRay.set(new T.Vector3(x,70,z),new T.Vector3(0,-1,0)); roofRay.far=70;
        const hits=roofRay.intersectObject(model,true);
        check(hits.some(h=>h.object.material.color.getHexString()==='358982'),`Roof surface absent at ${x},${z}`);
      }
      let hasRoofEdge=false;
      model.traverse(o=>{if(o.isMesh && o.material.name==='roofEdge')hasRoofEdge=true;});
      check(hasRoofEdge,'Roof edge material absent');
      check(bounds.max.y>44 && bounds.max.y<48, `Crown height ${bounds.max.y}`);
      facade(model, paths, main);
      const down=new T.Vector3(0,-1,0), ray=new T.Raycaster();
      let worst=0, misses=0;
      const covered=[];
      for (const {name,x,z,y} of stairProbes) {
        ray.set(new T.Vector3(x,y+1.8,z),down);
        ray.far=2.3;
        const surface=ray.intersectObject(access,true)[0]?.point.y;
        if (!close(surface,y,.015)) {
          misses++;
          if (misses<=8) covered.push(`${name} z=${round(z)} expected=${round(y)} actual=${surface==null?'missing':round(surface)}`);
        }
        if (Number.isFinite(surface)) worst=Math.max(worst,Math.abs(surface-y));
      }
      check(!misses,`${misses} tread centres covered or missing. ${covered.join(' | ')}`);
      const entrance=[];
      for(const z of [-66.61,-66.73,-67.5,-68.9,-69.6]) {
        ray.set(new T.Vector3(.60,18.6,z),down);
        const top=ray.intersectObjects([model,access],true)[0]?.point.y;
        const y=height(.60,z), pass=walk(.60,z);
        if(!pass || !close(top,y,.065)) entrance.push({z,walkable:pass,mesh:round(top),height:round(y)});
      }
      check(!entrance.length,`Entrance surface mismatch ${JSON.stringify(entrance)}`);
      console.log(low?'low':'high',{...stats,treads:stairProbes.length,misses,worstTreadError:round(worst),entranceMismatches:entrance.length});
    } finally {
      fallback.close(); threaded.close(); grain.dispose();
      if (originalWorker===undefined) delete globalThis.Worker; else globalThis.Worker=originalWorker;
      if (originalCanvas===undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas=originalCanvas;
    }
  }
  if (failures.length) {
    for (const message of new Set(failures)) console.error('FAIL',message);
    process.exitCode=1;
  } else console.log('Ying geometry, navigation and worker checks passed.');
}

function compareGeometry(main,remote) {
  const count={triangles:0,libraryTriangles:0,meshes:0};
  const sameArray = (a,b) => a.constructor===b.constructor && a.length===b.length &&
    Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(Buffer.from(b.buffer,b.byteOffset,b.byteLength));
  const visit = (a,b,section) => {
    assert.equal(a.name,b.name);
    assert.equal(a.children.length,b.children.length);
    assert.equal(a.visible,b.visible);
    assert.equal(a.isMesh,b.isMesh);
    a.updateMatrix();b.updateMatrix();
    assert.deepEqual(a.matrix.elements,b.matrix.elements);
    if (a.isMesh) {
      const g=a.geometry, h=b.geometry;
      assert.equal(a.castShadow,b.castShadow);
      assert.equal(a.receiveShadow,b.receiveShadow);
      assert.deepEqual(a.material.color.toArray(),b.material.color.toArray());
      assert.equal(a.material.map,b.material.map);
      assert.equal(a.material.side,b.material.side);
      assert.equal(a.material.vertexColors,b.material.vertexColors);
      assert(g.index?.count>0 && g.index.count%3===0);
      const n=g.attributes.position.count;
      assert(g.index.array.every(i=>i<n),`${section} index out of range`);
      assert(sameArray(g.index.array,h.index.array),`${section} worker indices differ`);
      assert.deepEqual(Object.keys(g.attributes),Object.keys(h.attributes));
      for (const [key,attr] of Object.entries(g.attributes)) {
        assert.equal(attr.count,n);
        assert.equal(attr.itemSize,h.attributes[key].itemSize);
        assert(attr.array.every(Number.isFinite),`${section} invalid ${key}`);
        assert(sameArray(attr.array,h.attributes[key].array),`${section} worker ${key} differs`);
      }
      for (const key of ['position','normal','uv','color']) assert(g.attributes[key],`${section} missing ${key}`);
      count.meshes++;
      count.triangles+=g.index.count/3;
      if (section==='老图书馆') count.libraryTriangles+=g.index.count/3;
    }
    a.children.forEach((child,i)=>visit(child,b.children[i],child.name||section));
  };
  visit(main,remote,main.name);
  assert(count.libraryTriangles>10000,'Library geometry missing');
  return count;
}

function facade(model,paths,main) {
  const ray=new T.Raycaster();
  const forward=new T.Vector3(0,0,-1);
  const front = (x,y) => {
    ray.set(new T.Vector3(x,YING_SITE.libraryCourt+y,-54),forward);
    ray.far=36;
    return ray.intersectObject(model,true)[0];
  };
  const mark=front(.60,9);
  check(close(mark?.point.z,-65.91,.15) && close(mark?.uv.x,.5,.05) && close(mark?.uv.y,.5,.05),
    'Vertical plaque hidden or misaligned');
  check(front(.60,9.4)?.uv.y>front(.60,8.6)?.uv.y,'Plaque UVs inverted');
  // Check the high corners and side borders too. An inner support used to
  // pass through these points even though all three characters remained clear.
  for (const dx of [-.44,-.36,.36,.44]) for (const h of [8.29,8.85,9.16,9.33,9.45,9.62]) {
    // Start below the projecting fascia, then check again from pedestrian
    // height. A horizontal ray from above the court can hit the outer roof.
    const target=new T.Vector3(.60+dx,YING_SITE.libraryCourt+h,-65.91);
    for(const eye of [target.clone().setZ(-65.27),new T.Vector3(.60,17.04,-55)]) {
      ray.set(eye,target.clone().sub(eye).normalize());
      ray.far=eye.distanceTo(target)+.01;
      const hit=ray.intersectObject(model,true)[0];
      check(hit?.object===mark?.object && close(hit?.point.z,-65.91,.003),`Plaque edge occluded at ${dx},${h}`);
    }
  }
  const door=front(.60,3.1);
  check(close(door?.point.z,-70.19,.31),'Entrance door is flush with the front wall');
  for (const x of [-3.93,-2.8,4,5.13]) check(close(front(x,3.9)?.point.z,-66.52,.2),`Missing paired pier ${x}`);
  const glass=front(.60,7.56)?.object.material;
  check(glass && glass.roughness<.65,'Clerestory missing or obscured');
  for (const [x,y,z] of [[-7,7.56,-66.78],[8.2,7.56,-66.78],[-14.96,4,-65.82],[16.16,4,-65.82],
    [-14.45,12.55,-65.81],[16.65,12.55,-65.81],...[-2,-1,0,1,2].map(i=>[.6+2.56*i,19.23,-72.22])]) {
    const hit=front(x,y);
    check(hit && hit.object.material===glass && close(hit.point.z,z,.32),`Window hidden at ${x},${y}`);
  }
  check(close(front(.60,29.05)?.point.z,-82.6,.6),'Ridge ventilator missing');
  for (const {name,x,levels} of paths) {
    const group=main.getObjectByName(name);
    assert(group,`${name} missing`);
    for (const side of [-1,1]) {
      ray.set(new T.Vector3(x+side*7.49,15.85,levels[2]-.37),new T.Vector3(0,1,0));
      ray.far=4;
      const underside=ray.intersectObject(group,true).find(h=>h.object.material.color.getHexString()==='49372a');
      check(underside?.face.normal.y<0,`${name} mirrored roof underside missing on side ${side}`);
    }
    for (const dx of [-1,0,1]) {
      ray.set(new T.Vector3(x+dx,5.1,levels[2]+1),forward);
      ray.far=levels[2]-levels[3]+1.3;
      check(!ray.intersectObject(group,true).length,`${name} archway blocked at x=${x+dx}`);
    }
    ray.set(new T.Vector3(x,11.3,levels[2]+2),forward);
    ray.far=4;
    check(ray.intersectObject(group,true).length,`${name} no masonry above arch`);
  }
}

if (isMainThread) await run();

