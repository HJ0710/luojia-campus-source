// Optional on-device diagnostics. Call tick with the rAF timestamp only after
// a frame was actually drawn. No extra render loop, network or persistent store.
const WINDOW=3600, SAMPLE_MS=500;
const round=n=>Math.round(n*100)/100;
const display=(n,unit='')=>n==null?'—':n+unit;
const ms=n=>n==null?'等待中':(n/1000).toFixed(2)+' 秒';
const size=n=>n==null?'不可用':(n/1048576).toFixed(2)+' MiB';

function timing(){
  const recent=new Float32Array(WINDOW);
  let count=0,total=0,stalls=0,worst=0,prev=null,n=0,sum=0,fps=null;
  return {
    reset(){prev=null;n=sum=0;fps=null},
    push(now){
      const dt=prev==null?0:now-prev;prev=now;
      if(!(dt>0&&Number.isFinite(dt)))return;
      recent[count%WINDOW]=dt;++count;total+=dt;
      if(dt>100)++stalls;
      worst=Math.max(worst,dt);sum+=dt;++n;
      if(sum>=1000){fps=Math.round(1000*n/sum);sum=n=0}
    },
    get fps(){return fps},
    snapshot(){
      // Sort only on an explicit request. The circular buffer never grows.
      const sorted=recent.slice(0,Math.min(count,WINDOW)).sort();
      const pct=q=>sorted.length?round(sorted[Math.ceil(q*sorted.length)-1]):null;
      return {validIntervals:count,activeMs:round(total),meanFps:total?round(1000*count/total):null,
        intervalsOver100ms:stalls,maxMs:count?round(worst):null,
        recent:{intervals:sorted.length,capacity:WINDOW,p50Ms:pct(.5),p95Ms:pct(.95),p99Ms:pct(.99)}};
    }
  };
}
function traffic(ready){
  // Resource Timing may omit worker traffic. Do not retain paths or hostnames.
  const records=['navigation','resource'].flatMap(k=>performance.getEntriesByType?.(k)??[]);
  function bytes(end){
    let entries=0,transferBytes=null,bodyBytes=null;
    for(const e of records){
      if(!(e.responseEnd>0&&e.responseEnd<=end))continue;
      ++entries;
      if(Number.isFinite(e.transferSize))transferBytes=(transferBytes??0)+e.transferSize;
      if(Number.isFinite(e.encodedBodySize))bodyBytes=(bodyBytes??0)+e.encodedBodySize;
    }
    return {entries,transferBytes,bodyBytes};
  }
  return {byReady:ready==null?null:bytes(ready),current:bytes(Infinity)};
}

const markup=`<style>
:host{position:fixed;inset:0;pointer-events:none;z-index:20;color:#f5f3ea;font:13px/1.5 var(--sans,system-ui,sans-serif);font-variant-numeric:tabular-nums;--gold:#f7dfb2;--muted:#bad1cd;--line:#ffffff24}
*{box-sizing:border-box}
[hidden]{display:none!important}
button,textarea{font:inherit;color:inherit}
button{cursor:pointer;touch-action:manipulation;padding:0 12px;min-height:40px;border:1px solid var(--line);border-radius:22px;background:#ffffff09;white-space:nowrap}
button:focus-visible,textarea:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
#pill{pointer-events:auto;position:absolute;top:calc(clamp(26px,4.7vh,54px) + env(safe-area-inset-top));left:50%;transform:translateX(-50%);border:1px solid #ffffff43;background:#0d2929d9;box-shadow:0 2px 12px #02131024;min-height:34px;display:flex;gap:8px;align-items:center;font-size:11px;letter-spacing:.02em}
#rate{color:var(--gold);font-size:12px}#counts{padding-left:8px;border-left:1px solid #ffffff38}
@media(max-width:1000px),(pointer:coarse){#pill{left:auto;right:calc(15px + env(safe-area-inset-right));top:calc(65px + env(safe-area-inset-top));transform:none}}
@media(min-width:741px) and (pointer:coarse){#pill{top:calc(89px + env(safe-area-inset-top))}}
@media(max-width:359px){#pill{font-size:10px;gap:5px;padding:0 8px;right:calc(9px + env(safe-area-inset-right))}#counts{padding-left:5px}}
#overlay{position:absolute;inset:0;pointer-events:auto;display:grid;grid-template-rows:minmax(0,1fr);place-items:center;background:#06191794;padding:calc(12px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left))}
section{width:min(100%,390px);max-height:100%;min-height:0;display:flex;flex-direction:column;background:#122f30;color:#f6faf5;border-radius:22px;border:1px solid #e3f6e13d;box-shadow:0 12px 54px #00150f57;overflow:hidden}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:12px 16px;flex:none}
header{border-bottom:1px solid var(--line)}h2{font-size:17px;letter-spacing:.06em;font-weight:550;margin:0}#close{min-width:40px;font-size:21px;line-height:1}
main{min-height:0;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;padding:12px 18px 5px}
article{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;padding-bottom:11px}
small,p,dt{color:var(--muted)}small{font-size:12px}strong{display:block;color:var(--gold);font-size:22px;font-weight:500;line-height:1.4}
dl{margin:0}dl div{display:flex;align-items:baseline;justify-content:space-between;gap:6px;border-top:1px solid var(--line);padding:7px 0}dt,dd{margin:0}dd{text-align:right}
p{font-size:11px;margin:8px 0;line-height:1.65}#status{color:var(--gold);font-size:12px;margin:0}#status:not(:empty){margin:6px 0}
textarea{width:100%;height:88px;background:#082223;border:1px solid var(--line);border-radius:8px;padding:5px;user-select:text;-webkit-user-select:text;font-size:16px}
footer{border-top:1px solid var(--line)}footer button{flex:auto;padding:0 9px;font-size:12px}#save{background:var(--gold);color:#153132}#hide{border-color:transparent;background:transparent;color:var(--muted)}
@media(max-height:470px),(max-width:350px){header,footer{padding:6px 10px}main{padding:8px 12px 5px}footer button{padding:0 6px;min-height:36px}dl div{font-size:12px;padding:5px 0}strong{font-size:19px}}
</style>
<button id="pill" type="button" aria-label="查看本机性能报告" aria-haspopup="dialog"><b id="rate">采样中</b><span id="counts">本机报告</span></button>
<div id="overlay" hidden><section role="dialog" aria-modal="true" aria-labelledby="title">
<header><h2 id="title">本机性能报告</h2><button id="close" type="button" aria-label="关闭报告">×</button></header>
<main><article><div><small>首次可操作</small><strong id="ready"></strong></div><div><small>关键细节首次就绪</small><strong id="detail"></strong></div></article>
<dl id="metrics"></dl>
<p id="method"></p>
<p>报告只在本机生成，无账号、定位或访问地址。隐藏后停止采样，刷新可重新开启。</p>
<textarea id="manual" readonly aria-label="手动复制 JSON" hidden></textarea><p id="status" role="status"></p></main>
<footer><button id="hide" type="button">隐藏并停止</button><button id="copy" type="button">复制 JSON</button><button id="save" type="button">下载 JSON</button></footer>
</section></div>`;

