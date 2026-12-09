// @ts-nocheck
// HORDAS
// =====
// Cada horda se lanza desde la línea de tiempo de un turno (js/data/shifts/*.js) con
//   { at: segundos, type: 'horde', id: '<id de esta lista>' }
// y la ejecuta triggerHorde() en scenes/systems/enemies.js.
//
//   tier         intensidad mientras dura (1, 2 o 3): cambia la aparición continua de enemigos
//                (más rápida, más enemigos a la vez, más duros). Ver updateEnemySpawning().
//                El tier 3 además sale con tinte rojo, más rápido y con más daño.
//   duration     segundos que dura esa intensidad (9999 = hasta el final del turno)
//   banner       texto del aviso (todas usan HORDE_BANNER: no se dice cuál es) · color: color del aviso
//   shake        opcional: [duración ms, intensidad] del temblor de cámara
//   flash        opcional: [duración ms, rojo, verde, azul] del destello de cámara
//   (Hasta el 7/12/2026 había `afterMult`: tras cada horda la presión subía para siempre. Ahora la
//   subida la llevan las oleadas (min/every en data/shifts/) y las hordas 2ª-4ª son más pequeñas:
//   antes 34, 42 y 60 enemigos; ahora 26, 30 y 42.)
//   groups       grupos de enemigos que aparecen al lanzarla:
//                  count    cuántos
//                  ring     true = en formación cortando el paso al jugador; false = sitios al azar
//                  hpScale  vida respecto a un enemigo normal del mismo momento
//                  elite    opcional: { speedMult, dmgMult, tint }
//                  delay    opcional: segundos después del inicio (respeta pausas y tickets)

// Aviso de todas las hordas: no se dice cuál es ni lo dura que va a ser.
const HORDE_BANNER = '⚠️ ¡SE APROXIMA UNA HORDA! ⚠️';

const DEADLY_ELITE = { speedMult: 1.42, dmgMult: 1.45, tint: 0xfca5a5 };

export const HORDES = {
  first: {
    tier: 1,
    duration: 36,
    banner: HORDE_BANNER,
    color: '#f97316',
    // Formación de 8 (antes 12): con 12, algún jugador nuevo moría a los 20 s (simulaciones 2/12/2026).
    groups: [
      { count: 8, ring: true, hpScale: 1 },
      { count: 8, ring: false, hpScale: 1 }
    ]
  },
  second: {
    tier: 2,
    duration: 46,
    banner: HORDE_BANNER,
    color: '#ef4444',
    shake: [220, 0.012],
    groups: [
      { count: 14, ring: true, hpScale: 1.15 },
      { count: 12, ring: false, hpScale: 1.25 }
    ]
  },
  // Tercera horda del turno de tarde (12:30, entre el Técnico Owlen y el jefe final): algo más
  // dura que la segunda.
  third: {
    tier: 2,
    duration: 50,
    banner: HORDE_BANNER,
    color: '#ef4444',
    shake: [260, 0.014],
    groups: [
      { count: 16, ring: true, hpScale: 1.3 },
      { count: 14, ring: false, hpScale: 1.4 }
    ]
  },
  // Cuarta horda del turno de noche (16:30, antes del jefe final): la más dura de las normales.
  fourth: {
    tier: 2,
    duration: 55,
    banner: HORDE_BANNER,
    color: '#dc2626',
    shake: [280, 0.015],
    groups: [
      { count: 18, ring: true, hpScale: 1.4 },
      { count: 16, ring: false, hpScale: 1.5 },
      { count: 8, ring: true, hpScale: 1.5, delay: 6 }
    ]
  },
  // Horda "castigo": si el jugador no ha terminado el turno a tiempo.
  deadly: {
    tier: 3,
    duration: 9999,
    banner: HORDE_BANNER,
    color: '#dc2626',
    shake: [320, 0.016],
    flash: [240, 220, 38, 38],
    groups: [
      { count: 26, ring: true, hpScale: 1.75, elite: DEADLY_ELITE },
      { count: 20, ring: true, hpScale: 1.75, elite: DEADLY_ELITE, delay: 2.5 }
    ]
  }
};
