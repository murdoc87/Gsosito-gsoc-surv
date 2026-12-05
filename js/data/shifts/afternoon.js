// @ts-nocheck
// GUION DEL TURNO DE TARDE (14:00 – 22:00)
// Dentro de la nave logística (mapa 'factory': data/factory.js). Es el guion del turno de día
// estirado ×1,25: el mismo ritmo, pero el Jefe Supremo llega a los 15:00 y la horda mortal a los
// 18:00. Sin gatos: empieza con las ratas de siempre (rat.png) mezcladas con las grises (rat1,
// rat_1.png), y al rato llegan las ratas de la nave (rat2, img/Enemies/rat_2.png), que van
// sustituyéndolas, igual que en el día las ratas a los gatos. En lugar de cuervos hay águilas
// (eagle, eagle.png). También aparece el personal de limpieza (deja un rastro de agua que
// ralentiza). El resto de enemigos, de momento, son los del día. Las explicaciones de cada campo están en js/data/shifts/index.js.

export const AFTERNOON_SHIFT = {
  // Mapa del turno: 'city' (ciudad, data/floor.js) o 'factory' (nave logística, data/factory.js).
  map: 'factory',

  // Dureza extra de los enemigos de la tarde: a partir de `from` va subiendo poco a poco hasta
  // llegar entera en `to` (segundos). Los primeros 2:30 quedan igual (el principio ya cuesta).
  //   hpMult: vida · damageMult: daño (a los jefes solo se les aplica el daño).
  toughness: { from: 150, to: 300, hpMult: 1.4, damageMult: 1.25 },

  waves: [
    // Las ratas de siempre (mutantRat) y las grises (rat1) salen a partes iguales.
    { until: 75,  mix: { mutantRat: 1, rat1: 1 } },                                              // 0:00 solo ratas
    { until: 150, mix: { mutantRat: 2, rat1: 2, rat2: 3, cleaner: 3 } },                         // 1:15 + ratas de la nave y limpieza
    { until: 225, mix: { mutantRat: 1, rat1: 1, rat2: 3, cleaner: 3, eagle: 3 } },               // 2:30 + águilas
    { until: 300, mix: { mutantRat: 0.5, rat1: 0.5, rat2: 3, cleaner: 2, eagle: 3, thief: 3 } }, // 3:45 + ladrones (1ª horda)
    { until: 410, mix: { rat2: 2, cleaner: 2, eagle: 3, thief: 3, logistics: 3 } },    // 5:00 + logística (ya solo las de la nave)
    { until: 525, mix: { cleaner: 2, eagle: 2, thief: 3, logistics: 3, forklift: 1 } },  // 6:50 + carretillas
    { until: 640, mix: { cleaner: 2, thief: 2, logistics: 3, forklift: 3, foreman: 3 } }, // 8:45 + capataces
    { until: 750, mix: { cleaner: 1, eagle: 1, logistics: 2, forklift: 3, foreman: 3, execSuit: 3 } }, // 10:40 + trajeados
    { until: Infinity, mix: { cleaner: 1, eagle: 2, forklift: 3, foreman: 3, execSuit: 4 } } // 12:30 los más duros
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

  // Las ventanas evitan las hordas (3:00, 7:30, 12:30), los mini-jefes (5:00, 10:00) y el jefe final
  // (15:00), dejando 1-2 minutos para pelear con cada uno.
  mapEvents: [
    { id: 'evacuation', windows: [[130, 170], [510, 575], [800, 870]], chance: 1 },
    { id: 'popup', windows: [[205, 280], [680, 750]], chance: 0.5 },
    // Corte de luz (solo en la tarde, de momento): ~1 por partida de media (0, 1 o 2)
    { id: 'blackout', windows: [[370, 440], [620, 670]], chance: 0.5 }
  ],

  portal: { chance: 0.05, from: 110 }
};
