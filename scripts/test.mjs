import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {createResolver} from '../api/resolve.js';
import {validateRoute} from '../api/catalog.js';
import {ticket,unticket} from '../server/http.js';
import {rewriteHLS} from '../server/media.js';
import {createCookieIdentityStore,IDENTITY_COOKIE,openIdentity,encodeIdentityEnv,parseIdentityEnv} from '../server/palma/cookie-store.mjs';
import {readFileSync} from 'node:fs';
for(const [kind,episode,expected] of [['movie','','movie'],['series','45','episode'],['channel','','channel'],['wrestling','','wrestling']]){
 test('Playback selection '+kind,async()=>{
 const mockURL='https://example.org/video.m3u8';let chosen;
 const handler=createResolver({getCatalogue:async()=>({data:{watch_links:[{id:2},{id:3}]}}),getPalmaLink:async selection=>{chosen=selection;return {url:mockURL}},getMedia:async url=>({url,type:'hls'})});
 const res={setHeader(){},end(text){this.result=JSON.parse(text)}};
 await handler({method:'GET',url:'/api/resolve?provider=palma&kind='+kind+'&id=7&episode='+episode+'&index=1'},res);
 assert.equal(res.statusCode,200);assert.equal(res.result.url,mockURL);
 assert.deepEqual(chosen,{t:expected,cid:episode?45:7,k:'watch',lid:3});
 assert.equal(res.result.live,kind==='channel');
 });
}
test('Catalog routes',()=>{for(const route of ['api/v2/home.php','api/series/','api/movies/','api/channels/'])assert.ok(validateRoute('palma',route))});
test('Media session',()=>{const u='https://example.org/movie.mp4';assert.equal(unticket(ticket(u)).u,u)});
test('HLS segments',()=>{assert.match(rewriteHLS('#EXTM3U\n#EXTINF:5,\n1.ts\n','https://example.org/index.m3u8'),/\/api\/media\?t=/)});
test('Open TV',()=>{const {channels}=JSON.parse(readFileSync('public/live.json'));assert.equal(new Set(channels.map(x=>x.id)).size,37);for(const x of channels)assert.equal(new URL(x.streams[0].url).protocol,'https:')});
test('Browser cookie identity store',async()=>{
 const {privateKey}=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const identity={device_id:crypto.randomUUID(),private_key:privateKey.export({type:'pkcs8',format:'pem'}),device_secret:'a'.repeat(64),hot_token:'b'.repeat(64),hot_exp:Math.floor(Date.now()/1000)+3600,hot_ttl:3600,trust:'ok'};
 const headers=new Map();
 const res={setHeader(k,v){headers.set(k.toLowerCase(),v)},getHeader(k){return headers.get(k.toLowerCase())}};
 const store1=createCookieIdentityStore({headers:{}},res);
 assert.deepEqual(await store1.load(),{});
 await store1.save({identity});
 const setCookie=headers.get('set-cookie');
 assert.ok(setCookie && setCookie.startsWith(IDENTITY_COOKIE+'='));
 assert.match(setCookie,/HttpOnly/);
 assert.ok(setCookie.length<1200,'Cookie must stay well under 4096 bytes');
 const cookiePair=setCookie.split(';')[0];
 const store2=createCookieIdentityStore({headers:{cookie:cookiePair}},{setHeader(){}});
 const loaded=await store2.load();
 assert.equal(loaded.identity.device_id,identity.device_id);
 assert.equal(loaded.identity.device_secret,identity.device_secret);
 assert.equal(loaded.identity.hot_token,identity.hot_token);
 assert.equal(openIdentity('v1.tampered.data.tag'),null);
});
test('PALMA_IDENTITY_JSON env encoding',()=>{
 const {privateKey}=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const identity={device_id:crypto.randomUUID(),private_key:privateKey.export({type:'pkcs8',format:'pem'}),device_secret:'c'.repeat(64),hot_token:'d'.repeat(64),hot_exp:Math.floor(Date.now()/1000)+3600,hot_ttl:3600,trust:'ok'};
 const encoded=encodeIdentityEnv(identity);
 assert.ok(encoded && !encoded.includes('\n'));
 const parsed=parseIdentityEnv(encoded);
 assert.equal(parsed.device_id,identity.device_id);
 assert.equal(parsed.device_secret,identity.device_secret);
 assert.equal(parsed.hot_token,identity.hot_token);
 assert.equal(parseIdentityEnv(JSON.stringify(identity)).device_id,identity.device_id);
});
