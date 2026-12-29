import {modal,toast} from './lib.js';

const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const installed=()=>!!navigator.standalone||matchMedia('(display-mode: standalone)').matches;
let installPrompt;
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  installPrompt=event;
});
window.addEventListener('appinstalled',()=>{
  installPrompt=null;
  document.documentElement.classList.add('mv-installed');
  toast('أُضيف movieverse إلى جهازك');
});

export async function installMovieverse(){
  if(installed()){toast('تستخدم النسخة المثبّتة بالفعل');return}
  if(installPrompt){
    const event=installPrompt;
    installPrompt=null;
    try{await event.prompt();return}catch{}
  }
  const ios='<ol><li>افتح الموقع في <b>Safari</b> واضغط زر المشاركة <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 15V2M7 7l5-5 5 5M7 10H4v12h16V10h-3"/></svg>.</li><li>اختر <b>إضافة إلى الشاشة الرئيسية</b>.</li><li>فعّل «فتح كتطبيق ويب» إن ظهر الخيار، ثم اضغط <b>إضافة</b>.</li></ol>';
  const other='<p>افتح قائمة المتصفح واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» إن توفر الخيار.</p>';
  modal('تثبيت movieverse','<div class="mv-install-help"><img src="/assets/movieverse.png" alt="">'+(apple?ios:other+'<details><summary>على الآيفون والآيباد</summary>'+ios+'</details>')+'<small>ستجد الأيقونة بجانب تطبيقاتك. المشاهدة تتطلب اتصالًا بالإنترنت.</small></div>',[{text:'تم',primary:true,run:d=>d.close()}]);
}

export function installRow(){
  if(installed())return;
  const list=document.querySelector('.settings-list');
  if(!list||list.querySelector('.mv-install-row'))return;
  list.insertAdjacentHTML('afterbegin','<div class="setting mv-install-row"><img src="/assets/movieverse.png" width="42" height="42" alt=""><div class="setting-content"><h3>الشاشة الرئيسية</h3><p>افتح movieverse من أيقونته مباشرة.</p></div><button class="btn primary">تثبيت</button></div>');
  list.querySelector('.mv-install-row button').onclick=installMovieverse;
}
function connectivity(){
  document.documentElement.classList.toggle('mv-installed',installed());
  const offline=document.getElementById('mv-offline');
  offline.hidden=navigator.onLine;
}
addEventListener('online',connectivity);
addEventListener('offline',connectivity);
connectivity();
if('serviceWorker' in navigator&&isSecureContext){
  navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).catch(()=>console.warn('Offline shell unavailable'));
}
