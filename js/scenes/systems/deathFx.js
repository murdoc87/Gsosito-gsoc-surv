// @ts-nocheck
// EFECTOS DE MUERTE Y SANGRE (15/12/2026)
// ======================================
// · Muerte de un enemigo normal (como en Vampire Survivors, que se "desintegran"): una copia del enemigo
//   se pone blanca, se encoge en vertical, sube un poco y se desvanece, y a la vez salta un puñado de
//   píxeles de sus colores que vuelan hacia arriba y hacia fuera, caen y se apagan.
// · Sangre del jugador (systems/contactDrain.js y combat.js → damagePlayer): gotitas rojas que saltan y
//   una manchita en el suelo que se desvanece.
// Todo con pools y topes (cientos de bajas por minuto en el móvil): los píxeles se dibujan en un solo
// Graphics; los "fantasmas" son Images reutilizables.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=224';
import { getWorldEntityDepth, WORLD_BASE_DEPTH } from '../../utils.js?v=224';

// ghost: duración (s), cuánto se estira en horizontal y sube (px) · pixels: cuántos saltan [mín, máx], su
// tamaño, velocidad y vida · gravity: px/s² · max*: topes (al llegar, se recicla el más antiguo).
export const DEATH_FX = {
  ghost: { duration: 0.2, stretchX: 1.25, rise: 6 },
  pixels: { count: [6, 10], size: [2, 3], speed: [55, 120], up: 70, life: [0.35, 0.6] },
  gravity: 320,
  maxPixels: 400,
  maxGhosts: 40,
  blood: { count: [3, 6], speed: [40, 95], up: 60, life: [0.3, 0.5], every: 0.15, stain: 1.5 }
};

// Colores de los píxeles por dibujo de enemigo (data/enemies.js; los que no estén, blanco y gris).
const DEATH_COLORS = {
  catOrange: [0xea580c, 0xfb923c, 0x9a3412], catGray: [0x64748b, 0x94a3b8, 0x334155], catStreet: [0x4a3426, 0x7a5a43, 0xef4444],
  mutantRat: [0x4d7c0f, 0x84cc16, 0x3f6212], rat1: [0x52525b, 0xa1a1aa, 0xf9a8d4], rat2: [0xb91c1c, 0xf97316, 0xfde047], ratGray: [0xa1a1aa, 0xe4e4e7, 0xf9a8d4],
  crow: [0x1e293b, 0x475569, 0xfacc15], eagle: [0x78350f, 0xfef3c7, 0xfacc15], vulture: [0x292524, 0x78716c, 0xfca5a5], bat: [0x3b0764, 0x6b21a8, 0x52525b],
  thief: [0x1f2937, 0xfacc15, 0xf59e0b], thiefNight: [0x1f2937, 0x64748b, 0xf59e0b], cleaner: [0x0ea5e9, 0xe0f2fe, 0x1e3a8a],
  poop: [0x78350f, 0xa16207, 0xfef3c7], logistics: [0xf97316, 0x1f2937, 0xfde047], foreman: [0xfacc15, 0x1f2937, 0xf97316],
  forklift: [0xf59e0b, 0x1e293b, 0x94a3b8], execSuit: [0x111827, 0x374151, 0xe5e7eb],
  fox: [0xea580c, 0xfef3c7, 0x7c2d12], boar: [0x57534e, 0x292524, 0xe7e5e4], deer: [0x92400e, 0xd6d3d1, 0x451a03],
  shroom: [0xdc2626, 0xfef2f2, 0x78350f], shroomBlue: [0x2563eb, 0xa855f7, 0xe9d5ff], tractor: [0x15803d, 0xfacc15, 0x14532d], jeep: [0x1d4ed8, 0x93c5fd, 0x22c55e],
  barrier: [0xfacc15, 0x111827, 0xf97316]
};
const DEFAULT_COLORS = [0xffffff, 0xcbd5e1, 0x64748b];
const BLOOD_COLORS = [0xdc2626, 0xb91c1c, 0x7f1d1d, 0xef4444];

const rand = (a, b) => a + Math.random() * (b - a);

