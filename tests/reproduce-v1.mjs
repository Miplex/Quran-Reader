import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {spawn} from 'node:child_process';
const cwd=process.argv[2];
if(!cwd)throw Error('Provide extracted, unmodified v1.0.0 source directory');
const server=spawn(process.execPath,['scripts/serve.mjs'],{
  cwd:resolve(cwd),env:{...process.env,PORT:'4183'},stdio:'ignore',
});
const address='http://127.0.0.1:4183';
let b;
try{
 for(let i=0;i<80;i++){
  try{if((await fetch(address)).ok)break}catch{}
  if(i===79)throw Error('server did not start');
  await new Promise(r=>setTimeout(r,50));
 }
 b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,headless:true,args:['--no-sandbox']});
 const p=await b.newPage({viewport:{width:1532,height:826}});
 await p.addInitScript(()=>localStorage.setItem('quran-reader-pwa-v1',JSON.stringify({page:282,direction:'vertical',theme:'dark'})));
 await p.goto(address);
 await p.locator('.sheet[data-page="282"] .ready').first().waitFor();
 await p.locator('.sheet[data-page="282"]').evaluate(e=>window.scrollBy(0,e.getBoundingClientRect().top+160));
 await p.waitForTimeout(250);
 const result=await p.evaluate(()=>({scrollY,settingsBottom:document.querySelector('#open-settings').getBoundingClientRect().bottom,
    bottomToolbarTop:document.querySelector('.tools').getBoundingClientRect().top,viewport:innerHeight,
    position:getComputedStyle(document.querySelector('.tools')).position}));
 assert(result.scrollY>100&&result.settingsBottom<0&&result.bottomToolbarTop>result.viewport);
 console.log('Verified on 1.0.0, page 282:',result);
}finally{await b?.close();server.kill()}
