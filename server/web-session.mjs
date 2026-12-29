import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID} from 'node:crypto';
import {secret,readLimited,SourceError} from './http.js';

const version='2.4.7',validity=30*86400000;
const invalid=()=>new SourceError('راجع إعدادات خدمة الويب.',503,'WEB_CONFIG');
export function origin(){
  const base=process.env.MOVIEVERSE_WEB_API;
  if(!base)throw new SourceError('مكتبة الأفلام والمسلسلات والمباريات غير متصلة بالموقع حاليًا.',503,'LIBRARY_NOT_CONFIGURED');
  let url;
  try{url=new URL(base.endsWith('/')?base:base+'/')}catch{throw invalid()}
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw invalid();
  return url;
}
function endpoint(base,path){
  const url=new URL(path,base);
  if(url.origin!==base.origin||url.username||url.password||url.search||url.hash)throw invalid();
  return url;
}
function key(){
  return createHash('sha256').update('movieverse:web:v1\0').update(secret()).digest()
}
function seal(value){
  const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),nonce);
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
  return Buffer.concat([nonce,cipher.getAuthTag(),encrypted]).toString('base64url')
}
function restore(raw){
  if(!raw||raw.length>3800)return;
  try{
    const bytes=Buffer.from(raw,'base64url');
    const cipher=createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12));
    cipher.setAuthTag(bytes.subarray(12,28));
    const state=JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString());
    if(state.exp>Date.now()&&state.platform==='web')return state;
  }catch{}
}
async function request(url,{id,token},body){
  const headers={Accept:'application/json','User-Agent':'Movieverse-Web/'+version,'X-Device-ID':id,'X-Client-Platform':'web'};
  if(token)headers.Authorization='Bearer '+token;
  if(body)headers['Content-Type']='application/json';
  const r=await fetch(url,{method:body?'POST':'GET',headers,redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(17500),body:body&&JSON.stringify(body)});
  if(!r.ok){
    await r.body?.cancel();
    if([401,403].includes(r.status))throw new SourceError('خادم المكتبة لم يقبل دخول المتصفح.',r.status,'WEB_ACCESS_DENIED');
    throw new SourceError('تعذر الاتصال بخادم المكتبة.',[404,410,429].includes(r.status)?r.status:502,'LIBRARY_CONNECTION');
  }
  const j=JSON.parse(await readLimited(r));
  if(!j||j.error||j.success===false||['error','failed'].includes(j.status))throw new SourceError('تعذّر تحميل البيانات من المكتبة.',502,'WEB_RESPONSE');
  return j;
}
// One isolated web identity per browser. Only the explicitly configured web
// origin can issue/receive a token. No desktop identity or upstream cookie jar.
export function browser(req,res){
  const local=!process.env.VERCEL&&/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers?.host||'');
  const name=local?'mv-local':'__Host-movieverse';
  const raw=(req.headers?.cookie||'').split(/;\s*/).find(v=>v.startsWith(name+'='))?.slice(name.length+1);
  let state=restore(raw);
  const persist=()=>{
    const value=seal(state);
    if(value.length>3800)throw invalid();
    res.setHeader('Set-Cookie',name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+Math.max(1,Math.floor((state.exp-Date.now())/1000))+(local?'':'; Secure'));
  };
  if(!state){
    state={platform:'web',id:randomUUID(),exp:Date.now()+validity};
    persist();
  }
  let login;
  async function connect(base,path){
    if(!path)return;
    const url=endpoint(base,path);
    if(state.issuer===url.href&&state.until>Date.now()+10000&&state.token)return;
    const response=await request(url,{id:state.id},{platform:'web',device_id:state.id,version});
    const data=response.data??response;
    if(typeof data.access_token!=='string'||!/^[A-Za-z0-9_\-~+.\/=]{1,2000}$/.test(data.access_token))throw invalid();
    state.issuer=url.href;
    state.token=data.access_token;
    state.until=Date.now()+1000*Math.min(86400,Math.max(1,Number(data.expires_in)||900));
    persist();
  }
  return async (route,query={},body)=>{
    const base=origin(),url=endpoint(base,route),path=process.env.MOVIEVERSE_WEB_SESSION_PATH;
    for(const [k,v] of Object.entries(query))url.searchParams.set(k,String(v));
    await (login??=connect(base,path));
    try{return await request(url,{id:state.id,token:path?state.token:null},body)}
    catch(e){
      if([401,403].includes(e.status)&&state.token){delete state.token;persist()}
      throw e;
    }
  };
}
const privateKeys=/^(?:authorization|cookie|set-cookie|session(?:_id)?|access_token|token|refresh_token|secret|password|user_agent|refer+er|headers|api_key|deep_link|stream_url|video_url|download_url|play_url|link|url)$/i;
export function publicData(value){
  if(Array.isArray(value))return value.map(publicData);
  if(!value||typeof value!=='object')return value;
  return Object.fromEntries(Object.entries(value).filter(([k])=>!privateKeys.test(k)).map(([k,v])=>[k,publicData(v)]));
}
