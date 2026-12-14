import * as T from 'three';
import {YING_SITE} from './ying.js';

// The landmark worker produces ordinary opaque materials. Only the main thread
// owns the probe, just like the environment and the changing time of day.
export async function loadYingViews(low) {
  const lite=low && import.meta.env.PROD && !globalThis.__STOCK;
  const url=import.meta.env.BASE_URL+(lite?'lite/':'')+'survey/ying-views.webp';
  try {
    const texture=await new T.TextureLoader().loadAsync(url);
    texture.colorSpace=T.SRGBColorSpace;
    texture.name='Ying courtyard and avenue, day and dusk';
    return texture;
  } catch {
    // The ordinary sky reflection is still available if an optional image fails.
    return null;
  }
}

const panes=`
  // Camera looks along local +Z, with -X to image right. Project the reflected
  // view onto the trees or the opposite edge of the court. Match the 114 deg
  // rectilinear capture and use its two distinct optical centres.
  vec3 sight=normalize(vViewPosition);
  vec3 ray=inverseTransformDirection(reflect(-sight,normal),viewMatrix);
  vec3 dir=vec3(dot(ray.xz,vec2(yingAxis.x,-yingAxis.y)),ray.y,dot(ray.xz,yingAxis.yx));
  float avenue=step(-32.,yingLocal.z);
  vec2 parallax=(yingLocal.xy-mix(vec2(.6,21.4),vec2(17.,4.8),avenue)) / mix(52.,21.,avenue);
  parallax=parallax*inversesqrt(1.+dot(parallax,parallax));
  vec2 lens=(dir.xy / max(dir.z,.20)+parallax)*vec2(-.324704,.324704)+.5;
  vec2 edge=min(lens,1.-lens);
  float mask=smoothstep(.01,.11,min(edge.x,edge.y))*smoothstep(.18,.50,dir.z);
  // Panes and painted timber share one draw on the smaller casements.
  #ifdef USE_MAP
    mask*=diffuseColor.a;
  #endif
  vec2 uv=(clamp(lens,.018,.982)+vec2(avenue,1.-yingHour))*.5;
  vec3 viewColor=texture2D(yingViews,uv).rgb;
  float grazing=pow(1.-clamp(dot(sight,normal),0.,1.),4.);
  // Stone reveals shelter the transoms from direct skylight. Keep a neutral
  // reflection with a faint cool cast, and avoid a bright blue door in shade.
  float luma=dot(viewColor,vec3(.2126,.7152,.0722));
  viewColor=mix(vec3(luma),viewColor,.57);
  float door=(1.-smoothstep(20.5,21.6,yingLocal.y))*(1.-smoothstep(-70.,-69.5,yingLocal.z));
  float strength=(.134+.40*grazing)*mask*mix(1.,.52,door);
  outgoingLight=mix(outgoingLight,viewColor*vec3(.83,.90,.95),strength);
`;

export function installYingGlass(root,atlas,hour) {
  const materials=new Set();
  const axis=new T.Vector2(Math.cos(YING_SITE.yaw),Math.sin(YING_SITE.yaw));
  root.traverse(obj=>{
    if(!obj.isMesh)return;
    const m=obj.material;
    if(!['Ying clear glass','Ying casement'].includes(m.name)||materials.has(m))return;
    materials.add(m);
    // Keep enumerable so the streaming lease counts, prewarms and disposes it once.
    m.yingProbe=atlas;
    m.customProgramCacheKey=()=>'ying-window-v2';
    m.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{yingViews:{value:atlas},yingHour:hour,yingAxis:{value:axis}});
      shader.vertexShader='varying vec3 yingLocal;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nyingLocal=position;');
      shader.fragmentShader=`varying vec3 yingLocal;
        uniform vec2 yingAxis;
        uniform sampler2D yingViews;
        uniform float yingHour;
      `+shader.fragmentShader.replace('#include <opaque_fragment>',panes+'\n#include <opaque_fragment>');
    };
  });
  if(!materials.size)atlas.dispose();
  return materials.size;
}
