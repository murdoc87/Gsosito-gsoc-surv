// @ts-nocheck
// PUESTO FIJO: si el personaje se queda quieto `delay` segundos, recibe menos daño y (según su
// `standStill`) sus armas o sus torretas cercanas disparan más rápido hasta que vuelve a moverse. Solo
// lo tienen los personajes con `standStill` en data/characters.js (de momento, el Técnico: premia
// pelear junto a sus torretas).
//   Daño recibido: scenes/systems/combat.js (damagePlayer).
//   Cadencia de todas las armas (fireRateMult): scenes/systems/weapons.js (updatePlayerWeapons).
//   Cadencia de las torretas cercanas (turretRateMult, turretRange): weapons/turret.js (turretRateBoost).
// Se ve un anillo de engranaje que gira despacio a sus pies.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { CHARACTERS } from '../../data/characters.js?v=204';
import { getSelectedCharacter } from '../../achievements.js?v=204';
import { getWorldEntityDepth } from '../../utils.js?v=204';

// Segundos en movimiento tras los que vuelve a salir el texto "¡Puesto fijo!" al activarse
// (si solo se recoloca un poco, no se repite el texto cada vez).
const LABEL_AFTER_MOVING = 2;

export const StandStillMethods = {
  // Al empezar cada partida (con el personaje ya elegido).
  resetStandStill() {
    const character = CHARACTERS.find(c => c.id === getSelectedCharacter());
    this.standStillCfg = character?.standStill || null;
    this._stillT = 0;
    this._movingT = LABEL_AFTER_MOVING;
    this.clearStandStillVisuals();
  },

  // Cada frame, desde updatePlayer. moving: el jugador se está moviendo (o lo están empujando).
  updateStandStill(st, dt, moving) {
    const cfg = this.standStillCfg;
    if (!cfg) return;
    if (moving) {
      this._stillT = 0;
      this._movingT = (this._movingT || 0) + dt;
      if (st.standStillActive) {
        st.standStillActive = false;
        this.clearStandStillVisuals();
      }
      return;
    }
    this._stillT = (this._stillT || 0) + dt;
    if (!st.standStillActive && this._stillT >= cfg.delay) {
      st.standStillActive = true;
      if (this._movingT >= LABEL_AFTER_MOVING) this.addFloatingText(this.player.x, this.player.y - 34, '⚙️ ¡Puesto fijo!', '#93c5fd');
      this._movingT = 0;
    }
    if (st.standStillActive) this.drawStandStillRing();
  },

  // Anillo de engranaje a los pies (gris azulado; gira despacio).
  drawStandStillRing() {
    if (!this.standStillGfx) this.standStillGfx = this.add.graphics();
    const g = this.standStillGfx;
    const x = this.player.x;
    const y = this.player.y + 20;
    const rot = (this.time.now / 1000) * 0.8;
    const rx = 24;
    const ry = 9;
    g.clear().setVisible(true).setDepth(getWorldEntityDepth(this.player.y, -2));
    g.lineStyle(3, 0x60a5fa, 0.55);
    g.strokeEllipse(x, y, rx * 2, ry * 2);
    // Dientes del engranaje (en perspectiva, como el anillo)
    g.fillStyle(0x93c5fd, 0.7);
    for (let i = 0; i < 10; i++) {
      const a = rot + (i / 10) * Math.PI * 2;
      g.fillRect(x + Math.cos(a) * (rx + 3) - 2, y + Math.sin(a) * (ry + 1.5) - 1.5, 4, 3);
    }
  },

  clearStandStillVisuals() {
    if (this.standStillGfx) this.standStillGfx.clear().setVisible(false);
    const st = this.player && this.player.getData('stats');
    if (st) st.standStillActive = false;
  },

  // Multiplicadores mientras está activo (1 si no).
  getStandStillMult(st, key) {
    return st.standStillActive && this.standStillCfg ? (this.standStillCfg[key] || 1) : 1;
  }
};
