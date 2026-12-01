// @ts-nocheck
// GUION DEL TURNO DE TARDE (14:00 – 22:00)
// BORRADOR: de momento es una copia del turno de día para tener algo jugable. Cámbialo a tu gusto:
// otras oleadas, otros jefes, otros eventos... Las explicaciones de cada campo están en
// js/data/shifts/index.js.
// Para probarlo, pon available: true en el turno 'afternoon' de js/data/levels.js (o complétalo
// el de día para que se desbloquee).

export const AFTERNOON_SHIFT = {
  waves: [
    { until: 60,  mix: { cat: 1 } },
    { until: 120, mix: { cat: 6, mutantRat: 4 } },
    { until: 180, mix: { cat: 3, mutantRat: 4, crow: 3 } },
    { until: 240, mix: { cat: 1, mutantRat: 3, crow: 3, thief: 3 } },
    { until: 330, mix: { mutantRat: 2, crow: 3, thief: 3, logistics: 3 } },
    { until: 420, mix: { crow: 2, thief: 3, logistics: 3, forklift: 1 } },
    { until: 510, mix: { thief: 2, logistics: 3, forklift: 3, foreman: 3 } },
    { until: 600, mix: { crow: 1, logistics: 2, forklift: 3, foreman: 3, execSuit: 3 } },
    { until: Infinity, mix: { crow: 2, forklift: 3, foreman: 3, execSuit: 4 } }
  ],

  timeline: [
    { at: 180,  type: 'horde', id: 'first' },
    { at: 300,  type: 'miniBoss', boss: 'tolcrap', variant: 'normal' },
    { at: 510,  type: 'miniBoss', boss: 'tolcrap', variant: 'heavy' },
    { at: 570,  type: 'horde', id: 'second' },
    { at: 720,  type: 'finalBoss', boss: 'inspector' },
    { at: 900,  type: 'horde', id: 'deadly' }
  ],

  mapEvents: [
    { id: 'evacuation', windows: [[110, 165], [370, 480], [630, 700]], chance: 1 },
    { id: 'popup', windows: [[190, 280], [440, 640]], chance: 0.5 }
  ],

  portal: { chance: 0.05, from: 90 }
};
