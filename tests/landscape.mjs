// Run with the dev server running, or set TEST_URL to a deployed project URL.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const url=new URL(process.env.TEST_URL??'http://127.0.0.1:5288/?mode=balanced');
const portrait={width:393,height:852},landscape={width:852,height:393};
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,
  args:['--ignore-gpu-blocklist','--enable-webgl','--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
try{
  const page=await browser.newPage({viewport:portrait,hasTouch:true,isMobile:true,deviceScaleFactor:2});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(20000);
  // Exercise the CSS fallback even on Chrome versions that allow orientation lock.
  await page.addInitScript(()=>{
    Object.defineProperty(document,'fullscreenEnabled',{value:false});
    Object.defineProperty(Element.prototype,'requestFullscreen',{value:undefined});
    if(screen.orientation)Object.defineProperty(screen.orientation,'lock',{value:undefined});
  });
  await page.route(/^https?:/,route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
  const cdp=await page.context().newCDPSession(page);
  const tap=selector=>page.locator(selector).tap();
  const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const touch=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[{id:1,...point}]:[]});
  const center=async selector=>{
    const box=await page.locator(selector).boundingBox();
    assert.ok(box&&box.width>0&&box.height>0,`Missing touch target ${selector}`);
    return {x:box.x+box.width/2,y:box.y+box.height/2};
  };
  const near=(v,expected,delta,label)=>assert.ok(Math.abs(v-expected)<=delta,`${label}: expected ${expected} ± ${delta}, got ${v}`);

  async function checkLayout(viewport,rotated){
    const logical=rotated?landscape:viewport;
    await page.waitForFunction(({logical,rotated,viewport})=>{
      const view=document.querySelector('#view'),r=view.getBoundingClientRect();
      return document.body.classList.contains('rotated')===rotated&&
        view.clientWidth===logical.width&&view.clientHeight===logical.height&&
        Math.abs(view.width/view.height-logical.width/logical.height)<.005&&
        Math.abs(r.left)<1&&Math.abs(r.top)<1&&Math.abs(r.width-viewport.width)<1&&Math.abs(r.height-viewport.height)<1;
    },{logical,rotated,viewport});
    await paint();
    const buttons=await page.locator('header button:visible').evaluateAll(nodes=>nodes.map(b=>{
      const {left,top,right,bottom}=b.getBoundingClientRect(),x=(left+right)/2,y=(top+bottom)/2;
      return {id:b.id,left,top,right,bottom,x,y,reachable:b.contains(document.elementFromPoint(x,y))};
    }));
    for(const b of buttons){
      assert.ok(b.left>=-1&&b.top>=-1&&b.right<=viewport.width+1&&b.bottom<=viewport.height+1,
        `Header button outside viewport: ${JSON.stringify(b)}`);
      assert.ok(b.reachable,`Header button #${b.id} is obstructed`);
    }
    // A clockwise quarter turn maps the header's left-to-right axis to screen down.
    const home=buttons.find(b=>b.id==='home'),light=buttons.find(b=>b.id==='light');
    assert.ok(home&&light,'Missing header controls');
    const dx=light.x-home.x,dy=light.y-home.y;
    assert.ok(rotated?dy>Math.abs(dx):dx>Math.abs(dy),'Unexpected header rotation');
    if(viewport===portrait)assert.ok(await page.locator('#orientation').isVisible(),'Orientation toggle missing');
    assert.equal(await page.getAttribute('#detail','aria-pressed'),'false','Quality changed to lite');
  }

  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>document.body.dataset.ready==='true'||document.querySelector('#loading button'),null,{timeout:90000});
  assert.equal(await page.getAttribute('body','data-ready'),'true',await page.locator('#loadlabel').textContent());
  await checkLayout(portrait,false);
  if(process.env.SCREENSHOTS)await page.screenshot({path:'shots/public-portrait.png'});
  await tap('#orientation');
  await checkLayout(portrait,true);

  if(process.env.SCREENSHOTS)await page.screenshot({path:'shots/public-landscape.png'});
  await tap('#guide');
  await page.waitForFunction(()=>!document.querySelector('#running').hidden&&parseFloat(document.querySelector('#track span').style.width)>0);
  await tap('#play');
  await page.locator('#play[aria-label="继续导览"]').waitFor();
  const progress=()=>page.locator('#track span').evaluate(el=>el.style.width);
  const paused=await progress();
  await paint();
  assert.equal(await progress(),paused,'Tour advanced while paused');
  await tap('#exitTour');
  await page.locator('#running').waitFor({state:'hidden'});
  await page.locator('#stick').waitFor();

  // Move along both physical axes. The rendered knob should follow the finger.
  const origin=await center('#stick');
  await touch('touchStart',origin);
  try{
    for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
      await touch('touchMove',{x:origin.x+32*dx,y:origin.y+32*dy});
      await paint();
      const knob=await center('#stick span');
      near(knob.x-origin.x,27*dx,3,'Joystick X');
      near(knob.y-origin.y,27*dy,3,'Joystick Y');
    }
  }finally{await touch('touchEnd')}
  await paint();
  const released=await center('#stick span');
  near(Math.hypot(released.x-origin.x,released.y-origin.y),0,1,'Joystick release');

  await tap('#places');
  await page.locator('#picker').waitFor();
  await tap('[data-zoom="loc"]');
  await paint();
  const mid=await center('#chart');
  await page.touchscreen.tap(mid.x,mid.y);
  await page.locator('#chosen').waitFor();
  await tap('#unpick');
  // Track the cyan position arrow in unrotated canvas pixels, independent of device DPR.
  const marker=()=>page.locator('#chart').evaluate(canvas=>{
    const {width:w,height:h}=canvas,pixels=canvas.getContext('2d').getImageData(0,0,w,h).data;
    // Stroke shadows tint the arrow. Exclude isolated antialiased map edges.
    const cyan=i=>pixels[i]<105&&pixels[i+1]>120&&pixels[i+2]-pixels[i+1]>21&&pixels[i+1]-pixels[i]>65;
    let x=0,y=0,n=0;
    for(let i=4*w;i<pixels.length-4*w;i+=4){
      if(!cyan(i)||!cyan(i-4)||!cyan(i+4)||!cyan(i-4*w)||!cyan(i+4*w))continue;
      x+=(i/4)%w;y+=Math.floor(i/4/w);n++;
    }
    if(!n)throw Error('Position arrow missing on map');
    return {x:x/n*canvas.clientWidth/w,y:y/n*canvas.clientHeight/h};
  });
  await paint();
  if(process.env.SCREENSHOTS)await page.screenshot({path:'shots/public-map.png'});
  const before=await marker();
  await touch('touchStart',mid);
  try{
    // Logical (+48,+24) maps to physical (-24,+48) in the rotated viewport.
    for(let step=1;step<=3;step++)await touch('touchMove',{x:mid.x-step*8,y:mid.y+step*16});
  }finally{await touch('touchEnd')}
  await paint();
  const after=await marker();
  near(after.x-before.x,48,3,'Map pan X');
  near(after.y-before.y,24,3,'Map pan Y');
  assert.ok(await page.locator('#chosen').isHidden(),'Drag interpreted as a tap');

  await tap('[data-zone="2"]');
  const profile=page.locator('#profile svg');
  await profile.waitFor();
  const rect=await profile.boundingBox();
  const at=f=>({x:rect.x+rect.width/2,y:rect.y+rect.height*f});
  const checkProfile=async f=>{
    await paint();
    near(Number(await profile.getAttribute('aria-valuenow')),1000*f,20,'Profile distance');
    assert.match(await profile.getAttribute('aria-valuetext'),/模拟高程/);
    assert.equal(await profile.locator('.probe').getAttribute('visibility'),'visible');
  };
  await touch('touchStart',at(.25));
  try{
    await checkProfile(.25);
    await touch('touchMove',at(.75));
    await checkProfile(.75);
  }finally{await touch('touchEnd')}
  await tap('#picker [data-close]');
  await tap('#orientation');
  await checkLayout(portrait,false);

  // Rotate the device during an active CSS rotation. Only one rotation may remain.
  await tap('#orientation');
  await checkLayout(portrait,true);
  await page.setViewportSize(landscape);
  await checkLayout(landscape,false);
  assert.deepEqual(errors,[]);
  console.log('PASS: mobile landscape fallback, tour, joystick, map, elevation profile and device rotation');
}finally{await browser.close()}
