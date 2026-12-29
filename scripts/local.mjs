import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import session from '../api/session.js';
import catalog from '../api/catalog.js';
import resolve from '../api/resolve.js';
import media from '../api/media.js';
const handlers=new Map(Object.entries({'/api/session':session,'/api/catalog':catalog,'/api/resolve':resolve,'/api/media':media}));
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.ttf':'font/ttf','.png':'image/png'};
const port=Number(process.env.PORT||3198);
createServer(async(req,res)=>{
 try{
 const path=new URL(req.url,'http://localhost').pathname;
 if(handlers.has(path))return await handlers.get(path)(req,res);
 const file=path==='/'?'/index.html':path;
 if(!/^\/(assets\/)?[\w.-]+$/.test(file)||!mime[extname(file)])throw Error();
 const body=await readFile(new URL('../public'+file,import.meta.url));
 res.setHeader('Content-Type',mime[extname(file)]);res.end(body);
 }catch{if(!res.headersSent)res.writeHead(404);res.end()}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
