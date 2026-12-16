// @ts-nocheck
// OBJETOS ROMPIBLES DEL MAPA (15/12/2026; datos en data/breakables.js), como las antorchas de Vampire
// Survivors. Van en su propio grupo de física (no son enemigos: la IA no los recorre):
//   · Están repartidos por el mapa: aparecen siempre FUERA DE LA VISTA (nunca delante del jugador).
//   · Los rompe cualquier proyectil del jugador (overlap con this.projectiles), la bomba y los golpes de
//     las armas de cuerpo a cuerpo y de área (breakBreakablesInRadius). Pisarlos NO los rompe.
//   · Las armas que apuntan (findNearestEnemies / pickAimTargets, systems/enemies.js) los eligen PRIMERO
//     si hay uno a tiro y en pantalla; los que pegan con damageEnemy (combat.js) también los rompen.
// Al romperse sueltan un objeto (BREAKABLES.drops) y saltan unos trozos (systems/deathFx.js).
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { AudioSys } from '../../audio.js?v=224';
import { getWorldEntityDepth, setDepthIfChanged } from '../../utils.js?v=224';
import { BREAKABLES } from '../../data/breakables.js?v=224';

// Colores de los trozos al romperse, por dibujo.
const PIECES = {
  brk_bin: [0x15803d, 0x22c55e, 0x14532d, 0xd1d5db],
  brk_ext: [0xdc2626, 0xf87171, 0x1f2937, 0xe5e7eb],
  brk_lantern: [0xf59e0b, 0xfde68a, 0x78350f, 0x1f2937]
};

