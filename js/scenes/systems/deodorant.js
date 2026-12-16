// @ts-nocheck
// DESODORANTE (pasiva, 15/12/2026; data/upgrades.js → 'deodorant'): una burbuja transparente rodea al
// personaje y bloquea el siguiente golpe (nivel 2: los 2 siguientes), como Laurel en Vampire Survivors.
// Al gastarse una carga, cuenta DEODORANT.recharge s desde ese golpe y vuelve a llenarse entera.
// Bloquear da DEODORANT.invuln s sin recibir daño (ni golpes ni contacto), como en VS.
// stats.deodorant = { charges, max, t } (lo crea la pasiva al cogerla).
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { AudioSys } from '../../audio.js?v=224';
import { getWorldEntityDepth } from '../../utils.js?v=224';

// recharge: s hasta volver a llenarse · invuln: s sin daño tras bloquear · radius: tamaño de la burbuja
export const DEODORANT = { recharge: 16, invuln: 0.8, radius: 21 }; // invuln > CONTACT_DRAIN.longInvuln

const SOAP_COLORS = [0xe0f2fe, 0xbae6fd, 0xffffff, 0xa5f3fc];

export const DeodorantMethods = {
  // Golpe que llega (combat.js → damagePlayer y contactDrain.js): si queda carga, lo bloquea (true).
  // No bloquea el daño continuo (opts.dot: veneno de las setas).
  tryDeodorantBlock(st, opts = {}) {
    const d = st?.deodorant;
    if (!d || d.charges <= 0 || opts.dot) return false;
    d.charges--;
    d.t = DEODORANT.recharge;
    st.invulnTimer = Math.max(st.invulnTimer || 0, DEODORANT.invuln);
    this._contactGraceT = Math.max(this._contactGraceT || 0, DEODORANT.invuln);
    // ¡PLOP!: anillo que se abre, gotitas de jabón y sonido.
    const p = this.player;
    this._deoPop = { t: 0, x: p.x, y: p.y };
    this.burstPixels?.(p.x, p.y, SOAP_COLORS, { speed: [60, 130], up: 40, life: [0.3, 0.5], size: [2, 3] }, 10);
    this.addFloatingText(p.x, p.y - 34, '🫧 ¡PLOP!', '#bae6fd');
    AudioSys.bubblePop();
    return true;
  },

  // Cada frame (desde update): recarga y dibujo de la burbuja.
  updateDeodorant(st, dt) {
    const d = st?.deodorant;
    if (!this._deoGfx || !this._deoGfx.scene) this._deoGfx = this.add.graphics();
    const g = this._deoGfx;
    g.clear();
    if (!d || !(d.max > 0)) return;
    if (d.charges < d.max) {
      d.t -= dt;
      if (d.t <= 0) {
        d.charges = d.max;
        d.t = 0;
        this._deoReadyFx = 0.35;
        AudioSys.bubbleReady();
      }
    }
    const p = this.player;
    g.setDepth(getWorldEntityDepth(p.y, 4));
    const now = this.time.now / 1000;
    // Burbuja: relleno azul muy claro, borde y reflejo blanco arriba a la izquierda. Con 2 cargas, doble anillo.
    if (d.charges > 0) {
      const R = DEODORANT.radius + Math.sin(now * 3) * 1.2;
      const cy = p.y - 2;
      g.fillStyle(0xbae6fd, 0.13);
      g.fillCircle(p.x, cy, R);
      g.lineStyle(1.5, 0xe0f2fe, 0.6);
      g.strokeCircle(p.x, cy, R);
      if (d.charges >= 2) {
        g.lineStyle(1, 0xa5f3fc, 0.45);
        g.strokeCircle(p.x, cy, R + 4);
      }
      // Reflejo (arco blanco) y brillito que gira
      g.lineStyle(2, 0xffffff, 0.7);
      g.beginPath();
      g.arc(p.x, cy, R - 4, Math.PI * 1.08, Math.PI * 1.42);
      g.strokePath();
      const a = now * 1.6;
      g.fillStyle(0xffffff, 0.8);
      g.fillRect(Math.round(p.x + Math.cos(a) * R) - 1, Math.round(cy + Math.sin(a) * R) - 1, 2, 2);
    }
    // Destello al volver a llenarse
    if (this._deoReadyFx > 0) {
      this._deoReadyFx -= dt;
      const k = 1 - Math.max(0, this._deoReadyFx) / 0.35;
      g.lineStyle(2, 0xffffff, 0.8 * (1 - k));
      g.strokeCircle(p.x, p.y - 2, DEODORANT.radius * (0.6 + 0.6 * k));
    }
    // Anillo del ¡PLOP!
    if (this._deoPop) {
      this._deoPop.t += dt;
      const k = this._deoPop.t / 0.3;
      if (k >= 1) this._deoPop = null;
      else {
        g.lineStyle(2, 0xe0f2fe, 0.9 * (1 - k));
        g.strokeCircle(this._deoPop.x, this._deoPop.y - 2, DEODORANT.radius * (1 + k * 1.4));
      }
    }
  },

  clearDeodorant() {
    if (this._deoGfx && this._deoGfx.scene) this._deoGfx.clear();
    this._deoPop = null;
    this._deoReadyFx = 0;
  }
};
