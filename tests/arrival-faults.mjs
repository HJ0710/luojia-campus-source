// Inject independent startup failures into the built, high quality website.
// The first terrain request must recover. A failed full map must never mark
// the scene fully detailed until a subsequent network attempt succeeds.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {settle} from './settle.mjs';

await mkdir('shots',{recursive:true});
const base=new URL(process.env.TEST_URL||'http://127.0.0.1:4288/');
base.searchParams.set('view','stadium');
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
const record={passed:false,chrome:browser.version(),terrainAttempts:0,fullTextureAttempts:0,errors:[],failedPaths:[],mode:null};
try{
  const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  page.setDefaultTimeout(45000);
  const terrain=new URL('./terrain/relief.bin',base).href;
  const full=new URL('./materials/granite-color.jpg',base).href;
  let restored=false;
  page.on('pageerror',e=>record.errors.push(e.message));
  page.on('requestfailed',r=>{
    record.failedPaths.push(new URL(r.url()).pathname);
    if(![terrain,full].includes(r.url()))record.errors.push(`${r.url()} ${r.failure()?.errorText}`);
  });
  await page.route(terrain,route=>++record.terrainAttempts===1?route.abort('failed'):route.continue());
  await page.route(full,route=>{record.fullTextureAttempts++;return restored?route.continue():route.abort('failed')});
  await page.goto(base.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.body.dataset.ready==='true'&&document.body.dataset.incomplete?.includes('granite-color'));
  record.mode=await page.getAttribute('#detail','aria-pressed')==='false'?'balanced':'lite';
  assert.equal(record.mode,'balanced');
  const state=()=>page.evaluate(()=>({ready:document.body.dataset.ready,detail:document.body.dataset.detailReady,
    missing:document.body.dataset.incomplete??null,contextLost:document.querySelector('#view').getContext('webgl2').isContextLost()}));
  record.interrupted=await state();
  assert.deepEqual(record.interrupted,{ready:'true',detail:'false',missing:'granite-color',contextLost:false});
  assert.equal(record.terrainAttempts,2);
  assert.ok(record.fullTextureAttempts>0);
  await page.waitForFunction(()=>document.body.dataset.streaming==='false');
  restored=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await settle(page);
  record.recovered=await state();
  assert.deepEqual(record.recovered,{ready:'true',detail:'true',missing:null,contextLost:false});
  assert.ok(record.fullTextureAttempts>=2);
  assert.deepEqual(record.errors,[]);
  record.passed=true;
  console.log('Built website recovered from a failed terrain request and deferred texture retry.');
}catch(error){record.failure=error.message;throw error}
finally{await browser.close();await writeFile('shots/arrival-faults.json',JSON.stringify(record,null,2)+'\n')}
