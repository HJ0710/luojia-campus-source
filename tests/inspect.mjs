import {settle} from './settle.mjs';
import {chromium} from 'playwright-core';
import fs from 'node:fs/promises';
await fs.mkdir('shots',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling']});
const mode=process.env.MODE||'lite',p=process.env.PREFIX||'ui-';
const page=await browser.newPage({viewport:{width:1365,height:795},deviceScaleFactor:1});
const errors=[];
page.on('pageerror',m=>{errors.push(m.message);console.log(m.stack.slice(0,440))});
page.on('console',m=>{if(m.type()==='error'||m.text().startsWith('step'))console.log(m.text().slice(0,280))});
page.on('requestfailed',q=>console.log('request',q.url().slice(0,95)));
const frame=()=>settle(page);
async function shot(name){await frame();await page.screenshot({path:'shots/'+p+name+'.jpg',quality:90,timeout:20000})}
try {
 const t=Date.now();
 await page.goto('http://127.0.0.1:5288/?review=1&mode='+mode);
 await page.waitForFunction(()=>document.body.dataset.ready==='true'||document.querySelector('#loading button'),null,{timeout:60000});
 if(errors.length)throw new Error('invalid');
 console.log('interactive',Date.now()-t);
 await page.waitForTimeout(820);await shot('start');
 const report=await page.evaluate(()=>{
   const {scene,world,renderer}=survey,used=new Set(),maps=new Set(),textures=[],megs=x=>Math.round(x/104857.6)*.1;
   function measure(node){
     let bytes=0,tex=0,comp=0;
     node.traverse(o=>{
       if(!o.geometry)return;
       const geo=o.geometry;
       for(const attr of [geo.index,...Object.values(geo.attributes),o.instanceMatrix,o.instanceColor]){
         if(!attr||used.has(attr))continue;
         used.add(attr);bytes+=attr.array.byteLength;
       }
       for(const m of [o.material].flat()){
         for(const item of Object.values(m)){
           if(!item?.isTexture||maps.has(item)||!item.image?.width)continue;
           const {width,height}=item.image;tex+=width*height*4;maps.add(item);
           textures.push([node.name+'',width,height])
         }
       }
       comp++
     });
     return {name:node.name||node.type,geo:+megs(bytes).toFixed(1),textures:+megs(tex).toFixed(1),comp}
   }
   const stats=scene.children.map(measure).sort((a,b)=>b.geo-a.geo);
   const total=stats.reduce((s,a)=>[s[0]+a.geo,s[1]+a.textures,s[2]+a.comp],[0,0,0]);
   return {stats,total,textures,js:performance.memory?.usedJSHeapSize,cam:survey.camera.position.toArray()}
 });
 console.log('MiB geo tex & nodes',report.total,'JS',Math.round(report.js/1048576));
 console.log('top',report.stats.slice(0,7).map(q=>[q.name,q.geo,q.textures,q.comp].join(' ')).join(', '));
 await fs.writeFile('shots/'+p+'usage.json',JSON.stringify(report,null,2));
 await page.click('#mini');await page.waitForTimeout(420);await shot('map');
 await page.click('[data-zone="1"]');await shot('info');
 await page.click('[data-zoom="more"]');await shot('detail');
 await page.locator('#chart').click({position:{x:210,y:245}});await shot('choose');
 await page.keyboard.press('Escape');await page.evaluate(()=>survey.control.visit(4));await shot('gate');
 await page.click('#places');await page.click('#cards .listing:nth-child(3) .foot');await page.waitForTimeout(650);
 await shot('walk');await page.click('#exitWalk');
 await page.setViewportSize({width:393,height:852});await page.evaluate(()=>survey.control.visit(0));await shot('phone');
 await page.click('#places');await page.waitForTimeout(300);await shot('phonemap');
 await page.locator('#cards .listing:nth-child(5) .place').click();await page.waitForTimeout(730);await shot('phonegate');
 await page.click('#light');await page.waitForTimeout(320);await shot('phonelight');
 console.log('end errors',errors.length)
}finally{await browser.close()}