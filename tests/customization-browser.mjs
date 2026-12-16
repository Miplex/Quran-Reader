import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright-core';
const output=process.env.QR_SCREENSHOTS||'screenshots';
await mkdir(output,{recursive:true});
const port=4182, address='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['scripts/serve.mjs'],{env:{...process.env,PORT:String(port)},stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let browser;
try{
  for(let i=0;i<100;i++){
    try{if((await fetch(address)).ok)break}catch{}
    if(i===99)throw Error('server unavailable');
    await sleep(50);
  }
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,headless:true,args:['--no-sandbox']});
  const pg=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  const errors=[];pg.on('pageerror',e=>errors.push(e.message));
  const k='quran-reader-pwa-v1', l=s=>pg.locator(s);
  await pg.addInitScript(key=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({page:282,direction:'vertical',theme:'dark',size:35,bookmarks:['17:1']}));
  },k);
  const ready=page=>l('.sheet[data-page="'+page+'"] .ready').first().waitFor({timeout:10000});
  const saved=()=>pg.evaluate(key=>JSON.parse(localStorage.getItem(key)),k);
  const settle=()=>pg.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  async function scrollToReadingLine(page){
    await pg.waitForTimeout(120);
    const expected=await l('.sheet[data-page="'+page+'"]').evaluate(e=>{
      const v=document.getElementById('reading-viewport');
      const rows=[...e.querySelectorAll('.line')];const row=rows[Math.floor(rows.length*.60)];
      const readingLine=v.getBoundingClientRect().top+Math.min(65,v.clientHeight*.16);
      const wanted=row.getBoundingClientRect().top-readingLine+5;
      v.scrollTop+=wanted;
      return {id:row.firstElementChild.dataset.id,word:+row.firstElementChild.dataset.pos.split('@').at(-1)};
    });
    await pg.waitForFunction(([key,id,word])=>{
      const s=JSON.parse(localStorage.getItem(key));return s?.lastAyah===id&&s?.word===word;
    },[k,expected.id,expected.word],{timeout:5000});
  }
  const safeControls=()=>pg.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    const buttons=['#open-settings','#mode-toggle','#active-chapter','#quick-settings','#minimal-toggle'];
    return scrollY===0 && buttons.every(s=>{const r=rect(s);return r.height>26&&r.top>=0&&r.bottom<=innerHeight+1}) &&
      rect('#reading-viewport').bottom<=rect('.essential-nav').top;
  });
  await pg.goto(address);await ready(282);
  assert.equal(await l('#reader').getAttribute('data-width'),'full');
  assert((await saved()).bookmarks.includes('17:1'));
  await scrollToReadingLine(282);
  const position=await saved();
  assert(await safeControls());
  await pg.screenshot({path:output+'/Android-width-vertical.png'});
  await l('#mode-toggle').tap();await ready(282);
  assert.equal((await saved()).direction,'horizontal');assert.equal((await saved()).lastAyah,position.lastAyah);
  assert.equal((await saved()).word,position.word);
  assert(await l('[data-pos="'+position.lastAyah+'@'+position.word+'"]').first().evaluate(el=>{
    const r=el.getBoundingClientRect(),v=document.getElementById('reading-viewport').getBoundingClientRect();
    return r.bottom>v.top&&r.top<v.bottom;
  }));
  await l('#mode-toggle').tap();await ready(282);
  assert.equal((await saved()).direction,'vertical');assert.equal((await saved()).lastAyah,position.lastAyah);
  await pg.setViewportSize({width:844,height:390});await settle();
  assert(await safeControls());assert.equal((await saved()).lastAyah,position.lastAyah);
  await pg.setViewportSize({width:390,height:844});await settle();
  await pg.reload();await ready(282);
  assert.equal((await saved()).lastAyah,position.lastAyah);
  await l('#minimal-toggle').tap();assert(await safeControls());assert.equal(await l('.page-nav').isVisible(),false);
  await l('#quick-settings').tap();assert(await l('[data-panel=type]').isVisible());
  await pg.getByRole('button',{name:'Закрыть настройки'}).tap();
  await l('#mode-toggle').tap();assert.equal((await saved()).direction,'horizontal');
  await l('#minimal-toggle').tap();assert(await l('.page-nav').isVisible());
  console.log('PASS v1 migration and vertical→horizontal→vertical position on page 282; permanent controls, rotation, compact toggle');
  await l('#open-settings').tap();await l('[data-tab=layout]').tap();
  await l('#width-mode').selectOption('custom');await l('#width-percent').fill('72');
  await l('#margin-mode').selectOption('custom');
  for(const [id,val] of [['left','11'],['right','20'],['top','26'],['bottom','32']]){
    await l('#margin-'+id).fill(val);
  }
  await l('#gap-mode').selectOption('custom');await l('#page-gap').fill('29');
  await settle();
  let style=await l('.sheet').first().evaluate(e=>{
    const s=getComputedStyle(e);const r=e.getBoundingClientRect(), h=e.parentElement.getBoundingClientRect();
    return {ratio:r.width/h.width,left:s.paddingLeft,right:s.paddingRight,top:s.paddingTop,bottom:s.paddingBottom};
  });
  assert(Math.abs(style.ratio-.72)<.005);assert.deepEqual([style.left,style.right,style.top,style.bottom],['11px','20px','26px','32px']);
  await pg.screenshot({path:output+'/Settings-Layout-mobile.png'});
  await l('[data-tab=type]').tap();await l('#alignment').selectOption('right');
  await l('#zoom-min').fill('0.7');await l('#zoom-max').fill('1.5');
  await l('#line-mode').selectOption('relaxed');
  await settle();
  assert(await l('.verses .line').first().evaluate(e=>Math.abs(e.getBoundingClientRect().right-e.parentElement.getBoundingClientRect().right)<2));
  assert.equal((await saved()).maxZoom,1.5);
  const cdp=await pg.context().newCDPSession(pg);
  await pg.getByRole('button',{name:'Закрыть настройки'}).tap();
  await l('#reading-viewport').evaluate(e=>e.scrollTop=0);
  await settle();
  const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await touch('touchStart',[{x:170,y:270,id:1},{x:210,y:270,id:2}]);
  await touch('touchMove',[{x:105,y:270,id:1},{x:270,y:270,id:2}]);
  await touch('touchEnd',[]);
  assert.equal((await saved()).zoom,1.5);
  await l('#open-settings').tap();await l('[data-tab=type]').tap();await l('#zoom-reset').tap();
  await l('[data-tab=reading]').tap();await l('[data-direction=vertical]').tap();
  const margin=await l('.sheet').nth(1).evaluate(e=>getComputedStyle(e).marginTop);
  assert.equal(margin,'29px');
  console.log('PASS custom width, four margins, spacing, line presets, RTL alignment and enforced custom pinch limit');

  await l('[data-tab=theme]').tap();
  assert.equal(await l('[data-set-theme]').count(),15);
  await l('input[data-color=ink]').fill('#fff9ea');assert(await l('#apply-custom').isDisabled());
  await l('input[data-color=ink]').fill('#181428');
  await l('input[data-color=nav]').fill('#32194d');
  await l('#apply-custom').tap();
  assert.equal((await saved()).theme,'custom');
  assert.equal(await pg.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--nav')),'#32194d');
  await pg.screenshot({path:output+'/Settings-Themes-mobile.png'});
  await pg.getByRole('button',{name:'Закрыть настройки'}).tap();
  await pg.reload();await ready(282);
  assert.equal((await saved()).theme,'custom');assert.equal((await saved()).left,11);
  await l('#open-settings').tap();await l('[data-tab=general]').tap();
  await l('#save-position').uncheck();
  await pg.getByRole('button',{name:'Закрыть настройки'}).tap();
  await pg.reload();await ready(1);
  await l('#open-settings').tap();await l('[data-tab=general]').tap();
  await l('#reset-settings').tap();
  const restored=await saved();
  assert.equal(restored.theme,'classic');assert.equal(restored.widthMode,'auto');
  assert.equal(restored.direction,'horizontal');assert(restored.bookmarks.includes('17:1'));
  console.log('PASS custom theme, contrast rejection, persistence, position opt-out and reset without deleting bookmarks');
  assert.deepEqual(errors,[]);
  const desk=await browser.newPage({viewport:{width:1440,height:940},deviceScaleFactor:1});
  await desk.goto(address);
  await desk.locator('.verses.ready').first().waitFor({timeout:10000});
  await desk.locator('#open-settings').click();await desk.locator('[data-tab=layout]').click();
  const widths=[];
  for (const width of ['compact','comfortable','wide','full','custom']){
    await desk.locator('#width-mode').selectOption(width);
    if(width==='custom')await desk.locator('#width-max').fill('840');
    await desk.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    widths.push(Math.round((await desk.locator('.sheet').first().boundingBox()).width));
  }
  assert.equal(widths[0],550);assert.equal(widths[1],720);
  assert.equal(widths[2],1000);assert(widths[3]>=widths[2]);assert.equal(widths[4],840);
  await desk.screenshot({path:output+'/Settings-Layout-desktop.png'});
  await desk.locator('[data-tab=theme]').click();
  await desk.screenshot({path:output+'/Settings-Themes-desktop.png'});
  await desk.getByRole('button',{name:'Закрыть настройки'}).click();
  await desk.screenshot({path:output+'/Reading-desktop.png'});
  console.log('PASS five distinct configuration paths in desktop reader; actual widths '+widths.join('/'));
  const perf=await browser.newPage({viewport:{width:432,height:957},hasTouch:true,isMobile:true,deviceScaleFactor:3});
  const perfCDP=await perf.context().newCDPSession(perf);
  await perfCDP.send('Emulation.setCPUThrottlingRate',{rate:4});
  await perf.goto(address);
  await perf.locator('.verses.ready').first().waitFor({timeout:10000});
  await perf.locator('#mode-toggle').tap();
  let max=0;
  for(let i=0;i<16;i++){
    await perf.locator('#reading-viewport').evaluate(x=>x.scrollTop=x.scrollHeight);
    await sleep(150);
    max=Math.max(max,await perf.locator('.sheet').count());
  }
  assert(max<=8);
  assert(await perf.locator('#next').isVisible());
  const current=await perf.locator('#page-jump').innerText();
  assert(Number(current.split('/')[0])>5);
  console.log('PASS 4× CPU mobile Chromium scroll soak; maximum '+max+' mounted pages, current '+current);
}finally{await browser?.close();server.kill()}
