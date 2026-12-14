import {settle} from './settle.mjs';
import { chromium } from 'playwright-core';
import { views } from '../src/views.js';
import fs from 'node:fs/promises';
await fs.mkdir('shots',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:648,height:405},deviceScaleFactor:1});
page.on('pageerror',err=>console.log(err.message));page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,480))});
try{
  await page.goto('http://127.0.0.1:5288/?review=1&mode=balanced');
  await page.waitForFunction(()=>document.body.dataset.ready==='true',null,{timeout:35000});
  await page.addStyleTag({content:'#loading,#shade,#hud{display:none!important}'});
  for(const [index,{key}] of views.entries()){
    if(process.argv.length>2&&!process.argv.includes(key))continue;
    await page.evaluate(i=>window.survey.control.visit(i),index);
    await settle(page);
    await page.screenshot({path:'shots/p-'+key+'.jpg',quality:85,timeout:25000});
  }
  console.log('shots complete')
}finally{await browser.close()}
for(const {key} of views)if(process.argv.length<3||process.argv.includes(key))await fs.copyFile('shots/p-'+key+'.jpg','public/places/'+key+'.jpg');