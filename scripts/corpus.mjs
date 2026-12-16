import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const attrs = row => Object.fromEntries([...row.matchAll(/([a-z]+)="([^"]*)"/gi)].map(m => [
  m[1], m[2].replace(/&(?:amp|quot|apos|lt|gt);/g, c =>
    ({'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>'})[c]),
]));
const entries = (xml, tag) => [...xml.matchAll(new RegExp('<'+tag+'\\s+[^>]+/>','g'))].map(m=>attrs(m[0]));

export function generateCorpus(text, xml) {
  const lines = text.split(/\r?\n/);
  const notice = lines.slice(lines.findIndex(l => l.includes('PLEASE DO NOT REMOVE'))).join('\n');
  assert.match(notice, /Tanzil Quran Text \(Uthmani, Version 1\.1\)/);
  const raw = lines.filter(l=>/^\d+\|/.test(l)).map(l=>{
    const [chapter, verse, arabic] = l.split('|');
    assert(arabic && arabic === arabic.trim() && !/[\t\r\n]/.test(arabic));
    return {chapter:+chapter,verse:+verse,arabic};
  });
  assert.equal(raw.length, 6236);
  const textBasmala = raw[0].arabic;
  const surahs = entries(xml,'sura').map((r,index)=>{
    const { index:id, start, ayas:count, name, tname:title, ename:meaning, type } = r;
    assert.equal(+id,index+1);
    return {id:+id,start:+start,count:+count,name,title,meaning,type};
  });
  assert.equal(surahs.length,114);

  function starts(tag,count) {
    const out = entries(xml,tag).map((r,index)=>{
      assert.equal(+r.index,index+1);
      const ch = surahs[+r.sura-1];
      assert(ch && +r.aya >= 1 && +r.aya <= ch.count);
      return ch.start + +r.aya - 1;
    });
    assert.equal(out.length,count);
    assert.equal(out[0],0);
    assert(out.every((v,i)=>!i || v>out[i-1]));
    return out;
  }
  const pages = starts('page',604);
  const juz = starts('juz',30);
  assert.equal(pages[1],7);
  assert.equal(pages[2],12);
  const openings = {};
  const ayahs = [];
  for(const s of surahs) {
    assert.equal(s.start,ayahs.length);
    for(let number=1;number<=s.count;number++){
      const original = raw[ayahs.length];
      assert.deepEqual([original.chapter,original.verse],[s.id,number]);
      const hasOpening = number===1 && s.id!==1 && s.id!==9;
      const transliterationOpening = s.id===95||s.id===97
        ? 'بّ'+textBasmala.slice(1) : textBasmala;
      const openingPrefix = transliterationOpening+' ';
      assert.equal(original.arabic.startsWith(openingPrefix),hasOpening,
        'Unexpected opening for '+s.id+':'+number);
      if(hasOpening) openings[s.id]=transliterationOpening;
      // Only isolate the export's separately unnumbered opening. Appending it
      // again recreates the upstream payload exactly, without normalization.
      ayahs.push(hasOpening?original.arabic.slice(openingPrefix.length):original.arabic);
      assert(ayahs.at(-1));
      assert.equal((hasOpening?openingPrefix:'')+ayahs.at(-1),original.arabic);
    }
  }
  return {source:'https://tanzil.net/download/',metadataSource:'https://tanzil.net/docs/quran_metadata',
    edition:'Tanzil Uthmani 1.1 · Hafs', textSha256:digest(text), metadataSha256:digest(xml),
    notice, textBasmala, openings, surahs, pages, juz, ayahs};
}
