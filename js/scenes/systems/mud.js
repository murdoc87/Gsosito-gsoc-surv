// @ts-nocheck
// CAQUITAS (enemigo 'poop' del turno de tarde, data/enemies.js; 12/12/2026) y su BARRO.
// Cada caquita, cada MUD_SHOT.every s (si está en pantalla y cerca), lanza una bola de barro hacia ti
// (proyectil 'mud_ball' con opts.mud). Si te da, además del daño, una MANCHA DE BARRO te tapa el
// centro de la pantalla MUD_SHOT.blind s (se desvanece al final; otra bola la renueva).
//   Disparo: updateMudShot (desde updateEnemies, enemies.js).
//   Impacto: combat.js → onEnemyProjectileHit (pData.mud) → applyMudBlind.
//   Mancha: updateMudBlind (cada frame, desde SurvivorScene.update) · clearMudBlind (reset de run.js).
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=224';
import { AudioSys } from '../../audio.js?v=224';
import { HUD_BASE_DEPTH } from '../../utils.js?v=224';

// every: [mín, máx] s entre disparos de cada caquita · range: distancia máxima (px) · speed: px/s de
// la bola · damageMult: daño de la bola = daño de la caquita × esto · blind: s que tapa la vista
// (fade: de ellos, los últimos que se va desvaneciendo) · cover: tamaño de la mancha (× alto de pantalla)
// every: 10-16 s (12/12/2026; antes 5-8: disparaban demasiado). first: espera hasta el primer disparo.
export const MUD_SHOT = { every: [10, 16], first: [4, 16], range: 300, speed: 150, damageMult: 0.5, blind: 1, fade: 0.3, cover: 0.72 };

const MUD = { dark: 0x3b2410, mid: 0x5b3413, light: 0x7c4a1e, shine: 0xa0642c };

export const MudMethods = {
  // Cada frame para cada caquita viva y no aturdida.
  updateMudShot(enemy, eData, dt, onScreen, depth) {
    eData.mudT = (eData.mudT ?? Phaser.Math.FloatBetween(MUD_SHOT.first[0], MUD_SHOT.first[1])) - dt;
    if (eData.mudT > 0) return;
    eData.mudT = Phaser.Math.FloatBetween(MUD_SHOT.every[0], MUD_SHOT.every[1]);
    const dx = this.player.x - enemy.x;
    const dy = this.player.y - enemy.y;
    if (!onScreen || this.inCraDimension || dx * dx + dy * dy > MUD_SHOT.range * MUD_SHOT.range) return;
    const ang = Math.atan2(dy, dx);
    const dmg = Math.max(4, Math.round((eData.damage || 10) * MUD_SHOT.damageMult));
    this.spawnEnemyProjectile(enemy.x, enemy.y - 6, 'mud_ball', ang, MUD_SHOT.speed, dmg, 3000, {
      depth: depth + 2,
      bodyCircle: [4, 1, 1],
      angularVelocity: 360,
      mud: MUD_SHOT.blind
    });
  },

  // Te ha dado una bola de barro: mancha que tapa el centro de la pantalla `secs` s.
  applyMudBlind(secs) {
    const fresh = !(this._mudT > 0);
    this._mudT = Math.max(this._mudT || 0, secs);
    this._mudTotal = this._mudT;
    if (fresh || !this._mudBlobs) this._mudBlobs = this.makeMudBlobs();
    this._mudPop = 0.12; // "¡splat!": crece un poco al aparecer
    AudioSys.stampThud();
    this.addFloatingText(this.player.x, this.player.y - 36, '💩 ¡SPLAT!', '#a16207');
  },

  // Forma de la mancha (en proporción al alto de la pantalla, centrada): un manchurrón de círculos al
  // azar, salpicaduras alrededor y goterones que cuelgan.
  makeMudBlobs() {
    const blobs = [];
    const R = MUD_SHOT.cover / 2;
    blobs.push({ x: 0, y: 0, r: R * 0.62, c: MUD.mid });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const d = R * (0.35 + Math.random() * 0.25);
      blobs.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * 0.85, r: R * (0.22 + Math.random() * 0.18), c: i % 3 ? MUD.mid : MUD.dark });
    }
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = R * (0.85 + Math.random() * 0.35);
      blobs.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * 0.8, r: R * (0.04 + Math.random() * 0.06), c: MUD.dark, splash: true });
    }
    for (let i = 0; i < 4; i++) {
      blobs.push({ x: (Math.random() - 0.5) * R * 1.2, y: R * 0.5, r: R * 0.07, c: MUD.mid, drip: R * (0.25 + Math.random() * 0.3) });
    }
    // Brillos húmedos encima
    for (let i = 0; i < 5; i++) {
      blobs.push({ x: (Math.random() - 0.6) * R * 0.8, y: (Math.random() - 0.7) * R * 0.6, r: R * (0.04 + Math.random() * 0.05), c: MUD.shine, shine: true });
    }
    return blobs;
  },

  updateMudBlind(dt) {
    if (!(this._mudT > 0)) return;
    if (!this._mudGfx || !this._mudGfx.scene) {
      this._mudGfx = this.add.graphics().setScrollFactor(0).setDepth(HUD_BASE_DEPTH - 2);
    }
    const g = this._mudGfx;
    this._mudT -= dt;
    this._mudPop = Math.max(0, (this._mudPop || 0) - dt);
    g.clear();
    if (this._mudT <= 0 || this.inCraDimension) {
      this._mudT = 0;
      g.setVisible(false);
      return;
    }
    const alpha = this._mudT < MUD_SHOT.fade ? this._mudT / MUD_SHOT.fade : 1;
    const H = this.scale.height;
    const cx = this.scale.width / 2;
    const cy = H / 2;
    const k = 1 + this._mudPop * 1.2;
    const elapsed = (this._mudTotal || MUD_SHOT.blind) - this._mudT;
    g.setVisible(true);
    for (const b of this._mudBlobs) {
      const x = cx + b.x * H * k;
      const y = cy + b.y * H * k;
      const r = b.r * H * k;
      if (b.drip) {
        // Goterón que cae despacio
        const len = b.drip * H * Math.min(1, elapsed * 1.4);
        g.fillStyle(b.c, 0.96 * alpha).fillRect(x - r * 0.5, y, r, len).fillCircle(x, y + len, r * 0.75);
        continue;
      }
      g.fillStyle(b.c, (b.shine ? 0.55 : 0.97) * alpha).fillCircle(x, y, r);
    }
  },

  clearMudBlind() {
    this._mudT = 0;
    this._mudBlobs = null;
    if (this._mudGfx) this._mudGfx.clear().setVisible(false);
  }
};
