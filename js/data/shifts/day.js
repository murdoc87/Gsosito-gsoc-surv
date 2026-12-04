// @ts-nocheck
// GUION DEL TURNO DE DÍA (06:00 – 14:00)
// Qué pasa y cuándo en este turno. Las explicaciones de cada campo están en js/data/shifts/index.js.

export const DAY_SHIFT = {
  // Mapa del turno: la ciudad (data/floor.js).
  map: 'city',

  // Oleadas (como en Vampire Survivors): en cada tramo de tiempo sale una mezcla de enemigos. Los
  // nuevos van entrando y los antiguos se retiran poco a poco.
  waves: [
    { until: 60,  mix: { cat: 1 } },                                            // 0:00 solo gatos
    { until: 120, mix: { cat: 6, mutantRat: 4 } },                              // 1:00 + ratas
    { until: 180, mix: { cat: 3, mutantRat: 4, crow: 3 } },                     // 2:00 + cuervos
    { until: 240, mix: { cat: 1, mutantRat: 3, crow: 3, thief: 3 } },           // 3:00 + ladrones (1ª horda)
    { until: 330, mix: { mutantRat: 2, crow: 3, thief: 3, logistics: 3 } },     // 4:00 + logística
    { until: 420, mix: { crow: 2, thief: 3, logistics: 3, forklift: 1 } },      // 5:30 + carretillas (pocas al principio)
    { until: 510, mix: { thief: 2, logistics: 3, forklift: 3, foreman: 3 } },   // 7:00 + capataces
    { until: 600, mix: { crow: 1, logistics: 2, forklift: 3, foreman: 3, execSuit: 3 } }, // 8:30 + trajeados
    { until: Infinity, mix: { crow: 2, forklift: 3, foreman: 3, execSuit: 4 } } // 10:00 los más duros
  ],

  // Eventos fijos.
  timeline: [
    { at: 180,  type: 'horde', id: 'first' },
    // 1er mini-jefe: Tolcrap (1º pesaje; al 50 % de vida pasa al 2º pesaje).
    { at: 300,  type: 'miniBoss', boss: 'tolcrap', variant: 'normal' },
    // 2º mini-jefe: Rabito (data/shiftBosses.js). Llega cuando suelen estar listas las evoluciones
    // (su cofre las entrega).
    { at: 510,  type: 'miniBoss', boss: 'rabito' },
    { at: 570,  type: 'horde', id: 'second' },
    { at: 720,  type: 'finalBoss', boss: 'inspector' },
    // Si a los 15:00 Chicote (jefe final) sigue vivo (3 min después de aparecer), horda mortal.
    { at: 900,  type: 'horde', id: 'deadly' }
  ],

  // Eventos aleatorios. Las ventanas evitan las hordas (3:00, 9:30), los mini-jefes (Tolcrap 5:00 y
  // Rabito 8:30) y a Chicote, el jefe final (12:00).
  mapEvents: [
    { id: 'evacuation', windows: [[110, 165], [370, 480], [630, 700]], chance: 1 },
    // ~1 pop-up por partida de media (0, 1 o 2)
    { id: 'popup', windows: [[190, 280], [440, 640]], chance: 0.5 }
  ],

  // Portal a la Sala CRA: 5 % de las partidas, a partir del segundo 90.
  portal: { chance: 0.05, from: 90 }
};
