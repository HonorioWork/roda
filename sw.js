const CACHE='roda-shell-v69';
const SHELL=['./','./index.html','./assets/styles/theme.css?v=52','./assets/styles/theme-roda-yellow.css?v=52','./icons/icon.svg','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/ui-symbols.svg','./icons/discordia-symbol.svg'];
SHELL.push('./assets/workspace-layout.js','./assets/brand.js');
SHELL.push('./assets/styles/black-yellow.css?v=3','./assets/styles/community.css?v=1','./assets/styles/discordia.css?v=2');
SHELL.push('./assets/quick-navigation.js');
SHELL.push('./assets/conversation-scroll.js');
SHELL.push('./assets/history-window.js');
SHELL.push('./assets/emoji-picker.js');
SHELL.push('./assets/message-menu.js');
SHELL.push('./assets/call-soundboard.js');
SHELL.push('./assets/microphone-gate.js');
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==location.origin)return;
 if(event.request.mode==='navigate'){
  const page=new URL(event.request.url);
  const root=new URL(self.registration.scope);
  if(page.pathname!==root.pathname&&page.pathname!==new URL('index.html',root).pathname)return;
  event.respondWith(fetch(event.request,{cache:'no-store'}).then(response=>{
   if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put('./index.html',copy))}
   return response;
  }).catch(()=>caches.match('./index.html')));
 }
 else if(['style','script','worker'].includes(event.request.destination))event.respondWith(fetch(event.request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy))}return response}).catch(()=>caches.match(event.request)));
 else event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy))}return response})));
});
