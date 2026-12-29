const rev='movieverse-web-247.1';
const assets=new Set(['/', '/index.html', '/app.js', '/lib.js','/player.js','/playback.js','/content-details.js','/palma-content.js','/channel-quality.js','/native-icons.js','/navigation.js','/style.css','/web.css','/native-layout.css','/player.css','/content-details.css','/assets/movieverse.png','/assets/cairo-bold.ttf','/assets/cairo-regular.ttf','/assets/hls.min.js','/assets/mpegts.min.js','/assets/dash.all.min.js','/live.json','/manifest.webmanifest']);
self.addEventListener('install',event=>event.waitUntil(caches.open(rev).then(cache=>cache.addAll([...assets])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('movieverse-web-')&&key!==rev)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==location.origin||!assets.has(url.pathname)||url.search)return;
 event.respondWith((async()=>{
   const cache=await caches.open(rev);
   if(event.request.mode==='navigate'){
     try{const fresh=await fetch(event.request);if(fresh.ok)return fresh}catch{}
   }
   return (await cache.match(event.request))||fetch(event.request);
 })());
});
