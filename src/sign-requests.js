import {DefaultLoadingManager} from 'three';

// Each transparent print has its own lease. The geometry queue is free to
// continue as soon as the mesh exists, even if its PNG is slow or unavailable.
export function signRequests(){
  const jobs=new Map(),retryDelays=[600,2200];
  function track(texture){
    if(!texture?.userData.asset?.startsWith('props/')||texture.image||jobs.has(texture))return;
    const url=DefaultLoadingManager.resolveURL((import.meta.env?.BASE_URL??'/')+texture.userData.asset);
    const embedded=url.startsWith('data:');
    let attempts=0,image=null,timer;
    const job={pending:false,cancel:()=>finish()};
    jobs.set(texture,job);
    function clear(){
      clearTimeout(timer);
      if(image){image.onload=image.onerror=null;image.removeAttribute('src');image=null}
    }
    function finish(){
      clear();jobs.delete(texture);
      texture.removeEventListener('dispose',finish);
      globalThis.removeEventListener('online',online);
    }
    function online(){
      if(!image&&jobs.has(texture)){attempts=0;load()}
    }
    function failed(){
      clear();
      if(!embedded&&navigator.onLine!==false&&attempts<=retryDelays.length){
        timer=setTimeout(load,retryDelays[attempts-1]);
      }else job.pending=false;
    }
    function load(){
      clear();
      if(!embedded&&navigator.onLine===false){job.pending=false;return}
      attempts++;job.pending=true;
      const img=image=new Image();
      img.decoding='async';
      img.onload=()=>{
        if(img!==image)return;
        // Keep this same Texture and shader permutation for all material users.
        // The image belongs to the texture until its last consumer is evicted.
        image=null;img.onload=img.onerror=null;
        texture.image=img;texture.needsUpdate=true;finish();
      };
      img.onerror=()=>{if(img===image)failed()};
      timer=setTimeout(failed,8000);
      img.src=url;
    }
    texture.addEventListener('dispose',finish);
    if(!embedded)globalThis.addEventListener('online',online);
    load();
  }
  return {
    attach(root){root.traverse(o=>{
      if(Array.isArray(o.material))for(const m of o.material)track(m.map);
      else track(o.material?.map);
    })},
    stats(){
      let signsPending=0;for(const job of jobs.values())if(job.pending)signsPending++;
      return {signsPending,signsFailed:jobs.size-signsPending};
    },
    close(){for(const job of jobs.values())job.cancel()}
  };
}
