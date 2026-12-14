// Capture the two real campus sightlines from the outside of the windows.
// A single 2x2 atlas covers day and dusk. This is a build-time tool only.
import {chromium} from 'playwright-core';
import sharp from 'sharp';
import {mkdir} from 'node:fs/promises';
import {settle} from '../tests/settle.mjs';
import {YING_SITE as site} from '../src/campus/ying.js';
import assert from 'node:assert/strict';
const dim=640, layers=[], errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:dim,height:dim},deviceScaleFactor:1,reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await mkdir('shots',{recursive:true});
  await page.goto('http://127.0.0.1:5288/?review=1&lab=1&view=old&mode=balanced');
  await page.waitForFunction(()=>window.survey&&document.body.dataset.ready==='true',null,{timeout:60000});
  await page.addStyleTag({content:'#loading,#hud,#shade{display:none!important}'});
  for (const hour of [0,1]) for (const [index,origin] of [[0,[.6,21.4,-64.2]],[1,[17,4.8,1.75]]]) {
    await page.evaluate(async ({site,hour,origin})=>{
      const {camera,lighting,shadowUpdate}=window.survey;
      await lighting(hour);
      const [x,y,z]=origin,c=Math.cos(site.yaw),s=Math.sin(site.yaw);
      camera.position.set(site.x+x*c+z*s,site.y+y,site.z-x*s+z*c);
      const p=camera.position;camera.lookAt(p.x+s,p.y,p.z+c);
      camera.fov=114;camera.updateProjectionMatrix();shadowUpdate(true);
    },{site,hour,origin});
    await settle(page);
    const ok=await page.evaluate(()=>survey.renderer.getContext().getError()===0&&survey.world.stream.stats().errors===0);
    assert(ok);
    const input=await page.screenshot({type:'png',timeout:28000});
    layers.push({left:index*dim,top:hour*dim,input});
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close()}
const image=sharp({create:{width:dim*2,height:dim*2,channels:3,background:'black'}}).composite(layers);
const buffer=await image.png().toBuffer();
await sharp(buffer).resize(840).jpeg({quality:93}).toFile('shots/ying-probes.jpg');
const out=await sharp(buffer).blur(.81).webp({quality:87,effort:6}).toFile('public/survey/ying-views.webp');
console.log('Baked four window views',out.size,'bytes');
