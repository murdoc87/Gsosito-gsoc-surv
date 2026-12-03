// @ts-nocheck
// Eventos del mapa: sucesos aleatorios que rompen el ritmo de la partida.
// El organizador está en scenes/systems/mapEvents.js; cada evento, en su propio archivo
// (scenes/systems/eventEvacuation.js, scenes/systems/eventPopup.js...).

// Cuándo puede salir cada evento lo decide el guion de cada turno (mapEvents en js/data/shifts/).

// Segundos mínimos entre dos eventos (nunca hay dos a la vez).
export const MIN_EVENT_GAP = 25;

// Si hay una horda en curso cuando toca un evento, se retrasa estos segundos.
export const EVENT_HORDE_DELAY = 10;

// ¡EVACUACIÓN!: suena la sirena, se marca en el suelo un carril que pasa por donde está el jugador
// y, tras el aviso, una estampida de enemigos lo cruza en línea recta a toda velocidad. No
// esquivan nada (ni obstáculos ni a otros enemigos) y desaparecen al salir por el otro lado.
// Si el jugador se queda en el carril, le arrollan; si los mata, dan su botín normal.
export const EVACUATION = {
  // Durante el aviso el carril SIGUE al jugador y se fija donde esté cuando sale la estampida.
  warningTime: 1.0,      // segundos de aviso antes de que salgan
  laneWidth: 150,        // ancho del carril (px)
  rows: 5,               // filas de enemigos en paralelo dentro del carril
  perRowStart: 10,       // enemigos por fila al principio de la partida (50 en total)...
  perRowEnd: 16,         // ...y hacia el minuto 10 (80 en total)
  spacing: 36,           // distancia entre dos enemigos seguidos de la misma fila
  speed: 320,            // velocidad de la estampida (el jugador va a 100 de base)
  hpMult: 0.8,           // vida respecto a un enemigo normal del mismo momento
  damageMult: 1.3,       // daño por contacto
  laneMargin: 120,       // cuánto se alarga el carril (dibujo) más allá de la pantalla
  // Los primeros enemigos salen justo fuera del borde de la pantalla (spawnMargin px por fuera)
  // en la dirección de la estampida, pero nunca a menos de minLead px del jugador (las pantallas
  // son más bajas que anchas: sin esto, las estampidas verticales serían casi imposibles).
  spawnMargin: 60,
  minLead: 420
};

// POP-UP GILI-VISION: una ventana que tapa casi toda la pantalla. Mientras está abierta todo se
// congela (reloj del turno, enemigos, proyectiles y armas), pero el jugador pierde vida cada
// segundo hasta que pulsa el botón rojo. El HUD (barra de vida) se dibuja por encima.
const POPUP_REF = [962, 618]; // tamaño de las imágenes del pop-up al medir el botón
export const POPUP = {
  damagePctPerSec: 0.06,           // 6 % de la vida máxima por segundo (sin reducción de daño)
  enableDelay: 0.8,                // el botón se activa a los 0,8 s (un toque del joystick no lo cierra sin querer)
  // Gráficos del pop-up: cada vez sale UNO AL AZAR (sin repetir el anterior si hay varios). Todos
  // usan la misma plantilla: el cuadrado rojo del botón en el mismo sitio (ver `button`).
  // Para añadir uno: guárdalo en img/Events/ (p. ej. pop_up_2.png) y añade aquí su ruta.
  // Si no carga ninguno, se usa una ventana provisional.
  images: [
    'img/Events/pop_up.png',
    'img/Events/pop_up_2.png'
    // 'img/Events/pop_up_3.png'
  ],
  maxWidth: 0.92,                  // tamaño máximo en pantalla (fracción del ancho / alto visibles)
  maxHeight: 0.88,
  minTouchPx: 48,                  // alto mínimo (en píxeles de pantalla) de la zona táctil del botón
  refSize: POPUP_REF,
  // Botón "RECONOCER": el cuadrado rojo del gráfico, medido en píxeles de la imagen (x, y, ancho, alto).
  // Se guarda en proporción, así que si exportas el gráfico más grande (misma forma) sigue encajando.
  // Si mueves el cuadrado en tu dibujo, cambia estos cuatro números.
  button: { x: 56 / POPUP_REF[0], y: 517 / POPUP_REF[1], w: 175 / POPUP_REF[0], h: 56 / POPUP_REF[1] },
  // Texto del botón: alto máximo (fracción del alto del botón) y ancho máximo (fracción del ancho).
  labelMaxHeight: 0.42,
  labelMaxWidth: 0.75
};
