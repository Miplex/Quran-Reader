import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright-core';
const port=Number(process.env.QR_TEST_PORT)||4182;
const base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['scripts/serve.mjs'],{env:{...process.env,PORT:String(port)},stdio:'ignore'});
const artifacts=process.env.QR_SCREENSHOTS||'screenshots';
await mkdir(artifacts,{recursive:true});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
let browser;
try{
  for(let i=0;i<80;i++){
    try{if((await fetch(base)).ok)break}catch{}
    if(i===79)throw Error('Test server did not start');
    await pause(50);
  }
  browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_BIN||undefined,
    headless:true,args:['--no-sandbox'],
  });
  console.log('Chromium '+browser.version());
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
    isMobile:true,hasTouch:true,permissions:['clipboard-read','clipboard-write']});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const ready=async(p,n)=>p.locator(`.sheet[data-page="${n}"] .ready`).first().waitFor({timeout:8000});
  const vis=selector=>page.locator(selector).isVisible();
  const value=selector=>page.locator(selector).getAttribute('aria-pressed');
  const tapVerse=async id=>page.getByRole('button',{name:'Аят '+id,exact:true}).tap();
  await page.goto(base);await ready(page,1);
  await page.waitForFunction(()=>navigator.serviceWorker.controller,undefined,{timeout:10000});
  assert.equal(await page.locator('.opening').count(),0);
  assert.equal(await page.locator('.ayah').count(),7);
  assert.equal(await page.locator('.token[data-id="1:1"] .word').count(),4);
  const glyphs=await page.locator('.word').first().evaluate(e=>({
    font:getComputedStyle(e).fontFamily,
    rtl:getComputedStyle(e.closest('.line')).direction,
    loaded:document.fonts.check('35px QuranText'),
    first:+e.closest('.line').children[0].getBoundingClientRect().left,
    second:+e.closest('.line').children[1].getBoundingClientRect().left,
  }));
  assert.match(glyphs.font,/QuranText/);assert(glyphs.loaded&&glyphs.rtl==='rtl'&&glyphs.first>glyphs.second);
  await page.screenshot({path:artifacts+'/Al-Fatihah-mobile.png',fullPage:true});
  await page.locator('#next').tap();await ready(page,2);
  assert.equal(await page.locator('.opening').count(),1);
  assert.equal(await page.locator('.ayah').count(),5);
  assert.equal(await page.locator('.token[data-id="2:1"] .word').textContent(),'الٓمٓ');
  await page.screenshot({path:artifacts+'/Al-Baqarah-mobile.png',fullPage:true});
  console.log('PASS control pages, loaded font, RTL, numbering and basmalah');

  await page.locator('.token[data-id="2:1"] .word').tap();assert(await vis('#selection-tools'));
  await tapVerse('2:1');assert(!(await vis('#selection-tools')));
  await tapVerse('2:1');await tapVerse('2:3');
  assert.equal(await page.locator('#selection-count').textContent(),'Аятов: 2');
  await page.locator('#range').tap();assert.equal(await value('#range'),'true');
  await tapVerse('2:5');assert.equal(await page.locator('#selection-count').textContent(),'Аятов: 4');
  await page.locator('#copy').tap();
  const clipboard=await page.evaluate(()=>navigator.clipboard.readText());
  assert(clipboard.startsWith('الٓمٓ\n'));assert.equal(clipboard.split('\n').length,4);
  await page.locator('#bookmark').tap();
  await page.locator('#clear').tap();assert(!(await vis('#selection-tools')));
  await page.reload();await ready(page,2);
  await page.locator('#open-index').tap();await page.locator('#index-saved').tap();
  assert.equal(await page.locator('#index-results button').count(),4);
  await page.locator('#index-results button[data-verse="2:1"]').tap();
  assert.equal(await page.getByRole('button',{name:'Аят 2:1',exact:true}).getAttribute('aria-pressed'),'true');
  await page.locator('#bookmark').tap();await page.locator('#clear').tap();
  console.log('PASS word/marker selection, deselect, multiple, range, exact clipboard and bookmarks after reload');

  await page.locator('#open-settings').tap();
  await page.locator('[data-tab=theme]').tap();
  assert.equal(await page.locator('#themes button').count(),15);
  for(const theme of ['pure','light','sepia','beige','dark','black','green','navy','midnight','purple','burgundy','slate','classic','emerald']){
    await page.locator('[data-set-theme="'+theme+'"]').tap();
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
  }
  await page.locator('[data-tab=type]').tap();
  await page.locator('#line-mode').selectOption('custom');
  await page.locator('#font-size').fill('48');
  await page.locator('#line-height').fill('2.05');
  await page.getByRole('button',{name:'Закрыть настройки'}).tap();
  await page.reload();await ready(page,2);
  await page.locator('#open-settings').tap();
  await page.locator('[data-tab=type]').tap();
  assert.equal(await page.locator('#font-size').inputValue(),'48');
  assert.equal(await page.locator('#line-height').inputValue(),'2.05');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'emerald');
  await page.locator('#font-size').fill('35');
  await page.locator('#line-height').fill('1.7');
  await page.locator('[data-tab=theme]').tap();
  await page.locator('[data-set-theme="classic"]').tap();
  await page.getByRole('button',{name:'Закрыть настройки'}).tap();
  console.log('PASS 14 themes and typography persistence');

  const cdp=await context.newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const dom=await cdp.send('DOM.getDocument');
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:dom.root.nodeId,selector:'.word'});
  const platform=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
  assert(platform.fonts.length>0 && platform.fonts.every(f=>f.isCustomFont && /Amiri/i.test(f.familyName)),JSON.stringify(platform));
  console.log('PASS verified actual Amiri Quran glyph font through Chrome DevTools');
  const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const gesture=async points=>{
    for(const [i,p] of points.entries())await touch(i===0?'touchStart':'touchMove',p);
    await touch('touchEnd',[]);
  };
  const block=page.locator('.verses').first();
  const box=await block.boundingBox();
  const y=Math.min(440,box.y+70);
  const points=(a,b)=>[{x:a,y,id:1},{x:b,y,id:2}];
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('quran-reader-pwa-v1')));
  await gesture([points(140,220),points(118,242),points(87,273)]);
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('quran-reader-pwa-v1')).zoom>1.1);
  const enlarged=(await saved()).zoom;
  await gesture([points(87,273),points(110,252),points(131,229)]);
  assert((await saved()).zoom<enlarged);
  await gesture([points(140,220),points(78,282)]);
  await page.tap('.sheet .chapter-title',{position:{x:12,y:3}});
  await page.tap('.sheet .chapter-title',{position:{x:12,y:3}});
  assert.equal((await saved()).zoom,1);
  const swipeY=340;
  await gesture([[{x:330,y:swipeY,id:1}],[{x:220,y:swipeY,id:1}],[{x:90,y:swipeY,id:1}]]);
  await ready(page,3);
  await gesture([[{x:70,y:swipeY,id:1}],[{x:210,y:swipeY,id:1}],[{x:320,y:swipeY,id:1}]]);
  await ready(page,2);
  console.log('PASS real CDP touch input: pinch in/out, reset and swipe in both directions');

  await page.locator('#open-settings').tap();
  await page.locator('[data-direction="vertical"]').tap();
  await page.getByRole('button',{name:'Закрыть настройки'}).tap();
  await pause(210);
  await page.locator('.sheet[data-page="3"]').evaluate(e=>e.scrollIntoView({block:'start'}));
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('quran-reader-pwa-v1')).page===3);
  for(let i=0;i<12;i++){
    await page.locator('#reading-viewport').evaluate(e=>e.scrollTop=e.scrollHeight);
    await pause(144);
  }
  assert(await page.locator('.sheet').count()<=8);
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('quran-reader-pwa-v1')).page>4);
  const before=(await saved()).page;
  await page.reload();await ready(page,before);
  console.log('PASS continuous scrolling, bounded page window and reading-position restore');

  await page.locator('#open-index').tap();
  await page.locator('#jump-number').fill('604');
  await page.getByRole('button',{name:'Перейти',exact:true}).tap();
  await ready(page,604);assert(await page.locator('#next').isDisabled());
  await page.locator('#open-index').tap();
  await page.locator('#search').fill('Аль-Фатиха');
  assert.equal(await page.locator('#index-results button').count(),1);
  await page.locator('#index-results button').tap();await ready(page,1);
  console.log('PASS chapter search, page 604 and page bounds');

  await page.locator('#open-settings').tap();
  await page.locator('[data-direction="horizontal"]').tap();
  await page.getByRole('button',{name:'Закрыть настройки'}).tap();
  const audit=async()=>{
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    const extents=await page.locator('.line').evaluateAll(lines=>lines.map(row=>{
      const r=row.closest('.verses').getBoundingClientRect();
      const l=row.firstElementChild.getBoundingClientRect(), rr=row.lastElementChild.getBoundingClientRect();
      return Math.max(l.right-r.right,r.left-rr.left);
    }));
    assert(extents.every(v=>v<1.4),JSON.stringify(extents));
    const safe=await page.locator('.line').evaluateAll(lines=>lines.every((line,i)=>{
      const prev=lines[i-1];
      if(!prev||prev.parentElement!==line.parentElement)return true;
      const pitch=line.getBoundingClientRect().top-prev.getBoundingClientRect().top;
      return pitch>=Number(prev.dataset.descent)+Number(line.dataset.ascent)+2;
    }));
    assert(safe,'Quranic marks require extra space between lines');
  };
  for(const [width,height] of [[320,568],[360,640],[390,844],[570,320],[768,1024],[1024,768],[1440,900]]){
    await page.setViewportSize({width,height});
    await audit();
    await page.locator('#next').tap();await ready(page,2);
    await audit();
    await page.locator('#previous').tap();await ready(page,1);
  }
  await page.locator('#open-settings').tap();
  await page.locator('[data-tab=type]').tap();
  await page.locator('#font-size').fill('62');
  await page.getByRole('button',{name:'Закрыть настройки'}).tap();
  await page.setViewportSize({width:320,height:568});await audit();
  console.log('PASS 15 geometric checks across phone, rotated phone, tablet, desktop and largest size');

  await page.waitForFunction(()=>navigator.serviceWorker.controller);
  const manifest=await cdp.send('Page.getAppManifest');
  assert(manifest.data?.includes('"standalone"'));
  const installability=await cdp.send('Page.getInstallabilityErrors');
  assert.deepEqual(installability.installabilityErrors,[]);
  assert((await page.evaluate(async()=> (await caches.keys()).some(k=>k.startsWith('quran-reader-pwa:')))));
  await context.setOffline(true);
  await page.reload();await ready(page,1);
  await page.locator('#next').tap();await ready(page,2);
  assert.equal(await page.locator('.ayah').count(),5);
  assert.deepEqual(errors,[]);
  console.log('PASS offline reload, navigation, font and corpus via active Service Worker');

  const desktop=await browser.newPage({viewport:{width:1280,height:900}});
  await desktop.goto(base);await ready(desktop,1);
  await desktop.waitForFunction(()=>navigator.serviceWorker.controller);
  await desktop.screenshot({path:artifacts+'/Al-Fatihah-desktop.png',fullPage:true});
  await desktop.locator('#next').click();await ready(desktop,2);
  await desktop.screenshot({path:artifacts+'/Al-Baqarah-desktop.png',fullPage:true});
  await desktop.close();
  console.log('PASS desktop screenshots from production build');
}finally{
  await browser?.close();server.kill();
}
