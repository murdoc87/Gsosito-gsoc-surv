// @ts-nocheck
// DAÑO POR CONTACTO QUE DRENA (15/12/2026): mientras te tocan enemigos, la vida va bajando poco a poco, sin
// invulnerabilidad entre golpes (antes, cada toque quitaba un golpe entero y daba 0,5 s invulnerable).
// Con un solo enemigo quita lo mismo por segundo que antes (un golpe cada 0,5 s); si te rodean varios,
// algo más. Efectos: destello blanco, sangre (systems/deathFx.js) y un golpe sordo suave.
// Los ataques "de verdad" (proyectiles, ataques de jefes, dorados, estampidas) siguen siendo golpes
// (combat.js → damagePlayer, con 0,5 s de invulnerabilidad).
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { AudioSys } from '../../audio.js?v=219';
import { getParteMult } from '../../data/inspector.js?v=219';
import { track } from '../../achievements.js?v=219';

// perSecond: × el daño del enemigo más fuerte que te toca (2 sería un golpe entero cada 0,5 s, como antes; 1,5
//   porque ahora los proyectiles y ataques siguen golpeando mientras te tocan: antes la invulnerabilidad lo paraba todo)
// crowd: +x por cada enemigo más que te toque, hasta crowdMax · tick: cada cuánto se resta (s)
// number: cada cuánto sale el número rojo con lo que has perdido (s) · flash: destello blanco (s)
// longInvuln: con una invulnerabilidad más larga que esto (resurrección, salida de la sala CRA, burbuja del
// Desodorante) tampoco drena; la de los golpes normales (0,5 s) no lo para.
export const CONTACT_DRAIN = { perSecond: 1.5, crowd: 0.15, crowdMax: 1.5, tick: 0.1, number: 0.45, flash: 0.07, longInvuln: 0.55 };

export const ContactDrainMethods = {
  // Desde onPlayerHit (combat.js): este enemigo te está tocando en este frame.
  registerContact(enemy, eData, damage, source) {
    const c = this._contacts || (this._contacts = { list: [], acc: 0, tickT: 0, shown: 0, numberT: 0, source: null });
    c.list.push({ damage, source, x: enemy.x, y: enemy.y });
  },

  // Cada frame (desde update, después de mover a los enemigos).
  updateContactDrain(st, dt) {
    const c = this._contacts;
    if (this._contactGraceT > 0) this._contactGraceT -= dt;
    if (!c) return;
    const touching = c.list;
    if (!touching.length || !st || st.hp <= 0) {
      touching.length = 0;
      c.acc = 0;
      this.flushDrainNumber(c, true);
      return;
    }
    // Invulnerable de verdad (resurrección, salida de la sala CRA, burbuja): no drena.
    if (this._debugGod || this._contactGraceT > 0 || (st.invulnTimer || 0) > CONTACT_DRAIN.longInvuln) {
      touching.length = 0;
      return;
    }
    // El más fuerte manda; los demás suman un poco.
    let strongest = touching[0];
    for (const t of touching) if (t.damage > strongest.damage) strongest = t;
    const crowd = Math.min(CONTACT_DRAIN.crowdMax, 1 + CONTACT_DRAIN.crowd * (touching.length - 1));
    touching.length = 0;
    // Primer toque: la burbuja del Desodorante lo para (como un golpe).
    if (!c.active) {
      c.active = true;
      if (this.tryDeodorantBlock?.(st, {})) { c.active = false; return; }
    }
    c.acc += strongest.damage * CONTACT_DRAIN.perSecond * crowd * dt;
    c.source = strongest.source;
    c.tickT -= dt;
    if (c.tickT > 0) return;
    c.tickT = CONTACT_DRAIN.tick;
    // Lo acumulado, con la reducción de daño de siempre (Veteranía, partes, Puesto fijo, Horas extra).
    const raw = c.acc;
    c.acc = 0;
    // (Sin el redondeo ni el mínimo de 1 de getReducedDamage: aquí se quitan trocitos cada 0,1 s.)
    const reduction = Math.max(0, Math.min(0.5, st.damageReduction || 0));
    const dmg = raw * this.getShopMult('damage') * (1 - reduction) * getParteMult(st, 'damageTakenMult') * this.getStandStillMult(st, 'damageTakenMult');
    if (!(dmg > 0)) return;
    st.hp -= dmg;
    this._finalBossClean = false;
    // Frenesí: lo mismo que antes (un golpe cada 0,5 s de contacto).
    if (this.frenzyCfg) this.addFrenzy(this.frenzyCfg.perHit * (CONTACT_DRAIN.tick / 0.5));
    track('hit');
    this.addReportDamage(c.source || 'Contacto', dmg);
    // Efectos: destello blanco, sangre y sonido suave.
    st.hurtFlashT = CONTACT_DRAIN.flash;
    this.spawnBloodFx(this.player.x, this.player.y);
    AudioSys.hurtSoft();
    c.shown += dmg;
    this.flushDrainNumber(c, false, dt);
    if (st.hp <= 0) this.handlePlayerDeath(st);
  },

  // Número rojo con lo perdido por contacto, cada CONTACT_DRAIN.number s (no uno por tick).
  flushDrainNumber(c, force) {
    c.numberT = (c.numberT || 0) - CONTACT_DRAIN.tick;
    if (c.shown <= 0) { if (force) c.active = false; return; }
    if (force || c.numberT <= 0) {
      const n = Math.max(1, Math.round(c.shown));
      this.addFloatingText(this.player.x, this.player.y - 22, `-${n}`, '#ef4444');
      c.shown = 0;
      c.numberT = CONTACT_DRAIN.number;
    }
    if (force) c.active = false;
  },

  clearContactDrain() {
    if (this._contacts) {
      this._contacts.list.length = 0;
      this._contacts.acc = 0;
      this._contacts.shown = 0;
      this._contacts.active = false;
    }
    this._contactGraceT = 0;
  }
};
