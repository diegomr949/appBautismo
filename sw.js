// Service worker muy básico para permitir instalación PWA
self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open('bautismo-pwa-v1').then((cache) => {
            return cache.addAll([
                './index.html',
                './styles.css',
                './app.js',
                './manifest.json'
            ]);
        })
    );
});

self.addEventListener('fetch', (e) => {
    // Usar estrategia network-first para que siempre vean datos actualizados de sheets,
    // pero si se quedan sin señal en la ruta, carga los estáticos desde caché.
    e.respondWith(
        fetch(e.request).catch(() => caches.match(e.request))
    );
});
