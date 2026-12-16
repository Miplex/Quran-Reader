import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {extname,resolve,sep} from 'node:path';
const root=resolve(fileURLToPath(new URL('../dist/',import.meta.url)));
const port=Number(process.env.PORT)||4173;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.manifest':'application/manifest+json',
  '.webmanifest':'application/manifest+json','.json':'application/json; charset=utf-8',
  '.txt':'text/plain; charset=utf-8','.png':'image/png','.otf':'font/otf'};
createServer(async(req,res)=>{
  try{
    const route=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=resolve(root,'.'+(route==='/'?'/index.html':route));
    if(!file.startsWith(root+sep)){res.writeHead(403);res.end();return}
    const body=await readFile(file);
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream',
      'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});
    res.end(body);
  }catch{res.writeHead(404);res.end('Not found. Run npm run build first.')}
}).listen(port,'127.0.0.1',()=>console.log(`Quran Reader → http://localhost:${port}`));
