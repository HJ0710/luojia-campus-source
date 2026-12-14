import {levelXinghuBanks,guardXinghuShore} from './xinghu-level.js';
import {retainTerrain} from './terrain-grading.js';
import {gradeGuiyuan,protectGuiyuan} from './guiyuan.js';
import {permutation,restoreRelief,restoreOverview} from './terrain-codec.js';
import {inflate,relief,decodeJSON} from './terrain-data.js';
import {normalsFor,overviewMap,tileDescriptors,tileFactory} from './terrain-mesh.js';

export const surveyFiles=['relief','groves','atlas','walking','overview'];
// Network responses are immutable blobs. The page keeps one compressed handle
// for recovery, while only the consumer materializes it as bytes. Embedded
// base64 and Node's byte arrays are already accepted by inflate().
export async function payload(value){
  return value?.arrayBuffer?new Uint8Array(await value.arrayBuffer()):value;
}
function exactTerrain(input,spatial){
  const source=restoreRelief(inflate(input),spatial);
  const tin=relief(source);
  // A legacy survey/relief.bin has no transport permutation. Generate it now
  // so a late overview never pins the entire uncompressed source (~13 MB).
  if(!spatial.order){
    const start=new DataView(source.buffer,source.byteOffset).getUint32(0,true)+4;
    const n=tin.header.positions;
    spatial.order=permutation(new Uint16Array(source.buffer,source.byteOffset+start,n*2),n).order;
  }
  spatial.guiyuan=gradeGuiyuan(tin);
  spatial.xinghu=levelXinghuBanks(tin);
  tin.normals=normalsFor(tin.p,tin.idx);
  return tin;
}
function buildOverview(result,bytes,spatial){
  const {tin}=result;
  const tiles=tileDescriptors(tin),build=tileFactory(tin,tiles);
  let parent=null;
  try{parent=overviewMap(bytes?restoreOverview(bytes,null,spatial):null,tin.header)}
  catch(error){result.warning=error.message}
  protectGuiyuan(tin,parent,spatial.guiyuan);
  if(tin.xinghu)retainTerrain(tin,parent,tin.xinghu.tile,spatial.xinghu);
  result.tiles=tiles;
  result.overview=tiles.map(t=>build(t,parent));
  result.decimated=!!parent;
}
// The worker and the in-page recovery path share one order-independent
// decoder. Only far geometry depends on both the TIN and its overview table.
export function createDecoder(){
  const spatial={},pending=new Set(surveyFiles),result={warning:null};
  let overviewBytes=null;
  return (name,input)=>{
    if(!pending.delete(name))throw Error('Unexpected survey part '+name);
    switch(name){
      case 'relief':result.tin=exactTerrain(input,spatial);break;
      case 'overview':
        try{overviewBytes=input?inflate(input):null}
        catch(error){result.warning=error.message}
        break;
      case 'walking':{
        const cost=inflate(input);
        result.cost=cost===input?new Uint8Array(cost):cost;
        break;
      }
      case 'groves':result.groves=inflate(input);break;
      case 'atlas':result.atlas=input===null?null:decodeJSON(inflate(input));break;
    }
    if(result.tin&&!pending.has('overview')&&!result.overview){
      buildOverview(result,overviewBytes,spatial);
      overviewBytes=spatial.order=null;
    }
    if(pending.size)return null;
    guardXinghuShore(result.tin,result.cost);
    return result;
  };
}
// Synchronous entry for the deterministic offline checks.
export function decodeGeography(raw){
  const accept=createDecoder();let result;
  for(const name of surveyFiles)result=accept(name,raw[name]);
  return result;
}
export function buffersOf(data){
  const arrays=[data.cost,data.groves,...Object.values(data.tin),...data.overview.flatMap(t=>[t.position,t.index,t.normal])];
  return [...new Set(arrays.filter(ArrayBuffer.isView).map(x=>x.buffer))];
}
