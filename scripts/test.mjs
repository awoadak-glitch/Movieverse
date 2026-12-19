import test from 'node:test';
import assert from 'node:assert/strict';
import {createResolver} from '../api/resolve.js';
import {validateRoute} from '../api/catalog.js';
import {ticket,unticket} from '../server/http.js';
import {rewriteHLS} from '../server/media.js';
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
