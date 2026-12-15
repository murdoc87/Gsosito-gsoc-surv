// @ts-nocheck
// NUBES DE ESPORAS de la seta con patas (enemigo 'shroom' del turno de noche, sporeTrail en
// data/enemies.js). Mientras anda, la seta suelta una nube cada SPORES.every s. Las nubes crecen y se
// desplazan despacio. Si el jugador toca una, queda ENVENENADO (POISON): va más lento y pierde un
// poco de vida cada segundo, con el personaje palpitando en verde. Tocar otra nube renueva el tiempo
// (no se acumula). Se cura con un botiquín, con "Restauración" o con un Serranito (curePoison).
// 10/12/2026: antes la nube hacía daño y frenaba solo mientras estabas dentro.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { getWorldEntityDepth } from '../../utils.js?v=219';

// every: segundos entre nubes · life: segundos que dura una nube · radius: radio que afecta (px)
// drift: lo que se desplaza en toda su vida (px) · max: nubes a la vez (las más viejas se quitan)
export const SPORES = { every: 1.2, life: 5, radius: 30, drift: 15, max: 60 };

// Veneno: time s · slowMult: velocidad del jugador (0,85 = al 85 %) · damage cada `tick` s (10 en
// total si dura entero) · tint: color del palpitar. (Antes 12 s, ×0,8 y 2/s: en el simulador era de lo
// que más daño hacía de noche, porque con tantas setas casi nunca se te quitaba.)
export const POISON = { time: 10, slowMult: 0.85, damage: 1, tick: 1, tint: 0x84cc16 };

// Esporas VIOLETAS (las de La Seta Madre y sus setillas azules; 12/12/2026, violetas desde el 16/12/2026 con
// su propia textura 'spore_cloud_violet': antes eran la verde teñida y se confundían con las venenosas):
// no envenenan, solo frenan: vas a slowMult mientras estás dentro y `linger` s después de salir.
export const BLUE_SPORES = { slowMult: 0.7, linger: 0.5 };

