// Rebuild the download-optimized copy after updating survey/relief.bin.
// All checks happen before replacing an existing verified result.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import {inflate} from '../src/terrain-data.js';
import {permutation,restoreRelief,MORTON_V1} from '../src/terrain-codec.js';

function pack(raw){
  const head=raw.readUInt32LE(0)+4,{positions:n,faces:m,ib}=JSON.parse(raw.subarray(4,head));
  assert.equal(raw.length,head+Math.ceil(6*n/4)*4+ib*m*3);
  assert(ib===4||ib===2);
  const deltas=new Uint16Array(raw.buffer,raw.byteOffset+head,3*n);
  const ids=new (ib===4?Int32Array:Int16Array)(raw.buffer,raw.byteOffset+head+Math.ceil(6*n/4)*4,3*m);
  const {rank,order}=permutation(deltas,n);
  const out=Buffer.allocUnsafe(4+head+4*n+3*(n+3*m));
  out.writeUInt32LE(MORTON_V1);out.set(raw.subarray(0,head+4*n),4);
  let pos=4+head+4*n;
  function emit(delta){
    let v=(delta<<1)^(delta>>31);
    if(v<0||v>=2097152)throw Error('Terrain delta exceeds 21 bits');
    while(v>=128){out[pos++]=(v&127)|128;v>>>=7}
    out[pos++]=v;
  }
  const y=new Uint16Array(n);
  for(let i=0,h=0;i<n;++i)y[i]=h+=deltas[i+n*2];
  for(let i=0,h=0;i<n;++i){const value=y[order[i]];emit(value-h);h=value}
  for(let i=0;i<m;++i)emit(ids[i]);
  for(let k=m;k<=2*m;k+=m){
    for(let i=0,a=0;i<m;++i){a+=ids[i];emit(rank[a+ids[i+k]]-rank[a])}
  }
  return gzipSync(out.subarray(0,pos),{level:9});
}
const original=await readFile('public/survey/relief.bin');
const expected=gunzipSync(original),packed=pack(expected);
const decode=raw=>Buffer.from(restoreRelief(inflate(raw)));
for(const input of [original,packed,packed.toString('base64')])assert(expected.equals(decode(input)),'relief byte mismatch');
assert(packed.length<original.length,'packed file grew');
const digest=createHash('sha256').update(expected).digest('hex');
await mkdir('public/terrain',{recursive:true});
await writeFile('public/terrain/relief.bin',packed);
const stats={original:[],packed:[]};
for(let i=0;i<6;i++){
  for(const [key,bytes] of i%2?[['original',original],['packed',packed]]:[['packed',packed],['original',original]]){
    const t=performance.now();const data=decode(bytes);assert.equal(data.byteLength,expected.byteLength);
    if(i!==0)stats[key].push(Math.round((performance.now()-t)*10)/10);
  }
}
console.log(JSON.stringify({originalBytes:original.length,packedBytes:packed.length,restoredBytes:expected.length,sha256:digest,reduction:(100*(1-packed.length/original.length)).toFixed(2)+'%',decodeMs:stats},null,2));
