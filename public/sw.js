/**
 * CalisteFlow Service Worker
 * Versão do Cache: calisteflow-v4.2.0 (atualizado dinamicamente no build)
 * Escopo: raiz do site (Vercel)
 *
 * Estratégia de Cache:
 * - HTML / Navegação: Network-First com fallback para cache offline (/index.html)
 * - Assets compilados (/assets/*): Cache-First, incluindo os chunks sob demanda
 *   que o build injeta em PRECACHE_ASSETS.
 * - Recursos estáticos raiz e ícones: Stale-While-Revalidate
 * - Não recarrega o app no meio de um treino ativo (skipWaiting só sob comando)
 */

const CACHE_NAME = 'calisteflow-v4.2.0';

// Arquivos fundamentais + todos os assets emitidos, injetados no build.
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/assets/img/favicon.ico?v=4',
  '/assets/img/favicon-32x32.png?v=4',
  '/assets/img/favicon-16x16.png?v=4',
  '/assets/img/apple-touch-icon.png?v=4',
  '/favicon.ico?v=4',
  '/favicon-32x32.png?v=4',
  '/favicon-16x16.png?v=4',
  '/apple-touch-icon.png?v=4',
  '/icon-192.png?v=4',
  '/icon-512.png?v=4',
  '/icon-maskable-512.png?v=4',
  '/logo-512.png?v=4',
  '/logo.png',
  '/privacy.html',
  /* __PRECACHE_MANIFEST__ */
];

// Instalação do Service Worker
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const results = await Promise.allSettled(
        PRECACHE_ASSETS.map(async (url) => {
          try {
            const response = await fetch(url, { cache: 'no-cache' });
            if (response.ok) {
              await cache.put(url, response);
            }
          } catch (err) {
            console.warn('[SW] Pré-cache falhou para:', url, err);
          }
        })
      );
      return results;
    })
  );
  // Não chamamos skipWaiting() imediatamente para preservar treinos em andamento.
});

// Ativação e limpeza de versões antigas
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME && key.startsWith('calisteflow-')) {
            console.log('[SW] Removendo cache obsoleto:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Interceptação de requisições de rede
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method !== 'GET' || url.protocol.startsWith('chrome-extension')) {
    return;
  }

  // 1. Navegação -> Network-First com fallback para cache offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;

          const cachedHome = await caches.match('/index.html');
          if (cachedHome) return cachedHome;

          const cachedScope = await caches.match('/');
          if (cachedScope) return cachedScope;

          return caches.match('./index.html');
        })
    );
    return;
  }

  // 2. Assets compilados do Vite com hash (/assets/*) -> Cache-First
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        });
      })
    );
    return;
  }

  // 3. Imagens, fontes e manifest -> Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        })
        .catch(() => null);

      return cached || fetchPromise;
    })
  );
});

// Lembrete local (Fase 7 I4): o app manda o próximo horário; nada sai do aparelho.
let reminderTimer = null;
let reminderText = 'Hora do treino';

function scheduleReminder(at, text) {
  if (reminderTimer) clearTimeout(reminderTimer);
  reminderText = text || 'Hora do treino';
  const delay = at - Date.now();
  if (!Number.isFinite(delay) || delay < 0 || delay > 2147483647) return;
  reminderTimer = setTimeout(() => {
    self.registration.showNotification('CalisteFlow', {
      body: reminderText,
      icon: '/icon-192.png',
      tag: 'calisteflow-reminder',
    }).catch(() => {});
    reminderTimer = null;
  }, delay);
}

// Mensageria: permite que o usuário atualize o app com segurança
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SCHEDULE_REMINDER') {
    scheduleReminder(Number(event.data.at), event.data.text);
    return;
  }
  if (event.data && event.data.type === 'CLEAR_REMINDER') {
    if (reminderTimer) clearTimeout(reminderTimer);
    reminderTimer = null;
    return;
  }
  if (event.data && event.data.type === 'SKIP_WAITING') {
    console.log('[SW] Recebido SKIP_WAITING aprovado pelo usuário');
    self.skipWaiting();
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    const open = clients.find(client => 'focus' in client);
    if (open) return open.focus();
    return self.clients.openWindow('/');
  }));
});