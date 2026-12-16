import assert from 'node:assert/strict';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright-core';
const baseline=process.argv[2];
if(!baseline)throw Error('Provide the extracted 1.0.0 archive directory');
const port='4184',address='http://127.0.0.1:'+port;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let server, browser;
async function start(cwd){
  server=spawn(process.execPath,['scripts/serve.mjs'],{cwd:resolve(cwd),env:{...process.env,PORT:port},stdio:'ignore'});
  for(let i=0;i<100;i++){
    try{if((await fetch(address)).ok)return}catch{}
    await sleep(50);
  }
  throw Error('server not ready');
}
async function stop(){if(server){const done=once(server,'exit');server.kill();await done;server=null}}
try{
  await start(baseline);
  browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_BIN,headless:true,args:['--no-sandbox'],
  });
  const context=await browser.newContext();
  const p=await context.newPage();
  await p.goto(address);await p.locator('.verses.ready').first().waitFor();
  await p.waitForFunction(()=>navigator.serviceWorker.controller);
  const old=await p.evaluate(async()=>{
    localStorage.setItem('quran-reader-pwa-v1',JSON.stringify({page:282,theme:'emerald',size:42,direction:'vertical',bookmarks:['17:1']}));
    return (await caches.keys()).find(n=>n.startsWith('quran-reader-pwa:'));
  });
  await stop(); await start('.');
  assert((await (await fetch(address)).text()).includes('mode-toggle'));
  await p.evaluate(async()=>{
    navigator.serviceWorker.addEventListener('controllerchange',()=>{window.newController=true},{once:true});
    const registration=await navigator.serviceWorker.getRegistration();
    await registration.update();
  });
  await p.waitForFunction(()=>window.newController,{},{timeout:15000});
  await p.waitForFunction(async old=>{
    const keys=await caches.keys();
    return !keys.includes(old)&&keys.some(k=>k.startsWith('quran-reader-pwa:'));
  },old);
  assert(await p.evaluate(async()=>{
    const response=await fetch('./index.html');return (await response.text()).includes('mode-toggle');
  }));
  await context.setOffline(true);
  await p.reload();
  await p.locator('.sheet[data-page="282"] .ready').first().waitFor({timeout:9000});
  assert.equal(await p.locator('#mode-toggle').getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('html').getAttribute('data-theme'),'emerald');
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('quran-reader-pwa-v1'))?.schema===2);
  const s=await p.evaluate(()=>JSON.parse(localStorage.getItem('quran-reader-pwa-v1')));
  assert.equal(s.schema,2);assert.equal(s.page,282);assert.equal(s.size,42);assert.deepEqual(s.bookmarks,['17:1']);
  console.log('PASS installed cache v1.0.0 → v1.1.0 on same origin → offline reload with migrated preferences');
}finally{await browser?.close();await stop()}
