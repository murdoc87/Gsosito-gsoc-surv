// @ts-nocheck
// Eventos del mapa: sucesos aleatorios que rompen el ritmo de la partida.
// El organizador está en scenes/systems/mapEvents.js; cada evento, en su propio archivo
// (scenes/systems/eventEvacuation.js, scenes/systems/eventPopup.js...).

// Cuántos eventos salen, cuáles y entre qué segundos lo decide el guion de cada turno (mapEvents en
// js/data/shifts/; formato explicado en js/data/shifts/index.js). Se sortea al empezar cada partida:
// no se sabe cuándo saldrán ni cuántos.

// Segundos que dura, más o menos, el combate con un jefe (los eventos no caen en ese rato).
export const EVENT_BOSS_FIGHT = 60;
// Segundos que dura, más o menos, una horda (los eventos la evitan, salvo con `chaos`).
export const EVENT_HORDE_SPAN = 30;

// Segundos mínimos entre dos eventos (nunca hay dos a la vez).
export const MIN_EVENT_GAP = 25;

// Si hay una horda en curso cuando toca un evento, se retrasa estos segundos.
export const EVENT_HORDE_DELAY = 10;

// ¡EVACUACIÓN!: suena la sirena, se marca en el suelo un carril que pasa por donde está el jugador
// y, tras el aviso, una estampida de enemigos lo cruza en línea recta a toda velocidad. Poco después
// se marca un segundo carril, cruzado o en diagonal, con otra estampida. No
// esquivan nada (ni obstáculos ni a otros enemigos) y desaparecen al salir por el otro lado.
// Si el jugador se queda en el carril, le arrollan; si los mata, dan su botín normal.
export const EVACUATION = {
  // Durante el aviso el carril SIGUE al jugador y se fija donde esté cuando sale la estampida.
  // Antes era un solo carril de 150 px, 5 filas, 10→16 por fila y 1 s de aviso: demasiado fácil.
  warningTime: 0.9,      // segundos de aviso antes de que salgan
  lanes: 2,              // carriles (estampidas) por evento, uno detrás de otro
  secondDelay: 1.2,      // el siguiente carril se marca cuando la estampida anterior lleva esto corriendo
  secondWarning: 1.1,    // segundos de aviso del siguiente carril
  laneWidth: 175,        // ancho del carril (px)
  rows: 6,               // filas de enemigos en paralelo dentro del carril
  perRowStart: 13,       // enemigos por fila al principio de la partida (78 por carril)...
  perRowEnd: 19,         // ...y hacia el minuto 10 (114 por carril)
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

// ¡CORTE DE LUZ!: se va la luz unos segundos. La pantalla se oscurece casi del todo salvo un círculo
// de visión alrededor del jugador (que no se pierde: no desorienta). Las luces parpadean al irse y
// al volver.
export const BLACKOUT = {
  duration: 10,     // segundos que dura, parpadeos incluidos
  flicker: 0.7,     // segundos de parpadeo al irse y al volver la luz
  radius: 105,      // radio (px) del círculo que se ve con total claridad...
  softRadius: 200,  // ...y donde ya está oscuro del todo (entre los dos, se difumina). Antes 230.
  alpha: 0.9        // oscuridad fuera del círculo (0 = nada, 1 = negro). Antes 0,72: se veía demasiado.
};

// 📞 LLAMADA DE ALFONSILLO 11+1 (solo de noche): una tarjeta pequeña tipo ticket arriba a la derecha
// que suena `ring` s. No pausa nada. CONTESTAR (clic/toque, ESPACIO o ENTER) da UNO de los premios al
// azar durante `duration` s; COLGAR (RETROCESO) o no contestar: no pasa nada.
//   buffs: id → { icon, short (texto del HUD), say (lo que dice Alfonsillo), y su efecto:
//     damageMult (daño), speedMult (velocidad), xpMult (XP), magnetMult (alcance del imán),
//     regen (vida por segundo) }
export const CALL = {
  ring: 10,
  duration: 90,
  ringEvery: 1.6, // cada cuántos s suena el timbre mientras llama
  buffs: {
    damage: { icon: '💥', short: '+25 % DAÑO', say: 'Sin novedad por aquí. ¡A por el turno de noche!', damageMult: 1.25 },
    speed: { icon: '👟', short: '+20 % VELOCIDAD', say: '¡Ya queda menos compañero!', speedMult: 1.2 },
    xp: { icon: '⭐', short: 'XP ×1,5', say: 'Hoy toca hacer más horas, pero es lo que hay...', xpMult: 1.5 },
    regen: { icon: '☕', short: '+1 VIDA/s', say: 'Es momento de tomarse un cafecito!', regen: 1 },
    magnet: { icon: '🧲', short: 'IMÁN ×2', say: 'Recoge todo, que luego no hay', magnetMult: 2 }
  },
  // Castigo (11/12/2026): con probabilidad badChance, al contestar sale UNO de estos en lugar de un
  // premio, durante el mismo tiempo (duration). drain: quita vida cada segundo, sin bajar de 1.
  badChance: 0.15,
  badSay: '¡Perdón compañero, se me olvidó llamarte!',
  debuffs: {
    damage: { icon: '🔻', short: '−20 % DAÑO', damageMult: 0.8 },
    speed: { icon: '🐢', short: '−15 % VELOCIDAD', speedMult: 0.85 },
    xp: { icon: '📉', short: 'XP ×0,7', xpMult: 0.7 },
    drain: { icon: '🩸', short: '−1 VIDA/s', regen: -1 },
    magnet: { icon: '🧲', short: 'IMÁN ×0,5', magnetMult: 0.5 }
  }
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
