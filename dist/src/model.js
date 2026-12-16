export function slot(starts, offset) {
  let low=0,high=starts.length;
  while(low+1<high){
    const middle=(low+high)>>1;
    if(starts[middle]<=offset) low=middle; else high=middle;
  }
  return low;
}
export function createReader(corpus) {
  if(corpus.ayahs.length!==6236 || corpus.pages.length!==604 || corpus.surahs.length!==114) {
    throw Error('Incomplete Quran corpus');
  }
  const starts=corpus.surahs.map(s=>s.start);
  const verses=corpus.ayahs.map((arabic,offset)=>{
    const chapter=slot(starts,offset)+1, number=offset-starts[chapter-1]+1;
    let at=0;
    const words=arabic.split(' ').map(value=>{
      const start=at; at+=value.length+1;
      return Object.freeze({value,start,end:start+value.length});
    });
    return Object.freeze({
      id:`${chapter}:${number}`,chapter,number,arabic,offset,
      page:slot(corpus.pages,offset)+1,juz:slot(corpus.juz,offset)+1,
      words:Object.freeze(words),audio:null,
    });
  });
  const byId=new Map(verses.map(v=>[v.id,v]));
  const pageAyahs=(page)=>{
    if(!Number.isInteger(page)||page<1||page>604) return [];
    return verses.slice(corpus.pages[page-1],corpus.pages[page]??verses.length);
  };
  return Object.freeze({
    surahs:corpus.surahs,
    byId:id=>byId.get(id),
    pageAyahs,
    between:(a,b)=>byId.has(a)&&byId.has(b)
      ?verses.slice(Math.min(byId.get(a).offset,byId.get(b).offset),
        Math.max(byId.get(a).offset,byId.get(b).offset)+1):[],
    opening:v=>v.number===1?corpus.openings[v.chapter]??null:null,
    jumpToChapter:n=>verses[starts[n-1]]?.page,
    pageCount:corpus.pages.length,
  });
}
export class Selection {
  ids=new Set();
  anchor=null;
  range=false;
  constructor(reader){this.reader=reader}
  toggle(id){
    if(!this.reader.byId(id)) return;
    if(this.range&&this.anchor){
      for(const v of this.reader.between(this.anchor,id)) this.ids.add(v.id);
      this.range=false;
      this.anchor=id;
      return;
    }
    if(this.ids.delete(id)) this.anchor=[...this.ids].at(-1)??null;
    else {this.ids.add(id);this.anchor=id}
    if(!this.anchor) this.range=false;
  }
  clear(){this.ids.clear();this.anchor=null;this.range=false}
  values(){return [...this.ids].map(id=>this.reader.byId(id)).sort((a,b)=>a.offset-b.offset)}
}
export {defaults,clamp,sanitize,store} from './preferences.js';
