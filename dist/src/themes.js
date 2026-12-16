// All surfaces consume this registry, including the gallery and custom preview.
const presets={
  classic:['Classic Mushaf','#eee8db','#fff9ea','#30251f','#655b50','#825e29','#173a34','#3d6252'],
  pure:['Pure White','#edf0f3','#ffffff','#151c24','#4e5967','#4f626e','#263448','#345a81'],
  light:['Soft White','#eef3f1','#fbfefa','#192f29','#4c655d','#3f674f','#23453b','#27634f'],
  sepia:['Sepia','#e4d4b7','#f7e7c9','#382b24','#665341','#7b481e','#55342b','#745126'],
  beige:['Warm Beige','#e9d8ca','#fff0dc','#3d2c2a','#6e5146','#8a4b2f','#684338','#744733'],
  dark:['Dark Charcoal','#171d1e','#242e2e','#f6f4e8','#b3c4bf','#e3c798','#172726','#a6d7c7'],
  black:['Midnight Black','#08090c','#121419','#f6f5f5','#bcbecb','#e4d0a3','#181a20','#d4c7a8'],
  emerald:['Emerald Mushaf','#102923','#173b32','#fff1d5','#c6d6c7','#e5c187','#0d231d','#bddebe'],
  green:['Deep Green','#13251a','#1b3421','#f0f5dd','#b9cbb3','#d1cd8f','#0f1f15','#a2d2ab'],
  navy:['Navy Blue','#101d34','#1d2e4c','#f1f4ff','#bccce6','#efca92','#111b2d','#a8cbf4'],
  midnight:['Midnight Blue','#0d1426','#151d37','#f0f1fb','#b9c2dd','#c2cef3','#090f20','#a9bcff'],
  purple:['Royal Purple','#21172f','#312342','#faf0ff','#d1bde1','#e9bfed','#1a102a','#d6b5ff'],
  burgundy:['Burgundy','#2a161b','#42242c','#fff2ec','#dfc4c5','#f2beaa','#261218','#f3bac5'],
  slate:['Slate','#202a34','#303d4a','#f6f8fb','#c8d3df','#d1dfec','#1c2630','#bbd8ec'],
};
const parts=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const lum=color=>parts(color).map(v=>linear(v/255)).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
export const contrast=(a,b)=>{const l=[lum(a),lum(b)].sort((x,y)=>y-x);return (l[0]+.05)/(l[1]+.05)};
export const colorValid=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
export const themeNames=Object.freeze(Object.fromEntries(Object.entries(presets).map(([k,v])=>[k,v[0]])));
export const customDefaults=Object.freeze({bg:presets.classic[1],paper:presets.classic[2],
  ink:presets.classic[3],mark:presets.classic[5],decor:presets.classic[7],nav:presets.classic[6]});
function blend(a,b,t){
  const p=parts(a),q=parts(b);
  return '#'+p.map((v,i)=>Math.round(v+(q[i]-v)*t).toString(16).padStart(2,'0')).join('');
}
function best(c){return contrast(c,'#ffffff')>=contrast(c,'#000000')?'#ffffff':'#000000'}
function readable(color,surface,min=4.5){return contrast(color,surface)>=min?color:best(surface)}
export function validateCustom(colors){
  if(!colors||Object.keys(customDefaults).some(k=>!colorValid(colors[k])))return ['Формат цвета'];
  const fail=[];
  if(contrast(colors.ink,colors.paper)<4.5)fail.push('текст / страница');
  if(contrast(colors.mark,colors.paper)<4.5)fail.push('номер аята / страница');
  if(contrast(colors.decor,colors.paper)<3)fail.push('декор / страница');
  return fail;
}
export function cleanCustom(input){
  if(validateCustom(input).length)return {...customDefaults};
  return Object.fromEntries(Object.keys(customDefaults).map(k=>[k,input[k].toLowerCase()]));
}
export function themeTokens(id,custom){
  const v=presets[id]??presets.classic;
  const c=id==='custom'?cleanCustom(custom):{bg:v[1],paper:v[2],ink:v[3],mark:v[5],decor:v[7],nav:v[6]};
  const {bg,paper,ink,mark,decor,nav}=c;
  const pane=blend(bg,paper,.55), dark=lum(paper)<.32;
  const selected=blend(paper,decor,dark?.22:.24), navButton=blend(nav,best(nav),.12);
  return {
    scheme:dark?'dark':'light',bg,paper,pane,ink:readable(ink,pane),
    'text-ink':readable(ink,paper),
    muted:readable(id==='custom'?blend(ink,paper,.25):v[4],pane),
    'muted-bg':readable(ink,bg),'accent-bg':readable(decor,bg),'muted-paper':readable(id==='custom'?blend(ink,paper,.25):v[4],paper),
    line:blend(paper,decor,.36), divider:blend(paper,decor,.32),
    decor:readable(decor,paper,3),mark:readable(mark,paper),
    accent:readable(decor,pane),focus:readable(decor,pane,3),
    header:nav,'header-text':best(nav),nav,
    'nav-button':navButton,'nav-ink':best(navButton),'nav-line':blend(nav,best(nav),.44),
    highlight:selected,'selected-ink':readable(ink,selected),
    'selected-mark':readable(mark,selected),
  };
}
export function paintTokens(el,tokens){
  for(const [k,v] of Object.entries(tokens))el.style.setProperty('--'+k,v);
}
