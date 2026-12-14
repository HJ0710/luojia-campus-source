// Import only the triangulator and vector class to keep this inline worker
// small. The renderer, materials and geography remain on the main thread.
import {ShapeUtils} from 'three/src/extras/ShapeUtils.js';
import {Vector2} from 'three/src/math/Vector2.js';
import {size,paintCity,cityBlocks} from './city-data.js';

self.onmessage=({data})=>{
  try{
    const blocks=cityBlocks(data,{ShapeUtils,Vector2});
    const transfer=[];
    for(const block of blocks)for(const value of Object.values(block))if(ArrayBuffer.isView(value))transfer.push(value.buffer);
    let pixels=null;
    if(globalThis.OffscreenCanvas){
      const canvas=new OffscreenCanvas(size,size),ctx=canvas.getContext('2d');
      if(ctx){
        paintCity(ctx);
        pixels=new Uint8Array(ctx.getImageData(0,0,size,size).data.buffer);
        transfer.push(pixels.buffer);
      }
    }
    self.postMessage({blocks,pixels},transfer);
  }catch(error){self.postMessage({error:error.message})}
};
