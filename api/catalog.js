import { readFileSync } from 'node:fs';
import { params, json, fail, fetchJSON, SourceError } from '../server/http.js';
import {browser,origin,publicData} from '../server/web-session.mjs';
import {normalizeImages} from '../server/palma/images.mjs';

const contract = JSON.parse(readFileSync(new URL('../server/contracts.json', import.meta.url)));
const routes = new Set(contract.routes.map(r => r.route).filter(r => !/check-update|app\//.test(r)));
const allowedQueries = new Set([...contract.routes.flatMap(r => r.query), 'type', 'q', 'index', 'page', 'limit', 'resolve']);
const cache = new Map();
for(const field of ['device_id','app_version','platform','version_code'])allowedQueries.delete(field);
export async function resolvePalmaLink(selection,web){
  const result=await web('api/v3/resolve.php',{},selection);
  return result.data||result;
}
export async function catalogue(provider,route,query={},web) {
  if(!validateRoute(provider,route))throw new SourceError('مسار محتوى غير صالح.',400);
  const filtered=Object.fromEntries(Object.entries(query).filter(([key,value])=>allowedQueries.has(key)&&value!=null&&String(value).length<=500));
  if(provider==='palma'){
    const result=await web(route,filtered);
    if(result.update_required||result.data?.update_required)throw new SourceError('يتطلب المصدر تحديثًا لدعم الويب.',503,'SOURCE_PROTOCOL_UPDATE_REQUIRED');
    if((route==='api/v2/home.php'||/show\.php$/.test(route))&&Array.isArray(result.data)&&!result.data.length)throw new SourceError('لم تُرجع المكتبة بيانات حاليًا.',502,'PALMA_EMPTY_RESPONSE');
    return normalizeImages(result,process.env.PALMA_IMAGE_BASE||origin().href);
  }
  if(provider==='drama'&&!(process.env.DRAMA_API_BASE&&process.env.DRAMA_API_SUFFIX))throw new SourceError('مصدر عالم الدراما غير متصل حاليًا.',503,'SOURCE_NOT_CONFIGURED');
  const base=new URL(provider==='witcher'?(process.env.ANIME_API_BASE||'https://awr-stream-web.vercel.app/api/'):process.env.DRAMA_API_BASE);
  const url=new URL(route+(provider==='drama'?process.env.DRAMA_API_SUFFIX:''),base);
  if(base.protocol!=='https:'||url.origin!==base.origin||url.username||url.password)throw new SourceError('إعدادات المصدر غير صالحة.',503);
  for(const [key,value] of Object.entries(filtered))url.searchParams.set(key,String(value));
  return fetchJSON(url);
}
export function validateRoute(provider, route) {
  if (typeof route!=='string'||/[?#]|%(?:2f|5c|00|23|3f|25)/i.test(route)||route.length > 1500 || route.includes('..') || /[\r\n\\]/.test(route)) return false;
  try { if(route.split('/').some(s => ['.','..'].includes(decodeURIComponent(s)))) return false; } catch { return false; }
  if (provider === 'palma') return routes.has(route);
  if (provider === 'witcher') return /^(home|news|search|catalog|anime\/[^/?]+(?:\/episodes(?:\/[^/?]+\/servers)?)?)$/.test(route);
  if (provider === 'drama') return /^(first\/|genre\/all\/|category\/all\/|country\/all\/|serie\/by\/filtres\/[^/]+\/[^/]+\/\d+\/|movie\/by\/filtres\/[^/]+\/[^/]+\/\d+\/|channel\/by\/filtres\/[^/]+\/[^/]+\/\d+\/|search\/[^/]+\/\d+\/|movie\/by\/\d+\/|channel\/by\/\d+\/|season\/by\/serie\/\d+\/|movie\/source\/by\/\d+\/|episode\/source\/by\/\d+\/)$/.test(route);
  return false;
}
export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'طريقة طلب غير مدعومة.' });
  try {
    const p = params(req), provider = p.get('provider') || 'palma', route = p.get('route') || 'api/v2/home.php';
    if (!validateRoute(provider, route)) throw new SourceError('مسار محتوى غير صالح.', 400);
    const key = p.toString(), hit = cache.get(key), live = provider!=='witcher'||/watch_links|download_links|servers|matches|show\.php/.test(route);
    const query=Object.fromEntries(p);delete query.resolve;
    let data;
    if (!live && hit && hit.time > Date.now() - 45000) data = hit.data;
    else {
      const value=await catalogue(provider,route,query,provider==='palma'?browser(req,res):null);
      data=publicData(value);
      if(provider==='witcher'&&route==='home'&&Array.isArray(value.news)){
        data.news.forEach((entry,i)=>{
          try{
            const u=new URL(value.news[i].url);
            if(u.protocol==='https:'&&!u.username&&!u.password){u.search='';entry.url=u.href}
          }catch{}
        });
      }
      if(!live){if(cache.size>80)cache.clear();cache.set(key,{time:Date.now(),data})}
    }
    json(res,200,data);
  } catch (error) { fail(res,error); }
}
