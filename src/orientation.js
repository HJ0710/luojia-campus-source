// Use the layout viewport as the authority. A browser may expose orientation
// APIs without granting the lock, or rotate after a fullscreen transition.
export function setupOrientation(){
  const button=document.querySelector('#orientation'),label=button.querySelector('span');
  const body=document.body,root=document.documentElement;
  const touch=matchMedia('(any-pointer: coarse)');
  const mobile=()=>touch.matches||navigator.maxTouchPoints>0||innerWidth<=500;
  let requested=mobile()&&new URLSearchParams(location.search).get('landscape')==='1';
  let ownFullscreen=false,lockRequested=false,sequence=0,previousPortrait;

  function layout(){
    const portrait=innerHeight>innerWidth;
    const rotate=requested&&portrait;
    const changed=body.classList.contains('rotated')!==rotate||portrait!==previousPortrait;
    previousPortrait=portrait;
    body.classList.toggle('rotated',rotate);
    body.classList.toggle('wide',rotate||(!portrait&&innerHeight<=590));
    button.hidden=!(requested||portrait&&mobile());
    button.setAttribute('aria-pressed',String(requested));
    button.setAttribute('aria-label',requested?'退出横屏':'切换横屏');
    label.textContent=requested?'退出横屏':'横屏';
    if(changed)window.dispatchEvent(new Event('campusorientationchange'));
  }
  function release(){
    ++sequence;
    requested=false;
    if(lockRequested){
      try{screen.orientation.unlock()}catch{}
      lockRequested=false;
    }
    if(ownFullscreen&&document.fullscreenElement===root)document.exitFullscreen().catch(()=>{});
    ownFullscreen=false;
    layout();
  }
  async function enter(){
    const id=++sequence;
    requested=true;
    layout();
    try{
      if(!document.fullscreenElement&&document.fullscreenEnabled&&root.requestFullscreen){
        await root.requestFullscreen({navigationUI:'hide'});
        if(id!==sequence){
          if(!requested&&document.fullscreenElement===root)await document.exitFullscreen();
          return;
        }
        ownFullscreen=true;
      }
      if(screen.orientation?.lock){
        lockRequested=true;
        await screen.orientation.lock('landscape');
      }
    }catch{
      // CSS already supplies a landscape viewport in portrait-only browsers.
    }
    layout();
  }
  button.addEventListener('click',()=>requested?release():enter());
  document.addEventListener('fullscreenchange',()=>{
    if(ownFullscreen&&!document.fullscreenElement)release();else layout();
  });
  window.addEventListener('resize',layout);
  window.visualViewport?.addEventListener('resize',layout);
  layout();
}
