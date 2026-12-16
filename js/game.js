// @ts-nocheck
// Punto de entrada: configuración de Phaser y arranque del juego.
import Phaser from './phaser.js?v=224';
import { SurvivorScene } from './scenes/SurvivorScene.js?v=224';
import { getDpr } from './utils.js?v=224';
import { initCloudUi } from './cloud/cloudUi.js?v=224';
import { initClockIn } from './clockIn.js?v=224';
import { initTitleFx } from './titleFx.js?v=224'; // logo de la portada que late con rayos
import './install.js?v=224'; // "Instalar el juego" en Opciones (y su service worker)

// ANCHO DEL JUEGO SEGÚN LA PANTALLA (16/12/2026): alto fijo de 480 y ancho = 480 × la proporción de la
// pantalla (entre 854, 16:9, y 1100, ~2,3:1). Así un móvil alargado ve algo más de mundo a los lados en
// lugar de estirar la imagen. (Antes el canvas se estiraba al 100 % de ancho y alto con CSS: en un móvil de
// 20:9 todo salía un 22 % más ancho que alto, «achatado».)
const GAME_HEIGHT = 480;
const MIN_WIDTH = 854;
const MAX_WIDTH = 1100;
function getGameWidth() {
  const vv = window.visualViewport;
  const w = (vv && vv.width) || window.innerWidth || MIN_WIDTH;
  const h = (vv && vv.height) || window.innerHeight || GAME_HEIGHT;
  if (w <= h) return MIN_WIDTH; // en vertical sale el aviso de girar el móvil
  return Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.round(GAME_HEIGHT * w / h)));
}

const config = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: getGameWidth(),
  height: GAME_HEIGHT,
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  backgroundColor: '#1b1e26',
  // Sin fps.limit de Phaser: en la 4.2.1 hacía que el juego fuera al doble de velocidad en
  // pantallas de 60 Hz. El límite a 60 FPS lo pone js/frameLimiter.js (ver SurvivorScene.create).
  scale: {
    mode: Phaser.Scale.FIT, // sin deformar (el ancho ya se ajusta a la proporción de la pantalla)
    autoCenter: Phaser.Scale.CENTER_BOTH,
    resolution: getDpr()
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
      // Paso de física variable: exactamente un paso por frame. Con paso fijo (el valor por
      // defecto), si un frame tardaba más de 16,7 ms Phaser hacía varios pasos seguidos para
      // recuperar, cargando aún más a un móvil que ya iba justo; y en pantallas de 120 Hz el
      // personaje se movía un frame sí y otro no.
      fixedStep: false,
      // El árbol espacial de Arcade se reconstruye en cada frame con todos los cuerpos. Desde que la
      // multitud (crowd.js) y las gemas no usan Arcade, quedan pocas colisiones y sale más barato sin él.
      useTree: false
    }
  },
  scene: [SurvivorScene]
};

const game = new Phaser.Game(config);

// Al girar el móvil o cambiar el tamaño de la ventana: nuevo ancho (el HUD se recoloca con el evento
// 'resize' de Phaser: SurvivorScene.create).
let resizeTimer = 0;
function onViewportChange() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const w = getGameWidth();
    if (game.scale && game.scale.width !== w) game.scale.setGameSize(w, GAME_HEIGHT);
  }, 150);
}
window.addEventListener('resize', onViewportChange);
window.addEventListener('orientationchange', onViewportChange);
if (window.visualViewport) window.visualViewport.addEventListener('resize', onViewportChange);

// Logo de la portada (menú principal): late y lo recorren rayos (js/titleFx.js).
initTitleFx();

// Inicio de sesión con Google, guardado en la nube y Nóminas (no hace nada si no está configurado:
// ver js/cloud/config.js).
initCloudUi();

// Pantalla inicial "Fichar entrada": su toque arranca la música del menú (js/clockIn.js).
initClockIn();
