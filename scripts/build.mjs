import {readFile,writeFile,cp,mkdir,rm,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {digest,generateCorpus} from './corpus.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const out=path.join(root,'dist');
const resolve=p=>path.join(root,p);
const text=await readFile(resolve('data/tanzil-uthmani.txt'),'utf8');
const xml=await readFile(resolve('data/tanzil-metadata.xml'),'utf8');
const corpus=generateCorpus(text,xml);
await rm(out,{recursive:true,force:true});
await mkdir(path.join(out,'data'),{recursive:true});
for(const name of ['index.html','manifest.webmanifest','assets','src']){
  await cp(resolve(name),path.join(out,name),{recursive:true});
}
await writeFile(path.join(out,'data/quran.json'),JSON.stringify(corpus));
await writeFile(path.join(out,'data/TANZIL-NOTICE.txt'),corpus.notice+
  '\nPage, Juz and Surah metadata: Tanzil Metadata v1.0, © 2008–2009 Tanzil.info, CC BY.\n'+
  'https://tanzil.net/docs/quran_metadata\n');
async function walk(dir){
  const out=[];
  for(const ent of await readdir(dir,{withFileTypes:true})){
    const n=path.join(dir,ent.name);out.push(...(ent.isDirectory()?await walk(n):[n]));
  }
  return out;
}
const files=(await walk(out)).sort();
const paths=files.map(f=>'./'+path.relative(out,f).split(path.sep).join('/'));
const sw=await readFile(resolve('src/sw.template.txt'),'utf8');
await rm(path.join(out,'src/sw.template.txt'));
const ix=paths.indexOf('./src/sw.template.txt');
files.splice(ix,1);paths.splice(ix,1);
const revision=digest(JSON.stringify(await Promise.all(files.map(async f=>digest(await readFile(f)))))+sw).slice(0,16);
await writeFile(path.join(out,'sw.js'),sw.replace('__BUILD__',revision).replace('__FILES__',JSON.stringify(paths)));
console.log(`Built ${paths.length} cached resources, ${corpus.ayahs.length} ayahs, ${corpus.pages.length} pages, revision ${revision}`);
