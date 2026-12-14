import {settle} from './settle.mjs';
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {readFile,stat,mkdir,writeFile} from 'node:fs/promises';
import {unzipSync} from 'fflate';
import {views,byKey} from '../src/views.js';
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--ignore-gpu-blocklist','--enable-webgl','--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
const url=process.env.TEST_URL??pathToFileURL('珞珈漫游·校园版3.0.html').href;
const prefix=process.env.PREFIX||(url.startsWith('file:')?'offline':'site'),errors=[];
await mkdir('shots',{recursive:true});
const checks={browser:browser.version(),source:url.startsWith('file:')?'file':'http',rows:[]};
const devices=process.argv.includes('--desktop')?[false]:process.argv.includes('--phone')?[true]:[false,true];
try{
 for(const mobile of devices){
  const w=mobile?393:1440,h=mobile?852:855;
  const page=await browser.newPage({viewport:{width:w,height:h},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?2:1,acceptDownloads:true});
  const offline=url.startsWith('file:');
  if(offline)await page.context().setOffline(true);
  page.on('pageerror',e=>{errors.push(e.stack.slice(0,390));console.error(e.stack.slice(0,390))});
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('OUT_OF_MEMORY')){errors.push(m.text().slice(0,230));console.error(m.text().slice(0,230))}});
  page.on('requestfailed',r=>errors.push(r.url().slice(0,100)));
  const loads=[];
  page.on('request',r=>{if(r.url().startsWith('http'))loads.push(r.url().slice(0,110))});
  page.setDefaultTimeout(9900);
  const wait=t=>page.waitForTimeout(t);
  const click=sel=>mobile?page.tap(sel):page.click(sel);
  const get=sel=>page.locator(sel).innerText();
  const shot=async name=>{
    await wait(370);
    await page.screenshot({path:'shots/'+prefix+'-'+name+'.jpg',quality:92,timeout:19000})
  };
  async function arrive(key){
    await page.waitForFunction(n=>document.querySelector('#spot').textContent===n,views[byKey[key]].name);
    await settle(page)
  }
  const row={device:mobile?'touch':'desktop',viewport:[w,h],passed:false};checks.rows.push(row);
  const t=Date.now();
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:48000});
  await page.waitForFunction(()=>document.body.dataset.ready==='true'||document.querySelector('#loading button'),null,{timeout:55000});
  assert.equal(await page.getAttribute('body','data-ready'),'true',await page.locator('#loadlabel').innerText());
  row.readyObservedMs=Date.now()-t;
  await settle(page);await wait(670);
  const stats=await page.evaluate(()=>{
    const view=document.querySelector('#view');
    return {backing:[view.width,view.height],scripts:document.scripts.length,mode:document.querySelector('#detail').getAttribute('aria-pressed')==='true'?'lite':'balanced',heapMiB:Math.round(performance.memory?.usedJSHeapSize/1048576)}
  });
  Object.assign(row,stats);
  console.log(prefix,mobile?'phone':'desktop','ready ms',row.readyObservedMs,JSON.stringify(stats));
  const checkSize=(buffer,w,h)=>{
    const [x,y]=buffer;
    assert.ok(x*y<=(stats.mode==='lite'?932000:1960000),'drawing buffer exceeds budget '+buffer);
    assert.ok(Math.abs(x/y-w/h)<.005,'aspect ratio '+buffer+' vs '+[w,h])
  };
  if(!new URL(url).searchParams.has('mode'))assert.equal(stats.mode,'balanced','Default camera quality');
  checkSize(stats.backing,w,h);
  assert.equal(await get('#spot'),'九一二操场');assert.equal(await get('#count'),String(views.length));
  if(mobile){
    await shot('phone');
    await click('#mini');await shot('phone-picker');
    await click('[data-zone="2"]');
    await click('#trails button:nth-child(6)');await page.locator('#profile svg').waitFor();
    assert.match(await get('#profile'),/913 m/);
    await shot('phone-between');
    await click('#depart');await page.locator('#walking').waitFor();await wait(290);await click('#exitWalk');
    await click('#mini');
    await click('[data-zone="1"]');assert.equal(await page.locator('#cards .listing:visible').count(),views.filter(v=>v.zone===1).length);
    await click('#cards .listing:nth-child('+(byKey.info+1)+') .place');await arrive('info');
    await shot('phone-lab');await click('#flight');assert.equal(await get('#flight span'),'步行');
    await click('.rise [data-altitude="1"]');await wait(370);
    await click('#flight');await wait(200);
    const stick=await page.locator('#stick').boundingBox();
    assert.ok(stick&&stick.width>50);
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:stick.x+stick.width*.50,y:stick.y+5}]});
    await wait(490);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await shot('phone-walk');
    await click('#help');await shot('phone-help');await click('#popup [data-close]');
    await page.setViewportSize({width:852,height:393});await shot('phone-wide');
    const horizontal=await page.locator('#view').evaluate(c=>[c.width,c.height]);
    checkSize(horizontal,852,393);
    row.landscape=horizontal;console.log('landscape backing',horizontal);
    await click('#places');await shot('phone-wide-map');
    await click('[data-zone="2"]');await click('#trails button:last-child');await page.locator('#profile svg').waitFor();
    assert.match(await get('#profile'),/400 m/);await shot('phone-wide-track');
    await click('#depart');await page.locator('#walking').waitFor();await wait(420);
    assert.equal(await get('#rate'),'1×');await click('#exitWalk');
  }else{
    await shot('start');
    await click('#places');await shot('picker');
    await page.evaluate(()=>Promise.all([...document.images].map(img=>{img.loading='eager';return img.decode()})));
    assert.equal(await page.locator('#cards .place').count(),views.length);
    assert.equal(await page.evaluate(()=>Array.from(document.images).every(t=>t.naturalWidth>0)),true);
    await click('[data-zone="2"]');await page.locator('#profile svg').waitFor();
    assert.equal(await page.locator('#trails button').count(),8);
    await shot('trails');
    await click('#trails button:nth-child(5)');await page.locator('#profile svg').waitFor();
    assert.match(await get('#profile'),/664 m/);await shot('star-trail');
    await click('[data-zone="1"]');await shot('south');
    const xy=await page.locator('#chart').boundingBox();
    await page.mouse.click(xy.x+xy.width*.46,xy.y+xy.height*.48);
    assert.ok(await page.isVisible('#chosen'));await click('#unpick');
    await click('[data-zoom="more"]');await click('[data-zoom="less"]');await click('[data-zoom="loc"]');await click('[data-zoom="fit"]');
    await page.keyboard.press('Escape');
    for(const key of ['gate','crossroad','bend','sakura','old','admin','info','bamboo','star','liesmars','xinghu','hillroad']){
      const ix=byKey[key];await click('#places');await click('#cards .listing:nth-child('+(ix+1)+') .place');
      await arrive(key);assert.equal(await get('#num'),String(ix+1).padStart(2,'0'));await shot(key)
    }
    await page.keyboard.press('5');await arrive('gate');
    await page.keyboard.press('m');await click('#cards .listing:nth-child(3) .foot');
    assert.ok(await page.isVisible('#walking'));
    await wait(330);await click('#pauseWalk');
    const frozen=await get('#remain');
    await wait(340);assert.equal(await get('#remain'),frozen);
    await click('#rate');assert.equal(await get('#rate'),'4×');
    await click('#pauseWalk');await wait(1400);assert.notEqual(await get('#remain'),frozen);
    await shot('way');await click('#walkMap');await shot('route');await page.keyboard.press('Escape');
    await click('#exitWalk');
    await click('#home');await arrive('stadium');
    await click('#flight');assert.equal(await get('#flight span'),'俯瞰');await click('#flight');assert.equal(await get('#flight span'),'步行');
    await click('#light');await click('[data-hour="1"]');await settle(page);await wait(490);await shot('sunset');
    await click('#light');await click('[data-hour="0"]');await settle(page);await wait(520);
    await click('#audio');assert.equal(await page.getAttribute('#audio','aria-pressed'),'true');await click('#audio');
    await click('#story');await shot('story');await click('#sources');await shot('credits');
    const save=async selector=>{
      const dl=page.waitForEvent('download',{timeout:20000});await click(selector);const item=await dl;
      const f=await item.path(),size=(await stat(f)).size;
      if(selector==='#geoExport'){
        const files=unzipSync(await readFile(f));
        assert.ok(files['DATA.md']?.length>2500&&files['REFERENCES.md']?.length>1500);
        for(const name of ['relief','groves','walking','atlas']){
          const key=name+'.bin';assert.deepEqual(Buffer.from(files[key]),await readFile('public/survey/'+key))
        }
      }
      assert.ok(size>30000);return {size,name:item.suggestedFilename(),magic:(await readFile(f)).subarray(0,4).toString('hex')}
    };
    const z=await save('#geoExport');row.surveyBytes=z.size;assert.equal(z.magic,'504b0304');console.log('data',z);
    await page.keyboard.press('Escape');
    await click('#help');await shot('help');await page.keyboard.press('Escape');
    const png=await save('#shot');row.photoBytes=png.size;assert.equal(png.magic,'89504e47');console.log('photo',png);
    await page.keyboard.press('h');await wait(430);assert.ok(await page.isVisible('#restore'));await page.keyboard.press('h');
    await click('#guide');await wait(1480);await click('#play');assert.equal(await get('#runName'),'已暂停');
    await shot('tour');await click('#play');await wait(450);await click('#exitTour');
    await page.mouse.move(841,484);await page.mouse.down();await page.mouse.move(669,515,{steps:10});await page.mouse.up();await page.mouse.wheel(0,-160);
    await page.keyboard.down('w');await wait(530);await page.keyboard.up('w');await shot('walk');
    await click('#light');await click('#detail');await click('#cancelMode');
    if(offline)assert.equal(loads.length,0);
    console.log('HTTP requests',loads.length,'low texture URLs',loads.filter(q=>q.includes('/lite/')).length)
  }
  if(offline)assert.equal(loads.length,0);
  assert.deepEqual(errors,[]);
  row.httpRequests=loads.length;row.liteRequests=loads.filter(s=>s.includes('/lite/')).length;
  if(stats.mode==='balanced')assert.equal(row.liteRequests,0);
  row.passed=true;console.log(prefix,mobile?'touch':'mouse','passed');
  await page.context().close();
 }
}finally{
 await browser.close();
 await writeFile('shots/interface-'+prefix+'.json',JSON.stringify({...checks,errors},null,2)+'\n');
}