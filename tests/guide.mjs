import {settle} from './settle.mjs';
import {chromium} from 'playwright-core';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
await fs.mkdir('shots',{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--disable-background-timer-throttling']});
const page=await browser.newPage({viewport:{width:760,height:462}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,260))});
try{
 await page.goto('http://127.0.0.1:5288/?review=1&mode=balanced');
 await page.waitForFunction(()=>document.body.dataset.ready==='true',null,{timeout:48000});
 await page.addStyleTag({content:'#hud,#shade,#cuts,#loading{display:none!important}'});
 const samples=await page.evaluate(async()=>{
   const {control,world}=survey,{clipAt,views}=await import('/src/visitor.js');
   const shots=[];
   let left=0;
   for(let i=5;i<=control.duration*10;i++){
     const t=i/10;
     if(Math.abs(clipAt(t).fade-1)<.0001){
       for(const q of [.115,.5,.88]){const pos=left+q*(t-left),v=clipAt(pos);shots.push([Math.round(pos*100)/100,views[v.index].key])}
       left=t
     }
   }
   control.toggleTour();control.touring.paused=true;return shots
 });
 const frames=[];
 for(const [i,[t,key]] of samples.entries()){
   const value=await page.evaluate(t=>{
     const {control,camera,world,shadowUpdate}=survey;
     const tr=control.touring;
     tr.paused=false;control.step(t-tr.t);tr.paused=true;shadowUpdate(true);
     const {x,y,z}=camera.position;
     return {x,y,z,h:world.elevation(x,z),walk:world.walkable(x,z)}
   },t);
   await settle(page);
   const path='shots/clip-'+String(i).padStart(2,'0')+'-'+key+'.jpg';
   await page.screenshot({path,quality:87,timeout:21000});frames.push({t,key,path,...value})
 }
 await fs.writeFile('shots/guide.json',JSON.stringify(frames,null,2));
 console.log('sample count',frames.length,'final seconds',frames.at(-1)?.t);
 assert.ok(frames.length>=48);
 assert.deepEqual(errors,[])
}finally{await browser.close()}