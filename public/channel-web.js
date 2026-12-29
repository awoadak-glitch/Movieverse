import {channelQuality} from './channel-quality.js';
const free=row=>row&&(!row.premium||['0','false','no'].includes(String(row.premium)));
function rowsForPlayer(rows){
 return rows.map(({server_name,name,quality,is_abr,stream_type,height,resolution,premium,title},index)=>({index,server_name,name,quality,is_abr,stream_type,height,resolution,premium,title}));
}
export async function webMedia(params,rows=[],signal,send=fetch){
 const index=Number(params.get('index')||0);
 const channel=params.get('provider')==='palma'&&params.get('kind')==='channel'&&!params.get('episode')&&params.get('download')!=='1'&&params.get('target')==='web';
 const available=channel?rowsForPlayer(rows):[];
 const row=available[index];
 const quality=channelQuality(row);
 const alternatives=available.filter(s=>s.index!==index&&free(s)&&channelQuality(s).adaptive);
 const master=(alternatives.find(s=>s.is_abr==1||/متعدد|adaptive|multi|auto/i.test([s.quality,s.name,s.server_name,s.stream_type].join(" ")))||alternatives[0])?.index??-1;
 const useMaster=master>=0&&free(row)&&!quality.adaptive&&quality.height>0;
 async function get(i){
   const q=new URLSearchParams(params);
   q.set('index',String(i));
   const response=await send('/api/resolve?'+q,{signal});
   let media;
   try{media=await response.json()}catch(e){if(e.name==='AbortError')throw e;throw Error('تعذر قراءة رد سيرفر المشاهدة.')}
   if(!response.ok||media.error){
     const error=Error(media.error||'تعذر تجهيز الرابط.');
     error.status=response.status;
     error.code=media.code;
     throw error;
   }
   if(available.length)media.channelRows=available;
   if(channel&&i!==index){
     media.switchedServer=true;
     if(media.type==='hls')media.preferredHeight=quality.height||0;
   }
   return media;
 }
 try{return await get(useMaster?master:index)}
 catch(e){
   // Never retry permission, registration or account failures.
   const unsupported=['UNSUPPORTED_PROTOCOL','UNSUPPORTED_CHANNEL_PORT','NATIVE_PLAYER_REQUIRED','UNRESOLVED_MEDIA','EMPTY_PLAYBACK_LINK','CHANNEL_STREAM_MISSING','INVALID_URL'].includes(e.code)||/رابط السيرفر غير مدعوم/.test(e.message);
   if(!free(row)||master<0||signal?.aborted||![400,404,410,422,502].includes(e.status)||(!unsupported&&![404,410].includes(e.status)))throw e;
   return get(useMaster?index:master);
 }
}
