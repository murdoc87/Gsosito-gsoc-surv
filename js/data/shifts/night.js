// @ts-nocheck
// GUION DEL TURNO DE NOCHE (22:00 – 06:00) · BETA
// La finca de un VIP, de noche (mapa 'forest': data/forest.js): bosque, caminos de tierra y una
// caseta con una puerta roja metálica de la que sale el jefe final. Es el turno más largo: a los
// 19:00 "la puerta roja te está llamando"; el jefe final (el Director de UNION y su esbirro) sale
// cuando llegas a la puerta, o a los 20:00 como muy tarde. La horda mortal, a los 25:00 (antes 23:00).
// Mini-jefes: El Anaconda (5:00), El Ciervan Gogh (10:00) y La Seta Madre (15:00).
// Enemigos de la finca (data/enemies.js): zorros, jabalíes, buitres, ciervos, setas con patas (dejan
// nubes de esporas), tractores y los ladrones de siempre.
// Las explicaciones de cada campo están en js/data/shifts/index.js.

import { buildVsWaves } from './vsTemplate.js?v=224';

export const NIGHT_SHIFT = {
  map: 'forest',

  // ENEMIGOS AL ESTILO VAMPIRE SURVIVORS (15/12/2026): las 30 oleadas de Mad Forest comprimidas a los
  // 20 minutos del turno (cada una, 40 s), con este reparto en cada papel (data/shifts/vsTemplate.js).
  // Sin multiplicadores ocultos: la vida y el daño de cada enemigo son los de data/enemies.js (los de la
  // finca son algo más duros que los de la ciudad: es el turno más difícil).
  // (Hasta el 15/12/2026: 8 tramos que subían poco a poco, `toughness` (vida ×1,6 y daño ×1,35 al final)
  // y `toughness.power` (más según tu equipo).)
  waves: buildVsWaves({
    duration: 1200,
    lateMinMult: 1.5, // segunda mitad con más enemigos (con todo comprado se ganaba 9 de cada 10)
    minCap: 170,      // y hasta 170 a la vez (en el resto de turnos, 150)
    cast: {
      fodder: { bat: 1 },
      basic: { fox: 1 },
      flyer: { vulture: 1 },
      mid: { thiefNight: 1, shroom: 1 },
      midHeavy: { boar: 1 },
      fastTank: { deer: 1 },
      heavy: { tractor: 1 },
      heavy2: { jeep: 2, tractor: 1 },
      swarm: { bat: 2, vulture: 1 }, // avalanchas de murciélagos con algún buitre (16/12/2026)
      wall: { barrier: 1 } // muro de barreras de obra (experimental: VS, muro de flores)
    }
  }),

  // Cuatro hordas (el turno dura 20 minutos), tres mini-jefes y el jefe final:
  //   3:00 horda · 5:00 El Anaconda · 8:30 horda · 10:00 El Ciervan Gogh · 13:15 horda ·
  //   15:00 La Seta Madre · 17:15 horda · 19:00 la puerta roja te llama → Director de UNION y su
  //   esbirro (salen de la caseta al llegar tú, o a los 20:00) · 25:00 horda mortal
  // 11/12/2026: La Seta Madre nueva; antes, del 11:00 al 19:00 solo había 2 hordas (13:30 y 16:30) y
  // se hacía largo.
  timeline: [
    { at: 180,  type: 'horde', id: 'first' },
    { at: 300,  type: 'miniBoss', boss: 'anaconda' },   // 5:00 (antes 6:00)
    { at: 510,  type: 'horde', id: 'second' },
    { at: 600,  type: 'miniBoss', boss: 'ciervanGogh', wallRing: true }, // 10:00 (antes 11:00). // wallRing: le acompaña el cerco de vallas de obra (una vez por turno, como el muro de flores de VS)
    { at: 795,  type: 'horde', id: 'third' },
    { at: 900,  type: 'miniBoss', boss: 'setaMadre' },   // 15:00 (antes 15:15)
    { at: 1035, type: 'horde', id: 'fourth' },
    // spawnAt: 'shed' → la puerta roja de la caseta se abre y salen de ahí (systems/forestProps.js).
    // waitForPlayer: salen al llegar tú a 180 px de la puerta, o 60 s después del aviso (20:00).
    { at: 1140, type: 'finalBoss', boss: 'unionDirector', partner: 'unionMinion', spawnAt: 'shed', waitForPlayer: { radius: 180, timeout: 60 } },
    // Horda mortal si el jefe final sigue vivo: 25:00 (14/12/2026; antes 23:00, poco margen).
    { at: 1500, type: 'horde', id: 'deadly' }
  ],

  // 10/12/2026 (reto «Navaja Suiza Táctica»): los tractores eran el 24 % de los enemigos pero el 62 %
  // de la vida a quitar; al final llenaban la pantalla. Como mucho 10 vivos a la vez.
  typeCap: { tractor: 10, jeep: 8 },
  // Y desde "la puerta roja te llama" (19:00) y con el jefe fuera, salen menos enemigos normales
  // (mínimo ×0,6, intervalo ×2): el duelo con el jefe es lo importante. La horda mortal no se calma.
  finalCalm: { minMult: 0.6, everyMult: 2 },

  // Sin "Corte de luz": de noche ya hay penumbra. La evacuación aquí es una estampida de animales.
  evacuationBanner: '🐗 ¡ESTAMPIDA! ¡APÁRTATE DEL CAMINO! 🐗',
  // Eventos aleatorios: de 3 a 7 por partida, al azar entre el 1:40 y el 18:30 (antes de que llame
  // la puerta roja). Formato en js/data/shifts/index.js.
  // 11/12/2026: + 📞 llamada de Alfonsillo 11+1 (solo de noche, como mucho 2; systems/eventCall.js) y
  // un evento más (antes 3-7).
  mapEvents: { count: [4, 8], from: 100, until: 1110, weights: { evacuation: 3, popup: 1.5, call: 2 }, max: { popup: 2, call: 2 }, calm: 25, chaos: 0.15 },

  // Horas extra (data/shifts/index.js → OVERTIME): vida ×1,3 y daño ×1,2 (15/12/2026: con las oleadas al estilo
  // VS, con todas las mejoras se ganaba 1 de cada 2; antes ×1,1 / ×1,05).
  overtime: { hpMult: 1.3, damageMult: 1.2 },

  // 15 % por partida (antes 5 %), en un momento al azar entre el minuto 5 y el 18:00, antes de la puerta roja (9/12/2026).
  portal: { chance: 0.15, from: 300, until: 1080 }
};
