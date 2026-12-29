import {icon,esc,modal,toast,readStore,writeStore} from './lib.js';
import {openPlayer} from './playback.js';
export {openPlayer,closePlayer} from './playback.js';

export async function resolveServer(item,episode,index,download=false,signal,channelLink){
  const waiting=modal(download?'تجهيز التنزيل':'تجهيز المشاهدة',`<p>جاري تجهيز رابط السيرفر…</p><span class="spinner"></span>`);
  const controller=new AbortController();const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});
  waiting.addEventListener('close',abort,{once:true});
  try{
    const q=new URLSearchParams({provider:item.provider,kind:item.kind,id:item.id,episode,index:String(index),download:download?'1':'0',match_id:item.matchId||'',target:'web'});
    if(item.provider==='palma' && item.kind==='channel' && !download && channelLink!=null)q.set('channelLink',String(channelLink));
    const response=await fetch(`/api/resolve?${q}`,{signal:controller.signal}),media=await response.json();
    if(!response.ok||media.error)throw Error(media.error||'تعذر تجهيز الرابط.');
    waiting.removeEventListener('close',abort);waiting.close();
    if(download){
      const values=readStore('downloads',[]);values.unshift({title:item.title,episode,date:Date.now(),item,index});writeStore('downloads',values.slice(0,100));
      const downloadURL=media.playable+'&download=1';
      modal('الرابط جاهز',`<p>${esc(item.title)}${episode?' • الحلقة '+esc(item.episodeNumber||episode):''}</p><a class="btn primary" href="${esc(downloadURL)}" target="_blank" rel="noopener noreferrer" download>${icon('download')} تنزيل الملف</a>`,[{text:'إغلاق',run:d=>d.close()}]);
    }else openPlayer(media,item,episode);
  }catch(e){waiting.removeEventListener('close',abort);waiting.close();if(e.name!=='AbortError')modal('تعذر تجهيز السيرفر',`<p>${esc(e.message)}</p>`,[{text:'حسناً',run:d=>d.close()}]);}
  finally{signal?.removeEventListener('abort',abort);}
}

