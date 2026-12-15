// @ts-nocheck
// PRESIÓN DEL TURNO (10/12/2026): dos ajustes para que el turno no se gane campeando y para que la
// dificultad del final dependa de lo fuerte que vas.
//
// 1) (Hasta el 16/12/2026, «¡SE ESTÁN CABREANDO!»: si te quedabas en el mismo sitio más de 18 s, los
//    enemigos iban más rápido, hacían más daño y recibían menos. Se quitó: Vampire Survivors no tiene nada
//    así, lo que te obliga a moverte son las propias oleadas (te rodean, muros, rompibles), y chocaba con
//    el «Puesto fijo» del Técnico.)
//
// 2) (Desde el 15/12/2026 ningún turno usa toughness.power: lo sustituyen los dorados y las barreras de obra,
//    cuya vida es × tu nivel, como en Vampire Survivors. _playerPower se sigue calculando para el Especialista.)
//    Dificultad según tu equipo: _playerPower (0-1, getPlayerPower) es lo que usa toughness.power de
//    los guiones (data/shifts/*.js → getShiftToughness): cuanto más fuerte vas, más vida y daño tienen
//    los enemigos al final del turno. Así quien va flojo no se choca con un muro de vida y quien va al
//    máximo sigue notando presión. (Hasta el 11/12/2026 multiplicaba el aumento por tiempo, `late`.)
//
// 3) Dificultad según la TIENDA (12/12/2026): _shopPower (0-1, data/shop.js → getShopPower, con las
//    mejoras compradas y activas) se calcula al empezar. getShopMult('hp' | 'damage') da el extra en
//    este momento del turno (entra en los 2 primeros minutos): vida de los enemigos (enemies.js) y de
//    los jefes (bosses.js, inspector.js, corruptOperator.js, shiftBosses.js) y daño que recibes
//    (combat.js → damagePlayer, para todo: enemigos, jefes, proyectiles y veneno).
//
// 3) «🎯 ESPECIALISTA» (para el reto «Navaja Suiza Táctica»): si el jugador sube su arma inicial al
//    máximo sin coger ningún arma más, todo su daño × (1 + SPECIALIST.perSlot × huecos de arma libres):
//    +48 % con los 4 libres. Al coger otra arma se pierde para el resto de la partida. Se aplica en combat.js
//    (damageEnemy) y se ve en el HUD (hud.js).
//
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { WEAPONS, getWeaponLevel, isWeaponOwned, getWeaponMaxLevel } from '../../weapons/index.js?v=219';
import { PASSIVE_UPGRADES, MAX_WEAPON_SLOTS, MAX_PASSIVE_SLOTS } from '../../data/upgrades.js?v=219';
import { HUD_BASE_DEPTH, getWorldEntityDepth } from '../../utils.js?v=219';
import { getShopPower, getShopToughness } from '../../data/shop.js?v=219';
import { loadMeta, getActiveLevels } from '../../meta.js?v=219';

// every: cada cuántos s se recalcula el equipo (_playerPower).
export const POWER = { every: 2 };

// Especialista: daño extra por cada hueco de arma libre (solo con el arma inicial).
export const SPECIALIST = { perSlot: 0.12 };

function countOwnedWeapons(st) {
  let n = 0;
  for (const w of WEAPONS) if (isWeaponOwned(w.id, st)) n++;
  return n;
}

// Lo fuerte que va el jugador, de 0 a 1: niveles de armas (60 %), de pasivas (25 %) y EVOs (15 %).
export function getPlayerPower(st) {
  if (!st) return 0;
  let wl = 0;
  for (const w of WEAPONS) {
    if (!isWeaponOwned(w.id, st)) continue;
    wl += Math.min(1, getWeaponLevel(w.id, st) / getWeaponMaxLevel(w.id));
  }
  let pl = 0;
  for (const u of PASSIVE_UPGRADES) pl += Math.min(u.maxLevel || 5, Number(st.upgradeCounts?.[u.id]) || 0);
  const evos = Object.keys(st.evolved || {}).length;
  const power = 0.6 * Math.min(1, wl / MAX_WEAPON_SLOTS) + 0.25 * Math.min(1, pl / (MAX_PASSIVE_SLOTS * 5)) + 0.15 * Math.min(1, evos / 3);
  return Math.max(0, Math.min(1, power));
}

export const PressureMethods = {
  // Al empezar o terminar la partida.
  resetPressure() {
    this._playerPower = 0;
    this._powerT = 0;
    this._shopPower = getShopPower(getActiveLevels(loadMeta()));
    this._specialistMult = 1;
    this._specialistLost = false;
    this._specialistShown = false;
  },

  // Extra de la partida ahora mismo: key 'hp' (vida de enemigos y jefes) o 'damage' (daño que recibes).
  // Tienda (desactivada desde el 14/12/2026: SHOP_TOUGHNESS a 0) × modo Horas extra
  // (data/shifts/index.js → OVERTIME: hpMult / damageMult).
  getShopMult(key) {
    const shop = getShopToughness(this._shopPower || 0, this.elapsedTime || 0)[key] || 1;
    const ot = this.shift?.overtime;
    const extra = !ot ? 1 : key === 'hp' ? (ot.hpMult || 1) : key === 'damage' ? (ot.damageMult || 1) : 1;
    return shop * extra;
  },

  // Cada frame (desde update, después de mover al jugador).
  updatePressure(dt) {
    // Dificultad según tu equipo.
    this._powerT = (this._powerT || 0) - dt;
    if (this._powerT <= 0) {
      this._powerT = POWER.every;
      const st = this.player.getData('stats');
      this._playerPower = getPlayerPower(st);
      this.updateSpecialist(st);
    }
  },

  // Especialista: solo con el arma inicial (en cuanto hay 2 armas, se pierde para toda la partida).
  updateSpecialist(st) {
    if (!st || this._specialistLost) { this._specialistMult = 1; return; }
    const owned = countOwnedWeapons(st);
    if (owned > 1) {
      this._specialistLost = true;
      this._specialistMult = 1;
      return;
    }
    // Solo cuando el arma inicial ya está al máximo: al principio todos van con una sola arma, y el
    // bono no debe facilitar el arranque de cualquier partida.
    const only = WEAPONS.find(w => isWeaponOwned(w.id, st));
    if (!only || getWeaponLevel(only.id, st) < getWeaponMaxLevel(only.id)) { this._specialistMult = 1; return; }
    const free = Math.max(0, MAX_WEAPON_SLOTS - 1);
    this._specialistMult = 1 + SPECIALIST.perSlot * free;
    if (!this._specialistShown && this._specialistMult > 1 && this.player) {
      this._specialistShown = true;
      this.addFloatingText(this.player.x, this.player.y - 52, `🎯 ESPECIALISTA +${Math.round((this._specialistMult - 1) * 100)} %`, '#fde047');
    }
  }
};