export const DeathFxMethods = {
  // Graphics de los píxeles (por encima de los enemigos) y de las manchas (en el suelo).
  ensureDeathFx() {
    if (!this._dfx) this._dfx = { px: [], ghosts: [], ghostFree: [], stains: [], bloodT: 0 };
    const d = this._dfx;
    if (!d.gfx || !d.gfx.scene) d.gfx = this.add.graphics().setDepth(getWorldEntityDepth(0, 11500));
    if (!d.ground || !d.ground.scene) d.ground = this.add.graphics().setDepth(WORLD_BASE_DEPTH - 3); // suelo, bajo las gemas
    return d;
  },

  // Píxeles que saltan desde (x, y). colors: lista de colores · opts: los de DEATH_FX.pixels.
  burstPixels(x, y, colors, P, n) {
    const d = this.ensureDeathFx();
    for (let i = 0; i < n; i++) {
      if (d.px.length >= DEATH_FX.maxPixels) d.px.shift();
      const a = rand(0, Math.PI * 2);
      const sp = rand(P.speed[0], P.speed[1]);
      const life = rand(P.life[0], P.life[1]);
      d.px.push({
        x: x + rand(-4, 4), y: y + rand(-6, 4),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - P.up,
        life, max: life,
        size: P.size ? Math.round(rand(P.size[0], P.size[1] + 0.99)) : 2,
        color: colors[i % colors.length]
      });
    }
  },

  // Muerte de un enemigo normal: fantasma blanco que se encoge y píxeles de sus colores.
  // opts.colors: otros colores (p. ej. los élites, en morado).
  spawnDeathFx(enemy, opts = {}) {
    if (!enemy || !enemy.texture) return;
    const d = this.ensureDeathFx();
    const eData = enemy.getData('enemy') || {};
    // Fantasma
    let ghost = d.ghostFree.pop();
    if (!ghost && d.ghosts.length >= DEATH_FX.maxGhosts) {
      const old = d.ghosts.shift();
      ghost = old.img;
    }
    if (!ghost) ghost = this.add.image(0, 0, enemy.texture.key);
    ghost.setTexture(enemy.texture.key, enemy.frame?.name)
      .setPosition(enemy.x, enemy.y)
      .setOrigin(enemy.originX, enemy.originY)
      .setFlipX(enemy.flipX)
      .setScale(enemy.scaleX, enemy.scaleY)
      .setAlpha(1)
      .setVisible(true)
      .setActive(true)
      .setDepth(enemy.depth);
    if (typeof ghost.setTintMode === 'function' && Phaser.TintModes && Phaser.TintModes.FILL !== undefined) {
      ghost.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else {
      ghost.setTint(0xffffff);
    }
    d.ghosts.push({ img: ghost, t: 0, x: enemy.x, y: enemy.y, sx: enemy.scaleX, sy: enemy.scaleY });
    // Píxeles
    const colors = opts.colors || (eData.isGolden ? [0xfacc15, 0xfef08a, 0xf59e0b] : DEATH_COLORS[eData.type] || DEFAULT_COLORS);
    const [n0, n1] = DEATH_FX.pixels.count;
    const big = enemy.displayWidth > 50 ? 1.6 : 1;
    this.burstPixels(enemy.x, enemy.y, colors, DEATH_FX.pixels, Math.round(rand(n0, n1 + 0.99) * big));
  },

  // Sangre del jugador: gotitas y una manchita en el suelo (como mucho cada DEATH_FX.blood.every s).
  spawnBloodFx(x, y, force = false) {
    const d = this.ensureDeathFx();
    if (!force && d.bloodT > 0) return;
    d.bloodT = DEATH_FX.blood.every;
    const B = DEATH_FX.blood;
    this.burstPixels(x, y - 6, BLOOD_COLORS, { ...B, size: [2, 2] }, Math.round(rand(B.count[0], B.count[1] + 0.99)));
    if (d.stains.length > 24) d.stains.shift();
    d.stains.push({ x: x + rand(-6, 6), y: y + 10 + rand(-2, 3), r: rand(3, 6), t: 0 });
  },

  // Cada frame (también en pausa no: solo con la partida en juego, desde update()).
  updateDeathFx(dt) {
    const d = this._dfx;
    if (!d) return;
    if (d.bloodT > 0) d.bloodT -= dt;
    // Fantasmas
    const G = DEATH_FX.ghost;
    for (let i = d.ghosts.length - 1; i >= 0; i--) {
      const g = d.ghosts[i];
      g.t += dt;
      const k = g.t / G.duration;
      if (k >= 1) {
        g.img.setVisible(false).setActive(false);
        d.ghostFree.push(g.img);
        d.ghosts.splice(i, 1);
        continue;
      }
      g.img.setScale(g.sx * (1 + (G.stretchX - 1) * k), g.sy * (1 - k * 0.9))
        .setPosition(g.x, g.y - G.rise * k)
        .setAlpha(1 - k * 0.7);
    }
    // Píxeles
    const gfx = d.gfx;
    if (gfx && gfx.scene) {
      gfx.clear();
      for (let i = d.px.length - 1; i >= 0; i--) {
        const p = d.px[i];
        p.life -= dt;
        if (p.life <= 0) { d.px.splice(i, 1); continue; }
        p.vy += DEATH_FX.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        gfx.fillStyle(p.color, Math.min(1, (p.life / p.max) * 1.6));
        gfx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    }
    // Manchas de sangre en el suelo
    const gr = d.ground;
    if (gr && gr.scene) {
      gr.clear();
      for (let i = d.stains.length - 1; i >= 0; i--) {
        const s = d.stains[i];
        s.t += dt;
        if (s.t >= DEATH_FX.blood.stain) { d.stains.splice(i, 1); continue; }
        const a = 0.55 * (1 - s.t / DEATH_FX.blood.stain);
        gr.fillStyle(0x7f1d1d, a);
        gr.fillEllipse(s.x, s.y, s.r * 2, s.r * 0.9);
        gr.fillStyle(0xb91c1c, a * 0.8);
        gr.fillEllipse(s.x - 1, s.y - 0.5, s.r * 1.1, s.r * 0.45);
      }
    }
  },

  // Al empezar o terminar la partida y al cambiar de sala.
  clearDeathFx() {
    const d = this._dfx;
    if (!d) return;
    d.ghosts.forEach(g => { g.img.setVisible(false).setActive(false); d.ghostFree.push(g.img); });
    d.ghosts.length = 0;
    d.px.length = 0;
    d.stains.length = 0;
    if (d.gfx && d.gfx.scene) d.gfx.clear();
    if (d.ground && d.ground.scene) d.ground.clear();
  }
};
