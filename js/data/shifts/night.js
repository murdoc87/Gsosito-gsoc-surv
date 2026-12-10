// @ts-nocheck
// GUION DEL TURNO DE NOCHE (22:00 – 06:00) · BETA
// La finca de un VIP, de noche (mapa 'forest': data/forest.js): bosque, caminos de tierra y una
// caseta con una puerta roja metálica de la que sale el jefe final. Es el turno más largo: a los
// 19:00 "la puerta roja te está llamando"; el jefe final (el Director de UNION y su esbirro) sale
// cuando llegas a la puerta, o a los 20:00 como muy tarde. La horda mortal, a los 23:00.
// Enemigos de la finca (data/enemies.js): zorros, jabalíes, buitres, ciervos, setas con patas (dejan
// nubes de esporas), tractores y los ladrones de siempre.
// Las explicaciones de cada campo están en js/data/shifts/index.js.

export const NIGHT_SHIFT = {
  map: 'forest',

  // Más duros que en la tarde, a partir del 3:00 (antes desde el 2:30 y ×1,5 / ×1,3: sin mejoras se
  // moría siempre hacia el 3:15, con la 1ª horda; simulaciones 7/12/2026). Al final, más fuertes que antes
  // porque la vida de los enemigos ya no sube con el tiempo.
  // late (7/12/2026): desde el 10:00, +20 %/min de vida y +5 %/min de daño (a los 20:00, ×3 y ×1,5):
  // una noche completada a nivel 95 fue un paseo desde el 2º mini-jefe.
  // 10/12/2026: ese aumento se multiplica según tu equipo (×0,4 flojo … ×1,3 al máximo:
  // scenes/systems/pressure.js), y el tractor baja de 450 a 380 de vida.
  toughness: { from: 180, to: 360, hpMult: 1.6, damageMult: 1.35, late: { from: 600, hpPerMin: 0.2, dmgPerMin: 0.05 } },

  waves: [
    { until: 75, min: 15, every: 0.8, mix: { fox: 1 } },                                                       // 0:00 zorros
    { until: 150, min: 25, every: 0.7, mix: { fox: 4, boar: 3 } },                                              // 1:15 + jabalíes
    { until: 225, min: 35, every: 0.6, mix: { fox: 3, boar: 3, vulture: 3 } },                                  // 2:30 + buitres
    { until: 315, min: 45, every: 0.55, mix: { fox: 2, boar: 3, vulture: 3, thiefNight: 3 } },                        // 3:45 + ladrones (1ª horda)
    { until: 420, min: 60, every: 0.5, mix: { fox: 1, boar: 3, vulture: 2, thiefNight: 3, shroom: 2 } },             // 5:15 + setas
    { until: 540, min: 90, every: 0.45, mix: { boar: 3, vulture: 2, thiefNight: 2, shroom: 2, deer: 3 } },            // 7:00 + ciervos
    { until: 720, min: 110, every: 0.4, mix: { boar: 3, vulture: 2, shroom: 2, deer: 3, tractor: 1 } },          // 9:00 + tractores
    { until: 960, min: 130, every: 0.35, mix: { boar: 3, vulture: 1, shroom: 3, deer: 3, thiefNight: 2, tractor: 3 } },// 12:00 mezcla dura
    { until: Infinity, min: 150, every: 0.3, mix: { boar: 3, vulture: 2, shroom: 3, deer: 3, thiefNight: 2, tractor: 4 } } // 16:00 lo más duro
  ],

  // Cuatro hordas (el turno dura 20 minutos), dos mini-jefes y el jefe final:
  //   3:00 horda · 6:00 El Anaconda · 8:30 horda · 11:00 El Ciervan Gogh · 13:30 horda ·
  //   16:30 horda · 19:00 la puerta roja te llama → Director de UNION y su esbirro (salen de la
  //   caseta al llegar tú, o a los 20:00) · 23:00 horda mortal
  timeline: [
    { at: 180,  type: 'horde', id: 'first' },
    { at: 360,  type: 'miniBoss', boss: 'anaconda' },
    { at: 510,  type: 'horde', id: 'second' },
    { at: 660,  type: 'miniBoss', boss: 'ciervanGogh' },
    { at: 810,  type: 'horde', id: 'third' },
    { at: 990,  type: 'horde', id: 'fourth' },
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
  mapEvents: { count: [3, 7], from: 100, until: 1110, weights: { evacuation: 3, popup: 1.5 }, max: { popup: 2 }, calm: 25, chaos: 0.15 },

  // 15 % por partida (antes 5 %), en un momento al azar entre el minuto 5 y el 18:00, antes de la puerta roja (9/12/2026).
  portal: { chance: 0.15, from: 300, until: 1080 }
};
