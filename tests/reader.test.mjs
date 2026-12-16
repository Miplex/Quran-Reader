import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {digest,generateCorpus} from '../scripts/corpus.mjs';
import {createReader,Selection,sanitize,store} from '../src/model.js';
import {ovalBreaks,flowBreaks} from '../src/oval.js';
import {playbackQueue} from '../src/audio.js';
import {defaults,resolveLayout} from '../src/preferences.js';
import {contrast,themeTokens,themeNames,validateCustom,customDefaults} from '../src/themes.js';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const source=read('../data/tanzil-uthmani.txt');
const metadata=read('../data/tanzil-metadata.xml');
const corpus=generateCorpus(source,metadata);
const reader=createReader(corpus);

test('official downloads are the pinned bytes and generated corpus is deterministic',()=>{
  assert.equal(digest(source),'4b91f9e6e8ac645d039e4ed85b3be492e795232a31cd22d668ac58238722e26f');
  assert.equal(digest(metadata),'8867c1d88191472adec9db694b3cd9f135b1a2ef580574d32cf888dcb22c5c7a');
  assert.deepEqual(JSON.parse(read('../dist/data/quran.json')),corpus);
});
test('every upstream ayah record round-trips without Unicode normalization',()=>{
  let count=0;
  for(const line of source.split('\n').filter(x=>/^\d+\|/.test(x))){
    const [s,n,text]=line.split('|'), verse=reader.byId(s+':'+n);
    const opening=reader.opening(verse);
    assert.equal((opening?opening+' ':'')+verse.arabic,text);
    for(const w of verse.words) assert.equal(verse.arabic.slice(w.start,w.end),w.value);
    count++;
  }
  assert.equal(count,6236);
});
test('control pages: seven and five; opening is part of 1:1, separate from 2:1',()=>{
  assert.deepEqual(reader.pageAyahs(1).map(x=>x.id),['1:1','1:2','1:3','1:4','1:5','1:6','1:7']);
  assert.deepEqual(reader.pageAyahs(2).map(x=>x.id),['2:1','2:2','2:3','2:4','2:5']);
  assert.equal(reader.opening(reader.byId('1:1')),null);
  assert.equal(reader.opening(reader.byId('2:1')),reader.byId('1:1').arabic);
  assert.equal(reader.byId('2:1').arabic,'الٓمٓ');
  assert.equal([...reader.byId('2:2').arabic].filter(c=>c==='ۛ').length,2);
  assert.equal(reader.opening(reader.byId('9:1')),null);
  assert.match(reader.opening(reader.byId('95:1')),/^بّ/);
  assert.match(reader.opening(reader.byId('97:1')),/^بّ/);
});
test('all 604 pages and 30 juz cover a strictly ordered corpus',()=>{
  const all=Array.from({length:604},(_,i)=>reader.pageAyahs(i+1)).flat();
  assert.equal(all.length,6236);
  assert(all.every((v,i)=>v.offset===i));
  assert.equal(new Set(all.map(v=>v.page)).size,604);
  assert.equal(new Set(all.map(v=>v.juz)).size,30);
  assert.equal(reader.byId('114:6').page,604);
  assert.equal(reader.byId('2:142').juz,2);
  assert.equal(reader.jumpToChapter(114),604);
  assert.equal(reader.pageAyahs(605).length,0);
});
test('selection supports single, toggle, sorted multi-select and bidirectional range across pages',()=>{
  const s=new Selection(reader);
  s.toggle('2:2');s.toggle('2:2');assert.equal(s.ids.size,0);
  s.toggle('2:2');s.range=true;s.toggle('1:6');
  assert.deepEqual(s.values().map(v=>v.id),['1:6','1:7','2:1','2:2']);
  assert.equal(s.range,false);s.toggle('incorrect');assert.equal(s.ids.size,4);
  s.clear();assert.equal(s.anchor,null);assert.equal(s.ids.size,0);
});
test('prefs validate types and persist settings and bookmarks',()=>{
  const migrated=sanitize({page:800,theme:'bad',zoom:0,height:Infinity,
    bookmarks:['1:1','1:1','7:999',null]},reader);
  assert.equal(migrated.schema,2);assert.equal(migrated.page,604);
  assert.equal(migrated.theme,'classic');assert.equal(migrated.zoom,.8);
  assert.deepEqual(migrated.bookmarks,['1:1']);
  const mem=new Map();
  const storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
  const prefs=store(reader,storage);
  prefs.state.bookmarks.push('2:1');prefs.state.theme='emerald';prefs.save(prefs.state);
  assert.deepEqual(store(reader,storage).state,prefs.state);
  assert.equal(store(reader,null).save(prefs.state),false);
});
function validateBreaks(widths,gap,max,breaks){
  assert.equal(breaks.at(-1),widths.length);
  let start=0;
  for (const end of breaks){
    assert(end>start);
    const n=widths.slice(start,end).reduce((a,b)=>a+b,0)+(end-start-1)*gap;
    assert(n<=max+1e-6);
    start=end;
  }
}
test('oval lines preserve coverage and keep widest line in the interior',()=>{
  const tokens=Array(33).fill(38);
  const plan=ovalBreaks(tokens,6,290,1);
  validateBreaks(tokens,6,290,plan);
  const lengths=plan.map((e,i)=>e-(plan[i-1]??0));
  assert(lengths[0]<Math.max(...lengths));
  assert(lengths.at(-1)<Math.max(...lengths));
  assert.throws(()=>ovalBreaks([400],5,300,1),RangeError);
});
test('240 deterministic varied narrow and wide layouts never overflow',()=>{
  for(let k=1;k<=240;k++){
    const w=90+(k*53)%700,gap=k%12, n=1+k%55;
    const widths=Array.from({length:n},(_,i)=>((i+1)*(k+31))%(w-1)+1);
    validateBreaks(widths,gap,w,ovalBreaks(widths,gap,w,k%2+1));
    validateBreaks(widths,gap,w,flowBreaks(widths,gap,w));
  }
});
test('audio contract does not invent or silently skip tracks',async()=>{
  const range=reader.between('1:7','2:1');
  const missing=await playbackQueue(range,{loadSurah:async()=>null},'r');
  assert.equal(missing,null);
  const tracks=new Map(range.map(v=>[v.id,{id:v.id,src:'file:///test-only/'+v.id}]));
  const normal=await playbackQueue(range,{loadSurah:async (id,surah)=>({reciterId:id,surah,tracks})},'r');
  assert.deepEqual(normal.map(x=>x.id),['1:7','2:1']);
  assert(Object.isFrozen(normal));
});

