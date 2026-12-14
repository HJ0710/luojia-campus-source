// Locally synthesised breeze and irregular two-part birdsong. Audio begins
// only in response to a gesture, and sleeps when the page is out of sight.
export function ambience(){
  let ctx,master,timer,active=false;
  function rustle(filter,density,hz,mod){
    const wave=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),data=wave.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=2*Math.random()-1;
    const src=ctx.createBufferSource();src.buffer=wave;src.loop=true;
    const band=ctx.createBiquadFilter();band.type=filter;band.frequency.value=hz;band.Q.value=.37;
    const amp=ctx.createGain();amp.gain.value=density;
    const lfo=ctx.createOscillator(),depth=ctx.createGain();depth.gain.value=hz*.32;lfo.frequency.value=mod;
    lfo.connect(depth).connect(band.frequency);lfo.start();src.connect(band).connect(amp).connect(master);src.start()
  }
  function sing(){
    if(!active||document.hidden)return;
    const pan=ctx.createStereoPanner();pan.pan.value=Math.random()*1.85-.92;
    pan.connect(master);const tone=1550+Math.random()*1180,notes=2+Math.floor(Math.random()*3);
    let t=ctx.currentTime+.13;
    for(let n=0;n<notes;n++){
      const osc=ctx.createOscillator(),amp=ctx.createGain();
      const f=tone*(.85+Math.random()*.39),length=.104+Math.random()*.139;
      osc.frequency.setValueAtTime(f,t);
      osc.frequency.exponentialRampToValueAtTime(f*(1.16+Math.random()*.29),t+length*.44);
      osc.frequency.exponentialRampToValueAtTime(f*(.87+Math.random()*.18),t+length);
      amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(.008+Math.random()*.01,t+.022);
      amp.gain.exponentialRampToValueAtTime(.0001,t+length);
      osc.connect(amp).connect(pan);osc.start(t);osc.stop(t+length+.02);t+=length+.05+Math.random()*.17;
    }
    setTimeout(()=>pan.disconnect(),3900);timer=setTimeout(sing,2800+Math.random()*6500);
  }
  async function toggle(){
    if(!ctx){
      ctx=new AudioContext();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
      rustle('lowpass',.084,355,.091);rustle('bandpass',.022,1670,.174)
    }
    active=!active;clearTimeout(timer);
    if(active){await ctx.resume();master.gain.setTargetAtTime(.74,ctx.currentTime,.36);sing()}
    else{master.gain.setTargetAtTime(0,ctx.currentTime,.06);timer=setTimeout(()=>ctx.suspend(),350)}
    return active
  }
  document.addEventListener('visibilitychange',()=>{
    if(!active)return;
    clearTimeout(timer);if(document.hidden)ctx.suspend();else ctx.resume().then(sing)
  });
  return toggle
}