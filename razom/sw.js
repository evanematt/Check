// Мінімальний service worker: потрібен, щоб Android пропонував «Встановити застосунок».
// Дані завжди беруться з мережі, нічого не кешується.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
