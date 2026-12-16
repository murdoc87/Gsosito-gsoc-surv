// @ts-nocheck
// GUION DEL TURNO DE DÍA (06:00 – 14:00)
// Qué pasa y cuándo en este turno. Las explicaciones de cada campo están en js/data/shifts/index.js.

import { buildVsWaves } from './vsTemplate.js?v=224';

export const DAY_SHIFT = {
  // Mapa del turno: la ciudad (data/floor.js).
  map: 'city',

  // ENEMIGOS AL ESTILO VAMPIRE SURVIVORS (15/12/2026): las 30 oleadas de Mad Forest comprimidas a los
  // 12 minutos del turno (cada una, 24 s), con este reparto en cada papel (data/shifts/vsTemplate.js).
  // Sin multiplicadores ocultos: la vida y el daño de cada enemigo son los de data/enemies.js.
  // (Hasta el 15/12/2026: 8 tramos que subían poco a poco y `toughness.power`, más vida y daño según tu
  // equipo desde el 7:00.)
  waves: buildVsWaves({
    duration: 720,
    lateMinMult: 1.5, // segunda mitad con más enemigos: con todo comprado se ganaba siempre
    cast: {
      fodder: { cat: 1 },
      basic: { mutantRat: 1 },
      flyer: { crow: 1 },
      mid: { thief: 1 },
      midHeavy: { logistics: 1 },
      fastTank: { forklift: 1, thief: 1 }, // con un compañero más ligero: solo carretillas era un muro hacia el 5:00
      heavy: { foreman: 1 },
      heavy2: { execSuit: 1 },
      swarm: { catStreet: 1 },
      wall: { barrier: 1 } // muro de barreras de obra (experimental: VS, muro de flores)
    }
  }),
  // Eventos fijos.
  timeline: [
    { at: 180,  type: 'horde', id: 'first' },
    // 1er mini-jefe: Tolcrap (1º pesaje; al 50 % de vida pasa al 2º pesaje).
    { at: 300,  type: 'miniBoss', boss: 'tolcrap', variant: 'normal' },
    // 2º mini-jefe: Rabito (data/shiftBosses.js). Llega cuando suelen estar listas las evoluciones
    // (su cofre las entrega).
    { at: 480,  type: 'miniBoss', boss: 'rabito', wallRing: true }, // 8:00 (antes 8:30). // wallRing: le acompaña el cerco de vallas de obra (una vez por turno, como el muro de flores de VS)
    { at: 570,  type: 'horde', id: 'second' },
    { at: 720,  type: 'finalBoss', boss: 'inspector' },
    // Si a los 15:00 Chicote (jefe final) sigue vivo (3 min después de aparecer), horda mortal.
    { at: 900,  type: 'horde', id: 'deadly' }
  ],

  // Eventos aleatorios: de 2 a 5 por partida, al azar entre el 1:40 y el 11:30 (formato en
  // js/data/shifts/index.js). Evitan hordas y jefes, salvo alguno de vez en cuando (chaos).
  mapEvents: { count: [2, 5], from: 100, until: 690, weights: { evacuation: 3, popup: 1.5 }, max: { popup: 2 }, calm: 25, chaos: 0.15 },

  // Horas extra (data/shifts/index.js → OVERTIME): más duro que en los otros turnos, que el día es el más
  // corto y con todas las mejoras se ganaba 4 de cada 5 (15/12/2026).
  overtime: { hpMult: 1.4, damageMult: 1.3 },

  // Portal a la Sala CRA: 5 % de las partidas, a partir del segundo 90.
  // 15 % por partida (antes 5 %), en un momento al azar entre el minuto 5 y el 10:00 (9/12/2026).
  portal: { chance: 0.15, from: 300, until: 600 }
};
