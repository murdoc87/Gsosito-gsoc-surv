// @ts-nocheck
// Utilidades compartidas: profundidad de dibujado, daño, formato de tiempo.

export const WORLD_Y_SPAN = 12000;

export const WORLD_BASE_DEPTH = 2000;

export const HUD_BASE_DEPTH = 200000;

export function getWorldEntityDepth(y, offset = 0) {
  const clampedY = Math.max(-WORLD_Y_SPAN, Math.min(WORLD_Y_SPAN, Number(y) || 0));
  return Math.round(WORLD_BASE_DEPTH + clampedY + WORLD_Y_SPAN + offset);
}

export function getEnemyDepth(enemy, isBoss = false) {
  return getWorldEntityDepth(enemy?.y ?? 0, isBoss ? 25 : 0);
}

export function applyEnemyFacing(enemy, vx, facingLeftByDefault) {
  if (Math.abs(vx) < 0.01) return;
  const movingRight = vx > 0;
  enemy.setFlipX(facingLeftByDefault ? movingRight : !movingRight);
}

// VIDA DE LOS JEFES Y MINI-JEFES según el NIVEL del jugador al aparecer (como en Vampire Survivors):
//   vida = base × (1 + (nivel - 1) / perLevel) ^ BOSS_HP_LEVEL_EXP, con el nivel como mucho
//   BOSS_HP_LEVEL_CAP (a partir de ahí las armas ya suelen estar al máximo).
// El exponente (1,15 desde el 8/12/2026; antes 1, en línea recta) hace que apriete más a niveles
// altos: el daño del jugador crece más deprisa que su nivel (a nivel 31 tumbaban al Técnico de
// limpieza en 15 s). Con perLevel 18:
//   nivel 10 ×1,59 (antes 1,50) · nivel 31 ×3,09 (2,67) · nivel 55 ×4,92 (4,00) · nivel 90 ×7,76 (5,94).
// Así no hay desequilibrio: quien va flojo de nivel encuentra un jefe más blando, y quien va fuerte,
// uno más duro.
export const BOSS_HP_LEVEL_CAP = 90; // antes 60: el jefe final de la noche, a nivel 93, duraba 37 s
export const BOSS_HP_LEVEL_EXP = 1.15;
export function getBossHpScale(level, perLevel = 18) {
  const lvl = Math.max(1, Math.min(BOSS_HP_LEVEL_CAP, Number(level) || 1));
  return Math.pow(1 + (lvl - 1) / perLevel, BOSS_HP_LEVEL_EXP);
}

export function getReducedDamage(stats, rawDamage) {
  // Tope 50 % (antes 75 %): igual que MAX_DAMAGE_REDUCTION en data/upgrades.js.
  const reduction = Math.max(0, Math.min(0.5, stats?.damageReduction || 0));
  return Math.max(1, Math.round(rawDamage * (1 - reduction)));
}

// "mm:ss" a partir de segundos.
export function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = String(Math.floor(s / 60)).padStart(2, '0');
  const secs = String(s % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

// Resolución de texto (devicePixelRatio limitado a 2).
export function getDpr() {
  return Math.min(window.devicePixelRatio || 1, 2);
}

// setDepth() en Phaser siempre marca la escena para reordenar TODOS los objetos, aunque el valor
// no cambie. Esto solo lo llama si la profundidad es distinta.
export function setDepthIfChanged(obj, depth) {
  if (obj.depth !== depth) obj.setDepth(depth);
}

// Icono de imagen en pixel art para los textos HTML (ticket, evolución, informe...): ocupa lo mismo
// que un emoji del mismo tamaño de letra (estilo .px-icon en style.css). Para armas sin emoji
// adecuado: ver iconImage en js/weapons/baton.js.
export function pixelIconHtml(src) {
  return `<img class="px-icon" src="${src}" alt="">`;
}
