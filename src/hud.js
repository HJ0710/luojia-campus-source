import dataGuide from '../DATA.md?raw';
import credits from '../REFERENCES.md?raw';
import {zipSync,strToU8} from 'fflate';
import {localPoint} from './coordinates.js';
import {createElement,Smartphone,Sun,Sunset,Volume2,VolumeX,Maximize,Minimize,CircleHelp,ChevronDown,MapPin,Camera,Map as MapIcon,Play,Pause,Drone,Info,Check,X,Eye,Footprints,Route,LocateFixed,Plus,Minus,Navigation,Scan,ChevronUp,UserRound,Gauge,Bike} from 'lucide';
import {views,visitor} from './visitor.js';
import {charts} from './map.js';
import {trails,composeTrail,trailMarkup} from './trails.js';
import {lite,switchDetail} from './quality.js';
import {ambience} from './acoustics.js';

const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const icons={phone:Smartphone,sun:Sun,sunset:Sunset,volume:Volume2,mute:VolumeX,expand:Maximize,minimize:Minimize,help:CircleHelp,down:ChevronDown,pin:MapPin,camera:Camera,map:MapIcon,play:Play,pause:Pause,orbit:Drone,info:Info,check:Check,close:X,eye:Eye,walk:Footprints,route:Route,locate:LocateFixed,plus:Plus,minus:Minus,needle:Navigation,fit:Scan,up:ChevronUp,person:UserRound,gauge:Gauge,bike:Bike};
const icon=name=>createElement(icons[name],{'aria-hidden':'true'});
const swap=(sel,id)=>$(sel+' svg').replaceWith(icon(id));
const fmt=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
const photo=v=>window.__STOCK?.['places/'+v.key+'.jpg']??(import.meta.env.BASE_URL+'places/'+v.key+'.jpg');
const set=(s,attr,value)=>$(s).setAttribute(attr,String(value));
const pressed=(s,t)=>set(s,'aria-pressed',t);
const toggleClass=(c,t)=>document.body.classList.toggle(c,t);

