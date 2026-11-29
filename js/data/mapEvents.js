// @ts-nocheck
// Eventos del mapa: sucesos que rompen el ritmo de la partida (ver scenes/systems/mapEvents.js).

// ¡EVACUACIÓN!: suena la sirena, se marca en el suelo un carril que pasa por donde está el jugador
// y, tras el aviso, una estampida de enemigos lo cruza en línea recta a toda velocidad. No
// esquivan nada (ni obstáculos ni a otros enemigos) y desaparecen al salir por el otro lado.
// Si el jugador se queda en el carril, le arrollan; si los mata, dan su botín normal.
export const EVACUATION = {
  // Un evento dentro de cada ventana [desde, hasta] (segundos de turno), en un momento al azar.
  // Elegidas para no coincidir con las hordas (4:00, 9:00), el Tolcrap (5:30) ni el Inspector (12:00).
  windows: [[150, 215], [380, 500], [600, 690]],
  warningTime: 1.6,      // segundos de aviso con el carril marcado antes de que salgan
  laneWidth: 96,         // ancho del carril (px)
  rows: 3,               // filas de enemigos en paralelo dentro del carril
  perRowStart: 6,        // enemigos por fila al principio de la partida...
  perRowEnd: 10,         // ...y hacia el minuto 10
  spacing: 46,           // distancia entre dos enemigos seguidos de la misma fila
  speed: 250,            // velocidad de la estampida (el jugador va a 100 de base)
  hpMult: 0.8,           // vida respecto a un enemigo normal del mismo momento
  damageMult: 1.3,       // daño por contacto
  laneMargin: 120,       // cuánto se alarga el carril más allá de la pantalla
  // Si hay una horda en curso cuando toca el evento, se retrasa estos segundos.
  hordeDelay: 10
};
