/* Version-specific app-shell cache. No ride records, routing responses or map tiles are cached here. */
const PREFIX='cis-field:'+self.registration.scope+':',CACHE=PREFIX+'119-1';
const ASSETS=["./canvas-vector.js", "./field-test.js?v=119", "./native-bridge.js?v=119", "./power-profile.js?v=119", "./float-iq.js", "./heading-engine.js", "./icon-v58-180.png", "./icon-v58-192.png", "./icon-v58-512.png", "./index.html", "./manifest.webmanifest", "./map-gestures.js", "./navigation-cues.js", "./pre-ride-map.js?v=119", "./record-controls.js", "./ride-data.js", "./ride-journal.js", "./ride-export.js", "./pro-effort.js?v=119", "./pro-effort-view.js?v=119", "./effort-report.js?v=119", "./ride-hub.js?v=119", "./ride-insight.js", "./ride-sensors.js", "./ride-strategy.js", "./ride-v73.css?v=119", "./viewport-layout.js?v=119", "./route-search.js", "./vector-map.js"];
const scopedAssets=new Set(ASSETS.map(s=>new URL(s,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;
 if(e.request.mode==='navigate'){
  e.respondWith(fetch(e.request).then(r=>{if(!r.ok)throw Error('Navigation unavailable');return r}).catch(()=>caches.open(CACHE).then(c=>c.match('./index.html'))));return;
 }
 if(scopedAssets.has(u.href))e.respondWith(caches.open(CACHE).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)));
});
