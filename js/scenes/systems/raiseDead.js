// @ts-nocheck
// ALZAR CAÍDOS (el Responsable de Sala, el Nigromante): cada baja que no sea un jefe puede levantarse
// como esqueleto aliado durante unos segundos. Solo lo tienen los personajes con `raiseDead` en
// data/characters.js: { chance, max, life }.
//   La baja: scenes/systems/combat.js (damageEnemy) llama a tryRaiseDead.
//   Cada frame: SurvivorScene.update llama a updateRaiseDead, después de las armas.
// Los levantados usan el mismo código que el arma Esqueletos (weapons/skeletons.js), con tinte verde
// y el humo verde al salir. Su daño se apunta en el informe como "Alzar caídos".
// Esta misma lista (_raisedSkeletons) lleva también los esqueletos de ASSEMBLE (systems/assemble.js):
// van marcados con `assembled` (no cuentan en el máximo de aquí) y su daño va a nombre de `source`.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { CHARACTERS } from '../../data/characters.js?v=165';
import { getSelectedCharacter } from '../../achievements.js?v=165';
import { getWeaponDamageMult } from '../../weapons/damage.js?v=165';
import { createSkeleton, updateSkeleton, breakSkeleton, boneBlast, drawSkeletonBars } from '../../weapons/skeletons.js?v=165';

const RAISED_TINT = 0x86efac;   // verde de ultratumba
const RAISED_SMOKE = 0x22c55e;
const RAISED_HP = 30;
// El texto "💀 ¡Arriba!" sale como mucho cada LABEL_EVERY s (si no, llenaría la pantalla).
const LABEL_EVERY = 6;

export const RaiseDeadMethods = {
  // Al empezar cada partida (con el personaje ya elegido).
  resetRaiseDead() {
    const character = CHARACTERS.find(c => c.id === getSelectedCharacter());
    this.raiseDeadCfg = character?.raiseDead || null;
    this._raiseLabelT = 0;
    // Los esqueletos que quedaran los quita clearSkeletons (weapons/skeletons.js), desde run.js.
    if (!this._raisedSkeletons) this._raisedSkeletons = [];
  },

  // Una baja: con suerte, se levanta como esqueleto aliado donde ha caído.
  tryRaiseDead(enemy, eData) {
    const cfg = this.raiseDeadCfg;
    if (!cfg || !enemy || !eData) return;
    if (eData.isBoss || eData.isStampede || this.inCraDimension) return;
    const list = this._raisedSkeletons || (this._raisedSkeletons = []);
    let raised = 0;
    for (let i = 0; i < list.length; i++) if (!list[i].assembled) raised++;
    if (raised >= (cfg.max || 4)) return;
    if (Math.random() >= (cfg.chance || 0)) return;
    const sk = createSkeleton(this, enemy.x, enemy.y, { hp: RAISED_HP, life: cfg.life || 6, tint: RAISED_TINT, smoke: RAISED_SMOKE });
    list.push(sk);
    if (this.elapsedTime - (this._raiseLabelT || -99) >= LABEL_EVERY) {
      this._raiseLabelT = this.elapsedTime;
      this.addFloatingText(enemy.x, enemy.y - 30, '💀 ¡Arriba!', '#86efac');
    }
  },

  // Cada frame: mueve y hace pelear a los levantados; quita los que se rompen o caducan.
  updateRaiseDead(st, dt, enemies) {
    const list = this._raisedSkeletons;
    if (!list || list.length === 0) return;
    // Pegan como el arma Esqueletos si la llevas (con sus mejoras); si no, como al empezar.
    const sc = st.skeletons || {};
    const cfg = {
      damage: Math.max(1, Math.round((sc.damage || 12) * getWeaponDamageMult(st, 'melee'))),
      hitRate: sc.hitRate || 0.8,
      speed: sc.speed || 110,
      knock: sc.knock || 0,  // Placaje
      blast: sc.blast || 0,  // Huesos de metralla
      source: 'raise_dead'
    };
    const rate = st.globalFirerateMult || 1;
    const others = this._skeletonUnits && this._skeletonUnits.length ? this._skeletonUnits : list;
    for (let i = list.length - 1; i >= 0; i--) {
      const sk = list[i];
      cfg.source = sk.source || 'raise_dead';
      const res = updateSkeleton(this, sk, dt, rate, enemies, cfg, others);
      if (res !== true) {
        if (res !== 'leash') boneBlast(this, sk, enemies, cfg);
        breakSkeleton(this, sk, res === 'leash');
        list.splice(i, 1);
      }
    }
    // Sin el arma (no debería pasar con el Responsable), las barras las pinta esto.
    if (!st.skeletons?.enabled) drawSkeletonBars(this, list);
  }
};
