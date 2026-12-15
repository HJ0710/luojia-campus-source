import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import sharp from 'sharp';
import {views} from '../src/views.js';
import {landmarkNames} from '../src/landmark-builders.js';
import {settle} from './settle.mjs';

const tag=process.argv[2]||'check',touch=process.argv.includes('--touch');
assert.match(tag,/^[\w-]+$/);
const landmarks={stadium:[8],admin:[8],sakura:[4],old:[4],gate:[0],library:[3],museum:[7],kunpeng:[6],gym:[5],science:[9],info:[13],bamboo:[12,14,15],liesmars:[17],xinghu:[18],luoyu:[16],five:[2,3],teaching:[12],star:[11],crossroad:[0]};
const dir=`shots/${tag}`;
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl','--ignore-gpu-blocklist','--disable-background-timer-throttling']});
const viewport=touch?{width:393,height:852}:{width:1024,height:620};
const page=await browser.newPage({viewport,isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1,reducedMotion:'reduce'});
const errors=[],rows=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
try{
  await page.goto('http://127.0.0.1:5288/?review=1&mode='+(process.argv.includes('--lite')?'lite':'balanced'));
  await page.waitForFunction(()=>window.survey&&document.body.dataset.ready==='true',null,{timeout:70000});
  await page.addStyleTag({content:'#loading,#shade,#hud,#veil,#cuts{display:none!important}'});
  for(const [i,view] of [...views,views[0]].entries()){
    for(const walk of touch||i===views.length?[false]:[false,true]){
      await page.evaluate(([i,walk])=>survey.control.visit(i,walk),[i%views.length,walk]);
      const stats=await settle(page);
      assert.equal(stats.errors,0);assert.deepEqual(errors,[]);
      for(const index of landmarks[view.key]??[])assert.ok(stats.requested.includes(landmarkNames[index]),`${view.key}: nearby landmark not streamed: ${landmarkNames[index]}`);
      const name=(i===views.length?'return':view.key)+(walk?'-walk':'');
      const sample=await page.evaluate(walk=>{
        const {world,camera,renderer,pipe}=survey;
        const {x,y,z}=camera.position;
        const sample={};world.ground(x,z,sample);
        if(walk){camera.rotation.y+=.24;camera.rotation.x-=.12;survey.shadowUpdate(true)}
        renderer.info.autoReset=false;renderer.info.reset();pipe.draw();
        const {calls,triangles}=renderer.info.render;renderer.info.autoReset=true;
        return {x,y,z,calls,triangles,ground:sample.name,walkable:world.walkable(x,z)};
      },walk);
      if(walk)assert.ok(sample.walkable,name);
      await page.screenshot({path:`${dir}/${name}.jpg`,quality:92});
      rows.push({name,...sample,active:stats.active,requested:stats.requested,evicted:stats.evicted,errors:stats.errors});
    }
    console.log(view.key,rows.at(-1).ground,rows.at(-1).triangles);
    await writeFile(`${dir}/views.json`,JSON.stringify(rows,null,2)+'\n');
  }
  assert.ok(rows.at(-1).evicted>0);
}finally{await browser.close()}
for(const suffix of touch?['']:['','-walk']){
  const w=touch?206:360,h=touch?446:218;
  const tiles=await Promise.all(views.map(async({key},i)=>({input:await sharp(`${dir}/${key}${suffix}.jpg`).resize(w,h).toBuffer(),left:i%5*w,top:Math.floor(i/5)*h})));
  await sharp({create:{width:w*5,height:h*5,channels:3,background:'white'}}).composite(tiles).jpeg({quality:92}).toFile(`${dir}/sheet${suffix}.jpg`);
}
