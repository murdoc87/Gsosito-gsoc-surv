// Service worker mínimo: lo registra js/install.js para que el navegador reconozca el juego como
// app instalable. No guarda nada en caché ni intercepta peticiones: el juego instalado sigue
// necesitando internet y siempre carga la última versión publicada.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
