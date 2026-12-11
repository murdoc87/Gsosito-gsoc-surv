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
  // power: desde el 8:00 (entrando en 4 min), extra según tu equipo: al máximo, vida ×1,8 y daño ×1,25
  //   (encima de lo de arriba). (Hasta el 11/12/2026, `late`: desde el 9:00, +10 %/min de vida y +4 %/min
  //   de daño.)
  toughness: { from: 150, to: 300, hpMult: 1.4, damageMult: 1.25, power: { from: 480, ramp: 240, hp: 0.8, damage: 0.25 } },

  waves: [
    // 12/12/2026: cada tipo nuevo llega más espaciado (antes uno cada ~1 min); la cantidad (min/every)
    // sigue subiendo con el tiempo como antes: solo la variedad llega más despacio.
    // Ratas de siempre (mutantRat): con el dibujo de rat.png o el de rat_1.png al azar (data/enemies.js).
    { until: 90, min: 17, every: 0.8, mix: { mutantRat: 1 } },                                              // 0:00 solo ratas
    { until: 180, min: 28, every: 0.7, mix: { mutantRat: 4, rat2: 3 } },                                      // 1:30 + ratas de la nave
    { until: 270, min: 40, every: 0.6, mix: { mutantRat: 3, rat2: 3, cleaner: 3 } },                           // 3:00 + limpieza (1ª horda)
    { until: 360, min: 53, every: 0.55, mix: { mutantRat: 1, rat2: 3, cleaner: 2, eagle: 3 } },                // 4:30 + águilas
    { until: 450, min: 65, every: 0.5, mix: { rat2: 2, cleaner: 2, eagle: 3, thief: 3 } },                     // 6:00 + ladrones
    { until: 540, min: 77, every: 0.45, mix: { rat2: 1, cleaner: 2, eagle: 2, thief: 3, poop: 3 } },      // 7:30 + caquitas (lanzan barro)
    { until: 630, min: 88, every: 0.41, mix: { cleaner: 2, eagle: 2, thief: 3, poop: 3, forklift: 1 } },  // 9:00 + carretillas
    { until: 720, min: 98, every: 0.38, mix: { cleaner: 2, thief: 2, poop: 3, forklift: 3, foreman: 3 } }, // 10:30 + capataces
    { until: Infinity, min: 110, every: 0.35, mix: { cleaner: 1, eagle: 1, poop: 2, forklift: 3, foreman: 3, execSuit: 3 } } // 12:00 + trajeados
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
