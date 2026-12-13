// Service worker: keeps the app working offline and syncs workouts in the background.
const CACHE = 'gymlog-v16';
const FILES = ['./', 'index.html', 'app.js', 'exercises.js', 'life.js', 'widget.js', 'build.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'barlow-cond-500.woff2', 'barlow-cond-600.woff2', 'barlow-cond-700.woff2', 'barlow-400.woff2', 'barlow-500.woff2', 'barlow-600.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first for the app files (so updates arrive), cache as fallback when offline.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});

// ---- Background sync ----
function idb() {
  return new Promise((res, rej) => {
    const rq = indexedDB.open('gymlog', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
}
async function kv(mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => {
    const rq = fn(db.transaction('kv', mode).objectStore('kv'));
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
}
async function syncNow() {
  const url = await kv('readonly', s => s.get('sheetUrl'));
  const q = (await kv('readonly', s => s.get('syncQueue'))) || [];
  const dq = (await kv('readonly', s => s.get('dayQueue'))) || {};
  const days = Object.values(dq);
  if (!url || (!q.length && !days.length)) return;
  const body = JSON.stringify({ sessions: q, days });
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body });
    const j = await res.json();
    if (!j.ok) throw new Error('sheet error');
  } catch (e) {
    if (!(e instanceof TypeError)) throw e;
    await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body });
  }
  const now = (await kv('readonly', s => s.get('syncQueue'))) || [];
  await kv('readwrite', s => s.put(now.filter(x => !q.some(y => y.id === x.id)), 'syncQueue'));
  const dnow = (await kv('readonly', s => s.get('dayQueue'))) || {};
  days.forEach(d => { if (JSON.stringify(dnow[d.date]) === JSON.stringify(d)) delete dnow[d.date]; });
  await kv('readwrite', s => s.put(dnow, 'dayQueue'));
  const clients = await self.clients.matchAll();
  clients.forEach(c => c.postMessage('synced'));
}
self.addEventListener('sync', (e) => { if (e.tag === 'sync-workouts') e.waitUntil(syncNow()); });

// ---- Weekly review check (periodic background sync, best effort on Android) ----
async function checkReviews() {
  const url = await kv('readonly', s => s.get('sheetUrl'));
  if (!url) return;
  const res = await fetch(url + (url.includes('?') ? '&' : '?') + 'action=reviews');
  const j = await res.json(); if (!j.ok) return;
  const old = (await kv('readonly', s => s.get('reviews'))) || [];
  const merged = j.reviews.map(r => ({ ...r, seen: old.find(o => o.week === r.week && o.created === r.created)?.seen || false }));
  const fresh = merged.filter(r => !old.some(o => o.week === r.week && o.created === r.created));
  await kv('readwrite', s => s.put(merged, 'reviews'));
  if (fresh.length) {
    await self.registration.showNotification('Your weekly review is ready', { body: 'Claude has looked at your week of training, food and play.', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'weekly-review' });
    (await self.clients.matchAll()).forEach(c => c.postMessage('review'));
  }
}
self.addEventListener('periodicsync', (e) => { if (e.tag === 'weekly-review') e.waitUntil(checkReviews()); });
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow('./')));
});
