// @ts-nocheck
// RASTRO DE AGUA del personal de limpieza (enemigo 'cleaner', turno de tarde).
// Cada limpiador deja un charco cada WATER_TRAIL.every px recorridos. Su rastro mide como mucho
// WATER_TRAIL.length px: al pasarse, el charco más antiguo se seca. Cada charco dura además
// WATER_TRAIL.life segundos (si el limpiador muere, su rastro se seca solo). Mientras el jugador
// pisa agua va a WATER_TRAIL.slowMult de su velocidad (ver updatePlayer en SurvivorScene.js).
// Ajustes en data/enemies.js (WATER_TRAIL). Métodos de SurvivorScene (se añaden en SurvivorScene.js).
import { WATER_TRAIL } from '../../data/enemies.js?v=123';

const PUDDLE_DEPTH = -850;   // sobre el suelo (-900) y bajo todo lo demás
const PUDDLE_VARIANTS = 3;
const FADE_TIME = 0.6;       // segundos que tarda un charco en secarse
const MAX_PUDDLES = 400;     // tope total (por rendimiento)

// Charco de agua (pixel art): azul translúcido con borde más claro y algún brillo.
function buildPuddleTextures(scene) {
  for (let v = 0; v < PUDDLE_VARIANTS; v++) {
    const key = `water_puddle_${v}`;
    if (scene.textures.exists(key)) continue;
    const W = 30;
    const H = 18;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    // Forma: dos o tres manchas elípticas juntas
    const blobs = [[15, 9, 12, 7], [9 + v * 3, 8, 7, 5], [21 - v * 2, 10, 7, 5]];
    const inside = (x, y) => blobs.some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!inside(x + 0.5, y + 0.5)) continue;
        const edge = !inside(x - 0.5, y + 0.5) || !inside(x + 1.5, y + 0.5) || !inside(x + 0.5, y - 0.5) || !inside(x + 0.5, y + 1.5);
        g.fillStyle = edge ? 'rgba(170, 215, 245, 0.75)' : 'rgba(70, 150, 220, 0.45)';
        g.fillRect(x, y, 1, 1);
      }
    }
    // Brillos
    g.fillStyle = 'rgba(235, 248, 255, 0.85)';
    g.fillRect(10 + v, 6, 4, 1);
    g.fillRect(18 - v, 11, 2, 1);
    scene.textures.addCanvas(key, c);
  }
}

