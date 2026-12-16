import {flowBreaks,ovalBreaks} from './oval.js';
const canvas=document.createElement('canvas').getContext('2d');
const numeral=n=>String(n).replace(/\d/g,d=>String.fromCharCode(0x660+Number(d)));
const measurements=new Map();
const preferred={1:[4,8,14],2:[]};

export const make=(tag,cls,text)=>{
  const el=document.createElement(tag);
  if(cls) el.className=cls;if(text!=null) el.textContent=text;
  return el;
};
function ar(el){el.lang='ar';el.dir='rtl';return el}
function inkOf(word,size){
  const key=size+'|'+word;
  if(measurements.has(key)) return measurements.get(key);
  canvas.font=`${size}px QuranText`;
  canvas.direction='rtl';
  const m=canvas.measureText(word);
  const result={width:m.width,ascent:m.actualBoundingBoxAscent,descent:m.actualBoundingBoxDescent};
  if(measurements.size>=4096) measurements.clear();
  measurements.set(key,result);
  return result;
}
const widthOf=(word,size)=>inkOf(word,size).width;
function tokens(verses){
  const items=[];
  for(const verse of verses){
    for(const [i,word] of verse.words.entries()){
      const ending=i===verse.words.length-1;
      // Keep pause signs with the word they qualify and keep standalone
      // subdivision symbols with the following word. Copy uses source strings.
      if(/^[\u06D6-\u06DC\u06E9]+$/.test(word.value) &&
         items.at(-1)?.verse===verse){
        const prev=items.at(-1);
        prev.word={...prev.word,value:prev.word.value+' '+word.value,end:word.end};
        prev.ending=ending;
      }else if(items.at(-1)?.verse===verse&&items.at(-1)?.word.value==='۞'){
        const prev=items.at(-1);
        prev.word={...prev.word,value:prev.word.value+' '+word.value,end:word.end};
        prev.ending=ending;
      }else items.push({verse,word,ending});
    }
  }
  return items;
}
function wordNode(t,selected){
  const token=make('span','token');
  token.dataset.id=t.verse.id;
  token.dataset.pos=t.verse.id+'@'+t.word.start;
  token.append(make('span','word',t.word.value));
  if(selected) token.dataset.selected='';
  if(t.ending){
    const m=make('button','ayah',numeral(t.verse.number));
    m.type='button';m.setAttribute('aria-label','Аят '+t.verse.id);
    m.setAttribute('aria-pressed',String(selected));
    token.append(m);
  }
  return token;
}
function renderLines(block,items,state,selection){
  if(!block.isConnected || block.clientWidth<1) return;
  const available=block.clientWidth-2;
  const scale=Math.max(.85, Math.min(1.14,available/405));
  const marker=.80;
  let size=Math.round(state.size*state.zoom*scale*10)/10;
  const measure=(t,s)=>widthOf(t.word.value,s)+ (t.ending?s*marker:0)+.24;
  const largest=Math.max(...items.map(t=>measure(t,size)));
  if(largest>available) size=Math.floor(size*available/(largest+1)*10)/10;
  const gap=Math.max(4,widthOf(' ',size)+1);
  const widths=items.map(t=>measure(t,size));
  block.style.setProperty('--fz',size+'px');
  block.style.setProperty('--gap',gap+'px');
  block.style.setProperty('--lh',state.height);
  const page=Number(block.closest('.sheet').dataset.page);
  const ends=page<=2?ovalBreaks(widths,gap,available,page,preferred[page]):flowBreaks(widths,gap,available);
  let start=0, previousDescent=null;
  const frag=document.createDocumentFragment();
  for(const end of ends){
    const line=ar(make('div','line'));
    const row=items.slice(start,end);
    const ink=row.map(t=>inkOf(t.word.value,size));
    const ascent=Math.max(...ink.map(x=>x.ascent)), descent=Math.max(...ink.map(x=>x.descent));
    line.dataset.ascent=ascent;line.dataset.descent=descent;
    if(previousDescent!==null){
      // Font glyph extents can exceed its nominal line box. Add breathing
      // room only where adjacent rows would otherwise intersect vertically.
      const required=previousDescent+ascent+Math.max(3,size*.10);
      const extra=Math.ceil(required-size*state.height);
      if(extra>0)line.style.marginTop=extra+'px';
    }
    previousDescent=descent;
    for(const t of row) {
      if(line.childElementCount)line.append(' ');
      line.append(wordNode(t,selection.ids.has(t.verse.id)));
    }
    frag.append(line);start=end;
  }
  const anchor=document.activeElement?.closest('.token');
  const focus=anchor&&block.contains(anchor)?anchor.dataset.pos:null;
  block.replaceChildren(frag);
  block.classList.add('ready');
  if(focus) [...block.querySelectorAll('.token')].find(x=>x.dataset.pos===focus)
    ?.querySelector('button')?.focus({preventScroll:true});
}

const groups=new WeakMap();
export function sheet(page,reader){
  const verses=reader.pageAyahs(page);
  const first=verses[0], s=reader.surahs[first.chapter-1];
  const article=make('article',page<=2?'sheet control':'sheet');
  article.dataset.page=page;
  article.setAttribute('aria-label','Страница '+page);
  const heading=make('header');
  heading.append(make('div','ribbon','◇'),ar(make('p','chapter-title',s.name)),
    make('h2','sheet-title',s.id===1?'Аль-Фатиха':s.id===2?'Аль-Бакара':s.title),
    make('p','sheet-subtitle',
      `СУРА ${first.chapter} · ДЖУЗ ${first.juz} · ${first.chapter}:${first.number} — ${verses.at(-1).id}`));
  article.append(heading);
  for(let i=0;i<verses.length;){
    const v=verses[i];
    let end=i+1;while(end<verses.length&&verses[end].chapter===v.chapter)end++;
    const part=make('section','section');
    if(i!==0) part.append(ar(make('h3','chapter-title',reader.surahs[v.chapter-1].name)));
    const opening=reader.opening(v);
    if(opening) part.append(ar(make('p','opening',opening)));
    const lines=ar(make('div','verses'));
    groups.set(lines,tokens(verses.slice(i,end)));
    part.append(lines);article.append(part);i=end;
  }
  article.append(make('p','stamp',numeral(page)));
  return article;
}
export function layoutAll(host,state,selection){
  for(const block of host.querySelectorAll('.verses')){
    renderLines(block,groups.get(block),state,selection);
    const opening=block.previousElementSibling;
    if(opening?.classList.contains('opening')){
      const size=parseFloat(block.style.getPropertyValue('--fz')) || state.size;
      opening.style.setProperty('--fz',size+'px');
    }
  }
}
