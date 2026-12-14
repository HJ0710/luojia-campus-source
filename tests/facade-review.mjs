import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {settle} from './settle.mjs';

const DEFAULT_URL='http://127.0.0.1:5288/';
const DEFAULT_MODE='balanced';
const VIEWPORT={width:1600,height:912};
const BROWSER_ARGS=[
  '--enable-webgl',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--disable-background-timer-throttling',
];

function parseArguments(argv){
  let inputUrl=process.env.TEST_URL||DEFAULT_URL;
  let mode=process.env.MODE||DEFAULT_MODE;
  let output=process.env.FACADE_OUTPUT||'shots/facade-review';
  const names=[];
  for(let i=0;i<argv.length;i++){
    const arg=argv[i];
    if(arg==='--url'&&argv[i+1]){inputUrl=argv[++i];continue}
    if(arg.startsWith('--url=')){inputUrl=arg.slice(6);continue}
    if(arg==='--mode'&&argv[i+1]){mode=argv[++i];continue}
    if(arg.startsWith('--mode=')){mode=arg.slice(7);continue}
    if(arg.startsWith('--output=')){output=arg.slice(9);continue}
    if(/^https?:\/\//i.test(arg)&&names.length===0){inputUrl=arg;continue}
    if(!arg.startsWith('--'))names.push(arg);
  }
  return {inputUrl,mode,names,output};
}

function local([x,y,z]){
  const c=Math.cos(.23121563595305708),s=Math.sin(.23121563595305708);
  return [514.70+x*c+z*s,55.81+y,-750.50-x*s+z*c];
}

const SHOTS={
  'library-front':{
    label:'老图书馆正面',
    position:local([0,17.03,-42.7]),
    target:local([.4,26.5,-74]),
    fov:53,
  },
  'library-detail':{
    label:'老图书馆近景',
    position:local([2.3,17.1,-56.9]),
    target:local([-.30,20.6,-68]),
    fov:55,
  },
  'library-wing':{
    label:'老图书馆侧翼',
    position:local([-15,17.32,-48.95]),
    target:local([0,24,-69]),
    fov:60,
  },
  'oldhall-front':{
    label:'老斋舍正面',
    position:local([15.5,-.63,12.7]),
    target:local([26,5,0]),
    fov:58,
  },
  'oldhall-oblique':{
    label:'老斋舍斜向局部',
    position:local([0,1.6,3.28]),
    target:local([0,4.5,-4]),
    fov:64,
  },
  'songqing-front':{
    label:'宋卿体育馆正面',
    position:[267.5,32.2,-616.9],
    target:[307,43.6,-618.4],
    fov:62,
    terrainEye:true,
  },
  'songqing-gable':{
    label:'宋卿体育馆侧山墙',
    position:[301.07,39.685,-663.37],
    target:[304.10,47.8,-639.56],
    fov:52,
    terrainEye:true,
  },
};

const {inputUrl,mode,names,output}=parseArguments(process.argv.slice(2));
const OUTPUT_ROOT=resolve(process.cwd(),output);
const REPORT_PATH=resolve(OUTPUT_ROOT,'report.json');
const selected=names.length?names:Object.keys(SHOTS);
for(const name of selected)assert(SHOTS[name],`Unknown facade view ${name}`);

const targetUrl=new URL(inputUrl);
targetUrl.searchParams.set('review','1');
targetUrl.searchParams.set('lab','1');
if(!targetUrl.searchParams.has('view'))targetUrl.searchParams.set('view','star');
if(!targetUrl.searchParams.has('mode'))targetUrl.searchParams.set('mode',mode);

await mkdir(OUTPUT_ROOT,{recursive:true});

const report={
  script:'tests/facade-review.mjs',
  startedAt:new Date().toISOString(),
  url:targetUrl.href,
  mode:targetUrl.searchParams.get('mode')||mode,
  viewport:VIEWPORT,
  outputDirectory:OUTPUT_ROOT,
  reportPath:REPORT_PATH,
  selected,
  navigationMs:null,
  readyMs:null,
  detailReadyMs:null,
  highDetail:null,
  shots:[],
  pageErrors:[],
  consoleErrors:[],
  consoleWarnings:[],
  webglErrors:[],
  requestFailures:[],
  httpFailures:[],
  resourceErrors:[],
  unhandledRejections:[],
  contextLosses:[],
  contextRestores:[],
  failure:null,
  passed:false,
};

let browser;
let page;

function addUnique(list,value){
  if(value&&!list.includes(value))list.push(value);
}

try{
  browser=await chromium.launch({
    channel:process.env.BROWSER||'chrome',
    headless:true,
    args:BROWSER_ARGS,
  });
  page=await browser.newPage({
    viewport:VIEWPORT,
    deviceScaleFactor:1,
    reducedMotion:'reduce',
  });
  page.setDefaultTimeout(30000);
  await page.addInitScript(()=>{
    const state=globalThis.__facadeReview={
      contextLost:[],
      contextRestored:[],
      resourceErrors:[],
      unhandledRejections:[],
    };
    document.addEventListener('webglcontextlost',event=>{
      state.contextLost.push({
        time:performance.now(),
        target:event.target?.id||event.target?.tagName||'unknown',
        status:event.statusMessage||'',
      });
    },true);
    document.addEventListener('webglcontextrestored',event=>{
      state.contextRestored.push({
        time:performance.now(),
        target:event.target?.id||event.target?.tagName||'unknown',
      });
    },true);
    window.addEventListener('error',event=>{
      const target=event.target;
      if(target&&target!==window&&(target.src||target.href)){
        state.resourceErrors.push({
          url:target.src||target.href,
          tag:target.tagName||'unknown',
          message:event.message||'resource load error',
        });
      }
    },true);
    window.addEventListener('unhandledrejection',event=>{
      state.unhandledRejections.push(String(event.reason?.stack||event.reason||'Unhandled rejection'));
    });
  });
  page.on('pageerror',error=>{
    const text=error.stack||error.message;
    addUnique(report.pageErrors,text);
  });
  page.on('console',message=>{
    const text=message.text();
    const type=message.type();
    const webgl=/\b(?:GL_[A-Z0-9_]+|WebGL|WEBGL|OUT_OF_MEMORY|context\s*(?:lost|restored))\b/i.test(text);
    if(type==='error')addUnique(report.consoleErrors,text);
    if(type==='warning')addUnique(report.consoleWarnings,text);
    if(webgl)addUnique(report.webglErrors,`${type}: ${text}`);
  });
  page.on('requestfailed',request=>{
    report.requestFailures.push({
      url:request.url(),
      method:request.method(),
      failure:request.failure()?.errorText||'request failed',
    });
  });
  page.on('response',response=>{
    if(response.status()>=400){
      report.httpFailures.push({url:response.url(),status:response.status(),statusText:response.statusText()});
    }
  });

  const navigationStarted=Date.now();
  await page.goto(targetUrl.href,{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>window.survey&&document.body.dataset.ready==='true'||document.querySelector('#loading button'),null,{timeout:120000});
  report.navigationMs=Date.now()-navigationStarted;
  assert.equal(await page.getAttribute('body','data-ready'),'true',await page.locator('#loadlabel').innerText());
  report.readyMs=Date.now()-navigationStarted;

  const detailStarted=Date.now();
  await page.waitForFunction(()=>document.body.dataset.detailReady==='true',null,{timeout:120000});
  await settle(page,120000);
  report.detailReadyMs=Date.now()-detailStarted;

  await page.addStyleTag({content:'body> :not(#view){display:none!important}#view{display:block!important}'});
  await page.evaluate(()=>{
    document.body.classList.add('facade-review');
    const canvas=document.getElementById('view');
    canvas?.focus({preventScroll:true});
  });

  report.highDetail=await page.evaluate(()=>{
    const {renderer,world,scene,assets}=survey;
    const stream=world?.stream?.stats?.()||null;
    const textureStatus=Object.fromEntries(Object.entries(assets||{}).map(([name,texture])=>[
      name,
      {
        loaded:!!texture?.image,
        width:texture?.image?.width||0,
        height:texture?.image?.height||0,
        needsUpdate:!!texture?.needsUpdate,
      },
    ]));
    let nodes=0,meshes=0,materials=0;
    const materialSet=new Set();
    scene?.traverse(object=>{
      nodes++;
      if(object.isMesh||object.isInstancedMesh)meshes++;
      for(const material of Array.isArray(object.material)?object.material:[object.material]){
        if(material)materialSet.add(material);
      }
    });
    materials=materialSet.size;
    return {
      requestedMode:new URL(location.href).searchParams.get('mode')||'balanced',
      ready:document.body.dataset.ready==='true',
      detailReady:document.body.dataset.detailReady==='true',
      streamDetailed:!!world?.stream?.detailed,
      streaming:document.body.dataset.streaming==='true',
      incomplete:document.body.dataset.incomplete||null,
      stream,
      textureStatus,
      scene:{nodes,meshes,materials,children:scene?.children?.length||0},
      render:{...renderer.info.render},
      memory:{...renderer.info.memory},
      highDetailMarker:!!scene?.getObjectByName('Curved eaves and glazed tiles'),
      heapMiB:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null,
    };
  });

  for(const name of selected){
    const shot=SHOTS[name];
    const shotStarted=Date.now();
    await page.evaluate(async ({name,position,target,fov,terrainEye})=>{
      const {camera,lighting,shadowUpdate,world}=survey;
      await lighting(0);
      const eye=[...position];
      if(terrainEye)eye[1]=world.elevation(eye[0],eye[2])+1.685;
      camera.position.fromArray(eye);
      camera.lookAt(...target);
      camera.fov=fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      shadowUpdate(true);
      await world.stream.idle();
    },{name,...shot});
    await settle(page,120000);
    await page.waitForTimeout(420);
    const quality=await page.evaluate(name=>{
      const {renderer,world,scene,assets}=survey;
      const gl=renderer.getContext();
      const stream=world?.stream?.stats?.()||null;
      const textureStatus=Object.fromEntries(Object.entries(assets||{}).map(([key,texture])=>[
        key,
        {loaded:!!texture?.image,width:texture?.image?.width||0,height:texture?.image?.height||0},
      ]));
      return {
        name,
        glError:gl?.getError?.()??null,
        ready:document.body.dataset.ready==='true',
        detailReady:document.body.dataset.detailReady==='true',
        streamDetailed:!!world?.stream?.detailed,
        streaming:document.body.dataset.streaming==='true',
        incomplete:document.body.dataset.incomplete||null,
        stream,
        render:{...renderer.info.render},
        memory:{...renderer.info.memory},
        textureStatus,
        highDetailMarker:!!scene?.getObjectByName('Curved eaves and glazed tiles'),
        heapMiB:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null,
      };
    },name);
    if(quality.glError!==0)report.webglErrors.push(`${name}: gl.getError()=${quality.glError}`);
    const screenshotPath=resolve(OUTPUT_ROOT,`${name}.jpg`);
    await page.screenshot({path:screenshotPath,type:'jpeg',quality:95,animations:'disabled',caret:'hide',timeout:30000});
    report.shots.push({name,label:shot.label,path:screenshotPath,elapsedMs:Date.now()-shotStarted,quality});
    console.log(`${name} ${JSON.stringify({path:screenshotPath,elapsedMs:Date.now()-shotStarted,quality})}`);
  }

  const runtime=await page.evaluate(()=>globalThis.__facadeReview||{});
  report.contextLosses=runtime.contextLost||[];
  report.contextRestores=runtime.contextRestored||[];
  report.resourceErrors=runtime.resourceErrors||[];
  report.unhandledRejections=runtime.unhandledRejections||[];
  report.highDetail.runtime=runtime;

  const finalStream=report.shots.at(-1)?.quality?.stream||report.highDetail.stream||{};
  const blocking=[
    ...report.pageErrors,
    ...report.consoleErrors,
    ...report.requestFailures.map(item=>`${item.method} ${item.url}: ${item.failure}`),
    ...report.httpFailures.map(item=>`${item.status} ${item.url}`),
    ...report.resourceErrors.map(item=>`${item.tag} ${item.url}: ${item.message}`),
    ...report.unhandledRejections,
    ...report.contextLosses.map(item=>`WebGL context lost on ${item.target}`),
    ...report.webglErrors,
  ];
  if(report.highDetail.incomplete)blocking.push(`Incomplete resources: ${report.highDetail.incomplete}`);
  if(!report.highDetail.streamDetailed)blocking.push('High-detail stream is incomplete');
  if(finalStream.errors)blocking.push(`Stream errors: ${finalStream.errors}`);
  if(finalStream.fallbacks)blocking.push(`Model fallbacks: ${finalStream.fallbacks}`);
  assert.equal(blocking.length,0,blocking.join('\n'));
  assert.equal(report.shots.length,selected.length);
  assert.equal(report.highDetail.detailReady,true,'High-detail mode did not complete');
  report.passed=true;
}catch(error){
  report.failure=error.stack||String(error);
  throw error;
}finally{
  report.finishedAt=new Date().toISOString();
  report.totalMs=Date.parse(report.finishedAt)-Date.parse(report.startedAt);
  await writeFile(REPORT_PATH,JSON.stringify(report,null,2)+'\n');
  await browser?.close();
}






