import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try{
 const page=await browser.newPage();
 page.on('pageerror',e=>console.log(e.message));page.on('console',m=>{if(m.type()==='error')console.error(m.text())});
 await page.goto('http://127.0.0.1:5288/tests/canopy.html');
 await page.waitForFunction(()=>!!window.atlas,null,{timeout:40000});
 const data=await page.evaluate(()=>window.atlas);
 await fs.writeFile('public/survey/trees.webp',Buffer.from(data.split(',')[1],'base64'));
 console.log('Rendered all vegetation projections')
}finally{await browser.close()}