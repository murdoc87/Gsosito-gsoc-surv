// @ts-nocheck
// EVOLUCIONES DE ARMAS (como en Vampire Survivors)
// Cada arma puede declarar su evolución en su ficha (js/weapons/*.js → evolution).
// Receta: el arma a su nivel máximo (MAX_WEAPON_LEVEL) + la pasiva indicada (basta con tenerla).
// Recetas de arma + arma (Rayo Omega Solar: Láser + Domo-Fish): requiresWeapons { arma: nivel } y
// consumes [armas]: el arma consumida libera su hueco. (La Defensa la tuvo con el Tamper hasta el
// 12/12/2026; ahora su EVO, la Porra de choque (antes Sexto Sentido), pide la pasiva Sentidos.)
// La evolución se entrega SOLO en cofres: de jefe (Tolcrap), del Operador Corrupto y los que sueltan
// los enemigos dorados cuando hay una evolución lista (ver combat.js / corruptOperator.js).
// Una evolución por cofre. Con varias listas, el jugador elige cuál (11/12/2026; antes al azar):
// systems/levelup.js → showEvolutionChoice. El cofre del Operador sigue dándola al azar.
import { WEAPONS, isWeaponOwned, isWeaponMaxed, getWeaponLevel } from '../weapons/index.js?v=224';

export function isEvolved(stats, weaponId) {
  return Boolean(stats?.evolved?.[weaponId]);
}

function hasPassive(stats, passiveId) {
  return (Number(stats?.upgradeCounts?.[passiveId]) || 0) > 0;
}

// ¿Está lista para darse en el próximo cofre?
export function isEvolutionReady(w, stats) {
  const evo = w?.evolution;
  if (!evo || !stats || isEvolved(stats, w.id)) return false;
  if (!isWeaponOwned(w.id, stats) || !isWeaponMaxed(w.id, stats)) return false;
  if (evo.passive && !hasPassive(stats, evo.passive)) return false;
  if (evo.requiresWeapons) {
    for (const [id, lvl] of Object.entries(evo.requiresWeapons)) {
      if (!isWeaponOwned(id, stats) || getWeaponLevel(id, stats) < lvl) return false;
    }
  }
  return true;
}

// Armas con la evolución lista, en el orden del registro.
export function getReadyEvolutions(stats) {
  return WEAPONS.filter(w => isEvolutionReady(w, stats));
}

// Aplica la evolución de w: la marca, consume las armas de la receta y llama a su apply().
// (Quien la llama debe actualizar después los huecos con syncSlotOrder.)
export function applyEvolution(w, stats) {
  const evo = w.evolution;
  stats.evolved = stats.evolved || {};
  stats.evolved[w.id] = evo.id;
  if (evo.consumes) {
    stats.consumed = stats.consumed || {};
    evo.consumes.forEach(id => { stats.consumed[id] = true; });
  }
  evo.apply(stats);
}

// Evoluciones en las que participa una mejora del ticket (para la marca 🧬 de la tarjeta):
//  · una pasiva → evoluciones de armas que llevas y que la piden;
//  · el activador de un arma → su propia evolución, si ya tienes la pasiva.
export function getEvolutionHints(upg, stats) {
  const hints = [];
  if (upg.passive) {
    WEAPONS.forEach(w => {
      if (w.evolution?.passive === upg.id && isWeaponOwned(w.id, stats) && !isEvolved(stats, w.id)) hints.push(w.evolution);
    });
  } else if (upg.activator && upg.weapon) {
    const w = WEAPONS.find(x => x.id === upg.weapon);
    if (w?.evolution?.passive && hasPassive(stats, w.evolution.passive)) hints.push(w.evolution);
  }
  return hints;
}
