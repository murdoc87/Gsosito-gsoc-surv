// @ts-nocheck
// PRESIÓN DEL TURNO (10/12/2026): dos ajustes para que el turno no se gane campeando y para que la
// dificultad del final dependa de lo fuerte que vas.
//
// 1) «¡SE ESTÁN CABREANDO!»: si el jugador se queda dentro de un círculo de CAMP.radius px más de
//    CAMP.grace s, los enemigos (no los jefes) se van cabreando hasta el máximo en CAMP.ramp s: van
//    más rápido, hacen más daño al tocarte y reciben menos daño. Al salir del círculo, este se
//    recoloca donde estés y el cabreo baja en CAMP.calm s. Quedarse quieto un rato no se castiga.
//    Se aplica en enemies.js (velocidad), combat.js (daño de contacto y daño recibido).
//    Se ve: viñeta roja en los bordes de la pantalla y 💢 sobre los enemigos cercanos.
//
// 2) Dificultad según tu equipo: _playerPower (0-1, getPlayerPower) es lo que usa toughness.power de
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
import { WEAPONS, getWeaponLevel, isWeaponOwned, getWeaponMaxLevel } from '../../weapons/index.js?v=204';
import { PASSIVE_UPGRADES, MAX_WEAPON_SLOTS, MAX_PASSIVE_SLOTS } from '../../data/upgrades.js?v=204';
import { HUD_BASE_DEPTH, getWorldEntityDepth } from '../../utils.js?v=204';
import { getShopPower, getShopToughness } from '../../data/shop.js?v=204';
import { loadMeta, getActiveLevels } from '../../meta.js?v=204';

// radius: círculo en el que se cuenta como "en el mismo sitio" (px) · grace: s sin castigo
// ramp: s hasta el cabreo máximo · calm: s en volver a 0 al moverse
// speed / damage / armor: al máximo, velocidad ×(1+speed), daño de contacto ×(1+damage) y daño
// recibido ×(1−armor) · marks: enemigos cercanos con 💢 · markRange: hasta qué distancia (px)
export const CAMP = { radius: 160, grace: 18, ramp: 20, calm: 3, speed: 0.5, damage: 0.5, armor: 0.5, marks: 8, markRange: 380 };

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
    this._campRage = 0;
    this._campT = 0;
    this._campAnchor = null;
    this._campWarned = false;
    this._playerPower = 0;
    this._powerT = 0;
    this._shopPower = getShopPower(getActiveLevels(loadMeta()));
    this._specialistMult = 1;
    this._specialistLost = false;
    this._specialistShown = false;
    if (this._campVignette) this._campVignette.clear();
    if (this._campMarks) this._campMarks.clear();
  },

  // Extra de la tienda ahora mismo: key 'hp' (vida de enemigos y jefes) o 'damage' (daño que recibes).
  getShopMult(key) {
    return getShopToughness(this._shopPower || 0, this.elapsedTime || 0)[key] || 1;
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

    // ¿Sigue en el mismo sitio?
    const p = this.player;
    const a = this._campAnchor;
    const away = !a || Math.hypot(p.x - a.x, p.y - a.y) > CAMP.radius;
    if (away || this.inCraDimension) {
      this._campAnchor = { x: p.x, y: p.y };
      this._campT = 0;
    } else {
      this._campT = (this._campT || 0) + dt;
    }
    const target = Math.max(0, Math.min(1, (this._campT - CAMP.grace) / CAMP.ramp));
    const rage = this._campRage || 0;
    this._campRage = target >= rage ? target : Math.max(target, rage - dt / CAMP.calm);
    if (this._campRage > 0 && !this._campWarned) {
      this._campWarned = true;
      this.addFloatingText(p.x, p.y - 36, '😤 ¡SE ESTÁN CABREANDO! ¡MUÉVETE!', '#f87171');
    }
    if (this._campRage <= 0) this._campWarned = false;
    this.drawCampRage();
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
  },

  // Multiplicadores para enemigos normales (los jefes no se cabrean).
  getCampSpeedMult(eData) { return eData?.isBoss ? 1 : 1 + CAMP.speed * (this._campRage || 0); },
  getCampDamageMult(eData) { return eData?.isBoss ? 1 : 1 + CAMP.damage * (this._campRage || 0); },
  getCampArmorMult(eData) { return eData?.isBoss ? 1 : 1 - CAMP.armor * (this._campRage || 0); },

  // Viñeta roja palpitante en los bordes y 💢 sobre los enemigos cercanos.
  drawCampRage() {
    const rage = this._campRage || 0;
    const v = this._campVignette || (this._campVignette = this.add.graphics().setScrollFactor(0).setDepth(HUD_BASE_DEPTH - 30));
    const m = this._campMarks || (this._campMarks = this.add.graphics());
    v.clear();
    m.clear();
    if (rage <= 0) return;
    const t = this.time.now / 1000;
    const pulse = 0.75 + 0.25 * Math.sin(t * 6);
    const w = this.scale.width;
    const h = this.scale.height;
    const bands = 6;
    const thick = 10;
    for (let i = 0; i < bands; i++) {
      const alpha = rage * pulse * 0.34 * (1 - i / bands);
      v.fillStyle(0xdc2626, alpha);
      const o = i * thick;
      v.fillRect(o, o, w - o * 2, thick);
      v.fillRect(o, h - o - thick, w - o * 2, thick);
      v.fillRect(o, o + thick, thick, h - (o + thick) * 2);
      v.fillRect(w - o - thick, o + thick, thick, h - (o + thick) * 2);
    }
    // 💢 (cuatro trazos curvos rojos) sobre los enemigos más cercanos.
    const enemies = this.enemies.getChildren();
    const px = this.player.x;
    const py = this.player.y;
    const near = [];
    const r2 = CAMP.markRange * CAMP.markRange;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      const d = e.getData('enemy');
      if (!d || d.isBoss || d.hp <= 0) continue;
      const dsq = (e.x - px) ** 2 + (e.y - py) ** 2;
      if (dsq <= r2) near.push([dsq, e]);
    }
    near.sort((x, y) => x[0] - y[0]);
    m.setDepth(getWorldEntityDepth(py, 12000));
    const s = (6 + 3 * rage) * (0.85 + 0.15 * Math.sin(t * 10));
    near.slice(0, CAMP.marks).forEach(([, e]) => {
      const cx = e.x + 8;
      const cy = e.y - (e.displayHeight || 24) * 0.5 - 6;
      m.lineStyle(3, 0xef4444, 0.55 + 0.45 * rage);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + Math.PI / 4;
        const ox = Math.cos(a) * s;
        const oy = Math.sin(a) * s;
        m.beginPath();
        m.arc(cx + ox, cy + oy, s * 0.6, a + Math.PI * 0.75, a + Math.PI * 1.25);
        m.strokePath();
      }
    });
  }
};
