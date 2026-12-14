// Run against the built website with npm run preview in another terminal.
// Touch emulation verifies controls and report structure, not phone GPU speed.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {settle} from './settle.mjs';

const base=new URL(process.env.TEST_URL||'http://127.0.0.1:4288/');
base.searchParams.delete('diagnose');
base.searchParams.delete('trail');
base.searchParams.delete('mode');
base.searchParams.set('view','stadium');
const report={method:'Exported website, desktop Chrome with touch and mobile viewport emulation at DPR 2.',
  defaultOff:false,rows:[],errors:[],passed:false};
const portrait={width:393,height:852},landscape={width:852,height:393};
await mkdir('shots',{recursive:true});
let browser;

async function load(page,url){
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>document.body.dataset.ready==='true'||document.querySelector('#loading button'),null,{timeout:90000});
  assert.equal(await page.getAttribute('body','data-ready'),'true',await page.locator('#loadlabel').innerText());
  await page.locator('#loading').waitFor({state:'hidden'});
  await settle(page);
}

async function geometry(target){
  await target.waitFor({state:'visible'});
  const g=await target.evaluate(el=>{
    const b=el.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
    const root=el.getRootNode(),top=document.elementFromPoint(x,y),inner=root.elementFromPoint(x,y);
    const controls='header button, .caption button, #controls button, #stick, #mini, .rise button';
    const overlaps=el.id!=='pill'?[]:[...document.querySelectorAll(controls)].filter(c=>{
      const r=c.getBoundingClientRect();
      return r.width>0&&r.height>0&&getComputedStyle(c).visibility!=='hidden'&&
        Math.min(r.right,b.right)-Math.max(r.left,b.left)>1&&Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)>1;
    }).map(c=>c.id||c.tagName);
    return {x:b.left,y:b.top,width:b.width,height:b.height,inside:b.left>=0&&b.top>=0&&b.right<=innerWidth+.5&&b.bottom<=innerHeight+.5,
      reachable:top===root.host&&el.contains(inner),overlaps};
  });
  assert.ok(g.inside&&g.reachable,`Clipped or covered ${target} ${JSON.stringify(g)}`);
  assert.deepEqual(g.overlaps,[],`Overlay interferes with the campus controls ${JSON.stringify(g)}`);
  return g;
}

function verify(data,row){
  assert.equal(data.format,'luojia-device-1');
  assert.ok(Number.isFinite(data.readyMs)&&data.readyMs>0&&Number.isFinite(data.detailReadyMs)&&data.detailReadyMs>=data.readyMs);
  assert.equal(data.contextLosses,0);
  const f=data.frameTiming,r=f.recent;
  assert.ok(Number.isInteger(f.validIntervals)&&f.validIntervals>0&&f.activeMs>0&&f.meanFps>0);
  assert.ok(Number.isInteger(f.intervalsOver100ms)&&f.intervalsOver100ms>=0&&f.intervalsOver100ms<=f.validIntervals);
  assert.equal(r.intervals,Math.min(f.validIntervals,r.capacity));
  assert.ok(r.p50Ms>0&&r.p50Ms<=r.p95Ms&&r.p95Ms<=r.p99Ms&&r.p99Ms<=f.maxMs+.01);
  const {landmarks:a,terrain:b}=data.stream;
  assert.ok(a.active>0&&a.peak>=a.active&&a.active<=a.limit);
  assert.ok(b.active>0&&b.sampledPeak>=b.active&&b.sampledPeak<=b.total);
  for(const n of [a.evicted,b.evicted])assert.ok(Number.isInteger(n)&&n>=0);
  assert.equal(data.render.mode,'balanced');
  assert.deepEqual([data.render.width,data.render.height],row.drawingBuffer);
  assert.deepEqual(data.environment.viewport,[row.viewport.width,row.viewport.height]);
  assert.equal(data.environment.coarsePointer,true);
  for(const v of [data.transfer.byReady,data.transfer.current]){
    assert.ok(v.entries>0);
    for(const n of [v.transferBytes,v.bodyBytes])assert.ok(Number.isFinite(n)&&n>=0);
  }
  assert.ok(data.transfer.byReady.entries<=data.transfer.current.entries);
  assert.doesNotMatch(JSON.stringify(data),/https?:\/\/|file:\/\/|"(?:url|href|userAgent|latitude|longitude|account|cookie)"\s*:/i);
}

try{
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,
    args:['--enable-webgl','--ignore-gpu-blocklist','--disable-background-timer-throttling']});
  report.browser=browser.version();
  const page=await browser.newPage({viewport:portrait,deviceScaleFactor:2,hasTouch:true,isMobile:true,acceptDownloads:true});
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('OUT_OF_MEMORY'))report.errors.push(m.text().slice(0,230))});
  const host=page.locator('#device-report'),pill=host.locator('#pill'),panel=host.locator('[role=dialog]');
  await load(page,base);
  assert.equal(await host.count(),0,'Diagnostics must be absent from the default page');
  report.defaultOff=true;
  const enabled=new URL(base);enabled.searchParams.set('diagnose','1');
  await load(page,enabled);
  await page.waitForFunction(()=>/\d+ FPS/.test(document.getElementById('device-report')?.shadowRoot?.getElementById('rate')?.textContent||''));
  for(const viewport of [portrait,landscape]){
    const row={viewport,passed:false};report.rows.push(row);
    await page.setViewportSize(viewport);
    await page.waitForFunction(({width,height})=>{
      const v=document.getElementById('view');
      return innerWidth===width&&innerHeight===height&&(v.width>v.height)===(width>height);
    },viewport);
    await settle(page);
    row.drawingBuffer=await page.locator('#view').evaluate(c=>[c.width,c.height]);
    row.pill=await geometry(pill);
    assert.match(await pill.innerText(),/地标\s*\d+.*地形\s*\d+/);
    await pill.tap();
    row.dialog=await geometry(panel);
    row.buttons={};
    for(const key of ['close','hide','copy','save'])row.buttons[key]=await geometry(host.locator('#'+key));
    const [download]=await Promise.all([page.waitForEvent('download'),host.locator('#save').tap()]);
    assert.equal(download.suggestedFilename(),'luojia-device.json');
    assert.equal(await download.failure(),null);
    const data=JSON.parse(await readFile(await download.path(),'utf8'));
    verify(data,row);row.download=data;
    await host.locator('#close').tap();
    await panel.waitFor({state:'hidden'});
    await pill.waitFor({state:'visible'});
    row.closed=true;
    const [opener,mask]=viewport===portrait?['#places','#picker']:['#help','#popup'];
    await page.locator(opener).tap();
    await page.locator(mask).waitFor({state:'visible'});
    await pill.waitFor({state:'hidden'});
    await page.locator(mask+' [data-close]').tap();
    await pill.waitFor({state:'visible'});
    row.autoHiddenBy=mask;row.passed=true;
  }
  await pill.tap();await host.locator('#hide').tap();
  await host.waitFor({state:'detached'});report.stopped=true;
  await page.locator('#help').tap();await page.locator('#popup [data-close]').tap();
  assert.equal(await host.count(),0,'Stopped diagnostics must remain detached');
  assert.deepEqual(report.errors,[]);report.passed=true;
  console.log('Optional diagnostics passed with two orientations and two JSON downloads.');
}catch(error){report.failure=error.stack;throw error}
finally{
  await browser?.close();
  await writeFile('shots/diagnose.json',JSON.stringify(report,null,2)+'\n');
}
