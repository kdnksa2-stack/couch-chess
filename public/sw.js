// Playora offline support: keeps a copy of every page so the app works without internet.
// Online games, sign-in and saving to an account still need a connection.
const V='playora-3',FILES=["/", "/chess", "/rules", "/legal", "/common.css", "/common.js", "/logo.jpg", "/wood.webp", "/manifest.webmanifest", "/icon-192.png", "/games/words5.txt", "/games/checkers", "/games/connect4", "/games/hive", "/games/lessons", "/games/ludo", "/games/memory", "/games/reversi", "/games/rps", "/games/snake", "/games/spelling", "/games/ttt", "/games/word", "/rank-champion.webp", "/rank-gm.webp", "/rank-mythic.webp", "/rank-platinum.webp", "/rank-regular.webp", "/fonts/grandstander-800.woff2", "/fonts/nunito-400.woff2", "/fonts/nunito-700.woff2"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
 // pages: try the network first so updates arrive, then fall back to the saved copy
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(V).then(k=>k.put(e.request,c))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('/'))))});
