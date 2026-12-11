// @ts-nocheck
// GUION DEL TURNO DE DÍA (06:00 – 14:00)
// Qué pasa y cuándo en este turno. Las explicaciones de cada campo están en js/data/shifts/index.js.

export const DAY_SHIFT = {
  // Mapa del turno: la ciudad (data/floor.js).
  map: 'city',

  // Sin dureza extra al principio; desde el 7:00 (entrando en 3 min), extra según tu equipo: al
  // máximo, vida ×1,6 y daño ×1,15. (Hasta el 11/12/2026: desde el 8:00, +12 %/min de vida y +3 %/min
  // de daño.)
  toughness: { power: { from: 420, ramp: 180, hp: 0.6, damage: 0.15 } },

  // Oleadas (como en Vampire Survivors): en cada tramo de tiempo sale una mezcla de enemigos. Los
  // nuevos van entrando y los antiguos se retiran poco a poco.
  waves: [
    { until: 60, min: 15, every: 0.8, mix: { cat: 1 } },                                            // 0:00 solo gatos
    { until: 120, min: 25, every: 0.7, mix: { cat: 6, mutantRat: 4 } },                              // 1:00 + ratas
    { until: 180, min: 35, every: 0.6, mix: { cat: 3, mutantRat: 4, crow: 3 } },                     // 2:00 + cuervos
    { until: 240, min: 45, every: 0.55, mix: { cat: 1, mutantRat: 3, crow: 3, thief: 3 } },           // 3:00 + ladrones (1ª horda)
    { until: 330, min: 60, every: 0.5, mix: { mutantRat: 2, crow: 3, thief: 3, logistics: 3 } },     // 4:00 + logística
    { until: 420, min: 75, every: 0.45, mix: { crow: 2, thief: 3, logistics: 3, forklift: 1 } },      // 5:30 + carretillas (pocas al principio)
    { until: 510, min: 88, every: 0.4, mix: { thief: 2, logistics: 3, forklift: 3, foreman: 3 } },   // 7:00 + capataces
    { until: 600, min: 100, every: 0.38, mix: { crow: 1, logistics: 2, forklift: 3, foreman: 3, execSuit: 3 } }, // 8:30 + trajeados
    { until: Infinity, min: 110, every: 0.35, mix: { crow: 2, forklift: 3, foreman: 3, execSuit: 4 } } // 10:00 los más duros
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

  // Eventos aleatorios: de 2 a 5 por partida, al azar entre el 1:40 y el 11:30 (formato en
  // js/data/shifts/index.js). Evitan hordas y jefes, salvo alguno de vez en cuando (chaos).
  mapEvents: { count: [2, 5], from: 100, until: 690, weights: { evacuation: 3, popup: 1.5 }, max: { popup: 2 }, calm: 25, chaos: 0.15 },

  // Portal a la Sala CRA: 5 % de las partidas, a partir del segundo 90.
  // 15 % por partida (antes 5 %), en un momento al azar entre el minuto 5 y el 10:00 (9/12/2026).
  portal: { chance: 0.15, from: 300, until: 600 }
};
