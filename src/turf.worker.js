import {paintTurf,width,height} from './turf-paint.js';

// A plain Node import of the source (without Vite's worker transform) is inert.
if(typeof self!=='undefined'&&!globalThis.document)self.onmessage=()=>{
  try{
    const canvas=new OffscreenCanvas(width,height),ctx=canvas.getContext('2d');
    if(!ctx)throw Error('No OffscreenCanvas 2D context');
    const grass=new Uint8Array(paintTurf(ctx,true).data.buffer);
    ctx.clearRect(0,0,width,height);
    const turf=new Uint8Array(paintTurf(ctx,false).data.buffer);
    self.postMessage({grass,turf},[grass.buffer,turf.buffer]);
  }catch(error){self.postMessage({error:error.message})}
};
