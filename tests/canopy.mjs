import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try{
 const page=await browser.newPage(),errors=[];
 page.on('response',r=>{if(r.status()>=400)errors.push(`${r.url()} ${r.status()}`)});
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.goto('http://127.0.0.1:5288/tests/canopy.html');
 await page.waitForFunction(()=>!!window.atlas,null,{timeout:40000});
 const data=await page.evaluate(()=>window.atlas);
 if(errors.length||!data.startsWith('data:image/webp;base64,'))throw Error('Projection failed: '+errors.join('\n'));
 await fs.writeFile('public/survey/trees.webp',Buffer.from(data.split(',')[1],'base64'));
 console.log('Rendered all vegetation projections')
}finally{await browser.close()}