export const BreakableMethods = {
  // Grupo de física y su choque con los proyectiles (una sola vez: la escena no se reinicia).
  ensureBreakables() {
    if (!this._brkGroup) {
      this._brkGroup = this.physics.add.staticGroup();
      this.physics.add.overlap(this.projectiles, this._brkGroup, (proj, brk) => {
        if (proj.active && brk.active) this.breakBreakable(brk);
      }, null, this);
    }
    if (!this._brkList) this._brkList = [];
    return this._brkList;
  },

  // Cada frame (desde update): reparto inicial, aparición fuera de la vista y limpieza de los lejanos.
  updateBreakables(dt) {
    const list = this.ensureBreakables();
    if (this.inCraDimension || this.levelCleared) return;
    const B = BREAKABLES;
    // Al empezar (y al salir de la sala CRA): ya hay unos cuantos repartidos.
    if (!this._brkSeeded) {
      this._brkSeeded = true;
      for (let i = 0; i < (B.initial || 0); i++) this.spawnBreakable();
    }
    // Aparición: cada `every` s, con probabilidad chance × Suerte.
    this._brkT = (this._brkT ?? B.every) - dt;
    if (this._brkT <= 0) {
      this._brkT = B.every;
      const luck = this.player.getData('stats')?.luck || 1;
      if (Math.random() < B.chance * luck) this.spawnBreakable();
    }
    // Los que se han quedado muy lejos desaparecen (fuera de la vista: no se nota).
    const p = this.player;
    const far2 = B.farDist * B.farDist;
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      if (!b.active) { list.splice(i, 1); continue; }
      if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 > far2) this.removeBreakable(b);
    }
  },

  // ¿(x, y) queda fuera de la pantalla (con margen)? Se calcula desde el jugador (la cámara lo sigue), así
  // vale también en el primer fotograma, antes de que la cámara se coloque.
  isOutOfPlayerView(x, y, margin = 0) {
    const cam = this.cameras.main;
    const halfW = cam.width / (2 * (cam.zoom || 1)) + margin;
    const halfH = cam.height / (2 * (cam.zoom || 1)) + margin;
    return Math.abs(x - this.player.x) > halfW || Math.abs(y - this.player.y) > halfH;
  },

  spawnBreakable() {
    const list = this.ensureBreakables();
    const B = BREAKABLES;
    const p = this.player;
    if (list.length >= B.max) return; // tope: no aparecen más hasta que se rompa o se aleje alguno
    const tex = B.art[this.mapTheme] || B.art.city;
    if (!this.hasValidTexture(tex)) return;
    // Un sitio libre de obstáculos y FUERA DE LA VISTA (si no se encuentra, esta vez no aparece).
    let spot = null;
    for (let i = 0; i < 8 && !spot; i++) {
      const s = this.findFreeSpot ? this.findFreeSpot(p.x, p.y, B.minDist, B.maxDist, 18, 10) : { x: p.x + B.minDist, y: p.y };
      if (this.isOutOfPlayerView(s.x, s.y, B.viewMargin || 0)) spot = s;
    }
    if (!spot) return;
    const b = this._brkGroup.create(spot.x, spot.y, tex);
    b.setDepth(getWorldEntityDepth(spot.y));
    b.setScale(B.scale || 1);
    b.refreshBody();
    // Datos con forma de enemigo (las armas que apuntan leen 'enemy'); damageEnemy lo reconoce y lo rompe.
    b.setData('enemy', { hp: 1, maxHp: 1, isBreakable: true, type: 'breakable' });
    b.setData('brkTex', tex);
    list.push(b);
  },

  // Lo rompe: trozos, sonido y su objeto.
  breakBreakable(b) {
    if (!b || !b.active) return;
    const x = b.x;
    const y = b.y;
    const tex = b.getData('brkTex');
    this.removeBreakable(b);
    this.burstPixels?.(x, y - 4, PIECES[tex] || [0xffffff, 0x94a3b8], { speed: [60, 140], up: 80, life: [0.35, 0.6], size: [2, 3] }, 12);
    AudioSys.batonHit();
    this.dropBreakableLoot(x, y);
  },

  removeBreakable(b) {
    const list = this._brkList;
    if (list) {
      const i = list.indexOf(b);
      if (i >= 0) list.splice(i, 1);
    }
    this.tweens.killTweensOf(b);
    b.destroy();
  },

  // Objeto sorteado con peso (BREAKABLES.drops); la Suerte sube el peso de los marcados con luck.
  dropBreakableLoot(x, y) {
    const st = this.player.getData('stats');
    const luck = st?.luck || 1;
    const lvl = st?.level || 1;
    const drops = BREAKABLES.drops.filter(d => !d.minLevel || lvl >= d.minLevel);
    const weights = drops.map(d => d.weight * (d.luck ? luck : 1));
    let r = Math.random() * weights.reduce((s, w) => s + w, 0);
    let pick = drops[drops.length - 1];
    for (let i = 0; i < drops.length; i++) {
      r -= weights[i];
      if (r < 0) { pick = drops[i]; break; }
    }
    if (pick.type === 'scrap_chapa') {
      const tex = this.resolveCustomOrFallbackTexture('chapa', 'chapa_fallback');
      const size = pick.big ? 24 : 16;
      const s = this.gems.create(x, y, tex).setDepth(getWorldEntityDepth(y, -5)).setDisplaySize(size, size);
      s.setData('gem', { type: 'scrap_chapa', value: pick.value, source: 'extra' });
      return;
    }
    if (!this.hasValidTexture(pick.tex)) return;
    const item = this.gems.create(x, y, pick.tex).setDepth(getWorldEntityDepth(y, -5));
    item.setData('gem', { type: pick.type, value: 0 });
  },

  // La bomba los rompe todos (los que estén en pantalla).
  breakBreakablesOnScreen() {
    const list = this._brkList;
    if (!list || !list.length) return;
    const v = this.cameras.main.worldView;
    [...list].forEach(b => { if (b.active && v.contains(b.x, b.y)) this.breakBreakable(b); });
  },

  // Golpe de un arma de cuerpo a cuerpo o de área (Defensa, puño, Voceo, drones, PCI, Tamper, explosión de
  // la torreta...): rompe los que estén a `r` px de (x, y). filter(b) opcional (p. ej. el arco de la Defensa).
  breakBreakablesInRadius(x, y, r, filter = null) {
    const list = this._brkList;
    if (!list || !list.length) return;
    const r2 = (r + 10) * (r + 10); // + medio cuerpo del objeto
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      if (b && b.active && (b.x - x) ** 2 + (b.y - y) ** 2 <= r2 && (!filter || filter(b))) this.breakBreakable(b);
    }
  },

  // El más cercano a (px, py) dentro de maxRange y EN PANTALLA (el autoapuntado lo elige primero:
  // systems/enemies.js → findNearestEnemies).
  findNearestBreakable(maxRange, px, py) {
    const list = this._brkList;
    if (!list || !list.length || this.inCraDimension) return null;
    let best = null;
    let bestD = maxRange * maxRange;
    for (const b of list) {
      if (!b.active || this.isOutOfPlayerView(b.x, b.y, -8)) continue;
      const d = (b.x - px) ** 2 + (b.y - py) ** 2;
      if (d <= bestD) { bestD = d; best = b; }
    }
    return best;
  },

  // Al empezar o terminar la partida y al entrar en la sala CRA.
  clearBreakables() {
    const list = this._brkList;
    if (list) [...list].forEach(b => this.removeBreakable(b));
    this._brkT = BREAKABLES.every;
    this._brkSeeded = false; // se vuelven a repartir en el siguiente fotograma de juego
  }
};
