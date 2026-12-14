import sharp from 'sharp';
import {views} from '../src/views.js';
import {build} from 'vite';
import fs from 'node:fs/promises';
import path from 'node:path';
// This project deliberately supports both a normal static web server and a
// regular double-clicked file:// document. No CDN or local HTTP server required.
const stage=await fs.mkdtemp(path.resolve('.campus-tmp-'));
const output=(...parts)=>path.join(stage,...parts);
await build({publicDir:false,base:'./',build:{outDir:stage,target:'es2021',modulePreload:false,chunkSizeWarningLimit:950,minify:'esbuild'}});
let html=await fs.readFile(output('index.html'),'utf8');
// Only the served site uses preload. The standalone copy must never touch HTTP.
// Consume large bodies immediately. A deferred preload of the entire terrain
// can exhaust the browser's outstanding response buffer before the app runs.
function startRelief(){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),60000);
  const bytes=fetch('./terrain/relief.bin',{signal:controller.signal,priority:'high'})
    .then(response=>response.ok?response.arrayBuffer():null)
    .catch(()=>null).finally(()=>clearTimeout(timeout));
  window.__campusRelief={controller,bytes};
}
const preload=['survey/atlas.bin','survey/skyline.bin'].map(path=>`<link rel="preload" as="fetch" crossorigin href="./${path}">`);
preload.push(`<script>(${startRelief.toString()})()</script>`);
await fs.writeFile(output('index.html'),html.replace('</head>',preload.join('\n  ')+'\n</head>'));
const jsName=html.match(/<script[^>]*src="([^"]+)"/)?.[1];
const cssName=html.match(/<link[^>]*href="([^"]+\.css)"/)?.[1];
if(!jsName||!cssName)throw Error('expected Vite CSS and JS bundles');
const js=await fs.readFile(output(jsName),'utf8');
const css=await fs.readFile(output(cssName),'utf8');
html=html.replace(/<link[^>]*href="[^"]+\.css"[^>]*>/,()=>'<style>'+css+'</style>').replace(/<script[^>]*src="[^"]+"[^>]*><\/script>/,'');
// Both mouse and touch start in standard quality. Only explicit lite mode uses smaller maps.
// The one-file document stores one canonical copy per asset and resamples
// sequentially at startup. There is never a requirement to contact a CDN.
sharp.cache(false);
sharp.concurrency(1);
const stock={};
const names=new Set(views.map(a=>a.key+'.jpg'));
for(const dir of ['props','places','materials','survey','terrain']){
  await fs.mkdir(output(dir),{recursive:true});
  for(const f of await fs.readdir('public/'+dir)){
    if(!/\.(png|jpg|webp|bin)$/i.test(f)||f.startsWith('wall-')||(dir==='places'&&!names.has(f)))continue;
    const id=dir+'/'+f;
    const base=await fs.readFile('public/'+id);
    const raster=dir==='materials'||(dir==='survey'&&!f.endsWith('.bin'));
    const tex=f.startsWith('sky-')?[2560,1536]:f.startsWith('ambient.')?[2048,1200]:f.startsWith('trees.')?[3072,1536]:f.startsWith('grass-')?[1024,704]:[1280,704];
    async function optimize(size){
      const input=sharp(base,{limitInputPixels:36000000});
      const info=await input.metadata();
      if(Math.max(info.width,info.height)<=size)return base;
      const color=input.resize({width:size,height:size,fit:'inside',withoutEnlargement:true});
      if(f.endsWith('.webp'))return color.webp({quality:91,alphaQuality:96}).toBuffer();
      return color.jpeg({quality:f.includes('normal')?94:90,chromaSubsampling:'4:4:4',mozjpeg:true}).toBuffer()
    }
    const data=raster?await optimize(tex[0]):base;
    await fs.writeFile(output(id),data);
    if((dir==='materials'&&!f.startsWith('sky-'))||id==='survey/ambient.jpg'){
      await fs.mkdir(output('first',dir),{recursive:true});
      await fs.writeFile(output('first',id),await optimize(dir==='survey'?640:256));
    }
    if(raster){
      await fs.mkdir(output('lite',dir),{recursive:true});
      await fs.writeFile(output('lite',id),await optimize(tex[1]))
    }
    const mime=f.endsWith('png')?'png':f.endsWith('webp')?'webp':'jpeg';
    // The offline file already embeds the original survey for export.
    if(id==='terrain/relief.bin')continue;
    stock[id]=(f.endsWith('bin')?'':'data:image/'+mime+';base64,')+data.toString('base64')
  }
}
for(const f of names)if(!stock['places/'+f])throw new Error('Run node tests/thumbnails.mjs. Missing '+f);
const notice=['three','lucide','fflate'].map(async pkg=>await fs.readFile('node_modules/'+pkg+'/LICENSE','utf8'));
const licenses=(await Promise.all(notice)).join('\n\n');
await fs.writeFile(output('LICENSES.txt'),licenses);
for(const name of ['DATA.md','REFERENCES.md'])await fs.copyFile(name,output(name));
html=html.replace('</body>',()=>'<script>window.__STOCK='+JSON.stringify(stock)+';document.currentScript.remove()</script>\n<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>\n<!--\n'+licenses.replaceAll('--','—')+'\n-->\n</body>');
// Switch the entry page only after all hashed code, data and both sets of
// textures have been written. An existing local preview can keep serving.
await fs.mkdir('dist',{recursive:true});
for(const f of await fs.readdir(stage)){
  if(f!=='index.html')await fs.cp(output(f),path.join('dist',f),{recursive:true})
}
await fs.rename(output('index.html'),path.join('dist','index.html'));
const single='珞珈漫游·校园版3.0.html';
await fs.writeFile(output(single),html);
await fs.rename(output(single),single);
if(path.dirname(stage)===process.cwd()&&path.basename(stage).startsWith('.campus-tmp-')){
  await fs.rm(stage,{recursive:true})
}
console.log('Offline document',Object.keys(stock).length,'embedded assets',Math.round(Buffer.byteLength(html)/1024**2*10)/10,'MiB');


