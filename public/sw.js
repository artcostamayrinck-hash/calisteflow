/**
 * CalisteFlow Service Worker
 * Versão do Cache: calisteflow-v4.3.0 (atualizado dinamicamente no build)
 * Escopo: / (Domínio oficial: https://calistenflow.vercel.app/)
 *
 * Estratégia de Cache:
 * - HTML / Navegação: Network-First com fallback para cache offline (/index.html)
 * - Assets estáticos (/assets/*): Cache-First com fallback para rede e pré-cache integral no build
 * - Recursos estáticos raiz e ícones: Stale-While-Revalidate (sw.js nunca é cacheado)
 * - Nunca recarrega o app durante treino ativo (skipWaiting apenas sob comando do usuário)
 */

const CACHE_NAME = 'calisteflow-v4.3.0';

// Lista de arquivos fundamentais para inicialização e operação 100% offline na raiz (/)
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.ico?v=4',
  '/logo.png',
  '/robots.txt',
  '/sitemap.xml',
  '/fonts/plus-jakarta-sans-v12-latin-400.woff2',
  '/fonts/plus-jakarta-sans-v12-latin-600.woff2',
  '/fonts/plus-jakarta-sans-v12-latin-700.woff2',
  '/fonts/plus-jakarta-sans-v12-latin-800.woff2',
  '/fonts/jetbrains-mono-v24-latin-400.woff2',
  '/fonts/jetbrains-mono-v24-latin-700.woff2',
  /* __PRECACHE_BUILD_ASSETS__ */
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
  // Não chamamos skipWaiting() imediatamente para preservar o estado de treinos em andamento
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

  // Ignorar requisições não-GET, cross-origin, extensões ou o próprio script sw.js
  if (
    req.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.protocol.startsWith('chrome-extension') ||
    url.pathname.endsWith('/sw.js')
  ) {
    return;
  }

  // 1. Navegação (Documento HTML principal) -> Network-First com fallback para cache offline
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
          // Offline fallback (inclui atalhos ?shortcut=timer etc.)
          const cached = (await caches.match(req)) || (await caches.match(req, { ignoreSearch: true }));
          if (cached) return cached;

          const cachedHome = await caches.match('/index.html');
          if (cachedHome) return cachedHome;

          const cachedScope = await caches.match('/');
          if (cachedScope) return cachedScope;

          return (await caches.match('./index.html')) || Response.error();
        })
    );
    return;
  }

  // 2. Assets compilados do Vite com hash e imagens (/assets/*) -> Cache-First
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(req).then(async (cached) => {
        if (cached) return cached;
        const ignoredSearch = await caches.match(req, { ignoreSearch: true });
        if (ignoredSearch) return ignoredSearch;

        try {
          const networkRes = await fetch(req);
          if (networkRes && networkRes.status === 200) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        } catch {
          return Response.error();
        }
      })
    );
    return;
  }

  // 3. Imagens raiz, manifest e metadados -> Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then(async (cached) => {
      const cachedFallback = cached || (await caches.match(req, { ignoreSearch: true }));
      const fetchPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        })
        .catch(() => null);

      if (cachedFallback) return cachedFallback;
      const networkResult = await fetchPromise;
      return networkResult || Response.error();
    })
  );
});

// Mensageria: permite que o usuário atualize o app com segurança
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    console.log('[SW] Recebido SKIP_WAITING aprovado pelo usuário');
    self.skipWaiting();
  }
});
