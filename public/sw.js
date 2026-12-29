const version='movieverse-web-pwa-20261228-1';
const shell=new Set(['/','/app.js','/pwa.js','/channel-quality.js','/channel-web.js','/lib.js','/player.js','/playback.js','/navigation.js','/palma-content.js','/content-details.js','/native-icons.js','/external-player.js','/desktop-updates.js','/desktop-downloads.js','/style.css','/web.css','/native-layout.css','/player.css','/content-details.css','/desktop-updates.css','/manifest.webmanifest','/assets/movieverse.png','/assets/cairo-bold.ttf','/assets/cairo-regular.ttf','/assets/hls.min.js','/assets/mpegts.min.js','/assets/dash.all.min.js','/live.json']);
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll(Array.from(shell,p=>new Request(p,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('movieverse-web-')&&name!==version)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin||url.search||!shell.has(url.pathname))return;
  event.respondWith((async()=>{
    const cache=await caches.open(version);
    try{
      const res=await fetch(req);
      if(res.ok&&!res.redirected){
        await cache.put(req,res.clone()).catch(()=>{});
        return res;
      }
      return (await cache.match(req))||res;
    }catch{return (await cache.match(req))||Response.error()}
  })());
});
