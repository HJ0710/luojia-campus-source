// Pure Node test. Vite bundles the actual inline worker in memory and a
// worker_threads adapter supplies its web-worker message API. No browser,
// server or generated output is needed.
import assert from 'node:assert/strict';
import {resolveObjectURL} from 'node:buffer';
import {Worker as Thread} from 'node:worker_threads';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {build} from 'vite';
import {surveyFiles} from '../src/terrain-decode.js';

const result=await build({publicDir:false,base:'./',logLevel:'error',build:{write:false,target:'es2021',
  rollupOptions:{input:'src/geo.js',preserveEntrySignatures:'strict'}}});
const source=result.output.find(o=>o.type==='chunk').code;
const moduleURL=js=>'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
globalThis.self=globalThis;globalThis.window={};
const {loadGeography}=await import(moduleURL(source));
const files={};
for(const path of ['terrain/overview','terrain/relief','survey/relief','survey/groves','survey/atlas','survey/walking']){
  files[path+'.bin']=await readFile('public/'+path+'.bin');
}
const adapter=`
import {workerData as blob,parentPort} from 'node:worker_threads';
globalThis.self=globalThis;globalThis.location={href:'blob:local-worker'};
self.postMessage=(v,transfer)=>parentPort.postMessage({reply:v},transfer);
await import('data:text/javascript;base64,'+Buffer.from(await blob.text()).toString('base64'));
parentPort.on('message',async data=>{
  await self.onmessage({data});
  parentPort.postMessage({processed:data.name});
});`;
let mode,processed,opened=0,closed=0;
class WebWorker {
  constructor(url){
    if(mode==='denied')throw Error('Worker blocked (test)');
    const code=url.startsWith('blob:')?resolveObjectURL(url):new Blob([decodeURIComponent(url.split(',').slice(1).join(','))]);
    if(url.startsWith('blob:'))URL.revokeObjectURL(url);
    this.worker=new Thread(new URL(moduleURL(adapter)),{workerData:code});opened++;
    this.worker.on('message',({reply,processed:name})=>{
      if(name)processed(name);
      else this.onmessage?.({data:reply});
    });
    this.worker.on('error',e=>this.onerror?.({message:e.message,preventDefault(){}}));
  }
  addEventListener(){}
  postMessage(part){
    if(mode==='messageError')queueMicrotask(()=>this.onmessageerror?.());
    else if(mode!=='timeout')this.worker.postMessage(part);
  }
  terminate(){closed++;this.worker.terminate()}
}
globalThis.Worker=WebWorker;
const digest=world=>{
  const h=createHash('sha256');
  for(const key of ['p','idx','normals','offsets','lookup','code'])h.update(world.tin[key]);
  h.update(world.nav.cost);
  for(const t of world.tin.overview)h.update(t.index).update(t.position).update(t.normal);
  return h.digest('hex');
};
let reference;
const realTimer=globalThis.setTimeout;
const log=console.warn;
async function run(which){
  mode=which;const requests=[],ticks=[];
  let atlas,held=true,release;
  const gate=new Promise(resolve=>release=()=>{held=false;resolve()});
  const before=which==='reliefFirst'?'relief':which==='reliefLast'?'overview':null;
  const after=which==='reliefFirst'?'walking':which==='reliefLast'?'relief':null;
  processed=name=>{if(name===before)release()};
  if(which==='offline'||which==='denied'){
    window.__STOCK=Object.fromEntries(Object.entries(files).filter(([k])=>k!=='survey/relief.bin').map(([k,v])=>[k,v.toString('base64')]));
  }else delete window.__STOCK;
  if(['early','earlyFailed'].includes(which)){
    const data=files['terrain/relief.bin'];
    window.__campusRelief={controller:new AbortController(),bytes:Promise.resolve(which==='early'?new Uint8Array(data).buffer:null)};
  }
  globalThis.fetch=async(url,{signal})=>{
    const key=url.replace(/^\.\//,'');requests.push(key);
    if(key===`survey/${after}.bin`||key===`terrain/${after}.bin`)await gate;
    assert(!signal.aborted);
    if((which==='overviewStalled'&&key==='terrain/overview.bin')||(which==='requiredStalled'&&key==='survey/walking.bin')){
      return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('Timeout '+key)),{once:true}));
    }
    if((which==='legacy'&&key==='terrain/relief.bin')||(which==='missingOverview'&&key==='terrain/overview.bin')||
       (which==='missingRequired'&&key==='survey/walking.bin'))return new Response(null,{status:404});
    return new Response(files[key]);
  };
  // Exercise the actual request and worker watchdogs without idling.
  const shorten={timeout:15000,requiredStalled:60000,overviewStalled:12000}[which];
  if(shorten)globalThis.setTimeout=(fn,ms,...a)=>realTimer(fn,ms===shorten?15:ms,...a);
  const warnings=[];console.warn=(...args)=>warnings.push(args[0]);
  let watchdog;
  try{
    const task=loadGeography(key=>ticks.push(key),value=>{
      if(which==='reliefLast')assert(held,'atlas callback waited for terrain');
      atlas=value;
    });
    if(which==='missingRequired'||which==='requiredStalled'){await assert.rejects(task,/walking\.bin/);return}
    const world=await Promise.race([task,new Promise((_,reject)=>watchdog=realTimer(()=>reject(Error(`deadlock ${which}`)),8000))]);
    assert.deepEqual(ticks.sort(),surveyFiles.filter(s=>s!=='overview').sort());
    assert.equal(requests.length,window.__STOCK?0:which==='legacy'?6:which==='early'?4:5,'unexpected re-download');
    assert.equal(window.__campusRelief,undefined);
    assert.strictEqual(atlas,world.atlas);assert.equal(atlas.buildings.length,2104);
    assert.equal(world.canopy.length,37020);
    const failed=['denied','messageError','timeout'].includes(which);
    assert.equal(world.tin.backend,failed?'main':'worker',JSON.stringify(warnings));
    if(which!=='missingOverview'&&which!=='overviewStalled'){
      assert(world.tin.decimated);const hash=digest(world);reference??=hash;assert.equal(hash,reference);
    }else{
      assert(!world.tin.decimated);assert.equal(world.tin.overview.reduce((n,t)=>n+t.index.length/3,0),859930);
    }
    assert.equal(world.ground(743.8,-667.68),43);
    if(before)assert(!held);
  }finally{
    globalThis.setTimeout=realTimer;console.warn=log;clearTimeout(watchdog);release();
    assert.equal(opened,closed,'worker was not released');
  }
}
const cases=[];
for(const name of ['early','earlyFailed','reliefFirst','reliefLast','offline','legacy','denied','messageError','timeout','missingOverview','missingRequired','overviewStalled','requiredStalled']){
  await run(name);cases.push(name);console.log('PASS',name);
}
console.log('Worker threads created/released',opened,closed,'geometry and navigation SHA-256',reference);

await mkdir('shots',{recursive:true});
await writeFile('shots/terrain-arrival.json',JSON.stringify({passed:true,cases,opened,closed,sha256:reference},null,2)+'\n');