export const WaterTrailMethods = {
  // Al crear la escena y al empezar cada partida.
  resetWaterTrails() {
    if (!this._puddleLayer) {
      buildPuddleTextures(this);
      this._puddleLayer = this.add.layer().setDepth(PUDDLE_DEPTH);
      this._puddlePool = [];
      this._puddles = [];
    }
    this._puddles.forEach(p => this.releasePuddle(p));
    this._puddles.length = 0;
    this._waterSlowMult = 1;
    if (this._waterFx) this._waterFx.clear();
  },

  acquirePuddle(x, y) {
    let img = this._puddlePool.pop();
    const frame = `water_puddle_${Math.floor(Math.random() * PUDDLE_VARIANTS)}`;
    if (!img) {
      img = this.add.image(x, y, frame);
      this._puddleLayer.add(img);
    } else {
      img.setTexture(frame).setPosition(x, y).setVisible(true);
    }
    img.setAlpha(1).setFlipX(Math.random() < 0.5).setScale(0.85 + Math.random() * 0.3);
    return img;
  },

  releasePuddle(p) {
    if (!p.img) return;
    p.img.setVisible(false);
    this._puddlePool.push(p.img);
    p.img = null;
  },

  // Charco suelto en (x, y) (también lo usan los jefes: gotas y cubos de agua).
  // opts: life (segundos), scale. Devuelve el charco o null si se ha llegado al tope.
  spawnPuddle(x, y, opts = {}) {
    if (!this._puddles || this._puddles.length >= MAX_PUDDLES) return null;
    const p = { x, y, life: opts.life ?? WATER_TRAIL.life, fade: 0, img: null, r2: 0 };
    p.img = this.acquirePuddle(x, y);
    if (opts.scale) p.img.setScale(opts.scale);
    const r = WATER_TRAIL.radius * (opts.scale || 1);
    p.r2 = r * r;
    this._puddles.push(p);
    return p;
  },

  // Desde updateEnemies: el limpiador suelta un charco cada `every` px recorridos.
  // footY: distancia del centro del sprite a los pies (donde va la fregona).
  // opts (jefes): { scale, every, length, life } en lugar de los de WATER_TRAIL.
  dropWaterTrail(enemy, eData, footY = 18, opts = null) {
    const T = opts ? { ...WATER_TRAIL, ...opts } : WATER_TRAIL;
    if (eData.trailX == null) {
      eData.trailX = enemy.x;
      eData.trailY = enemy.y;
      eData.trailDist = 0;
      eData.puddles = [];
      return;
    }
    const dx = enemy.x - eData.trailX;
    const dy = enemy.y - eData.trailY;
    eData.trailX = enemy.x;
    eData.trailY = enemy.y;
    eData.trailDist += Math.sqrt(dx * dx + dy * dy);
    if (eData.trailDist < T.every) return;
    eData.trailDist = 0;
    // A los pies (donde está la fregona)
    const p = this.spawnPuddle(enemy.x + (Math.random() - 0.5) * 6, enemy.y + footY, opts ? { scale: T.scale, life: T.life } : {});
    if (!p) return;
    eData.puddles.push(p);
    // Rastro demasiado largo: el charco más antiguo de este limpiador empieza a secarse.
    const maxCount = Math.max(1, Math.round(T.length / T.every));
    while (eData.puddles.length > maxCount) {
      const old = eData.puddles.shift();
      if (old.fade <= 0) old.fade = FADE_TIME;
    }
  },

  // Cada frame: los charcos se secan y, si el jugador pisa alguno, va más lento.
  updateWaterTrails(dt) {
    const list = this._puddles;
    if (!list) return;
    this._puddleLayer.setVisible(!this.inCraDimension);
    let wet = false;
    const px = this.player.x;
    const py = this.player.y + 18; // los pies del jugador
    const r2 = WATER_TRAIL.radius * WATER_TRAIL.radius; // charcos sin tamaño propio
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0 && p.fade <= 0) p.fade = FADE_TIME;
      if (p.fade > 0) {
        p.fade -= dt;
        if (p.fade <= 0) {
          this.releasePuddle(p);
          list[i] = list[list.length - 1];
          list.pop();
          continue;
        }
        p.img.setAlpha(p.fade / FADE_TIME);
      }
      if (!wet && !this.inCraDimension && p.fade <= 0) {
        const dx = px - p.x;
        const dy = (py - p.y) * 1.6; // el charco es más ancho que alto
        if (dx * dx + dy * dy <= (p.r2 || r2)) wet = true;
      }
    }
    this._waterSlowMult = wet ? WATER_TRAIL.slowMult : 1;
    this.playerIsWet = wet; // las descargas del Técnico de limpieza hacen el doble si pisas agua
    this.drawWaterSplash(wet);
  },

  // Salpicaduras a los pies mientras se pisa agua.
  drawWaterSplash(wet) {
    if (!this._waterFx) this._waterFx = this.add.graphics();
    const g = this._waterFx;
    g.clear();
    if (!wet) return;
    const t = this.time.now / 1000;
    const x = this.player.x;
    const y = this.player.y + 21;
    g.setDepth(this.player.depth + 1);
    const k = (t * 3) % 1;
    g.lineStyle(1, 0xbfe3ff, 0.8 * (1 - k));
    g.strokeEllipse(x, y, 14 + 16 * k, 5 + 5 * k);
    g.fillStyle(0xdff2ff, 0.9);
    for (let i = 0; i < 3; i++) {
      const a = t * 7 + i * 2.1;
      g.fillRect(Math.round(x + Math.cos(a) * 9), Math.round(y - 3 - Math.abs(Math.sin(a * 1.3)) * 5), 1, 1);
    }
  }
};
