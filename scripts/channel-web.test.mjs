import {webMedia} from '../public/channel-web.js';
import assert from 'node:assert/strict';
const fixed={quality:'720p'},master={server_name:'الجودة المتعددة',is_abr:1};
for(const [kind,rows,expected,deny] of [['channel',[fixed,master],[1]],['channel',[master,fixed],[0]],['movie',[fixed,master],[0]],['channel',[fixed,{...master,premium:1}],[0]],['channel',[{...fixed,premium:1},master],[0],403],['channel',[fixed,master],[1],403],['channel',[fixed,master],[1,0],400],['channel',[fixed,master],[1],502]]){
 const calls=[],q=new URLSearchParams({provider:'palma',kind,index:0,target:'web'});
 try{
 const media=await webMedia(q,rows,null,async path=>{
  const i=+new URL(path,'https://example.org').searchParams.get('index');calls.push(i);
  if(deny&&calls.length===1)return Response.json({code:deny===502?'DEVICE_REGISTRATION_FAILED':'INVALID_URL',error:'failed'},{status:deny});
  return Response.json({type:'hls',selection:{index:i}});
 });
 if(expected[0]===1&&!deny)assert.equal(media.preferredHeight,720);
 }catch(e){if(!deny||e.status!==deny)throw e}
 assert.deepEqual(calls,expected);
}
console.log('8 selection cases OK');
