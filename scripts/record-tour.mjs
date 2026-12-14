// Render the application's actual tour clock at fixed, half-open frame times.
// Usage: node scripts/record-tour.mjs [--software] [--resume]
import {chromium} from 'playwright-core';
import {mkdir,readFile,writeFile,rename,stat,access} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {settle} from '../tests/settle.mjs';

const rate=30,width=1920,height=1080,dir='shots/tour-1080p';
const source=await readFile('src/visitor.js','utf8');
const reels=[...source.split('const reels=[')[1].split('];')[0].matchAll(/\['([^']+)',(\d+),/g)].map(m=>({key:m[1],duration:+m[2]}));
assert.equal(reels.length,18);
const duration=reels.reduce((n,c)=>n+c.duration,0);
const file='珞珈漫游·校园版3.0-自动导览-1080p.mp4';
const ffmpeg=process.env.FFMPEG||'ffmpeg';
const target=new URL(process.env.DEV_URL||'http://127.0.0.1:5288/');
target.searchParams.set('review','1');target.searchParams.set('mode','balanced');target.searchParams.set('view','gate');
const software=process.argv.includes('--software'),resume=process.argv.includes('--resume');
const log={mode:'balanced',rate,width,height,duration,chapters:[],sourceSHA256:createHash('sha256').update(source).digest('hex'),errors:[]};
await mkdir(dir,{recursive:true});
const save=()=>writeFile(join(dir,'record.json'),JSON.stringify(log,null,2)+'\n');
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const start=Date.now();
try{
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'no-preference'});
  page.on('pageerror',e=>{console.error(e.message);log.errors.push(e.message)});
  page.on('console',e=>{if(e.type()==='error'||/OUT_OF_MEMORY|CONTEXT_LOST_WEBGL/i.test(e.text())){console.error(e.text().slice(0,150));log.errors.push(e.text().slice(0,200))}});
  await page.goto(target.href,{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>document.body.dataset.ready==='true'||document.querySelector('#loading button'),null,{timeout:75000});
  assert.equal(await page.getAttribute('body','data-ready'),'true');
  assert.equal(await page.getAttribute('#detail','aria-pressed'),'false');
  await settle(page);
  log.setup=await page.evaluate(async({width,height,rate,software})=>{
    const {control,world,pipe,renderer,camera,shadowUpdate,time}=window.survey;
    const {clipAt,views}=await import('/src/visitor.js');
    const originalStep=control.step,originalDraw=pipe.draw;
    control.step=()=>{};pipe.draw=()=>{};
    renderer.setDrawingBufferSize(width,height,1);pipe.size();
    const view=renderer.domElement,gl=renderer.getContext();
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:false});
    const ink=getComputedStyle(document.querySelector('#cuts')).backgroundColor;
    const credit=document.querySelector('#credit').textContent.trim();
    const config={codec:'avc1.64002a',width,height,framerate:rate,bitrate:30000000,bitrateMode:'variable',latencyMode:'realtime',hardwareAcceleration:software?'prefer-software':'prefer-hardware',avc:{format:'annexb'}};
    if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('AVC configuration unsupported');
    const wait=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const bytesToText=a=>{let text='';for(let i=0;i<a.length;i+=32768)text+=String.fromCharCode(...a.subarray(i,i+32768));return btoa(text)};
    const stamp=i=>Math.round(i*1000000/rate);
    control.toggleTour();
    window.recordChapter=async({key,first,count})=>{
      const blocks=[];let error,frames=0,waits=0,still;
      const encoder=new VideoEncoder({output(chunk){
        if(chunk.timestamp!==stamp(frames))error=`Out-of-order frame ${frames} at ${chunk.timestamp}`;
        if(frames===0&&chunk.type!=='key')error='Missing initial IDR';
        const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);blocks.push(data);frames++;
      },error(e){error=e.message}});
      encoder.configure(config);
      const stream=world.stream;
      try{
        for(let n=0;n<count;n++){
          const t=(first+n+.5)/rate,q=clipAt(t),entry=views[q.index];
          if(!control.touring||key!==entry.key)throw Error('Tour clock mismatch at '+t);
          time.value=t;originalStep(t-control.touring.t);shadowUpdate(n===0);
          if(n===0||!stream.clear||!stream.detailed){
            waits++;
            let timer;
            try{await Promise.race([stream.idle(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Asset wait timed out')),30000)})])}finally{clearTimeout(timer)}
            time.value=t;shadowUpdate(false);
          }
          if(gl.isContextLost()||!stream.detailed||view.width!==width||view.height!==height)throw Error('Frame unavailable at '+t+' '+JSON.stringify(stream.stats()));
          originalDraw();ctx.drawImage(view,0,0);
          ctx.save();
          ctx.textAlign='right';ctx.textBaseline='bottom';ctx.font='15px "Microsoft YaHei",sans-serif';
          ctx.shadowColor='rgba(0,0,0,.95)';ctx.shadowBlur=4;ctx.shadowOffsetY=1;
          ctx.fillStyle='rgba(255,255,255,.95)';ctx.fillText(credit,width-24,height-16);ctx.restore();
          if(q.fade>0){ctx.fillStyle=ink;ctx.globalAlpha=q.fade;ctx.fillRect(0,0,width,height);ctx.globalAlpha=1}
          if(n===Math.floor(count/2))still=canvas.toDataURL('image/jpeg',.94).split(',')[1];
          const frame=new VideoFrame(canvas,{timestamp:stamp(n),duration:stamp(n+1)-stamp(n)});
          try{encoder.encode(frame,{keyFrame:n%(rate*2)===0})}finally{frame.close()}
          if(encoder.encodeQueueSize>3||n%12===11)await wait();
          while(encoder.encodeQueueSize>4&&!error)await wait();
          if(error)throw Error(error);
        }
        await encoder.flush();
        if(error||frames!==count)throw Error(error||`Incomplete chapter ${frames}/${count}`);
        const bytes=new Uint8Array(await new Blob(blocks).arrayBuffer());
        return {name:views[control.index].name,key,first,frames,waits,still,data:bytesToText(bytes)};
      }finally{if(encoder.state!=='closed')encoder.close()}
    };
    return {duration:control.duration,buffer:[view.width,view.height],credit,ink,config,postProcessing:!!pipe.prewarmOutput,mode:document.querySelector('#detail').getAttribute('aria-pressed')};
  },{width,height,rate,software});
  assert.equal(log.setup.duration,duration);assert.deepEqual(log.setup.buffer,[width,height]);assert.equal(log.setup.mode,'false');assert.ok(log.setup.postProcessing);
  console.log('Recording',JSON.stringify(log.setup));await save();
  let position=0;const pieces=[];
  for(const [i,shot] of reels.entries()){
    const first=position*rate,count=shot.duration*rate;
    const prefix=join(dir,`${String(i+1).padStart(2,'0')}-${shot.key}`),piece=prefix+'.h264';
    let meta;
    if(resume){try{meta=JSON.parse(await readFile(prefix+'.json','utf8'));if(meta.frames!==count||meta.bytes!==(await stat(piece)).size||meta.sourceSHA256!==log.sourceSHA256)meta=null}catch{meta=null}}
    if(!meta){
      const {data,still,...result}=await page.evaluate(options=>window.recordChapter(options),{key:shot.key,first,count});
      assert.deepEqual(log.errors,[]);const bytes=Buffer.from(data,'base64');assert.ok(bytes.length>20000);
      await writeFile(piece,bytes);await writeFile(prefix+'.jpg',Buffer.from(still,'base64'));
      meta={...result,bytes:bytes.length,sourceSHA256:log.sourceSHA256};await writeFile(prefix+'.json',JSON.stringify(meta));
    }
    position+=shot.duration;log.chapters.push(meta);pieces.push(piece);await save();
    console.log(`${i+1}/${reels.length}`,meta.name,`${position}/${duration}s`,meta.frames,'frames',Math.round((Date.now()-start)/1000),'s elapsed');
  }
  assert.equal(position,duration);assert.deepEqual(log.errors,[]);
  await browser.close();
  const names=log.chapters.map((q,i)=>i===5?'樱花大道 · 俯瞰':i===6?'樱花大道 · 志德门':i===17?'九一二操场 · 全景':q.name);
  const tags=';FFMETADATA1\ntitle=珞珈漫游 · 武汉大学校园自动导览\ncomment=珞珈漫游 3.0 · © OpenStreetMap contributors\n'+log.chapters.map((q,i)=>`[CHAPTER]\nTIMEBASE=1/${rate}\nSTART=${q.first}\nEND=${q.first+q.frames}\ntitle=${names[i]}\n`).join('');
  await writeFile(join(dir,'chapters.ffmeta'),tags);
  const args=['-hide_banner','-loglevel','warning','-nostdin','-y','-fflags','+genpts','-r',String(rate),'-f','h264','-i','concat:'+pieces.map(p=>p.replaceAll('\\','/')).join('|'),'-f','ffmetadata','-i',join(dir,'chapters.ffmeta'),'-map','0:v:0','-map_metadata','1','-map_chapters','1','-c:v','copy','-video_track_timescale','90000','-movflags','+faststart',join(dir,'result.mp4')];
  const r=spawnSync(ffmpeg,args,{stdio:'inherit',windowsHide:true});if(r.error)throw r.error;assert.equal(r.status,0);
  await rename(join(dir,'result.mp4'),file);log.size=(await stat(file)).size;log.passed=true;await save();console.log(resolve(file),log.size);
}catch(e){log.failure=e.message;await save();throw e}finally{await browser.close()}