export const SporeMethods = {
  // Al empezar o terminar la partida.
  resetSpores() {
    (this._spores || []).forEach(s => s.img.destroy());
    this._spores = [];
    this._sporeSlowMult = 1;
    this._blueSporeT = 0;
    this.curePoison(true);
  },

  // Desde updateEnemies, cada frame que anda una seta.
  dropSpores(enemy, eData, dt) {
    eData.sporeT = (eData.sporeT ?? Math.random() * SPORES.every) - dt;
    if (eData.sporeT > 0) return;
    eData.sporeT = SPORES.every;
    // Los jefes (La Seta Madre) las sueltan a sus pies, más grandes y AZULES (solo frenan; con dibujo,
    // a los pies de la marioneta).
    const big = eData.isBoss ? 1.5 : 1;
    const y = eData.puppet ? eData.puppet.y - 8 : enemy.y + (eData.isBoss ? 30 : 8);
    this.spawnSporeCloud(enemy.x, y, big, eData.isBoss ? 'blue' : null);
  },

  // Una nube de esporas en (x, y). size: tamaño (×) de la nube y de la zona que afecta.
  // kind 'blue': esporas violetas (solo frenan, BLUE_SPORES); si no, verdes (envenenan).
  spawnSporeCloud(x, y, size = 1, kind = null) {
    const list = this._spores || (this._spores = []);
    if (list.length >= SPORES.max) list.shift().img.destroy();
    const tex = kind === 'blue' && this.textures.exists('spore_cloud_violet') ? 'spore_cloud_violet' : 'spore_cloud';
    const img = this.add.image(x, y, tex).setDepth(getWorldEntityDepth(y, -6)).setAlpha(0).setScale(0.6 * size);
    const a = Math.random() * Math.PI * 2;
    list.push({ x, y, t: 0, img, size, blue: kind === 'blue', dx: Math.cos(a) * SPORES.drift, dy: Math.sin(a) * SPORES.drift * 0.6 });
  },

  // Cada frame: envejece las nubes, mira si el jugador toca alguna y lleva la cuenta del veneno.
  updateSpores(dt) {
    // Esporas azules: frenan mientras estás dentro y un momento después (BLUE_SPORES.linger).
    this._blueSporeT = Math.max(0, (this._blueSporeT || 0) - dt);
    this._sporeSlowMult = this._blueSporeT > 0 ? BLUE_SPORES.slowMult : 1;
    this.updatePoison(dt);
    const list = this._spores;
    if (!list || !list.length) return;
    const hidden = Boolean(this.inCraDimension);
    const px = this.player.x;
    const py = this.player.y + 12; // los pies
    let inside = false;
    let insideBlue = false;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      s.t += dt;
      if (s.t >= SPORES.life) {
        s.img.destroy();
        list.splice(i, 1);
        continue;
      }
      // Aparece rápido, crece, se desplaza un poco y se desvanece al final.
      const k = s.t / SPORES.life;
      const alpha = Math.min(1, s.t / 0.25) * Math.min(1, (1 - k) / 0.3);
      const cx = s.x + s.dx * k;
      const cy = s.y + s.dy * k;
      const size = s.size || 1;
      const scale = (0.8 + k * 0.6) * size;
      s.img.setVisible(!hidden).setAlpha(alpha).setScale(scale).setPosition(cx, cy - k * 10);
      if (hidden || alpha < 0.3 || (s.blue ? insideBlue : inside)) continue;
      const r = SPORES.radius * (0.85 + k * 0.4) * size;
      const ddx = px - cx;
      const ddy = py - cy;
      if (ddx * ddx + ddy * ddy <= r * r) {
        if (s.blue) insideBlue = true;
        else inside = true;
      }
    }
    if (inside) this.poisonPlayer();
    if (insideBlue) {
      this._blueSporeT = BLUE_SPORES.linger;
      this._sporeSlowMult = BLUE_SPORES.slowMult;
    }
  },

  // Frena al jugador `seconds` s como las esporas violetas (¡Respira hondo! de La Seta Madre).
  slowPlayerViolet(seconds) {
    this._blueSporeT = Math.max(this._blueSporeT || 0, seconds);
    this._sporeSlowMult = BLUE_SPORES.slowMult;
  },

  // Envenena (o renueva el veneno) al jugador.
  poisonPlayer() {
    if (this.gameState !== 'PLAYING' || this._debugGod) return;
    const st = this.player.getData('stats');
    if (!st || st.hp <= 0) return;
    const fresh = !(this._poisonT > 0);
    this._poisonT = POISON.time;
    if (fresh) {
      this._poisonTick = POISON.tick;
      this.addFloatingText(this.player.x, this.player.y - 30, '🍄 ¡ENVENENADO!', '#a3e635');
    }
  },

  // Cuenta atrás del veneno: lentitud, daño cada segundo, palpitar verde y burbujas.
  updatePoison(dt) {
    this._poisonSlowMult = 1;
    if (!(this._poisonT > 0)) return;
    const st = this.player.getData('stats');
    if (!st || this.gameState !== 'PLAYING') return;
    this._poisonT -= dt;
    if (this._poisonT <= 0) {
      this.curePoison(true);
      return;
    }
    this._poisonSlowMult = POISON.slowMult;
    this._poisonTick -= dt;
    if (this._poisonTick <= 0) {
      this._poisonTick += POISON.tick;
      this.damagePlayer(POISON.damage, { source: 'Veneno de seta', color: '#a3e635', dot: true });
    }
    // Palpita en verde (unas 3 veces por segundo). La parálisis y el Frenesí mandan en el color.
    if (!(st.paralyzeTimer > 0) && !(st.frenzyTimer > 0)) {
      const on = Math.sin(this.time.now / 1000 * Math.PI * 6) > -0.2;
      if (on) this.player.setTint(POISON.tint);
      else this.player.clearTint();
      this._poisonTinted = true;
    }
    // Burbujitas verdes que suben.
    this._poisonBubbleT = (this._poisonBubbleT || 0) - dt;
    if (this._poisonBubbleT <= 0 && !this.inCraDimension) {
      this._poisonBubbleT = 0.18;
      const b = this.add.circle(this.player.x + (Math.random() - 0.5) * 22, this.player.y + (Math.random() - 0.5) * 16, 1.5 + Math.random() * 2, 0xa3e635, 0.85)
        .setDepth(getWorldEntityDepth(this.player.y, 12));
      this.tweens.add({ targets: b, y: b.y - 18 - Math.random() * 10, alpha: 0, duration: 600 + Math.random() * 300, onComplete: () => b.destroy() });
    }
  },

  // Quita el veneno (botiquín, "Restauración", Serranito, o se acaba). silent: sin texto.
  curePoison(silent = false) {
    const was = this._poisonT > 0;
    this._poisonT = 0;
    this._poisonSlowMult = 1;
    if (this._poisonTinted && this.player) {
      const st = this.player.getData('stats');
      if (!(st?.paralyzeTimer > 0) && !(st?.frenzyTimer > 0)) this.player.clearTint();
    }
    this._poisonTinted = false;
    if (was && !silent && this.player) this.addFloatingText(this.player.x, this.player.y - 30, '✨ Veneno curado', '#86efac');
  }
};
