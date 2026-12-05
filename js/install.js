// @ts-nocheck
// INSTALAR EL JUEGO desde el navegador (como una app: icono en el escritorio o en la pantalla de
// inicio y ventana propia, sin barra del navegador). Lo importa js/game.js.
//  · Registra el service worker mínimo (sw.js), que no guarda nada en caché.
//  · Sección "Instalar el juego" de Opciones (#install-section, botón #install-btn): solo sale en
//    el menú principal (systems/ui.js → ensureInRunOptionsControls) y si se puede instalar y aún
//    no está instalado (isInstallAvailable).
//      Chrome / Edge / Android: abre la ventana de instalación del navegador.
//      iPhone / iPad (Safari no la tiene): explica cómo hacerlo a mano.
// Los datos de la app (nombre, icono, apaisado...) están en manifest.webmanifest; los iconos se
// generan con `npm run icons` (tools/make-icons.mjs).

const btn = document.getElementById('install-btn');
const section = document.getElementById('install-section');
let deferredPrompt = null;
let available = false;

function isInstalled() {
  return window.navigator.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches;
}

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPad con iPadOS
}

// ¿Se puede ofrecer instalar ahora? (lo consulta Opciones al abrirse)
export function isInstallAvailable() {
  return available;
}

function showButton(show) {
  available = show;
  if (section) section.classList.toggle('hidden', !show);
}

// Mismo aviso que usa el botón de pantalla completa (systems/ui.js → showToastMessage).
function showToast(text, duration = 6000) {
  const toast = document.getElementById('ios-fs-toast');
  if (!toast) return;
  toast.textContent = text;
  toast.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.add('hidden'), duration);
}

if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Chrome / Edge / Android: el navegador avisa de que se puede instalar.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  showButton(!isInstalled());
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  showButton(false);
  showToast('¡Juego instalado! Ya puedes abrirlo desde su icono.', 4000);
});

// iPhone / iPad: no hay aviso del navegador; el botón explica cómo hacerlo.
if (isIOS() && !isInstalled()) showButton(true);

if (btn) {
  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (deferredPrompt) {
      deferredPrompt.prompt();
      try { await deferredPrompt.userChoice; } catch (err) {}
      deferredPrompt = null;
      showButton(false);
    } else if (isIOS()) {
      showToast('En Safari: pulsa Compartir (↑) y elige "Añadir a pantalla de inicio".');
    }
  });
}
