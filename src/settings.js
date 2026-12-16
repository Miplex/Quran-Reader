import {clamp,resolveLayout} from './preferences.js';
import {themeNames,themeTokens,paintTokens,validateCustom,customDefaults,contrast} from './themes.js';
import {make} from './render.js';

export function bindSettings({get,state,reader,onPatch,onMode,onOpen,onReset}){
  const tabs=get('setting-tabs'), themeGrid=get('themes'), dialog=get('settings-dialog');
  const draft={...state.customTheme};
  get('preview-text').textContent=reader.byId('1:1').arabic;
  const fields={
    'width-mode':'widthMode','margin-mode':'marginMode','gap-mode':'gapMode','line-mode':'lineMode','alignment':'alignment',
    'width-percent':'customWidth','width-max':'maxWidth','margin-left':'left','margin-right':'right',
    'margin-top':'top','margin-bottom':'bottom','page-gap':'pageGap',
    'font-size':'size','line-height':'height','zoom-min':'minZoom','zoom-max':'maxZoom',
    'minimal':'minimal','save-position':'savePosition',
  };
  for(const [id,key] of Object.entries(fields)){
    const el=get(id);
    el.addEventListener(el.tagName==='SELECT'||el.type==='checkbox'?'change':'input',()=>{
      let v=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;
      const patch={[key]:v};
      if(key==='minZoom'||key==='maxZoom')patch.zoom=clamp(state.zoom,patch.minZoom??state.minZoom,patch.maxZoom??state.maxZoom);
      onPatch(patch);refresh();
    });
  }
  function selectTab(name){
    for(const b of tabs.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.tab===name));
    for(const el of dialog.querySelectorAll('[data-panel]'))el.hidden=el.dataset.panel!==name;
    if(dialog.open)dialog.scrollTop=0;
  }
  tabs.onclick=e=>{const t=e.target.closest('[data-tab]');if(t)selectTab(t.dataset.tab)};
  get('directions').onclick=e=>{const b=e.target.closest('[data-direction]');if(b){onMode(b.dataset.direction);refresh()}};
  for(const [key,title] of [...Object.entries(themeNames),['custom','Своя тема']]){
    const b=make('button',null);b.type='button';b.dataset.setTheme=key;
    const sample=make('span',null,reader.byId('1:1').words[0].value);sample.lang='ar';sample.dir='rtl';
    const marker=make('span','sample-marker','١');sample.append(' ',marker);
    b.append(sample,make('span',null,title));themeGrid.append(b);
  }
  themeGrid.onclick=e=>{
    const b=e.target.closest('[data-set-theme]');
    if(!b)return;
    onPatch({theme:b.dataset.setTheme});refresh();
  };
  get('custom-colors').addEventListener('input',e=>{
    if(e.target.dataset.color)draft[e.target.dataset.color]=e.target.value;
    checkDraft(true);
  });
  function checkDraft(preview=false){
    const bad=validateCustom(draft);
    get('apply-custom').disabled=bad.length>0;
    get('theme-contrast').textContent=bad.length
      ?'Увеличьте контраст: '+bad.join(', ')+'. Тема не будет применена.'
      :'Контраст текста '+contrast(draft.ink,draft.paper).toFixed(2)+':1 · медальонов '+contrast(draft.mark,draft.paper).toFixed(2)+':1';
    if(preview&&!bad.length)paintTokens(get('settings-preview'),themeTokens('custom',draft));
  }
  get('apply-custom').onclick=()=>{
    if(validateCustom(draft).length)return;
    onPatch({customTheme:{...draft},theme:'custom'});refresh();
  };
  get('reset-theme').onclick=()=>{
    Object.assign(draft,customDefaults);
    onPatch({theme:'classic',customTheme:{...customDefaults}});refresh();
  };
  get('reset-settings').onclick=()=>{
    Object.assign(draft,customDefaults);onReset();refresh();
  };
  get('zoom-reset').onclick=()=>{onPatch({zoom:1});refresh()};
  function refresh(){
    for(const [id,key] of Object.entries(fields)){
      const el=get(id);
      const v=state[key], label=dialog.querySelector('output[for="'+id+'"]');
      if(el.type==='checkbox')el.checked=v;else el.value=v;
      if(label)label.textContent=id==='line-height'?Number(v).toFixed(2):
        id==='width-percent'?v+'%':id.startsWith('zoom-')?Math.round(v*100)+'%':v+' px';
    }
    for(const el of get('custom-colors').querySelectorAll('[data-color]'))el.value=draft[el.dataset.color];
    get('custom-width-controls').hidden=state.widthMode!=='custom';
    get('custom-margin-controls').hidden=state.marginMode!=='custom';
    get('custom-gap-control').hidden=state.gapMode!=='custom';
    get('custom-line-control').hidden=state.lineMode!=='custom';
    for(const b of get('directions').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.direction===state.direction));
    for(const b of themeGrid.querySelectorAll('button')){
      b.setAttribute('aria-pressed',String(b.dataset.setTheme===state.theme));
      paintTokens(b,themeTokens(b.dataset.setTheme,state.customTheme));
    }
    const preview=get('settings-preview');
    paintTokens(preview,themeTokens(state.theme,state.customTheme));
    const l=resolveLayout(state,document.documentElement.clientWidth,{height:innerHeight,touch:matchMedia('(pointer: coarse)').matches});
    const text=get('preview-arabic');
    text.style.setProperty('--preview-size',Math.min(58,state.size*state.zoom*.74)+'px');
    text.style.setProperty('--preview-line',Math.max(1.8,l.height));
    text.style.setProperty('--preview-align',state.alignment);
    const readerWidth=get('reader').clientWidth||innerWidth;
    const previewWidth=Math.min(l.max,readerWidth*l.width/100)/readerWidth;
    text.style.width=Math.max(46,Math.round(previewWidth*100))+'%';
    text.style.padding=`${Math.round(l.top*.16)}px ${Math.round(l.right*.30)}px ${Math.round(l.bottom*.16)}px ${Math.round(l.left*.30)}px`;
    get('layout-preview-label').textContent=
      `${Math.round(previewWidth*100)}% окна · поля ${Math.round(l.left)} / ${Math.round(l.right)} px · зазор ${l.gap} px`;
    text.style.marginInline='auto';
    get('zoom-reset').textContent='Сбросить масштаб · '+Math.round(state.zoom*100)+'%';
    checkDraft();
  }
  return {open(tab='reading'){onOpen();selectTab(tab);refresh();if(!dialog.open)dialog.showModal()},refresh};
}