export function deviceReport({renderer,canvas,stream,mode}){
  const {body}=document,host=document.createElement('aside');
  host.id='device-report';host.hidden=true;
  const ui=host.attachShadow({mode:'open'});ui.innerHTML=markup;
  const get=id=>ui.getElementById(id);
  const pill=get('pill'),overlay=get('overlay'),status=get('status'),manual=get('manual');
  const masks=['picker','popup','lighting'].map(id=>document.getElementById(id)).filter(Boolean);
  const frames=timing();
  let ready=null,detail=null,running=false,stopped=false,lost=false,losses=0;
  let lastSample=-Infinity,peakModels=0,peakTiles=0,json='';
  body.append(host);

  function observe(){
    const stamp=performance.now();
    if(ready==null&&body.dataset.ready==='true')ready=stamp;
    if(detail==null&&body.dataset.detailReady==='true')detail=stamp;
    const covered=masks.some(m=>!m.hidden);
    host.hidden=!lost&&(ready==null||covered||body.classList.contains('clean'));
    const active=ready!=null&&!document.hidden&&!covered&&overlay.hidden&&!lost;
    if(active!==running){frames.reset();running=active;lastSample=-Infinity}
  }
  const observer=new MutationObserver(observe);
  observer.observe(body,{attributes:true,attributeFilter:['class','data-ready','data-detail-ready']});
  for(const m of masks)observer.observe(m,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',observe);
  const reset=()=>frames.reset();
  window.addEventListener('pageshow',reset);
  observe();

  function sample(){
    const s=stream.stats(),t=s.terrain??{},models=s.active.length,tiles=t.active?.length??0;
    peakModels=Math.max(peakModels,models,s.highWater??0);
    peakTiles=Math.max(peakTiles,tiles,t.highWater??0);
    return {landmarks:{active:models,peak:peakModels,limit:s.limit,evicted:s.evicted,errors:s.errors,workerFallbacks:s.fallbacks},
      terrain:{active:tiles,sampledPeak:peakTiles,total:t.tiles,evicted:t.evicted,usesOverview:t.decimated},pending:s.pending};
  }
  function snapshot(){
    return {format:'luojia-device-1',readyMs:ready==null?null:round(ready),detailReadyMs:detail==null?null:round(detail),
      frameTiming:frames.snapshot(),contextLosses:losses,stream:sample(),sampleIntervalMs:SAMPLE_MS,
      render:{mode:mode==='lite'?'lite':'balanced',width:canvas.width,height:canvas.height,
        geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures},
      environment:{offlineFile:location.protocol==='file:',coarsePointer:matchMedia('(pointer:coarse)').matches,
        viewport:[innerWidth,innerHeight],pixelRatio:round(devicePixelRatio||1)},
      transfer:traffic(ready),
      notes:['启动时间从页面导航开始，按应用首次就绪标记计时。','帧间隔按已绘制的动画帧时间戳计算，排除后台、菜单、地图、弹窗和报告打开期间。分位数采用最近有效样本，平均帧率与长帧次数覆盖整段有效时长。',
        '地形峰值为定时采样值。传输量取自页面可见的资源计时记录，缓存、本地文件及 Worker 请求可能使记录不完整。']};
  }
  function report(){
    const data=snapshot(),f=data.frameTiming,r=f.recent,a=data.stream.landmarks,b=data.stream.terrain;
    json=JSON.stringify(data,null,2);
    get('ready').textContent=ms(data.readyMs);get('detail').textContent=ms(data.detailReadyMs);
    const list=get('metrics');list.replaceChildren();
    for(const [label,value] of [
      ['有效时长 · 平均帧率',`${Math.round(f.activeMs/1000)} 秒 · ${display(f.meanFps,' FPS')}`],
      ['P50 / P95 / P99',r.intervals?`${r.p50Ms} / ${r.p95Ms} / ${r.p99Ms} ms`:'等待采样'],
      ['超过 100 ms · 最长帧',`${f.intervalsOver100ms} 次 · ${display(f.maxMs,' ms')}`],
      ['地标峰值 · 已回收',`${a.peak} 个 · ${a.evicted} 次`],
      ['地形采样峰值 · 已回收',`${b.sampledPeak} 块 · ${b.evicted} 次`],
      ['绘图分辨率',`${canvas.width} × ${canvas.height} · ${data.render.mode==='lite'?'轻量':'标准'}`],
      ['WebGL 上下文丢失',`${losses} 次`],
      ['首屏传输 · 累计传输',`${size(data.transfer.byReady?.transferBytes)} · ${size(data.transfer.current.transferBytes)}`]
    ]){
      const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
      dt.textContent=label;dd.textContent=value;row.append(dt,dd);list.append(row);
    }
    get('method').textContent=`帧耗时分位数取最近 ${r.intervals} 个有效间隔。后台、菜单、地图、弹窗和查看报告期间暂停采样。传输量限浏览器可见记录。`;
    manual.hidden=true;status.textContent='';
  }
  function close(){
    overlay.hidden=true;pill.hidden=false;json='';manual.value='';observe();
    if(!host.hidden)canvas.focus({preventScroll:true});
  }
  function onLoss(){
    lost=true;losses++;observe();get('rate').textContent='WebGL 已中断';get('counts').textContent='查看报告';
    if(!overlay.hidden)report();
  }
  function restored(){lost=false;observe()}
  canvas.addEventListener('webglcontextlost',onLoss);
  canvas.addEventListener('webglcontextrestored',restored);
  function stop(){
    stopped=true;observer.disconnect();document.removeEventListener('visibilitychange',observe);
    window.removeEventListener('pageshow',reset);canvas.removeEventListener('webglcontextlost',onLoss);
    canvas.removeEventListener('webglcontextrestored',restored);host.remove();canvas.focus({preventScroll:true});
  }
  // Only the pill and the opened panel receive pointer events. Let keyup reach
  // the visitor so an earlier movement key cannot get stuck when focus moves.
  for(const type of ['pointerdown','pointermove','pointerup','click','wheel','touchstart','touchmove']){
    host.addEventListener(type,e=>e.stopPropagation(),{passive:true});
  }
  host.addEventListener('keydown',e=>{
    e.stopPropagation();if(overlay.hidden)return;
    if(e.key==='Escape'){e.preventDefault();close()}
    if(e.key==='Tab'){
      const first=get('close'),last=get('save');
      if(ui.activeElement===(e.shiftKey?first:last)){e.preventDefault();(e.shiftKey?last:first).focus()}
    }
  });
  pill.onclick=()=>{
    report();pill.hidden=true;overlay.hidden=false;observe();ui.querySelector('main').scrollTop=0;
    get('close').focus({preventScroll:true});
  };
  overlay.onclick=e=>{if(e.target===overlay)close()};
  get('close').onclick=close;get('hide').onclick=stop;
  get('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(json);status.textContent='报告已复制'}
    catch{
      if(overlay.hidden||stopped)return;
      manual.hidden=false;manual.value=json;manual.focus();manual.select();status.textContent='请长按选中的文字复制，或下载 JSON';
    }
    status.scrollIntoView({block:'nearest'});
  };
  get('save').onclick=()=>{
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
    a.href=url;a.download='luojia-device.json';a.hidden=true;ui.append(a);
    try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
  };
  return function tick(now){
    if(stopped||!running)return;
    frames.push(now);
    if(now-lastSample<SAMPLE_MS)return;
    lastSample=now;
    const s=sample();
    const rate=display(frames.fps,' FPS'),counts=`地标 ${s.landmarks.active} · 地形 ${s.terrain.active}`;
    if(get('rate').textContent!==rate)get('rate').textContent=rate;
    if(get('counts').textContent!==counts)get('counts').textContent=counts;
  };
}
