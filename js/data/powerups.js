// @ts-nocheck
// Potenciadores temporales que sueltan los enemigos.

// ZDRINK: bote de bebida energética. Al recogerlo aumenta la velocidad de movimiento y la cadencia
// de TODOS los ataques durante `duration` segundos (recoger otro reinicia el tiempo).
// dropChance: probabilidad por enemigo normal (como el imán: 0.007; el botiquín: 0.012). Sube con la Suerte.
export const ZDRINK = {
  duration: 15,
  speedMult: 1.35,
  fireRateMult: 1.4,
  dropChance: 0.008
};
