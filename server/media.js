import { fetchPublic, readLimited, SourceError, mediaURL, isPrivateIP } from './http.js';
import net from 'node:net';
import {inspectMedia} from './media-format.js';
import {playbackSource} from './source.js';


export function witcherSource(source) {
  let url;
  try { url = new URL(source?.url); } catch { throw new SourceError('لم يُرجع مصدر الأنمي رابط فيديو صالحًا.',422); }
  const host=url.hostname.replace(/^\[|\]$/g,'');
  if (!['https:','http:'].includes(url.protocol) || url.username || url.password || (url.port && !['80','443'].includes(url.port)) || !host.includes('.') || /(^|\.)(localhost|local|internal)$/.test(host) || (net.isIP(host) && isPrivateIP(host))) {
    throw new SourceError('لم يُرجع مصدر الأنمي رابط فيديو مباشرًا صالحًا.',422);
  }
  return {url:url.href,quality:source.quality||'',name:source.name||''};
}
export function parseHLS(text, url) {
  const lines = text.split(/\r?\n/), out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith('#EXT-X-STREAM-INF:')) continue;
    const height = /RESOLUTION=\d+x(\d+)/.exec(lines[i])?.[1];
    const bandwidth = +(/BANDWIDTH=(\d+)/.exec(lines[i])?.[1] || 0);
    let next = i + 1; while (next < lines.length && (!lines[next].trim() || lines[next].startsWith('#'))) next++;
    if (lines[next]) out.push({ url:new URL(lines[next].trim(),url).href, quality:height ? `${height}p` : `${Math.round(bandwidth/1000)} kbps`, height:+height || 0 });
  }
  return out.sort((a,b) => b.height-a.height);
}
export async function resolveMedia(raw, headers = {}, quality = '', external = false, state={}) {
  const {channel=false}=state;
  const {url}=playbackSource({url:raw});
  const fetched=await fetchPublic(url,{channel,headers:{...headers,Accept:'*/*'}});
  if(!fetched.response.ok){
    await fetched.response.body?.cancel();
    if(channel && [404,410].includes(fetched.response.status)){
      throw new SourceError('رابط القناة غير متاح حاليًا.',fetched.response.status,'CHANNEL_STREAM_MISSING');
    }
    throw new SourceError('تعذر الاتصال بهذا السيرفر. اختر سيرفرًا آخر.',fetched.response.status===403?403:502,'MEDIA_DENIED');
  }
  const finalURL=fetched.url;
  const channelHost=channel ? new URL(finalURL).hostname : undefined;
  const delivery=url=>({playable:mediaURL(url,headers,{channelHost}),delivery:'proxy'});
  const {type,response}=await inspectMedia(fetched.response,finalURL);
  if(type==='hls'){
    const text=await readLimited(response,2*1024*1024),variants=parseHLS(text,finalURL);
    return {type,url:finalURL,...delivery(finalURL),quality,live:!text.includes('#EXT-X-ENDLIST')&&!variants.length,qualities:variants.map(v=>({
      ...v,...(v.height?{playable:mediaURL(finalURL,headers,{channelHost,height:v.height}),delivery:'proxy'}:delivery(v.url))
    }))};
  }
  if(['video','mpegts','flv','dash'].includes(type)){
    await response.body?.cancel();return {type,url:finalURL,...delivery(finalURL),quality,qualities:[]};
  }
  await response.body?.cancel();
  throw new SourceError('لم يُرجع السيرفر ملف فيديو صالحًا. جرّب سيرفرًا آخر.',422,'UNRESOLVED_MEDIA');
}
// Keep the original audio and caption rendition groups for native HLS players.
export function selectRendition(text,height){
  if(!height)return text;
  let drop=false,found=false;
  const lines=text.split(/\r?\n/).filter(line=>{
    if(line.startsWith('#EXT-X-STREAM-INF:')){
      drop=Number(/RESOLUTION=\d+x(\d+)/i.exec(line)?.[1])!==height;
      if(!drop)found=true;
      return !drop;
    }
    if(drop&&line.trim()&&!line.startsWith('#')){drop=false;return false}
    return true;
  });
  return found?lines.join('\n'):text;
}
export function rewriteHLS(text, base, headers = {}, options = {}) {
  return text.split(/\r?\n/).map(line => {
    if (!line.trim()) return line;
    if (line.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (_,url)=>`URI="${mediaURL(new URL(url,base).href,headers,options)}"`);
    return mediaURL(new URL(line.trim(),base).href,headers,options);
  }).join('\n');
}
