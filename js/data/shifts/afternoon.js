// @ts-nocheck
// GUION DEL TURNO DE TARDE (14:00 – 22:00)
// Dentro de la nave logística (mapa 'factory': data/factory.js). Es el guion del turno de día
// estirado ×1,25: el mismo ritmo, pero el Jefe Supremo llega a los 15:00 y la horda mortal a los
// 18:00. Sin gatos: empieza con las ratas de siempre (mutantRat: salen con el dibujo de rat.png o el de
// rat_1.png al azar), y al rato llegan las ratas de la nave (rat2, img/Enemies/rat_2.png), que van
// sustituyéndolas, igual que en el día las ratas a los gatos. En lugar de cuervos hay águilas
// (eagle, eagle.png). También aparece el personal de limpieza (deja un rastro de agua que
// ralentiza). El resto de enemigos, de momento, son los del día. Las explicaciones de cada campo están en js/data/shifts/index.js.

import { buildVsWaves } from './vsTemplate.js?v=224';

export const AFTERNOON_SHIFT = {
  // Mapa del turno: 'city' (ciudad, data/floor.js) o 'factory' (nave logística, data/factory.js).
  map: 'factory',

  // ENEMIGOS AL ESTILO VAMPIRE SURVIVORS (15/12/2026): las 30 oleadas de Mad Forest comprimidas a los
  // 15 minutos del turno (cada una, 30 s), con este reparto en cada papel (data/shifts/vsTemplate.js).
  // Sin multiplicadores ocultos: la vida y el daño de cada enemigo son los de data/enemies.js.
  // (Hasta el 15/12/2026: 9 tramos que subían poco a poco, `toughness` (vida ×1,5 y daño ×1,3 al final)
  // y `toughness.power` (más según tu equipo).)
  // Ratas de siempre (mutantRat): con el dibujo de rat.png o el de rat_1.png al azar (data/enemies.js).
  waves: buildVsWaves({
    duration: 900,
    lateMinMult: 1.5, // segunda mitad con más enemigos (15/12/2026: con 1,2, sin mejoras se ganaba 4 de cada 10)
    cast: {
      fodder: { mutantRat: 1 },
      basic: { rat2: 1 },
      flyer: { eagle: 1 },
      mid: { cleaner: 1, thief: 1 },
      midHeavy: { poop: 1 },
      fastTank: { forklift: 1, cleaner: 1 }, // con un compañero más ligero: solo carretillas era un muro hacia el 6:00
      heavy: { foreman: 1 },
      heavy2: { execSuit: 1 },
      swarm: { ratGray: 1 },
      wall: { barrier: 1 } // muro de barreras de obra (experimental: VS, muro de flores)
    }
  }),

  // Estructura en tres tercios de 5 minutos, cada uno cerrado por un jefe (data/shiftBosses.js),
  // con una horda a mitad de cada uno (el turno es más largo que el de día: una horda más):
  //   3:00 horda · 5:00 Técnico de limpieza · 7:30 horda · 10:00 Técnico Owlen · 12:30 horda ·
  //   15:00 Jefe de mantenimiento
  timeline: [
    { at: 180,  type: 'horde', id: 'first' },
    { at: 300,  type: 'miniBoss', boss: 'cleanerTech' },
    { at: 450,  type: 'horde', id: 'second' },
    { at: 600,  type: 'miniBoss', boss: 'owlenTech', wallRing: true }, // wallRing: le acompaña el cerco de vallas de obra (una vez por turno, como el muro de flores de VS)
    { at: 750,  type: 'horde', id: 'third' },
    // Final del turno: el Jefe Supremo a los 15:00...
    { at: 900,  type: 'finalBoss', boss: 'maintenance' },
    // ...y si sigue vivo a los 18:00, la horda mortal.
    { at: 1080, type: 'horde', id: 'deadly' }
  ],

  // Eventos aleatorios: de 3 a 6 por partida, al azar entre el 1:40 y el 14:30 (formato en
  // js/data/shifts/index.js). Evitan hordas y jefes, salvo alguno de vez en cuando (chaos).
  // El corte de luz solo sale en la tarde, de momento (como mucho 2 por partida).
  mapEvents: { count: [3, 6], from: 100, until: 870, weights: { evacuation: 3, popup: 1.5, blackout: 2 }, max: { popup: 2, blackout: 2 }, calm: 25, chaos: 0.15 },

  // Horas extra (data/shifts/index.js → OVERTIME): como el día, más duro que el valor general (15/12/2026: con
  // las oleadas al estilo VS y todas las mejoras se ganaba siempre).
  overtime: { hpMult: 1.5, damageMult: 1.35 },

  // 15 % por partida (antes 5 %), en un momento al azar entre el minuto 5 y el 13:00 (9/12/2026).
  portal: { chance: 0.15, from: 300, until: 780 }
};
