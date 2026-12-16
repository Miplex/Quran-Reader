/**
 * @typedef {{id:string, name:string}} Reciter
 * @typedef {{id:string, src:string, startMs?:number, endMs?:number}} AyahAudio
 * @typedef {{reciterId:string, surah:number, tracks:Map<string,AyahAudio>}} SurahAudio
 * @typedef {{ayahId:string|null, offsetMs:number, state:'idle'|'playing'|'paused'|'ended'}} PlaybackPosition
 * @typedef {{listReciters:()=>Promise<Reciter[]>, loadSurah:(reciterId:string,surah:number)=>Promise<SurahAudio|null>}} AudioSourceProvider
 * @typedef {{play:(queue:ReadonlyArray<AyahAudio>,options?:{repeatAyahId:string})=>Promise<void>, pause:()=>void, stop:()=>void, subscribe:(listener:(position:PlaybackPosition)=>void)=>()=>void, dispose:()=>void}} AudioEngine
 */

// A future engine receives a complete real queue or null, never partial audio.
export async function playbackQueue(verses, provider, reciterId){
  if(!verses.length) return [];
  const chapters=new Map(await Promise.all([...new Set(verses.map(v=>v.chapter))].map(async n=>[
    n,await provider.loadSurah(reciterId,n),
  ])));
  const queue=[];
  for(const v of verses){
    const chapter=chapters.get(v.chapter);
    const t=chapter?.tracks.get(v.id);
    if(chapter?.reciterId!==reciterId || chapter?.surah!==v.chapter || !t?.src || t.id!==v.id) return null;
    queue.push(Object.freeze({...t}));
  }
  return Object.freeze(queue);
}
