// Let the camera and any asynchronous transition choose their targets before
// waiting for resources. Development builds additionally expose the queue.
export async function settle(page, timeout=45000){
  await page.waitForFunction(()=>!document.querySelector('#veil.on'),null,{timeout});
  return page.evaluate(async timeout=>{
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const stream=window.survey?.world?.stream;
    let timer;
    const work=async()=>{
      await frame();await frame();
      if(stream){
        do {await stream.idle();await frame();await frame()} while(stream.stats().pending>0);
      }
      while(document.body.dataset.streaming==='true'||document.body.dataset.detailReady==='false')await frame();
      await frame();await frame();
      return stream?.stats();
    };
    try{return await Promise.race([work(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Stream did not settle '+JSON.stringify(stream?.stats()))),timeout)})])}
    finally{clearTimeout(timer)}
  },timeout)
}
