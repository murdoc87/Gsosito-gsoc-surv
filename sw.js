// Service worker mínimo: solo sirve para que el navegador ofrezca INSTALAR el juego (lo registra
// js/install.js). No guarda nada en caché: el juego instalado sigue necesitando internet y siempre
// carga la última versión publicada.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
// Algunos navegadores solo ofrecen instalar si hay un manejador de 'fetch'. No intercepta nada:
// cada petición va a la red como siempre.
self.addEventListener('fetch', () => {});
