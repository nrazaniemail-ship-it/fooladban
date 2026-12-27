const CACHE='fooladban-shell-v4.7';
const FILES=['./','./index.html','./manifest.webmanifest','./icon.svg','./icons/icon-192.png','./icons/icon-512.png','./icons/maskable-512.png','./icons/apple-touch-icon.png','./icons/favicon-32.png','./icons/notification-icon.png','./core/price-domain.js','./core/source-health.js','./core/price-ledger.js','./core/extractor.js','./core/market-config.js','./core/decision-tools.js','./core/app-shell.js','./core/assistant.js','./core/topsis.js','./core/trader-toolkit.js','./core/ime-board.js','./core/spread.js','./core/admin/access.js','./core/admin/providers.js','./core/admin/ui-kit.js','./core/admin/layout.js','./core/admin/users-page.js','./core/admin/dashboard-pro.js','./core/event-intelligence.js','./core/market-science.js','./core/market-intelligence.js','./core/agent-network.js','./core/agent-network-ui.js','./core/agent-network.js','./core/market-intelligence-ui.js','./core/admin/products-table.js','./core/admin/science-card.js','./core/terminal-ui.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>Promise.all(FILES.map(f=>c.add(f).catch(()=>null)))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(a=>Promise.all(a.filter(x=>x.startsWith('fooladban-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r})
  .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('./index.html'):undefined)||Response.error())));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>l.length?l[0].focus():clients.openWindow('./')))});
