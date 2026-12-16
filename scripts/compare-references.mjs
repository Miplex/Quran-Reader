import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createReader} from '../src/model.js';
const corpus=JSON.parse(await readFile(new URL('../dist/data/quran.json',import.meta.url),'utf8'));
const reader=createReader(corpus);
const coarse=s=>s.replace(/[\u0640\s]/gu,'');
const keys=['one','two'];
const compare=await Promise.all([1,2].map(async(chapter,i)=>{
  const fromDisk=process.argv[i+2];
  const url='https://api.quran.com/api/v4/quran/verses/uthmani?chapter_number='+chapter;
  const ref=fromDisk?JSON.parse(await readFile(fromDisk,'utf8')):await fetch(url).then(r=>{
    assert(r.ok,'Reference unavailable: '+r.status);
    return r.json();
  });
  const selected=ref.verses.slice(0,chapter===1?7:5);
  assert.equal(selected.length,chapter===1?7:5);
  let exact=0;
  for(const v of selected){
    const raw=reader.byId(v.verse_key).arabic;
    assert.equal(coarse(raw),coarse(v.text_uthmani),'Unexpected reference mismatch at '+v.verse_key);
    if(raw===v.text_uthmani)exact++;
  }
  return {chapter,exact,verified:selected.length,snapshot:keys[i]};
}));
console.log(JSON.stringify(compare,null,2));
