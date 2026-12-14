import {chromium} from 'playwright-core';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:872,height:515}});
page.setDefaultTimeout(9200);page.on('console',m=>{if(m.type()==='error'||m.text().includes('step'))console.log(m.text().slice(0,530))});page.on('requestfailed',r=>console.log(r.url().slice(0,144)));
const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,250))});
try{
 await fs.mkdir('shots',{recursive:true});
 await page.goto('http://127.0.0.1:5288/?review=1&mode=lite&trail=between');
 await page.waitForFunction(()=>document.body.dataset.ready==='true'||document.querySelector('#loading button'),null,{timeout:33000});
 assert.equal(await page.getAttribute('body','data-ready'),'true',await page.locator('#loadlabel').innerText());
 await page.locator('#profile svg').waitFor();
 assert.ok((await page.locator('#trails button[aria-pressed=true] b').innerText()).includes('信图'));
 const count=await page.locator('#trails button').count();
 assert.ok(count>=8);
 for(let i=0;i<count;i++){
   await page.locator('#trails button').nth(i).click();
   await page.locator('#profile svg').waitFor();
   await page.waitForTimeout(130);
   await page.screenshot({path:'shots/plan-'+i+'.jpg',quality:91})
 }
 await page.click('#depart');await page.locator('#walking').waitFor();
 await page.waitForTimeout(720);await page.click('#exitWalk');
 await page.setViewportSize({width:1376,height:825});
 await page.click('#places');await page.click('[data-zone="2"]');
 await page.locator('#profile svg').waitFor();await page.waitForTimeout(320);
 await page.screenshot({path:'shots/plan-wide.jpg',quality:91});
 const bar=await page.locator('#profile svg').boundingBox();
 await page.mouse.move(bar.x+.57*bar.width,bar.y+.55*bar.height);
 await page.waitForTimeout(315);
 assert.equal(await page.locator('.probe').getAttribute('visibility'),'visible');
 await page.screenshot({path:'shots/plan-hover.jpg',quality:92});
 await page.locator('#profile svg').press('End');
 assert.equal(await page.locator('#profile svg').getAttribute('aria-valuenow'),'1000');
 await page.setViewportSize({width:393,height:852});await page.waitForTimeout(270);
 await page.locator('#trails button').nth(3).click();
 await page.locator('#profile svg').waitFor();await page.waitForTimeout(210);
 await page.screenshot({path:'shots/plan-phone.jpg',quality:91});
 await page.keyboard.press('Escape');await page.setViewportSize({width:872,height:515});
 const info=await page.evaluate(async()=>{
   const {trails,composeTrail}=await import('/src/trails.js');
   const {world,control,camera}=survey;
   return trails.map(({id,via},index)=>{
     const start=performance.now();
     const q=composeTrail(world,control.nav,index);
     if(!q)return {id,error:true};
     if(q.lap&&Math.abs(q.length-400)>.1)return {id,error:true};
     const duration=Math.round(performance.now()-start);
     const warnings=[];let maxStep=0,walked=0;
     for(let i=1;i<q.pts.length;i++){
       const a=q.pts[i-1],b=q.pts[i],d=Math.hypot(b.x-a.x,b.z-a.z),n=Math.ceil(d/.105);
       let y=world.elevation(a.x,a.z);
       for(let j=1;j<=n;j++){
         const x=a.x+(b.x-a.x)*j/n,z=a.z+(b.z-a.z)*j/n,h=world.elevation(x,z);
         const dy=Math.abs(h-y);maxStep=Math.max(dy,maxStep);walked+=d/n;
         if((!world.walkable(x,z)||dy>.43)&&warnings.length<10)warnings.push([i,x,z,dy]);
         y=h
       }
     }
     const end=q.pts.at(-1);
     const last=Array.isArray(via.at(-1))?via.at(-1):[end.x,end.z];
     let err=null;
     if(control.follow){
       control.follow(q);
       for(let n=0;n<18000&&control.route;n++)control.step(.056);
       err=Math.hypot(camera.position.x-end.x,camera.position.z-end.z);
       if(control.route)err='incomplete';
       control.stopWay()
     }
     return {id,length:q.length,low:q.low,high:q.high,duration,warnings,err,end,precision:Math.hypot(end.x-last[0],end.z-last[1]),maxStep,pts:q.pts}
   })
 });
 await fs.writeFile('shots/trails.json',JSON.stringify(info,null,2));
 for(const q of info)console.log(q.id,Math.round(q.length),Math.round(q.low),Math.round(q.high),q.duration,q.err,q.maxStep?.toFixed(3),JSON.stringify(q.warnings?.slice(0,2)),q.end);
 assert.equal(info.filter(a=>a.error||a.warnings.length||a.err>1e-6||a.err==='incomplete'||a.precision>1).length,0);
 assert.deepEqual(errors,[])
}finally{await browser.close()}