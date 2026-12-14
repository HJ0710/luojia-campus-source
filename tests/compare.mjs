// Run against two exported sites, one fresh context at a time. The optional
// --phone switch fixes both versions to the same high quality touch camera.
// node tests/compare.mjs [--phone] [stadium gate admin old info bamboo]
// node tests/compare.mjs --pointer-control gate info   (same build and pixel size)
import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {views,byKey} from '../src/views.js';
import {settle} from './settle.mjs';
const control=process.argv.includes('--pointer-control');
const phone=control||process.argv.includes('--phone'),size=phone?{width:393,height:852}:{width:1440,height:855};
const prefix='shots/compare-'+(control?'pointer':phone?'touch':'desktop');
const keys=process.argv.slice(2).filter(a=>!a.startsWith('--'));
if(!keys.length)keys.push('stadium','gate','admin','old','info','bamboo');
assert.ok(keys.every(k=>Object.hasOwn(byKey,k)));
const endpoints=[process.env.BASELINE_URL||'http://127.0.0.1:4188/',process.env.TEST_URL||'http://127.0.0.1:4288/'];
if(control)endpoints[0]=endpoints[1];
const info={endpoints,phone,size,pointerControl:control,mode:'balanced',method:'Reduced motion with hidden UI. One independent page per view. RGB absolute errors in the 0–255 range across all pixels and central half-width, half-height crop. Changed fraction counts pixels where the largest channel delta exceeds 10. Inspect PNG pairs as well as reported numbers.',rows:[]};
await mkdir(prefix,{recursive:true});sharp.cache(false);sharp.concurrency(1);
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--disable-background-timer-throttling']});
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
async function capture(key,version){
 const target=new URL(endpoints[version-2]);target.searchParams.set('mode','balanced');target.searchParams.set('view',key);
 const page=await browser.newPage({viewport:size,deviceScaleFactor:phone?2:1,isMobile:phone,hasTouch:phone&&(!control||version===3),reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
 try{
   await page.goto(target.href,{waitUntil:'domcontentloaded',timeout:65000});
   await page.waitForFunction(()=>document.body.dataset.ready==='true'||document.querySelector('#loading button'),null,{timeout:85000});
   assert.equal(await page.getAttribute('body','data-ready'),'true',await page.innerText('#loadlabel'));
   assert.equal(await page.innerText('#spot'),views[byKey[key]].name);
   assert.equal(await page.getAttribute('#detail','aria-pressed'),'false');
   await settle(page);await page.waitForTimeout(680);
   const pointer=await page.evaluate(()=>matchMedia('(pointer:coarse)').matches?'coarse':'fine');
   if(control)assert.equal(pointer,version===2?'fine':'coarse');
   const path=`${prefix}/${key}-${control?pointer:'v'+version}.png`;
   const png=await page.screenshot({path,style:'#hud,#shade,#loading,#veil,#cuts{visibility:hidden!important}',timeout:30000});
   assert.deepEqual(errors,[]);
   const {data,info}=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true});
   return {path,data,digest:digest(data),width:info.width,height:info.height}
 }finally{await page.context().close()}
}
function difference(a,b){
 assert.equal(a.width,b.width);assert.equal(a.height,b.height);
 const {width,height}=a;
 let changed=0,total=0,max=0,center=0,count=0;
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++){
   let sum=0,peak=0;
   for(let c=0;c<3;c++,i++){
     const d=Math.abs(a.data[i]-b.data[i]);sum+=d;peak=Math.max(peak,d);
   }
   if(peak>10)changed++;
   total+=sum;max=Math.max(max,peak);
   if(x>=width*.25&&x<width*.75&&y>=height*.25&&y<height*.75){center+=sum;count++}
 }
 const n=width*height;
 return {pixelSize:[width,height],mae:total/(n*3),centerMae:center/(count*3),max,changedFraction:changed/n,rawSHA256:[a.digest,b.digest],images:[a.path,b.path]}
}
try{
 info.chrome=browser.version();
 if(control)info.method='3.0 with a fine pointer followed by 3.0 with a coarse pointer. Same portrait viewport, DPR, mobile emulation and visual quality. '+info.method;
 for(const key of keys){
   const a=await capture(key,2),b=await capture(key,3);
   const row={key,...difference(a,b)};info.rows.push(row);
   console.log(key,'mean RGB error',row.mae.toFixed(3),'center',row.centerMae.toFixed(3),'changed >10',Math.round(row.changedFraction*10000)/100+'%');
   await writeFile(prefix+'/metrics.json',JSON.stringify(info,null,2)+'\n');
 }
}finally{await browser.close()}