test('14 presets meet contrast targets for reading, chrome and selected ayahs',()=>{
  assert.equal(Object.keys(themeNames).length,14);
  for(const id of [...Object.keys(themeNames),'custom']){
    const t=themeTokens(id,customDefaults);
    for(const [a,b,min] of [
      ['text-ink','paper',4.5],['mark','paper',4.5],['decor','paper',3],
      ['ink','pane',4.5],['muted','pane',4.5],['header-text','header',4.5],
      ['nav-ink','nav-button',4.5],['selected-ink','highlight',4.5],['selected-mark','highlight',4.5],
      ['muted-paper','paper',4.5],['muted-bg','bg',4.5],
    ]) assert(contrast(t[a],t[b])>=min,id+' '+a+' '+b);
  }
  assert.deepEqual(validateCustom({...customDefaults,ink:'#fff9ea'}),['текст / страница']);
});
test('all five width modes, mobile defaults, custom clamps and margins',()=>{
  assert.equal(resolveLayout(defaults,390).mode,'full');
  assert.equal(resolveLayout(defaults,835).mode,'wide');
  assert.equal(resolveLayout(defaults,1440).mode,'comfortable');
  for(const [widthMode,max] of [['compact',550],['comfortable',720],['wide',1000],['full',Infinity]]){
    assert.equal(resolveLayout({...defaults,widthMode},1440).max,max);
  }
  const c=sanitize({widthMode:'custom',customWidth:55,maxWidth:777,
    marginMode:'custom',left:9,right:15,top:28,bottom:34,gapMode:'none',lineMode:'relaxed'},reader);
  assert.deepEqual(resolveLayout(c,390),{mode:'custom',width:60,max:Infinity,
    left:9,right:15,top:28,bottom:34,gap:0,height:2.03});
  assert.equal(resolveLayout(c,1440).max,777);
});
test('v1 bookmarks/preferences migrate and corrupt anchors cannot break startup',()=>{
  const old=sanitize({page:282,direction:'vertical',height:1.9,theme:'dark',bookmarks:['17:1']},reader);
  assert.equal(old.lastSurah,17);assert.equal(old.lineMode,'custom');
  assert.equal(old.page,282);assert.deepEqual(old.bookmarks,['17:1']);
  const newer=sanitize({...old,lastAyah:'17:8',word:-300,delta:990,savePosition:false},reader);
  assert.equal(newer.page,283);assert.equal(newer.lastAyah,'17:8');
  assert.equal(newer.word,0);assert.equal(newer.delta,180);assert.equal(newer.savePosition,false);
});
