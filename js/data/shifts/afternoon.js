// @ts-nocheck
// GUION DEL TURNO DE TARDE (14:00 – 22:00)
// Dentro de la nave logística (mapa 'factory': data/factory.js). Es el guion del turno de día
// estirado ×1,25: el mismo ritmo, pero el Jefe Supremo llega a los 15:00 y la horda mortal a los
// 18:00. Sin gatos: empieza con las ratas de siempre (mutantRat: salen con el dibujo de rat.png o el de
// rat_1.png al azar), y al rato llegan las ratas de la nave (rat2, img/Enemies/rat_2.png), que van
// sustituyéndolas, igual que en el día las ratas a los gatos. En lugar de cuervos hay águilas
// (eagle, eagle.png). También aparece el personal de limpieza (deja un rastro de agua que
// ralentiza). El resto de enemigos, de momento, son los del día. Las explicaciones de cada campo están en js/data/shifts/index.js.

export const AFTERNOON_SHIFT = {
  // Mapa del turno: 'city' (ciudad, data/floor.js) o 'factory' (nave logística, data/factory.js).
  map: 'factory',

  // Dureza extra de los enemigos de la tarde: a partir de `from` va subiendo poco a poco hasta
  // llegar entera en `to` (segundos). Los primeros 2:30 quedan igual (el principio ya cuesta).
  //   hpMult: vida · damageMult: daño (a los jefes solo se les aplica el daño).
  // late: desde el 9:00, +10 %/min de vida y +4 %/min de daño (el final del turno aprieta).
  //   hpPerMin 0,10 (antes 0,15, 8/12/2026): a los 15:00 los trajeados y capataces tenían ×2,7 de vida
  //   y se formaba detrás del jugador una tropa enorme que no acababa de morir.
  toughness: { from: 150, to: 300, hpMult: 1.4, damageMult: 1.25, late: { from: 540, hpPerMin: 0.10, dmgPerMin: 0.04 } },

  waves: [
    // Ratas de siempre (mutantRat): con el dibujo de rat.png o el de rat_1.png al azar (data/enemies.js).
    { until: 75, min: 15, every: 0.8, mix: { mutantRat: 1 } },                                              // 0:00 solo ratas
    { until: 150, min: 25, every: 0.7, mix: { mutantRat: 4, rat2: 3, cleaner: 3 } },                         // 1:15 + ratas de la nave y limpieza
    { until: 225, min: 35, every: 0.6, mix: { mutantRat: 2, rat2: 3, cleaner: 3, eagle: 3 } },               // 2:30 + águilas
    { until: 300, min: 45, every: 0.55, mix: { mutantRat: 1, rat2: 3, cleaner: 2, eagle: 3, thief: 3 } }, // 3:45 + ladrones (1ª horda)
    { until: 410, min: 60, every: 0.5, mix: { rat2: 2, cleaner: 2, eagle: 3, thief: 3, logistics: 3 } },    // 5:00 + logística (ya solo las de la nave)
    { until: 525, min: 75, every: 0.45, mix: { cleaner: 2, eagle: 2, thief: 3, logistics: 3, forklift: 1 } },  // 6:50 + carretillas
    { until: 640, min: 88, every: 0.4, mix: { cleaner: 2, thief: 2, logistics: 3, forklift: 3, foreman: 3 } }, // 8:45 + capataces
    { until: 750, min: 100, every: 0.38, mix: { cleaner: 1, eagle: 1, logistics: 2, forklift: 3, foreman: 3, execSuit: 3 } }, // 10:40 + trajeados
    { until: Infinity, min: 110, every: 0.35, mix: { cleaner: 1, eagle: 2, forklift: 3, foreman: 3, execSuit: 4 } } // 12:30 los más duros
  ],

  // Estructura en tres tercios de 5 minutos, cada uno cerrado por un jefe (data/shiftBosses.js),
  // con una horda a mitad de cada uno (el turno es más largo que el de día: una horda más):
  //   3:00 horda · 5:00 Técnico de limpieza · 7:30 horda · 10:00 Técnico Owlen · 12:30 horda ·
  //   15:00 Jefe de mantenimiento
  timeline: [
    { at: 180,  type: 'horde', id: 'first' },
    { at: 300,  type: 'miniBoss', boss: 'cleanerTech' },
    { at: 450,  type: 'horde', id: 'second' },
    { at: 600,  type: 'miniBoss', boss: 'owlenTech' },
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

  // 15 % por partida (antes 5 %), en un momento al azar entre el minuto 5 y el 13:00 (9/12/2026).
  portal: { chance: 0.15, from: 300, until: 780 }
};
