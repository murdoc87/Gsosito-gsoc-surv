// @ts-nocheck
// NUBES DE ESPORAS de la seta con patas (enemigo 'shroom' del turno de noche, sporeTrail en
// data/enemies.js). Mientras anda, la seta suelta una nube cada SPORES.every s. Si el jugador está
// dentro de una nube va más lento y pierde un poco de vida cada SPORES.tick s.
// Funciona como los charcos del personal de limpieza (systems/waterTrail.js).
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { getWorldEntityDepth } from '../../utils.js?v=165';

// every: segundos entre nubes · life: segundos que dura una nube · radius: radio que afecta (px)
// slowMult: velocidad del jugador dentro (0,7 = al 70 %) · damage: vida que quita cada `tick` s
// max: nubes a la vez como mucho (las más viejas se quitan)
export const SPORES = { every: 1.2, life: 3, radius: 24, slowMult: 0.7, damage: 3, tick: 0.5, max: 40 };

export const SporeMethods = {
  // Al empezar o terminar la partida.
  resetSpores() {
    (this._spores || []).forEach(s => s.img.destroy());
    this._spores = [];
    this._sporeSlowMult = 1;
    this._sporeTick = 0;
  },

  // Desde updateEnemies, cada frame que anda una seta.
  dropSpores(enemy, eData, dt) {
    eData.sporeT = (eData.sporeT ?? Math.random() * SPORES.every) - dt;
    if (eData.sporeT > 0) return;
    eData.sporeT = SPORES.every;
    const list = this._spores || (this._spores = []);
    if (list.length >= SPORES.max) list.shift().img.destroy();
    const y = enemy.y + 8;
    const img = this.add.image(enemy.x, y, 'spore_cloud').setDepth(getWorldEntityDepth(y, -6)).setAlpha(0).setScale(0.6);
    list.push({ x: enemy.x, y, t: 0, img });
  },

  // Cada frame: envejece las nubes y mira si el jugador está dentro.
  updateSpores(dt) {
    const list = this._spores;
    this._sporeSlowMult = 1;
    if (!list || !list.length) return;
    const hidden = Boolean(this.inCraDimension);
    const px = this.player.x;
    const py = this.player.y + 12; // los pies
    let inside = false;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      s.t += dt;
      if (s.t >= SPORES.life) {
        s.img.destroy();
        list.splice(i, 1);
        continue;
      }
      // Aparece rápido, crece un poco, sube y se desvanece al final.
      const k = s.t / SPORES.life;
      const alpha = Math.min(1, s.t / 0.25) * Math.min(1, (1 - k) / 0.35);
      s.img.setVisible(!hidden).setAlpha(alpha).setScale(0.75 + k * 0.45).setPosition(s.x, s.y - k * 10);
      if (hidden || inside) continue;
      const dx = px - s.x;
      const dy = py - s.y;
      if (dx * dx + dy * dy <= SPORES.radius * SPORES.radius) inside = true;
    }
    if (!inside) {
      this._sporeTick = 0;
      return;
    }
    this._sporeSlowMult = SPORES.slowMult;
    this._sporeTick -= dt;
    if (this._sporeTick <= 0) {
      this._sporeTick = SPORES.tick;
      this.damagePlayer(SPORES.damage, { source: 'Esporas de seta', color: '#a3e635' });
    }
  }
};
