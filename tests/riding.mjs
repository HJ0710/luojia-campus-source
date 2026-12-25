// Run against the development site with npm run dev on port 5288.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {byKey} from '../src/views.js';

await mkdir('shots/ride',{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const errors=[];
try{
  for(const touch of [false,true]){
    const viewport=touch?{width:393,height:852}:{width:1200,height:760};
    const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch});
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:5288/?review=1&view=hillroad&mode=balanced');
    await page.waitForSelector('body[data-ready=true]',{timeout:90000});
    const bike=page.locator('#bike');
    const riding=()=>page.evaluate(()=>survey.control.riding);
    const shot=name=>page.screenshot({path:'shots/ride/'+name+'.png',timeout:60000});
    assert.ok(await bike.isVisible());
    if(touch){
      await bike.tap();
      assert.ok(await riding());
      await shot('touch');
      const stick=await page.locator('#stick').boundingBox();
      const x=stick.x+stick.width/2,y=stick.y+stick.height/2;
      const client=await page.context().newCDPSession(page);
      const start=await page.evaluate(()=>survey.control.position.x);
      await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:y-38}]});
      await page.waitForFunction(x=>survey.control.position.x>x+.35,start);
      await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      assert.ok(await riding());
      await bike.tap();assert.ok(!await riding());
      await page.locator('#orientation').tap();
      await page.waitForSelector('body.wide');
      await bike.tap();assert.ok(await riding());
      await shot('landscape');
      await bike.tap();assert.ok(!await riding());
    }else{
      await page.keyboard.press('b');assert.ok(await riding());
      await page.keyboard.press('v');
      assert.equal(await page.evaluate(()=>survey.control.thirdPerson),false);
      await page.keyboard.press('v');
      await shot('follow');
      const results=await page.evaluate(keys=>{
        const {control:c,world:w}=survey;
        const check=(v,msg)=>{if(!v)throw Error(msg)};
        const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
        const move=(code,frames)=>{
          key(code,true);
          for(let i=0;i<frames;i++)c.step(.1);
          key(code,false)
        };
        const {x}=c.position;
        move('KeyW',20);
        const distance=c.position.x-x;
        check(distance>10&&c.riding,'road travel '+distance);
        const yaw=c.yaw;
        move('KeyD',8);
        check(yaw-c.yaw>1.4&&c.riding,'steering');
        key('KeyW',true);
        for(let i=0;i<35&&c.riding;i++)c.step(.11);
        key('KeyW',false);
        check(!c.riding&&w.ridable(c.position.x,c.position.z),'dismount before leaving the road');
        move('KeyW',15);
        check(!w.ridable(c.position.x,c.position.z),'continue on foot');
        for(const name of ['stadium','osmanthus','bamboo','old','star']){
          c.visit(keys[name],true);c.toggleBike();
          check(!c.riding&&document.querySelector('#bike').hidden,name)
        }
        for(const path of w.stairways)for(const p of path)check(!w.ridable(p.x,p.z),'stairs or footbridge');
        for(const [id,,x,z] of w.pitches)check(!w.ridable(x,z),'pitch '+id);
        for(const point of [[361.5,-539.1],[828.1,-789.2],[318.7,825.2],[199.2,547.3]])check(w.ridable(...point),'road '+point);
        function mount(){
          c.visit(keys.hillroad);c.toggleBike();check(c.riding,'return to road')
        }
        mount();c.takeFlight();check(!c.riding&&c.aerial,'flight');
        c.takeFlight();check(!c.riding,'landing');
        mount();c.teleport(698,-664);check(!c.riding,'teleport');
        mount();c.toggleTour();check(!c.riding,'guide');c.stopTour();
        mount();check(c.walkTo({x:1140,z:-343})&&!c.riding,'navigation');
        c.stopWay();mount();
        return {distance,paths:w.stairways.length,pitches:w.pitches.length}
      },byKey);
      console.log(results);
      await bike.click();assert.ok(!await riding());
    }
    assert.deepEqual(errors,[]);
    console.log(touch?'touch':'desktop','passed');
    await page.close()
  }
}finally{await browser.close()}
