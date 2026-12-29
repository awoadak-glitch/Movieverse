import assert from 'node:assert/strict';
import test from 'node:test';
import {browser,publicData} from '../server/web-session.mjs';
import catalog,{validateRoute} from '../api/catalog.js';
import session from '../api/session.js';
import resolve from '../api/resolve.js';
import {selectRendition} from '../server/media.js';
import {unticket,ticket} from '../server/http.js';

function context(cookie='',path='/api/session'){
 const headers={};
 const req={url:path,method:'GET',headers:{host:'movieverse.example',cookie}};
 const res={setHeader(k,v){headers[k]=v},end(body){this.body=JSON.parse(body)}};
 return {req,res,headers,cookie:()=>headers['Set-Cookie']?.split(';')[0]};
}
test('Web cookie is opaque, browser-local and is not sent to the client in JSON',()=>{
 const a=context(),b=context();
 session(a.req,a.res);session(b.req,b.res);
 assert.notEqual(a.cookie(),b.cookie());
 assert.match(a.headers['Set-Cookie'],/^__Host-movieverse=.*; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
 assert.equal(a.res.body.platform,'web');
 assert.deepEqual(Object.keys(a.res.body).sort(),['dramaConfigured','libraryConfigured','platform']);
 const c=context(a.cookie());session(c.req,c.res);assert.equal(c.cookie(),undefined);
});
test('No configured web library means no login or external catalogue request',async t=>{
 const old=process.env.MOVIEVERSE_WEB_API;
 delete process.env.MOVIEVERSE_WEB_API;
 t.after(()=>{if(old!==undefined)process.env.MOVIEVERSE_WEB_API=old});
 const mock=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected network')});
 const c=context('','/api/catalog?route=api/v2/home.php');await catalog(c.req,c.res);
 assert.equal(c.res.statusCode,503);assert.equal(c.res.body.code,'LIBRARY_NOT_CONFIGURED');
 assert.equal(mock.mock.calls.length,0);
});
test('Configured web login and playback use one browser, a second browser gets a distinct id',async t=>{
 const old={...process.env};
 t.after(()=>{for(const k of ['MOVIEVERSE_WEB_API','MOVIEVERSE_WEB_SESSION_PATH'])if(k in old)process.env[k]=old[k];else delete process.env[k]});
 process.env.MOVIEVERSE_WEB_API='https://catalog.example/';
 process.env.MOVIEVERSE_WEB_SESSION_PATH='web/login';
 const logins=[],reads=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   assert.equal(url.origin,'https://catalog.example');assert.equal(options.redirect,'manual');
   assert.equal(options.headers['X-Client-Platform'],'web');
   assert.equal(options.headers.Cookie,undefined);
   const id=options.headers['X-Device-ID'];
   if(url.pathname==='/web/login'){
     const data=JSON.parse(options.body);
     assert.equal(data.device_id,id);assert.equal(data.platform,'web');
     assert.equal(options.headers.Authorization,undefined);logins.push(id);
     return Response.json({access_token:'test.'+id,expires_in:500});
   }
   assert.equal(options.headers.Authorization,'Bearer test.'+id);
   assert.equal(url.searchParams.get('device_id'),null);assert.equal(url.searchParams.get('platform'),null);
   reads.push(id);return Response.json({data:{title:'Personal',watch_links:[{id:43,url:'https://media.example/' }]}});
 });
 const a=context('','/api/catalog?route=api/v2/home.php&device_id=wrong&platform=foo');await catalog(a.req,a.res);
 assert.equal(a.res.statusCode,200);
 assert.deepEqual(a.res.body.data.watch_links,[{id:43}]);
 const b=context(a.cookie(),a.req.url);await catalog(b.req,b.res);
 const c=context('',a.req.url);await catalog(c.req,c.res);
 assert.deepEqual(reads,[logins[0],logins[0],logins[1]]);
 assert.equal(logins.length,2);assert.notEqual(logins[0],logins[1]);
 const d=context(a.cookie());
 await assert.rejects(browser(d.req,d.res)('https://other.example/'),/الويب/);
});
test('Fixed variant preserves audio and captions for native HLS',()=>{
 const master='#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="main",URI="audio.m3u8"\n#EXT-X-STREAM-INF:RESOLUTION=1280x720,AUDIO="main"\nmain.m3u8\n#EXT-X-STREAM-INF:RESOLUTION=640x360,AUDIO="main"\nlow.m3u8\n';
 const lower=selectRendition(master,360);
 assert.match(lower,/audio\.m3u8/);assert.match(lower,/low\.m3u8/);assert.doesNotMatch(lower,/main\.m3u8/);
 assert.equal(selectRendition(master,1080),master);
});
test('Media tickets do not inherit catalogue credentials or return private fields',()=>{
 const url='https://media.example/one';
 const payload=unticket(ticket(url,{Cookie:'example',Authorization:'example',Referer:'example'},{height:720}));
 assert.deepEqual(payload.h,{});assert.equal(payload.height,720);
 assert.deepEqual(publicData({id:'1',url,headers:{Authorization:'example'},data:[{deep_link:'x',token:'x',quality:'720p'}]}),{id:'1',data:[{quality:'720p'}]});
 assert.equal(validateRoute('palma','api/app/check-update.php'),false);
 assert.equal(validateRoute('witcher','anime/../episodes'),false);
});
test('Open TV only accepts identifiers in the shipped channel list',async()=>{
 const a=context('','/api/resolve?provider=openTV&kind=channel&id=mv6');
 await resolve(a.req,a.res);assert.equal(a.res.statusCode,200);assert.match(a.res.body.playable,/^\/api\/media\?t=/);
 assert.equal(a.res.body.url,undefined);
 const unknown=context('',a.req.url+'unknown');await resolve(unknown.req,unknown.res);
 assert.equal(unknown.res.statusCode,404);
});
