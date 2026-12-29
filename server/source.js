import {SourceError} from './http.js';
export function playbackSource(source){
  const url=[source?.url,source?.stream_url,source?.video_url,source?.link].find(v=>typeof v==='string'&&/^https?:\/\//i.test(v.trim()));
  if(!url)throw new SourceError('هذا السيرفر لا يوفّر بثًا مباشرًا للمتصفح. اختر سيرفرًا آخر.',422,'NATIVE_PLAYER_REQUIRED');
  return {url:url.trim(),headers:{}};
}
