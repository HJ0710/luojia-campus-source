import {chromium} from 'playwright-core';
import fs from 'node:fs/promises';
const cameras={
  ying:[476,117,-631,526,61,-760,48],
  arch:[519,55.25,-732.5,514.7,62,-754,60],
  terrace:[506,71.03,-789,495.6,81,-842,55],
  admin:[746,45,-626,761,59,-531,43],
  near:[760,52.02,-563,758,60,-539,65],
  wide:[532,185,-460,690,46,-726,48],
  north:[639,227,-920,730,40,-583,49],
  pitch:[738,47.2,-726,757,59,-541,42],
  gate:[-46.7,27.22,-62.97,-29,29.55,-76.8,45],
  gateair:[-141,103,23,53,23,-135,49],
  entry:[15,30.15,-110,101,32,-174,57],
  south:[356,139,737,254,38,492,51],
  lib:[259.3,34.9,451,259,43,394,52],
  lies:[198,35.65,610,169,42,618,56],
  loop:[896,88,-95,1271,96,-235,59],
  overview:[-108,413,262,479,37,-433,54],
  east:[-282,350,-734,534,53,-579,52],
  newlib:[286,53,-311,423,44,-286,47],
  street:[140,32.64,-236,164,33.5,-323,53],
};
await (await import('node:fs/promises')).mkdir('shots',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling']});
const size=+(process.env.W||1104),page=await browser.newPage({viewport:{width:size,height:Math.round(size*.586)},deviceScaleFactor:1,reducedMotion:process.env.FREEZE?'reduce':'no-preference'});
page.on('requestfailed',q=>console.log('request',q.url().slice(0,140),q.failure()));page.on('pageerror',e=>console.log('err',e.stack?.slice(0,1950)));page.on('console',m=>{if(m.text().startsWith('step')||m.type()==='error'||(m.type()==='warning'&&!m.text().includes('stall')))console.log(m.type(),m.text().slice(0,2033))});
try{
 const t=Date.now();
 await page.goto('http://127.0.0.1:5288/?review=1&lab=1&mode='+(process.env.MODE||'balanced'),{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.body.dataset.ready==='true'||document.querySelector('#loading button'),null,{timeout:60000});
 console.log('ready',Date.now()-t,await page.locator('#loadlabel').innerText());
 if(!await page.evaluate(()=>!!window.survey))throw Error('initialization');
 await page.addStyleTag({content:'#loading,#shade,#hud{display:none!important}'});
 console.log(await page.evaluate(()=>{const gl=survey.renderer.getContext();return gl.getExtension('WEBGL_debug_renderer_info')?gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL):'unknown'}));
 const cases=process.env.CAMS?JSON.parse(process.env.CAMS):cameras;
 for(const name of process.argv.length>2?process.argv.slice(2):Object.keys(cases)){
   const coords=cases[name];
   const stat=await page.evaluate(async ([v,night])=>{
     const {camera:c,renderer:r,world,pipe}=survey;
     if(night)await survey.lighting(1);if(v[7]!==undefined)survey.time.value=v[7];
     c.position.set(...v.slice(0,3));c.fov=v[6]||53;c.updateProjectionMatrix();c.lookAt(...v.slice(3,6));survey.shadowUpdate(true);
     await world.stream.idle();
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     r.info.autoReset=false;r.info.reset();const t=performance.now();pipe.draw();
     const result=[r.info.render.calls,r.info.render.triangles,world.ground(v[0],v[2]).toFixed(2),world.walkable(v[0],v[2]),r.info.memory.geometries,Math.round(performance.now()-t)];r.info.autoReset=true;return result
   },[coords,!!process.env.NIGHT]);
   console.log(name,stat.join(' / '));
   await page.screenshot({path:'shots/'+(process.env.PREFIX||'')+name+'.jpg',quality:91,timeout:26000});
 }
}finally{await browser.close()}