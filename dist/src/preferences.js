import {cleanCustom,customDefaults,themeNames} from './themes.js';
export const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const option=(value,options,fallback)=>options.includes(value)?value:fallback;
const number=(v,min,max,fallback)=>typeof v==='number'&&Number.isFinite(v)?clamp(v,min,max):fallback;
export const widths={compact:550,comfortable:720,wide:1000,full:Infinity,custom:Infinity};
export const margins={small:[6,6,10,10],medium:[15,15,20,20],large:[27,27,32,32]};
export const lines={compact:1.5,normal:1.68,relaxed:2.03};
export const gaps={none:0,small:8,medium:17,large:36};
export const defaults=Object.freeze({
  schema:2,page:1,lastSurah:1,lastAyah:null,word:0,delta:0,savePosition:true,
  theme:'classic',customTheme:customDefaults,direction:'horizontal',size:35,height:1.68,zoom:1,
  minZoom:.8,maxZoom:2,widthMode:'auto',customWidth:100,maxWidth:1000,
  marginMode:'small',left:6,right:6,top:10,bottom:10,lineMode:'normal',
  gapMode:'medium',pageGap:17,alignment:'center',minimal:false,bookmarks:[],
});
export function sanitize(value,reader){
  const a=value&&typeof value==='object'?value:{};
  const v=reader.byId(a.lastAyah);
  const page=v?.page??Math.round(number(a.page,1,604,1));
  const zoomMin=number(a.minZoom,.65,1,.8),zoomMax=number(a.maxZoom,1,3,2);
  const h=number(a.height,1.45,2.6,defaults.height);
  return {
    schema:2,page,lastSurah:v?.chapter??reader.pageAyahs(page)[0]?.chapter??1,lastAyah:v?.id??null,
    word:v?.words.some(w=>w.start===a.word)?a.word:0,delta:number(a.delta,-110,180,0),
    savePosition:a.savePosition!==false,
    theme:option(a.theme,[...Object.keys(themeNames),'custom'],'classic'),
    customTheme:cleanCustom(a.customTheme),direction:option(a.direction,['horizontal','vertical'],'horizontal'),
    size:number(a.size,22,62,35),height:h,zoom:number(a.zoom,zoomMin,zoomMax,1),
    minZoom:zoomMin,maxZoom:zoomMax,widthMode:option(a.widthMode,['auto',...Object.keys(widths)],'auto'),
    customWidth:number(a.customWidth,60,100,100),maxWidth:number(a.maxWidth,400,1600,1000),
    marginMode:option(a.marginMode,[...Object.keys(margins),'custom'],'small'),
    left:number(a.left,0,54,6),right:number(a.right,0,54,6),
    top:number(a.top,0,72,10),bottom:number(a.bottom,0,72,10),
    lineMode:option(a.lineMode,[...Object.keys(lines),'custom'],h===1.68?'normal':'custom'),
    gapMode:option(a.gapMode,[...Object.keys(gaps),'custom'],'medium'),
    pageGap:number(a.pageGap,0,72,17),alignment:option(a.alignment,['center','right','left'],'center'),
    minimal:a.minimal===true,
    bookmarks:Array.isArray(a.bookmarks)?[...new Set(a.bookmarks.filter(id=>typeof id==='string'&&reader.byId(id)))]:[],
  };
}
export function store(reader,storage){
  const key='quran-reader-pwa-v1'; // v1 keys migrate in place without losing bookmarks
  let initial;try{initial=JSON.parse(storage.getItem(key))}catch{}
  return {state:sanitize(initial,reader),save(next){
    try{storage.setItem(key,JSON.stringify(sanitize(next,reader)));return true}catch{return false}
  }};
}
export function resolveLayout(state,viewport,{height=Infinity,touch=false}={}){
  const phone=viewport<600||(touch&&height<550&&viewport<1200);
  const mode=state.widthMode==='auto'?(phone?'full':viewport<1050?'wide':'comfortable'):state.widthMode;
  const [left,right,top,bottom]=state.marginMode==='custom'
    ?[state.left,state.right,state.top,state.bottom]:margins[state.marginMode];
  // Keep a viable text measure on very narrow layouts and extreme margins.
  const safe=(v)=>Math.min(v,Math.max(5,viewport*.12));
  return {mode,width:mode==='custom'?state.customWidth:100,
    max:mode==='custom'?(phone?Infinity:state.maxWidth):widths[mode],
    left:safe(left),right:safe(right),top,bottom,
    gap:gaps[state.gapMode]??state.pageGap,height:lines[state.lineMode]??state.height};
}
