// Service worker «Конвертів»: встановлення на екран і пуші про нові задачі. Нічого не кешує.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { /* порожній пуш */ }
  e.waitUntil(self.registration.showNotification(d.title || 'Нова задача', {
    body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag || 'job',
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = all.find(c => c.url.startsWith(self.registration.scope));
    if (c) { c.postMessage('work'); return c.focus(); }
    return self.clients.openWindow('./#work');
  })());
});