export function mount(camera,canvas,solids,app){
  const sound=ambience();let control,maps,timer,baseTime,clean=false,focusReturn;
  const popup=$('#popup'),picker=$('#picker'),illumination=$('#lighting');
  const prefersReduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  $$('[data-ico]').forEach(el=>el.replaceWith(icon(el.dataset.ico)));

  function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),2200)}
  function places(open,zone=-1,selection=0){
    picker.hidden=!open;toggleClass('choosing',open);set('#places','aria-expanded',open);
    if(!open)routeRequest++;
    if(open){
      light(false);control.resetInput();filter(zone,selection);
      requestAnimationFrame(()=>{picker.querySelector('button').focus({preventScroll:true})})
    }
  }
  function light(open){illumination.hidden=!open;set('#light','aria-expanded',open);if(open)places(false)}
  function dismiss(){
    const any=!popup.hidden||!picker.hidden||!illumination.hidden;
    places(false);light(false);
    if(!popup.hidden){popup.hidden=true;$('#hud').inert=false;focusReturn?.focus({preventScroll:true})}
    return any
  }
  function modal(title,body){
    places(false);light(false);control.resetInput();if(control.touring&&!control.touring.paused)control.toggleTour();
    if(popup.hidden)focusReturn=document.activeElement;
    $('#title').textContent=title;$('#body').innerHTML=body;
    popup.hidden=false;$('#hud').inert=true;$('#popup article').scrollTop=0;$('#popup [data-close]').focus({preventScroll:true});
    $('#sources')?.addEventListener('click',sources);
    $('#hideHUD')?.addEventListener('click',hideHud)
  }
  function changeMode(){
    const label=lite?'标准画质':'省内存模式';
    modal('切换至'+label, '<p>'+(lite?'标准画质将使用更清晰的纹理和阴影。内存紧张时，建议继续使用省内存模式。':'降低纹理、反射和树木细节，保留地形、道路、全部景点和步行功能。')+'</p><small>切换时会重新加载页面，并返回当前景点。</small><div class="note"><button id="confirm">切换并重新加载</button><button id="cancelMode">取消</button></div>');
    $('#confirm').onclick=()=>switchDetail(lite?'balanced':'lite',views[control.index].key);
    $('#cancelMode').onclick=dismiss
  }
  function help(){
    modal('漫游指南',`
      <div class="tiprow"><span>移动</span><b>W A S D　或　方向键</b></div>
      <div class="tiprow"><span>主干道骑电动车 / 下车</span><b>B</b></div>
      <small>到环山北路等主干道，点「骑电动车」上车。W 前进，A / D 转向，S 刹车，按住可倒车。手机推摇杆控制。离开主干道或开始步行导航时会自动下车。</small>
      <div class="tiprow"><span>加快脚步</span><b>按住 Shift</b></div>
      <div class="tiprow"><span>环顾四周</span><b>拖动鼠标或滑动屏幕</b></div>
      <div class="tiprow"><span>第一人称与第三人称</span><b>V</b></div>
      <div class="tiprow"><span>鼠标跟随 / 释放光标</span><b>L / Esc</b></div>
      <div class="tiprow"><span>步行前往或从空中落地</span><b>点击地面</b></div>
      <div class="tiprow"><span>变焦</span><b>鼠标滚轮</b></div>
      <div class="tiprow"><span>校园地图 · 切换步行与俯瞰</span><b>M　 G</b></div>
      <div class="tiprow"><span>俯瞰时升降</span><b>E 上升　Q 下降</b></div>
      <div class="tiprow"><span>播放或暂停导览与步行</span><b>空格</b></div>
      <div class="tiprow"><span>拍照 · 全屏 · 隐藏界面</span><b>P　 F　 H</b></div>
      <div class="rule"></div>
      <small>地图中点照片可直接抵达，脚印按钮会从当前位置带你沿路步行。切到「路线」可以预览高程曲线，从起点完整走一段校园路。按 Esc 退出路线，按 N 朝北。手机竖屏时可点右上角「横屏」，将手机顶部向左转。轻推左侧摇杆步行，推到底跑步，双指缩放地图。点击左上角回到九一二操场。</small>
      <div class="note"><button id="sources">场景与资料来源</button><button id="hideHUD">隐藏界面</button><button id="quality">${lite?'切换标准画质':'切换省内存模式'}</button></div>`);$('#quality').onclick=changeMode
  }
  function sources(){
    modal('关于这片校园',`
      <p>漫游覆盖珞珈门、樱园、九一二操场、珞珈山至信息学部等区域。道路与楼栋依公开地图建模，坡度根据高程网格及局部台阶调整。建筑立面、居民楼高度、树木和光影为近似还原，路线仅供虚拟漫游。</p>
      <div class="rule"></div>
      <small>路网与建筑　<a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">© OpenStreetMap 贡献者</a> · <a target="_blank" rel="noopener" href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a> · <button id="geoExport">导出衍生数据</button><br>
      地形与楼高　<a target="_blank" rel="noopener" href="https://zenodo.org/records/15645631">GEDTM30</a>（Yufeng Ho、Tom Hengl）<br><a target="_blank" rel="noopener" href="https://zenodo.org/records/7923866">CNBH-10m</a>（Wanben Wu）。高程与楼高数据按 CC BY 4.0 裁切、插值和调整。<br>
      树冠参考　<a target="_blank" rel="noopener" href="https://registry.opendata.aws/dataforgood-fb-forests/">Meta and World Resources Institute (WRI) – 2024. High Resolution Canopy Height Maps (CHM).</a> Source imagery for CHM © 2016 Maxar. Accessed 12 December 2026. <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>。已裁切、采样并重建植被。<br>
      校园格局　<a target="_blank" rel="noopener" href="https://www.whu.edu.cn/info/5231/257584.htm">武汉大学</a> · <a target="_blank" rel="noopener" href="https://pole.whu.edu.cn/cn/userfiles/image/202410/2024102319325414084.pdf#page=6">信息学部地图</a><br>
      形制与尺度　<a target="_blank" rel="noopener" href="https://www.dxh.gov.cn/YXLKG_16692/wszl/202401/P020250501656198080394.pdf#page=38">《武汉文史资料》</a><br>
      实景参考　<a target="_blank" rel="noopener" href="https://app.xinhuanet.com/news/article.html?articleId=72b085b22d4b67b94b7cd5a698cf0434">新华社航拍</a> · <a target="_blank" rel="noopener" href="https://news.hubeidaily.net/pc/c_5515813.html">湖北日报视频</a> · <a target="_blank" rel="noopener" href="https://news.whu.edu.cn/info/1481/446947.htm">武汉大学</a><br>
      正面题字按<a target="_blank" rel="noopener" href="https://live.eol.cn/watch/7655303">校门正面照片</a>描摹。北面题字轮廓据东窗屿拍摄的 <a target="_blank" rel="noopener" href="https://commons.wikimedia.org/wiki/File:Wuhan_University_Paifang_2024.jpg">Wuhan University Paifang 2024</a> 提取并立体化，原片采用 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> 许可。<br>
      天空与材质　<a target="_blank" rel="noopener" href="https://polyhaven.com/">Poly Haven</a> · <a target="_blank" rel="noopener" href="https://ambientcg.com/">ambientCG</a>　CC0<br>
      三维渲染　Three.js　　图标　Lucide</small>`);
    $('#geoExport').onclick=exportGeography
  }
  async function exportGeography(){

    const bundle={};
    for(const name of ['relief','groves','atlas','walking']){
      const path='survey/'+name+'.bin',base=window.__STOCK?.[path];
      const a=base?Uint8Array.from(atob(base),s=>s.charCodeAt(0)):new Uint8Array(await (await fetch(import.meta.env.BASE_URL+path)).arrayBuffer());
      bundle[name+'.bin']=a
    }
    bundle['DATA.md']=strToU8(dataGuide);
    bundle['REFERENCES.md']=strToU8(credits);
    save(new Blob([zipSync(bundle,{level:0})],{type:'application/zip'}),'luojia-geodata.zip')
  }
  function save(blob,name){
    const a=document.createElement('a');a.download=name;
    a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),12000)
  }
  function story(){
    const a=views[control.index];
    modal(a.name,`<figure><img class="photo" src="${photo(a)}" alt="${a.name}三维场景"></figure><p>${a.text}</p><div class="note"><button id="sources">场景与资料来源</button></div>`)
  }
  function hideHud(){
    dismiss();clean=!clean;toggleClass('clean',clean);$('#restore').hidden=!clean;$('#hud').inert=clean;
    if(clean)toast('按 H 或点击右上角恢复界面')
  }
  let cutId=0;
  function cut(action,arrival=false){
    const id=++cutId;clearTimeout(baseTime);dismiss();
    const cover=$('#veil');
    if(!prefersReduced)cover.className='on';
    const reveal=()=>{if(cutId===id)cover.className=''};
    const change=()=>{
      action();
      if(prefersReduced){reveal();return}
      const ready=arrival?solids.stream.forCamera(camera):()=>true;
      const start=performance.now();
      function wait(){
        if(id!==cutId)return;
        if(ready()||performance.now()-start>1500)requestAnimationFrame(reveal);
        else requestAnimationFrame(wait);
      }
      requestAnimationFrame(wait);
    };
    if(prefersReduced)change();else baseTime=setTimeout(change,185);
  }
  function go(index){clearTimeout(timer);$('#toast').classList.remove('show');cut(()=>control.visit(index),true)}
  function display(t,w){
    toggleClass('playing',!!t||!!w);
    $('#dock').hidden=!!t||!!w;$('#running').hidden=!t;$('#walking').hidden=!w;
  }
  function tour(t){
    display(t,null);
    if(t){
      swap('#play',t.paused?'play':'pause');
      set('#play','aria-label',t.paused?'继续导览':'暂停导览');
      $('#runName').textContent=t.paused?'已暂停':'自动导览';progress(t.t/t.duration,t.t)
    }
  }
  function route(w){
    if(!w?.follow){display(null,null);maps?.redraw(true);return}
    display(null,w);
    const left=Math.max(0,w.length-w.done);
    const stop=w.trail?.stops.find(q=>q.at>w.done+2);
    $('#walkName').textContent=w.paused?'已暂停':stop?.title??w.title;
    $('#walkMap').title=(w.trail?.title??w.title)+' · 查看地图';
    $('#remain').textContent=left>1000?(left/1000).toFixed(2)+' km':Math.ceil(left)+' m';
    $('#walkTrack i').style.width=100*w.done/w.length+'%';
    $('#rate').textContent=w.rate+'×';
    if($('#pauseWalk').dataset.paused!==String(w.paused)){
      $('#pauseWalk').dataset.paused=String(w.paused);swap('#pauseWalk',w.paused?'play':'pause');
      set('#pauseWalk','aria-label',w.paused?'继续步行':'暂停步行')
    }
  }
  function progress(f,t){$('#track span').style.width=f*100+'%';$('#timing').textContent=fmt(t)+' / '+fmt(control.duration)}
  function view(third){
    const label=third?'第一人称':'第三人称';
    $('#perspective span').textContent=label;
    swap('#perspective',third?'eye':'person');
    set('#perspective','title','切换至'+label+' (V)');
    set('#perspective','aria-label','切换至'+label)
  }
  function locate(i,air){
    const a=views[i];
    $('#spot').textContent=a.name;$('#latin').textContent=a.en;
    $('#spot').classList.toggle('long',a.name.length>6);
    $('#num').textContent=String(i+1).padStart(2,'0');$('#zone').textContent=a.zone?'信息学部':'文理学部';
    $$('#cards .place').forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
    pressed('#flight',air);$('#flight span').textContent=air?'步行':'俯瞰';swap('#flight',air?'walk':'orbit');
    $('.rise').hidden=!air;
    $('#perspective').hidden=air;
    $('#groundKeys').hidden=air;
    $('#hint .desktop').lastChild.textContent=air?'点击地面落地':'点击地面前往'
  }
  function key(e){
    if(e.code==='Escape'){if(!dismiss()){if(clean)hideHud();else if(control.touring)control.stopTour();else control.stopWay()}return}
    if(e.code==='Tab'&&(!popup.hidden||!picker.hidden)){
      const tab=Array.from((popup.hidden?picker:popup).querySelectorAll('button,a,[tabindex="0"]')).filter(b=>b.offsetWidth);
      const first=tab[0],last=tab.at(-1);
      if(e.shiftKey&&document.activeElement===first){last.focus();e.preventDefault()}
      else if(!e.shiftKey&&document.activeElement===last){first.focus();e.preventDefault()}
      return
    }
    if(!popup.hidden)return;
    if(e.code==='KeyM'){if(clean)hideHud();places(picker.hidden);return}
    if(!picker.hidden)return;
    if(/^Digit[0-9]$/.test(e.code)){go((Number(e.code.at(-1))||10)-1);return}
    if(e.code==='KeyH')hideHud();
    if(e.code==='KeyF')fullscreen();
    if(e.code==='KeyP')shot();
    if(e.code==='KeyG')control.takeFlight();
    if(e.code==='KeyN')control.focusNorth();
    if(e.code==='KeyB')control.toggleBike();
    if(e.code==='KeyV')control.toggleView();
    if(e.code==='KeyR')go(0);
    if(e.code==='Space'){e.preventDefault();if(control.route)control.toggleRoute();else guide()}
    if(e.code==='Slash'){if(clean)hideHud();help()}
  }
  const prepared=new Map();let activeTrail=null,routeRequest=0;
  const section=$('#profile');
  function probe(f){
    if(!activeTrail)return;
    const svg=section.querySelector('svg'),labels=section.querySelectorAll('.lineStats span');
    if(!svg)return;
    if(f==null){
      if(svg.dataset.live==='1'){
        svg.dataset.live='';
        labels[0].textContent=svg.dataset.full;labels[1].textContent=svg.dataset.range;
        svg.querySelector('.probe').setAttribute('visibility','hidden');maps.probe(null)
      }
      return
    }
    if(!svg.dataset.live){
      svg.dataset.full=labels[0].textContent;svg.dataset.range=labels[1].textContent;svg.dataset.live='1'
    }
    f=Math.max(0,Math.min(1,f));
    const profile=activeTrail.profile,dist=f*activeTrail.length;
    let i=0,j=profile.length-1;
    while(i+1<j){const k=(i+j)>>1;if(profile[k].d<dist)i=k;else j=k}
    const p=profile[i],q=profile[j],t=(dist-p.d)/Math.max(.00001,q.d-p.d);
    const node={x:p.x+t*(q.x-p.x),z:p.z+t*(q.z-p.z),y:p.y+t*(q.y-p.y)};
    const pin=svg.querySelector('.probe');
    pin.setAttribute('visibility','visible');pin.setAttribute('transform','translate('+240*f+' 0)');
    labels[0].textContent=Math.round(dist)+' m';labels[1].textContent='模拟高程 '+node.y.toFixed(1)+' m';
    svg.setAttribute('aria-valuenow',String(Math.round(f*1000)));
    svg.setAttribute('aria-valuetext',labels[0].textContent+' · '+labels[1].textContent);
    maps.probe(node)
  }
  function sampleProfile(e){
    const svg=section.querySelector('svg');if(!svg)return;
    const {x,y}=localPoint(e,svg);
    if(y<0||y>svg.clientHeight)return probe(null);
    probe(x/Math.max(1,svg.clientWidth))
  }
  section.addEventListener('pointermove',sampleProfile);
  section.addEventListener('pointerdown',sampleProfile);
  section.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')probe(null)});
  section.addEventListener('focusout',()=>probe(null));
  section.addEventListener('keydown',e=>{
    const q=+e.target.getAttribute('aria-valuenow')/1000;
    const target={ArrowLeft:q-.01,ArrowRight:q+.01,Home:0,End:1}[e.code];
    if(target!=null){e.preventDefault();e.stopPropagation();probe(target)}
  });
  function displayTrail(i){
    const token=++routeRequest;
    activeTrail=null;$('#profile').textContent='沿路采样地形…';$('#depart').disabled=true;
    $$('#trails button').forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));
    requestAnimationFrame(()=>{
      if(token!==routeRequest||picker.hidden)return;
      const route=prepared.get(i)??composeTrail(solids,control.nav,i);
      if(!route){$('#profile').textContent='路线加载失败，可尝试其他路线';return}
      activeTrail=route;prepared.set(i,route);
      maps.frameTrail(route);
      $('#depart span').textContent=route.lap?'开始慢跑':'从起点出发';
      $('#profile').innerHTML=trailMarkup(route);$('#depart').disabled=false
    })
  }
  for(const [i,t] of trails.entries()){
    const b=document.createElement('button');b.type='button';b.setAttribute('aria-pressed','false');
    b.innerHTML='<img loading="lazy" decoding="async" src="'+photo(views.find(v=>v.key===t.image))+'" alt=""><span><b>'+t.title+'</b><small>'+t.text+'</small></span>';
    b.onclick=()=>displayTrail(i);$('#trails').appendChild(b)
  }
  $('#depart').onclick=()=>{const trip=activeTrail;if(trip)cut(()=>control.follow(trip),true)};
  function filter(zone,selection=0){
    routeRequest++;
    $('#trails').hidden=zone!==2;$('#itinerary').hidden=zone!==2;$('#cards').hidden=zone===2;
    $('#catalogue').classList.toggle('itineraries',zone===2);
    $('#picker .panel-title span').textContent=zone===2?'在高程曲线上滑动，查看沿途位置':'选择地点直达，或沿路步行';
    $$('#filters button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.zone===zone)));
    $$('#cards .listing').forEach((b,i)=>b.hidden=zone>=0&&zone!==views[i].zone);
    if(zone===2){$('#trails').scrollTop=0;displayTrail(selection);if(selection)$('#trails').children[selection]?.scrollIntoView({block:'nearest',behavior:'instant'})}
    else{$('#cards').scrollTop=0;maps.fit(zone)}
  }
  function navigate(i,choice=null){
    dismiss();
    const ok=i>=0?control.walkToView(i):control.walkTo(choice,'选定位置',-1,true);
    if(ok)canvas.focus({preventScroll:true})
  }
  $('#count').textContent=views.length;
  views.forEach((a,i)=>{
    const row=document.createElement('div');row.className='listing';
    const b=document.createElement('button');b.className='place';
    b.innerHTML='<img alt="" loading="lazy" decoding="async" src="'+photo(a)+'"><small>'+String(i+1).padStart(2,'0')+'</small><span>'+a.name+'</span>';
    b.title='直达'+a.name;b.onclick=()=>go(i);
    const foot=document.createElement('button');foot.className='foot';
    foot.appendChild(icon('walk'));foot.title='步行到'+a.name;foot.setAttribute('aria-label',foot.title);foot.onclick=()=>navigate(i);
    row.append(b,foot);$('#cards').appendChild(row)
  });
  control=visitor(camera,canvas,solids,{
    bike(available,on){
      const label=on?'下车':'骑电动车';
      $('#bike').hidden=!available;
      pressed('#bike',on);$('#bike span').textContent=label;
      set('#bike','aria-label',label);set('#bike','title',label+' B')
    },
    locate,view,move:f=>maps?.redraw(f),route,
    fade:amount=>{$('#cuts').style.opacity=prefersReduced?'0':String(amount)},
    progress,tour,acting:()=>toggleClass('acted',true),point:app.point,isModal:()=>!popup.hidden||!picker.hidden,
    dismiss,toast,key
  });
  maps=charts(solids,control);
  function guide(){
    dismiss();control.toggleTour()
  }
  async function shot(){
    dismiss();
    try{
      const blob=await app.picture();
      if(!blob)throw new Error();
      save(blob,'珞珈漫游-'+views[control.index].name+'-'+Date.now()+'.png');
      const cover=$('#veil');cover.className='flash';setTimeout(()=>cover.className='',94);toast('照片已保存')
    }catch{toast('浏览器未能保存照片')}
  }
  async function fullscreen(){
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{toast('当前浏览器不支持全屏')}
  }
  document.addEventListener('fullscreenchange',()=>{
    const b=!!document.fullscreenElement;swap('#full',b?'minimize':'expand');set('#full','aria-label',b?'退出全屏':'全屏');set('#full','title',b?'退出全屏 F':'全屏 F')
  });
  if(!document.fullscreenEnabled)$('#full').hidden=true;
  $('#home').onclick=()=>go(0);
  $('#light').onclick=()=>light(illumination.hidden);
  $$('[data-hour]').forEach((b,i)=>b.onclick=()=>{
    light(false);if(b.getAttribute('aria-pressed')==='true')return;
    $$('[data-hour]').forEach((c,k)=>c.setAttribute('aria-pressed',String(k===i)));
    swap('#light',i?'sunset':'sun');$('#light span').textContent=i?'日落':'晴昼';cut(()=>app.lighting(i))
  });
  $('#audio').onclick=async()=>{
    light(false);
    try{const on=await sound();swap('#audio',on?'volume':'mute');pressed('#audio',on);
      const label=on?'关闭自然声':'开启自然声';set('#audio','title',label);set('#audio','aria-label',label)
    }catch{toast('此浏览器无法播放环境声')}
  };
  $('#orientation').addEventListener('click',()=>light(false));
  $('#full').onclick=fullscreen;$('#help').onclick=help;$('#story').onclick=story;
  $('#places').onclick=$('#mini').onclick=$('#walkMap').onclick=()=>places(picker.hidden);
  // Some mobile browsers suppress the synthetic click immediately after a pan.
  // Handle a short touch on release and keep native clicks for keyboard and mouse.
  for(const button of $$('#filters button')){
    let start=null;
    const select=()=>filter(+button.dataset.zone);
    button.addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch'&&e.isPrimary)start={x:e.clientX,y:e.clientY,id:e.pointerId};
    });
    button.addEventListener('pointercancel',()=>{start=null});
    button.addEventListener('pointerup',e=>{
      if(e.pointerId!==start?.id)return;
      const tap=Math.hypot(e.clientX-start.x,e.clientY-start.y)<10;
      start=null;
      if(tap)select();
    });
    button.onclick=e=>{if(e.pointerType!=='touch'&&button.getAttribute('aria-pressed')!=='true')select()};
  }
  $('#pauseWalk').onclick=()=>control.toggleRoute();$('#rate').onclick=()=>control.cycleRate();$('#exitWalk').onclick=()=>control.stopWay();
  $('#instant').onclick=()=>{const q=maps.choice;if(q.id>=0)go(q.id);else cut(()=>control.teleport(q.x,q.z),true)};
  $('#navigate').onclick=()=>navigate(maps.choice.id,maps.choice);
  $$('.rise button').forEach(b=>b.onclick=()=>control.raise(17*Number(b.dataset.altitude)));
  $('#detail').onclick=changeMode;pressed('#detail',lite);
  $('#guide').onclick=guide;$('#play').onclick=guide;$('#exitTour').onclick=()=>control.stopTour();
  $('#bike').onclick=()=>control.toggleBike();
  $('#perspective').onclick=()=>control.toggleView();
  $('#shot').onclick=shot;$('#flight').onclick=()=>control.takeFlight();
  $('#compass').onclick=()=>{dismiss();control.focusNorth()};$('#restore').onclick=hideHud;
  $$('[data-close]').forEach(b=>b.onclick=dismiss);
  popup.onclick=e=>{if(e.target===popup)dismiss()};
  const trailParam=new URLSearchParams(location.search).get('trail');
  const initialTrail=trails.findIndex(t=>t.id===trailParam);
  if(initialTrail>=0){
    control.visit(views.findIndex(v=>v.key===trails[initialTrail].via[0]));
    places(true,2,initialTrail)
  }
  return control
}

