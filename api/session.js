import {json,fail} from '../server/http.js';
import {browser} from '../server/web-session.mjs';
export default function session(req,res){
  if(req.method!=='GET')return json(res,405,{error:'طريقة طلب غير مدعومة.'});
  try{
    browser(req,res);
    return json(res,200,{platform:'web',libraryConfigured:!!process.env.MOVIEVERSE_WEB_API,dramaConfigured:!!(process.env.DRAMA_API_BASE&&process.env.DRAMA_API_SUFFIX)});
  }catch(e){fail(res,e)}
}
