import * as T from 'three';

export function firmament(scene,assets){
  const sky=new T.Mesh(new T.SphereGeometry(311,56,36),
    new T.ShaderMaterial({
      uniforms:{pano:{value:assets['sky-spring']},late:{value:assets['sky-spring']},hour:{value:0},sunDir:{value:new T.Vector3()}},
      side:T.BackSide,depthWrite:false,fog:false,
      vertexShader:`
        varying vec3 dir;
        void main(){
          dir=position;
          gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);
          gl_Position.z=gl_Position.w*0.999998;
        }`,
      fragmentShader:`
        varying vec3 dir;
        uniform sampler2D pano,late;
        uniform vec3 sunDir;
        uniform float hour;
        void main(){
          vec3 d=normalize(dir);
          float yaw=atan(d.z,d.x)*.159154943+.5;
          float a=asin(max(d.y,0.))*.318309886;
          vec3 raw=texture2D(pano,vec2(yaw+.578,.502+a*.87)).rgb;
          vec3 warm=texture2D(late,vec2(yaw+.075,.502+a*1.07)).rgb;
          float haze=pow(1.-clamp(d.y*1.26,0.,1.),4.2);
          float light=max(0.,dot(d,sunDir));
          float white=smoothstep(.12,.75,raw.r);
          vec3 blue=raw*mix(vec3(.78,1.60,1.75),vec3(1.52,1.43,1.37),white)+vec3(.022,.04,.082);
          blue=mix(blue,vec3(.61,.778,.877),haze*.86);
          vec3 gold=mix(warm*vec3(.93,.84,1.02),vec3(1.54,.731,.34),haze*.89);
          gold+=vec3(1.16,.69,.27)*pow(light,28.0)+vec3(4.,2.5,1.)*pow(light,480.);
          blue+=vec3(.8,.775,.69)*pow(light,30.);
          vec3 horizon=mix(vec3(.686,.791,.855),vec3(.872,.584,.356),hour);
          vec3 atmosphere=mix(horizon,mix(blue,gold,hour),smoothstep(-.042,.127,d.y));
          gl_FragColor=vec4(atmosphere,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
  sky.frustumCulled=false;sky.renderOrder=-50;scene.add(sky);
  return sky.material.uniforms
}
// The light and shadow map stay fixed while walking. The last pass reconstructs
// local depth to retain contact shading at the base of the gate and under eaves.
export function optics(renderer,scene,camera,small){
  const usePost=!!renderer.extensions.has('EXT_color_buffer_float')&&!small;
  function compile(root,output,view=camera,lights=scene){
    const before=renderer.getRenderTarget();
    try{renderer.setRenderTarget(output);return renderer.compileAsync(root,view,lights)}
    finally{renderer.setRenderTarget(before)}
  }
  if(!usePost)return {prewarm:root=>compile(root,null),draw(){renderer.render(scene,camera)},size(){}};
  const target=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:Math.min(4,renderer.capabilities.maxSamples),
    depthBuffer:true,depthTexture:new T.DepthTexture(4,4,T.UnsignedIntType)});
  const plane=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const effect=new T.ShaderMaterial({uniforms:{
      colorTex:{value:target.texture},depthTex:{value:target.depthTexture},
      lens:{value:new T.Vector2()},pixel:{value:new T.Vector2()},
      cf:{value:new T.Vector2(camera.near,camera.far)}},
    depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 tc;void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 tc;
      uniform sampler2D colorTex,depthTex;
      uniform vec2 pixel,lens,cf;
      vec3 unproject(vec2 q){
        float z=texture2D(depthTex,q).x;
        float d=cf.x*cf.y/(cf.y-z*(cf.y-cf.x));
        return vec3((q*2.-1.)*lens,-1.)*d;
      }
      float noise(vec2 co){return fract(52.982*.99999*fract(dot(co,vec2(.06711056,.00583715))));}
      float contact(vec3 p){
        vec3 left=p-unproject(tc-vec2(pixel.x,0.)),right=unproject(tc+vec2(pixel.x,0.))-p;
        vec3 down=p-unproject(tc-vec2(0.,pixel.y)),up=unproject(tc+vec2(0.,pixel.y))-p;
        vec3 n=normalize(cross(abs(left.z)<abs(right.z)?left:right,abs(down.z)<abs(up.z)?down:up));
        float radius=clamp(-p.z*.038,.14,.74);
        vec2 stepSize=min(vec2(.14),.5*radius/(-p.z*lens));
        float angle=noise(gl_FragCoord.xy)*6.2831853;
        vec2 ray=vec2(cos(angle),sin(angle));
        float hit=0.;
        for(int i=0;i<16;i++){
          float t=(float(i)+.9)/16.;
          vec2 off=ray*stepSize*(.035+t*t*.965);
          vec3 d=unproject(tc+off)-p;
          float d2=dot(d,d);
          float delta=dot(n,d)*inversesqrt(max(.0000002,d2));
          hit+=max(0.,delta-.095)*max(0.,1.-d2/(radius*radius));
          ray=mat2(-.737368,.67549,-.67549,-.737368)*ray;
        }
        return 1.-min(.66,hit*.135)*smoothstep(-69.,-25.,p.z);
      }
      void main(){
        vec3 p=unproject(tc);
        vec3 rgba=texture2D(colorTex,tc).rgb;
        if(p.z>-70.)rgba*=contact(p);
        float vignette=1.-.23*pow(length(tc-.5)*1.38,2.55);
        rgba*=vignette;
        gl_FragColor=vec4(rgba,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb=1.048*(gl_FragColor.rgb-.5)+.5;
        gl_FragColor.rgb+=vec3(.018,.03,.042)*pow(max(0.,1.-gl_FragColor.g),3.);
        gl_FragColor.rgb+=(noise(gl_FragCoord.xy+vec2(51.,17.))-.5)*.005;
      }`});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),effect);quad.frustumCulled=false;plane.add(quad);
  return {
    prewarm:root=>compile(root,target),
    prewarmOutput:()=>compile(plane,null,eye,plane),
    size(){const dim=renderer.getDrawingBufferSize(new T.Vector2());target.setSize(dim.x,dim.y);effect.uniforms.pixel.value.set(1/dim.x,1/dim.y)},
    draw(){
      const h=Math.tan(T.MathUtils.degToRad(camera.fov*.5));
      effect.uniforms.cf.value.set(camera.near,camera.far);
      effect.uniforms.lens.value.set(h*camera.aspect,h);
      renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(plane,eye)
    }
  }
}