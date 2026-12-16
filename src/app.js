import {clamp,createReader,defaults,Selection,store} from './model.js';
import {make} from './render.js';
import {ReaderNavigation} from './navigation.js';
import {bindSettings} from './settings.js';
import {paintTokens,themeTokens} from './themes.js';
import {bindReadingGestures} from './gestures.js';

const $=id=>document.getElementById(id), host=$('reader');
const announce=text=>{$('announcement').textContent=text};
const observeSafe=()=>{try{return localStorage}catch{return null}};
let installEvent;
window.addEventListener('beforeinstallprompt',e=>{
  e.preventDefault();installEvent=e;$('install').hidden=false;
});
window.addEventListener('appinstalled',()=>{installEvent=undefined;$('install').hidden=true;announce('Приложение установлено')});

async function run(){
  const response=await fetch(new URL('../data/quran.json',import.meta.url));
  if(!response.ok) throw Error('Не удалось загрузить локальные данные');
  const reader=createReader(await response.json());
  const fonts=await document.fonts.load('37px QuranText','بِسْمِ ٱللَّهِ');
  if(!fonts.some(f=>f.status==='loaded'&&f.family==='QuranText')) throw Error('Не удалось загрузить шрифт Amiri Quran');
  const selection=new Selection(reader), {state,save}=store(reader,observeSafe());
  let dialogTab='chapters', saveTimer, layoutFrame, lastLabel='';
  let statusTimer;
  function notify(text){
    announce(text);
    const previous=$('offline').textContent;
    clearTimeout(statusTimer);
    $('offline').textContent=text;
    statusTimer=setTimeout(()=>{$('offline').textContent=offlineReady?'Готово офлайн':previous},1700);
  }
  function persist(){if(!save(state)) announce('Хранилище недоступно. Настройки действуют до закрытия.')}
  const delayedSave=()=>{clearTimeout(saveTimer);saveTimer=setTimeout(persist,110)};
  function label(position){
    const {page,id}=position;
    const v=reader.byId(id)??reader.pageAyahs(page)[0], chapter=reader.surahs[v.chapter-1];
    const key=page+'|'+v.chapter+'|'+v.juz+'|'+state.direction;
    if(lastLabel!==key){
      lastLabel=key;
      $('location-label').textContent='СТР. '+page+' · ДЖУЗ '+v.juz;
      $('page-jump').replaceChildren(String(page)+' ',make('span',null,'/ 604'));
      $('rail-position').textContent='Страница '+page+' / 604';
      $('progress').value=page;$('previous').disabled=page<=1;$('next').disabled=page>=604;
      $('active-chapter').textContent=(v.chapter===1?'Аль-Фатиха':v.chapter===2?'Аль-Бакара':chapter.title)+' · '+page;
      const vertical=state.direction==='vertical';
      $('mode-toggle').innerHTML=vertical?'↕ <span>Прокрутка</span>':'↔ <span>Страницы</span>';
      $('mode-toggle').setAttribute('aria-pressed',String(vertical));
      $('mode-toggle').setAttribute('aria-label',vertical?'Прокрутка. Переключить на страницы':'Страницы. Переключить на прокрутку');
    }
  }
  const nav=new ReaderNavigation({host,viewport:$('reading-viewport'),state,reader,selection,onPosition:label,onSave:delayedSave});
  const go=(value,options)=>nav.go(value,options);
  const step=amount=>nav.step(amount);
  const flushLayout=()=>{
    if(layoutFrame){cancelAnimationFrame(layoutFrame);layoutFrame=0;nav.reflow(nav.position)}
  };
  function theme(){
    const root=document.documentElement;
    root.dataset.theme=state.theme;
    paintTokens(root,themeTokens(state.theme,state.customTheme));
    document.querySelector('meta[name="theme-color"]').content=themeTokens(state.theme,state.customTheme).header;
  }
  function minimal(){
    document.body.classList.toggle('minimal',state.minimal);
    $('minimal-toggle').setAttribute('aria-pressed',String(state.minimal));
    $('minimal-toggle').setAttribute('aria-label',state.minimal?'Показать дополнительные кнопки':'Скрыть дополнительные кнопки');
    $('minimal-toggle').title=state.minimal?'Показать дополнительные кнопки':'Скрыть дополнительные кнопки';
    $('minimal-toggle').textContent=state.minimal?'+':'−';
  }
  function patch(change){
    const visual='theme' in change||'customTheme' in change;
    const margin='minimal' in change;
    Object.assign(state,change);
    if(visual)theme();
    if(margin)minimal();
    if(!visual||Object.keys(change).some(k=>k!=='theme'&&k!=='customTheme')){
      if(!layoutFrame)layoutFrame=requestAnimationFrame(()=>{layoutFrame=0;nav.reflow(nav.position)});
    }
    persist();
  }
  function chooseDirection(direction){flushLayout();nav.changeMode(direction);persist()}
  const settings=bindSettings({get:$,state,reader,onPatch:patch,onMode:chooseDirection,onOpen:flushLayout,onReset:()=>{
    const {page,lastSurah,lastAyah,word,delta,bookmarks,direction}=state;
    const next={...defaults,page,lastSurah,lastAyah,word,delta,bookmarks,direction};
    patch(next);chooseDirection(defaults.direction);
  }});
  function setZoom(n){patch({zoom:clamp(n,state.minZoom,state.maxZoom)});settings.refresh()}
  function showSelection(){
    const entries=selection.values();
    $('selection-tools').hidden=!entries.length;
    $('selection-count').textContent='Аятов: '+entries.length;
    $('range').setAttribute('aria-pressed',String(selection.range));
    $('range').textContent=selection.range?'Выбери конец':'Диапазон';
    $('saved-count').textContent=state.bookmarks.length;
    const saved=new Set(state.bookmarks);
    $('bookmark').textContent=entries.length&&entries.every(v=>saved.has(v.id))?'Убрать закладки':'В закладки';
    for(const node of host.querySelectorAll('.token')){
      const active=selection.ids.has(node.dataset.id);
      node.toggleAttribute('data-selected',active);
      node.querySelector('.ayah')?.setAttribute('aria-pressed',String(active));
    }
  }
  function paintIndex(){
    const isSaved=dialogTab==='saved';
    $('index-saved').setAttribute('aria-pressed',String(isSaved));
    $('index-chapters').setAttribute('aria-pressed',String(!isSaved));
    $('search').closest('label').hidden=isSaved;
    const list=$('index-results');list.replaceChildren();
    if(isSaved){
      const verses=state.bookmarks.map(id=>reader.byId(id)).sort((a,b)=>a.offset-b.offset);
      if(!verses.length){list.append(make('p','hint','Закладок пока нет. Выберите аят на странице.'));return}
      for(const v of verses){
        const button=make('button',null,'Аят '+v.id+' · стр. '+v.page);
        button.dataset.jump=v.page;button.dataset.verse=v.id;list.append(button);
      }
      return;
    }
    const q=$('search').value.toLowerCase().trim();
    const catalog=reader.surahs.filter(s=>!q||String(s.id)===q||
      [s.name,s.title,s.meaning,s.id===1?'Аль-Фатиха':s.id===2?'Аль-Бакара':''].some(x=>x.toLowerCase().includes(q)));
    for(const s of catalog){
      const name=make('span',null,s.name);name.lang='ar';name.dir='rtl';
      const btn=make('button',null,s.id+' · '+(s.id===1?'Аль-Фатиха':s.id===2?'Аль-Бакара':s.title));
      btn.dataset.jump=reader.jumpToChapter(s.id);btn.append(name);list.append(btn);
    }
    if(!catalog.length)list.append(make('p','hint','Сура не найдена.'));
  }
  function openIndex(tab='chapters',focusInput=false){
    dialogTab=tab;$('search').value='';$('jump-number').value=nav.current;paintIndex();
    $('index-dialog').showModal();
    if(focusInput)$('jump-number').select();
  }

  theme();minimal();nav.start();settings.refresh();showSelection();
  window.addEventListener('pagehide',persist);
  host.addEventListener('click',e=>{
    const token=e.target.closest('[data-id]');
    if(!token||!host.contains(token))return;
    selection.toggle(token.dataset.id);showSelection();
  });
  $('next').onclick=()=>step(1);
  $('previous').onclick=()=>step(-1);
  $('open-index').onclick=()=>openIndex();
  $('rail-chapters').onclick=()=>openIndex();
  $('rail-saved').onclick=()=>openIndex('saved');
  $('page-jump').onclick=()=>openIndex('chapters',true);
  $('open-settings').onclick=()=>settings.open();
  $('quick-settings').onclick=()=>settings.open('type');
  $('active-chapter').onclick=()=>openIndex();
  $('mode-toggle').onclick=()=>chooseDirection(nav.continuous?'horizontal':'vertical');
  $('minimal-toggle').onclick=()=>{patch({minimal:!state.minimal});settings.refresh()};
  $('index-chapters').onclick=()=>{dialogTab='chapters';paintIndex()};
  $('index-saved').onclick=()=>{dialogTab='saved';paintIndex()};
  $('search').oninput=paintIndex;
  $('jump-form').onsubmit=e=>{e.preventDefault();$('index-dialog').close();go($('jump-number').value,{focus:true})};
  $('index-results').onclick=e=>{
    const button=e.target.closest('button[data-jump]');
    if(!button)return;
    $('index-dialog').close();go(button.dataset.jump,{focus:true,anchor:button.dataset.verse?{page:Number(button.dataset.jump),id:button.dataset.verse,word:0,delta:0}:null});
    if(button.dataset.verse){
      const id=button.dataset.verse;
      if(!selection.ids.has(id))selection.toggle(id);
      showSelection();

    }
  };
  $('install').onclick=async()=>{
    if(!installEvent)return;
    const event=installEvent;installEvent=undefined;
    try{await event.prompt();await event.userChoice}catch{announce('Откройте меню браузера для установки')}
    $('install').hidden=true;
  };
  $('range').onclick=()=>{
    selection.range=!selection.range;showSelection();
    announce(selection.range?'Выберите последний аят диапазона.':'Выбор диапазона отменён.');
  };
  $('clear').onclick=()=>{selection.clear();showSelection();host.focus({preventScroll:true})};
  $('bookmark').onclick=()=>{
    const ids=selection.values().map(v=>v.id);
    const next=new Set(state.bookmarks);
    const removing=ids.every(id=>next.has(id));
    for(const id of ids){if(removing)next.delete(id);else next.add(id)}
    state.bookmarks=[...next];persist();showSelection();
    notify(removing?'Закладки удалены':'Сохранено в закладки');
  };
  $('copy').onclick=async()=>{
    const value=selection.values().map(v=>v.arabic).join('\n');
    if(!value)return;
    try{await navigator.clipboard.writeText(value);notify('Аяты скопированы')}
    catch{$('copy-text').value=value;$('copy-dialog').showModal();$('copy-text').select()}
  };

  bindReadingGestures(host,{zoom:()=>state.zoom,setZoom,step,horizontal:()=>state.direction==='horizontal',limits:()=>[state.minZoom,state.maxZoom]});
  host.addEventListener('dblclick',e=>{if(!e.target.closest('[data-id]'))setZoom(1)});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&selection.ids.size){selection.clear();showSelection()}
    if(state.direction!=='horizontal'||document.querySelector('dialog[open]')||
       e.target.closest('input,textarea,select,button')||e.altKey||e.metaKey||e.ctrlKey) return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();step(e.key==='ArrowLeft'?1:-1);
    }
  });

}

let offlineReady=false;
async function setupOffline(){
  if(window.Capacitor?.isNativePlatform?.()){
    offlineReady=true;$('offline').textContent='Локальные данные';return;
  }
  if(!('serviceWorker' in navigator)){
    $('offline').textContent='Офлайн: нужен HTTPS';return;
  }
  $('offline').textContent='Подготовка офлайн…';
  try{
    await navigator.serviceWorker.register('./sw.js');
    await navigator.serviceWorker.ready;
    offlineReady=true;$('offline').textContent='Готово офлайн';
  }catch{$('offline').textContent='Офлайн не готов'}
}
run().then(setupOffline).catch(error=>{
  console.error(error);
  host.replaceChildren(make('p','load','Не удалось открыть Коран. Проверьте доступ к файлам приложения и обновите страницу.'));
  $('offline').textContent='Не загружено';
});
