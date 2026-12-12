const CACHE='inab-bd-shell-v2';
const SHELL=['./','./index.html','./app.js','./styles.css','./manifest.webmanifest','./icon.svg'];
const SHELL_URLS=new Set(SHELL.map(path=>new URL(path,self.location.href).href));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('inab-bd-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin||!SHELL_URLS.has(request.url))return;
  event.respondWith(caches.open(CACHE).then(async cache=>{
    try{
      const response=await fetch(request);
      if(response.ok)await cache.put(request,response.clone());
      return response;
    }catch(error){
      const cached=await cache.match(request);
      if(cached)return cached;
      throw error;
    }
  }));
});