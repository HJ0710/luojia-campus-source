import {chromium} from 'playwright-core';
import {settle} from './settle.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling']});
const mobile=!!process.env.PHONE,mode=process.env.MODE||'balanced';
const prefix=process.env.PREFIX??(mobile?'touch-':'detail-');
const page=await browser.newPage({viewport:mobile?{width:393,height:852}:{width:1600,height:912},deviceScaleFactor:mobile?2:1,hasTouch:mobile,isMobile:mobile});
const list=process.argv.slice(2),errors=[],results=[];
page.on('pageerror',e=>{errors.push(e.stack);console.log(e.stack.slice(0,1300))});
page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.text().slice(0,1700));if(m.type()==='error'||m.text().includes('GL_INVALID'))errors.push(m.text())});
const local=([x,y,z])=>{const c=Math.cos(.23121563595305708),s=Math.sin(.23121563595305708);return [514.70+x*c+z*s,55.81+y,-750.50-x*s+z*c]};
const shots={
 star:[[71,40.6,591.1],[96.6,32.5,593.5],52],lake:[[72.8,33.95,587.3],[94,31.87,593.3],44],
 water:[[117.25,33.66,598.05],[94.29,31.68,593.16],42],gallery:[[94.32,33.805,593.1],[113,34,635],59],
 bridge:[[102.4,33.805,581.75],[95,33.81,591.55],53],sunset:[[72.8,33.95,587.3],[94,31.87,593.3],44,1],
 east:[[128.5,33.2,607.5],[94,31.8,593],32],trees:[[126,34,593],[94,32,593],36],
 osmanthus:[[149.6,96.4,-479.8],[221,34.55,-622.3],49.4],courts:[[228,50,-622],[255,31,-590],57],
 old:[local([0,17.03,-42.7]),local([.4,26.5,-74]),53],library:[local([-15,17.32,-48.95]),local([0,24,-69]),60],
 portico:[local([2.3,17.1,-56.9]),local([-.30,20.6,-68]),55],sakura:[local([0,-.63,18.2]),local([0,7.5,-1.8]),62],
 dorm:[local([15.5,-.63,12.7]),local([26,5,0]),58],arch:[local([0,1.6,3.28]),local([0,4.5,-4]),64],gym:[[267.5,32.2,-616.9],[307,43.6,-618.4],62],gymNorth:[[301.07,39.685,-663.37],[304.10,47.8,-639.56],52],
 panorama:[local([-27,42,72]),local([0,14,-32]),42]
};
try{
  await mkdir('shots',{recursive:true});await page.goto('http://127.0.0.1:5288/?review=1&lab=1&view=star&mode='+mode);
  await page.waitForFunction(()=>window.survey&&document.body.dataset.ready==='true'||document.querySelector('#loading button'),null,{timeout:60000});
  await page.addStyleTag({content:'#loading,#hud,#shade{display:none!important}'});
  for(const name of list.length?list:Object.keys(shots)){
    const args=shots[name];assert(args,'Unknown preview '+name);
    await page.evaluate(async ([name,pos,look,fov,hour=0])=>{
      const {camera,lighting,shadowUpdate,world}=survey;await lighting(hour);if(name==='gym'||name==='gymNorth')pos[1]=world.elevation(pos[0],pos[2])+1.685;camera.position.fromArray(pos);camera.lookAt(...look);
      camera.fov=fov;camera.updateProjectionMatrix();shadowUpdate(true);
    },[name,...args]);
    await settle(page);await page.waitForTimeout(380);
    const report=await page.evaluate(()=>{
      const {renderer,world,scene}=survey,s=world.stream.stats();
      return {gl:renderer.getContext().getError(),lake:world.lakeStats(),high:!!scene.getObjectByName('Curved eaves and glazed tiles'),fallbacks:s.fallbacks,err:s.errors,heap:Math.round(performance.memory.usedJSHeapSize/1048576)};
    });
    console.log(name,JSON.stringify(report));results.push({name,...report});
    assert.equal(report.gl,0);assert.equal(report.err,0);assert.equal(report.fallbacks,0);
    if(['star','water','lake','sunset'].includes(name))assert(report.lake.passes>0&&report.high&&report.lake.wind===1);
    if(['osmanthus','old','sakura'].includes(name))assert(!report.lake.size);
    await page.screenshot({path:`shots/${prefix}${name}.jpg`,quality:95,timeout:28000});
  }
  await writeFile(`shots/${prefix}scene-check.json`,JSON.stringify({mode,mobile,results,errors},null,2));
  assert.equal(errors.length,0);
}finally{await browser.close()}


