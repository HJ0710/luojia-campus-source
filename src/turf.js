import * as turfWorker from './turf.worker.js?worker&inline';
import {width,height} from './turf-paint.js';

// Begin both fields while the survey is downloading. A null result asks the
// synchronous sports builder to paint the same two fields on the main thread.
export async function prepareTurf(){
  if(!globalThis.Worker||!globalThis.OffscreenCanvas)return null;
  let worker,timer;
  try{
    worker=new turfWorker.default();
    return await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('Turf worker timeout')),8000);
      worker.onmessage=({data})=>{
        const valid=a=>a instanceof Uint8Array&&a.byteLength===width*height*4;
        if(valid(data?.grass)&&valid(data?.turf))resolve(data);
        else reject(Error(data?.error||'Invalid turf pixels'));
      };
      worker.onerror=e=>{e.preventDefault();reject(Error(e.message||'Turf worker unavailable'))};
      worker.onmessageerror=()=>reject(Error('Unable to decode turf pixels'));
      worker.postMessage(null);
    });
  }catch(error){
    console.warn('Preparing turf on the main thread',error);
    return null;
  }finally{
    clearTimeout(timer);
    worker?.terminate();
  }
}
