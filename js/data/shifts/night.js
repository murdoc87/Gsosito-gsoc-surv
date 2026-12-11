// @ts-nocheck
// GUION DEL TURNO DE NOCHE (22:00 – 06:00) · BETA
// La finca de un VIP, de noche (mapa 'forest': data/forest.js): bosque, caminos de tierra y una
// caseta con una puerta roja metálica de la que sale el jefe final. Es el turno más largo: a los
// 19:00 "la puerta roja te está llamando"; el jefe final (el Director de UNION y su esbirro) sale
// cuando llegas a la puerta, o a los 20:00 como muy tarde. La horda mortal, a los 23:00.
// Mini-jefes: El Anaconda (5:00), El Ciervan Gogh (10:00) y La Seta Madre (15:00).
// Enemigos de la finca (data/enemies.js): zorros, jabalíes, buitres, ciervos, setas con patas (dejan
// nubes de esporas), tractores y los ladrones de siempre.
// Las explicaciones de cada campo están en js/data/shifts/index.js.

export const NIGHT_SHIFT = {
  map: 'forest',

  // Más duros que en la tarde, a partir del 3:00 (antes desde el 2:30 y ×1,5 / ×1,3: sin mejoras se
  // moría siempre hacia el 3:15, con la 1ª horda; simulaciones 7/12/2026). Al final, más fuertes que antes
  // porque la vida de los enemigos ya no sube con el tiempo.
  // power (11/12/2026): desde el 10:00 (entrando en 4 min), extra según tu equipo: al máximo, vida ×2,2 y
  // daño ×1,35 (encima de lo de arriba: ×3,5 de vida en total). Con un equipo flojo, mucho menos.
  // (Antes, `late`: desde el 10:00, +20 %/min de vida y +5 %/min de daño, ×0,4-×1,3 según el equipo:
  // al 20:00, ~×4-6 de vida en total y un muro de tractores.)
  toughness: { from: 180, to: 360, hpMult: 1.6, damageMult: 1.35, power: { from: 600, ramp: 240, hp: 1.2, damage: 0.35 } },

  waves: [
    // 12/12/2026: cada tipo nuevo llega más espaciado (antes uno cada ~1 min); la cantidad (min/every)
    // sigue subiendo con el tiempo como antes: solo la variedad llega más despacio.
    { until: 135, min: 18, every: 0.8, mix: { fox: 1 } },                                                     // 0:00 zorros
    { until: 270, min: 32, every: 0.66, mix: { fox: 4, boar: 3 } },                                            // 2:15 + jabalíes (1ª horda)
    { until: 405, min: 50, every: 0.56, mix: { fox: 3, boar: 3, vulture: 3 } },                                // 4:30 + buitres
    { until: 540, min: 80, every: 0.48, mix: { fox: 2, boar: 3, vulture: 3, thiefNight: 3 } },                 // 6:45 + ladrones
    { until: 675, min: 110, every: 0.42, mix: { fox: 1, boar: 3, vulture: 2, thiefNight: 3, shroom: 2 } },     // 9:00 + setas
    { until: 810, min: 118, every: 0.38, mix: { boar: 3, vulture: 2, thiefNight: 2, shroom: 2, deer: 3 } },    // 11:15 + ciervos
    { until: 960, min: 130, every: 0.35, mix: { boar: 3, vulture: 1, shroom: 3, deer: 3, thiefNight: 2, tractor: 2 } }, // 13:30 + tractores
    { until: Infinity, min: 150, every: 0.3, mix: { boar: 3, vulture: 2, shroom: 3, deer: 3, thiefNight: 2, tractor: 4 } } // 16:00 lo más duro
  ],

  // Cuatro hordas (el turno dura 20 minutos), tres mini-jefes y el jefe final:
  //   3:00 horda · 5:00 El Anaconda · 8:30 horda · 10:00 El Ciervan Gogh · 13:15 horda ·
  //   15:00 La Seta Madre · 17:15 horda · 19:00 la puerta roja te llama → Director de UNION y su
  //   esbirro (salen de la caseta al llegar tú, o a los 20:00) · 23:00 horda mortal
  // 11/12/2026: La Seta Madre nueva; antes, del 11:00 al 19:00 solo había 2 hordas (13:30 y 16:30) y
  // se hacía largo.
  timeline: [
    { at: 180,  type: 'horde', id: 'first' },
    { at: 300,  type: 'miniBoss', boss: 'anaconda' },   // 5:00 (antes 6:00)
    { at: 510,  type: 'horde', id: 'second' },
    { at: 600,  type: 'miniBoss', boss: 'ciervanGogh' }, // 10:00 (antes 11:00)
    { at: 795,  type: 'horde', id: 'third' },
    { at: 900,  type: 'miniBoss', boss: 'setaMadre' },   // 15:00 (antes 15:15)
    { at: 1035, type: 'horde', id: 'fourth' },
    // spawnAt: 'shed' → la puerta roja de la caseta se abre y salen de ahí (systems/forestProps.js).
    // waitForPlayer: salen al llegar tú a 180 px de la puerta, o 60 s después del aviso (20:00).
    { at: 1140, type: 'finalBoss', boss: 'unionDirector', partner: 'unionMinion', spawnAt: 'shed', waitForPlayer: { radius: 180, timeout: 60 } },
    { at: 1380, type: 'horde', id: 'deadly' }
  ],

  // 10/12/2026 (reto «Navaja Suiza Táctica»): los tractores eran el 24 % de los enemigos pero el 62 %
  // de la vida a quitar; al final llenaban la pantalla. Como mucho 10 vivos a la vez.
  typeCap: { tractor: 10 },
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

  // 15 % por partida (antes 5 %), en un momento al azar entre el minuto 5 y el 18:00, antes de la puerta roja (9/12/2026).
  portal: { chance: 0.15, from: 300, until: 1080 }
};
