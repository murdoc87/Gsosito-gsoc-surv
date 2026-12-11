// @ts-nocheck
// Ataque Tamper: rayos que caen del cielo sobre enemigos al azar.
// Evolución: Ataque estático (Tamper MAX + Cafeína; antes "Tormenta Eléctrica", mismo id 'tormenta'):
// al andar te cargas de estática y, al llenarte, ¡DESCARGA!: arcos a los enemigos de alrededor que
// saltan en cadena. Quieto no se carga (premia moverse). Los rayos del Tamper siguen cayendo.
import Phaser from '../phaser.js?v=204';
import { AudioSys } from '../audio.js?v=204';
import { getWeaponDamageMult } from './damage.js?v=204';
import { AUTO_AIM } from '../scenes/systems/enemies.js?v=204';
import { getWorldEntityDepth } from '../utils.js?v=204';

const ICON = '🌩️';

// Ataque estático (10/12/2026):
//   chargeDist  px andando para cargarse del todo (× cadencia: Cafeína, ZDRINK...)
//   radius      alcance de la descarga (× Sentidos) · targets: enemigos a los que va un arco
//   damageMult  daño de cada arco = rayo Tamper × damageMult
//   jumps / jumpRange / jumpMult: cada arco salta a `jumps` enemigos más cerca con ×jumpMult
export const STATIC = { chargeDist: 500, radius: 260, targets: 12, damageMult: 1.5, jumps: 2, jumpRange: 110, jumpMult: 0.6 };
const STATIC_HALO = 0x7c3aed;
const STATIC_CORE = 0xf5f3ff;

// Solo caen sobre enemigos a menos de TAMPER_RANGE px del jugador (más o menos la pantalla). Antes
// elegía al azar entre TODOS los del mapa y muchos rayos caían lejos, fuera de la pantalla.
const TAMPER_RANGE = 420;

// Rayo quebrado de (x1, y1) a (x2, y2): trazo ancho de halo y trazo fino brillante encima.
// (También lo usa la Porra de Alta Tensión, evolución de la Defensa: weapons/baton.js.)
export function drawBolt(g, x1, y1, x2, y2, haloColor, coreColor, jitter = 14) {
  const segs = 5;
  [[5, haloColor, 0.45], [2.5, coreColor, 0.98]].forEach(([width, color, alpha]) => {
    g.lineStyle(width, color, alpha);
    g.beginPath();
    g.moveTo(x1, y1);
    for (let s = 1; s < segs; s++) {
      const t = s / segs;
      g.lineTo(Phaser.Math.Linear(x1, x2, t) + Phaser.Math.Between(-jitter, jitter), Phaser.Math.Linear(y1, y2, t));
    }
    g.lineTo(x2, y2);
    g.strokePath();
  });
}

function fireTamperAttack(scene, st, enemies) {
  const tp = st.tamper;
  const alive = [];
  const px = scene.player.x;
  const py = scene.player.y;
  const maxSq = TAMPER_RANGE * TAMPER_RANGE;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.active) continue;
    const d = e.getData('enemy');
    if (!d || d.hp <= 0) continue;
    const dx = e.x - px;
    const dy = e.y - py;
    if (dx * dx + dy * dy <= maxSq) alive.push(e);
  }
  if (alive.length === 0) return;

  const targetCount = Math.min(alive.length, Math.max(1, tp.targets || 1));
  // Cada rayo, con probabilidad AUTO_AIM.priorityChance, cae sobre un jefe o dorado en pantalla
  // (systems/enemies.js); el resto, al azar como siempre (sin repetir objetivo).
  const priority = scene.findPriorityTargets(enemies, AUTO_AIM.tamperRange, scene.player.x, scene.player.y);
  const pool = Phaser.Utils.Array.Shuffle(alive);
  const chosen = [];
  for (let i = 0; i < targetCount; i++) {
    const free = priority.filter(e => !chosen.includes(e));
    if (free.length && Math.random() < AUTO_AIM.priorityChance) { chosen.push(free[0]); continue; }
    const next = pool.find(e => !chosen.includes(e));
    if (next) chosen.push(next);
  }
  const finalDmg = Math.max(1, Math.round((tp.damage || 32) * getWeaponDamageMult(st, 'ranged')));
  const halo = 0x0284c7;
  const core = 0x38bdf8;

  const g = scene.tamperFxGraphics;
  if (g) {
    g.clear();
    chosen.forEach(target => {
      const groundY = target.y + 4;
      drawBolt(g, target.x + Phaser.Math.Between(-26, 26), target.y - 240, target.x, groundY, halo, core);
      g.fillStyle(0xe0f2fe, 0.95);
      g.fillCircle(target.x, groundY, 7);
      g.lineStyle(2, core, 0.85);
      g.strokeEllipse(target.x, groundY + 2, 24, 10);
    });
    scene.time.delayedCall(140, () => {
      if (scene.tamperFxGraphics) scene.tamperFxGraphics.clear();
    });
  }

  chosen.forEach(target => { if (target.active) scene.damageEnemy(target, finalDmg); });

  AudioSys.tamperZap();
}

// ¡DESCARGA ESTÁTICA!: arcos desde el jugador a los enemigos cercanos, y cada uno salta a otros.
function fireStaticDischarge(scene, st, enemies) {
  const tp = st.tamper;
  const p = scene.player;
  const area = st.areaMult || 1;
  const px = p.x;
  const py = p.y - 6;
  const dmg = Math.max(1, Math.round((tp.damage || 32) * getWeaponDamageMult(st, 'ranged') * STATIC.damageMult));
  const jumpDmg = Math.max(1, Math.round(dmg * STATIC.jumpMult));
  const { targets } = scene.findNearestEnemies(enemies, STATIC.targets, STATIC.radius * area, px, py);
  // Saltos: se calculan ANTES de hacer daño (al morir, un enemigo se desactiva).
  const hit = new Set(targets);
  const jumps = [];
  targets.forEach(t => {
    const near = scene.findNearestEnemies(enemies, STATIC.jumps + 3, STATIC.jumpRange * area, t.x, t.y).targets;
    let n = 0;
    for (const o of near) {
      if (n >= STATIC.jumps || hit.has(o)) continue;
      hit.add(o);
      jumps.push([t, o]);
      n++;
    }
  });
  // Efecto: destello, onda violeta y arcos quebrados.
  const g = scene.add.graphics().setDepth(getWorldEntityDepth(p.y, 12001));
  targets.forEach(t => drawBolt(g, px, py, t.x, t.y, STATIC_HALO, STATIC_CORE, 12));
  jumps.forEach(([a, b]) => drawBolt(g, a.x, a.y, b.x, b.y, STATIC_HALO, STATIC_CORE, 8));
  targets.concat(jumps.map(j => j[1])).forEach(t => {
    g.fillStyle(0xf5f3ff, 0.9);
    g.fillCircle(t.x, t.y, 6);
  });
  scene.tweens.add({ targets: g, alpha: 0, duration: 260, delay: 60, onComplete: () => g.destroy() });
  const flash = scene.add.circle(px, py, 26, 0xddd6fe, 0.8).setDepth(getWorldEntityDepth(p.y, 12002));
  scene.tweens.add({ targets: flash, scale: 2.2, alpha: 0, duration: 220, onComplete: () => flash.destroy() });
  const wave = scene.add.circle(px, p.y + 14, 10).setStrokeStyle(3, 0xa78bfa, 0.9).setDepth(getWorldEntityDepth(p.y, -3));
  scene.tweens.add({ targets: wave, scale: (STATIC.radius * area) / 10, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => wave.destroy() });
  scene.cameras.main.shake(110, 0.004);
  scene.addFloatingText(p.x, p.y - 34, '⚡ ¡DESCARGA ESTÁTICA!', '#c4b5fd');

  targets.forEach(t => { if (t.active) scene.damageEnemy(t, dmg); });
  jumps.forEach(([, t]) => { if (t.active) scene.damageEnemy(t, jumpDmg); });
  AudioSys.tamperZap();
}

// Carga estática: anillo violeta a los pies que se llena y chispas que crecen con la carga.
function drawStaticCharge(scene, k) {
  let g = scene._staticGfx;
  if (!g) {
    g = scene._staticGfx = scene.add.graphics();
    // Si el Tamper deja de actualizarse (fin de partida, pausa, o la Alta Tensión se lo queda),
    // el anillo se oculta solo.
    scene.events.on('postupdate', () => {
      if (g.visible && scene.time.now - (scene._staticDrawnAt || 0) > 120) g.clear().setVisible(false);
    });
  }
  scene._staticDrawnAt = scene.time.now;
  const p = scene.player;
  const x = p.x;
  const y = p.y + 20;
  g.clear().setVisible(true).setDepth(getWorldEntityDepth(p.y, -2));
  g.lineStyle(3, 0x4c1d95, 0.45);
  g.strokeEllipse(x, y, 52, 20);
  if (k > 0) {
    // Arco de la carga (elipse aplanada, por puntos).
    const pts = [];
    const steps = Math.max(2, Math.round(40 * k));
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + (i / steps) * Math.PI * 2 * k;
      pts.push({ x: x + Math.cos(a) * 26, y: y + Math.sin(a) * 10 });
    }
    g.lineStyle(3, k >= 0.999 ? 0xf5f3ff : 0xa78bfa, 0.95);
    g.strokePoints(pts, false);
  }
  // Chispas alrededor del cuerpo: más y más largas cuanta más carga.
  const sparks = Math.floor(k * 5);
  for (let i = 0; i < sparks; i++) {
    if (Math.random() > 0.55) continue;
    const a = Math.random() * Math.PI * 2;
    const r = 12 + Math.random() * 8;
    const sx = x + Math.cos(a) * r;
    const sy = p.y - 2 + Math.sin(a) * r * 1.2;
    const len = 4 + k * 8;
    g.lineStyle(1.5, Math.random() < 0.5 ? 0xc4b5fd : 0xf5f3ff, 0.9);
    g.lineBetween(sx, sy, sx + (Math.random() - 0.5) * len, sy + (Math.random() - 0.5) * len);
  }
}

// Quita el anillo de la carga (al empezar o terminar la partida: systems/run.js).
export function clearStaticCharge(scene) {
  if (scene._staticGfx) scene._staticGfx.clear().setVisible(false);
  scene._staticLast = null;
}

export const TAMPER = {
  kind: 'ranged',
  id: 'tamper',
  name: 'Ataque Tamper',
  icon: ICON,

  initStats: () => ({
    tamper: { enabled: false, level: 0, cooldown: 3.0, targets: 1, damage: 32, timer: 0 }
  }),
  isActive: (p) => Boolean(p.tamper?.enabled),
  // Inventario (tienda, data/shop.js → perm_amount): +n proyectiles/unidades al activarse el arma.
  amount: (p, n) => { p.tamper.targets = Math.min(8, (p.tamper.targets || 1) + n); },

  upgrades: [
    {
      id: 'tamper_attack',
      activator: true,
      maxLevel: 1,
      icon: ICON,
      title: 'Ataque Tamper',
      desc: 'Cada 3s cae un rayo del cielo sobre 1 enemigo aleatorio',
      requires: (p) => !p.tamper?.enabled,
      apply: (p) => {
        Object.assign(p.tamper, { enabled: true, level: 1, cooldown: 3.0, targets: 1, damage: 32, timer: 0.25 });
      }
    },
    {
      id: 'tamper_cd',
      maxLevel: 5,
      icon: ICON,
      title: 'Pulso Tamper',
      desc: '−0,35 s entre rayos de Ataque Tamper',
      requires: (p) => Boolean(p.tamper?.enabled) && (p.tamper.cooldown || 3.0) > 1.0,
      apply: (p) => { p.tamper.cooldown = Math.max(1.0, Number(((p.tamper.cooldown || 3.0) - 0.35).toFixed(3))); }
    },
    {
      id: 'tamper_targets',
      maxLevel: 5,
      icon: ICON,
      title: 'Arco Tamper',
      desc: '+1 enemigo aleatorio golpeado por Ataque Tamper',
      requires: (p) => Boolean(p.tamper?.enabled) && (p.tamper.targets || 1) < 8,
      apply: (p) => { p.tamper.targets = Math.min(8, (p.tamper.targets || 1) + 1); }
    },
    {
      id: 'tamper_dmg',
      maxLevel: 5,
      icon: ICON,
      title: 'Voltaje Tamper',
      desc: '+10 de daño a los rayos de Ataque Tamper',
      requires: (p) => Boolean(p.tamper?.enabled),
      apply: (p) => { p.tamper.damage = (p.tamper.damage || 32) + 10; }
    }
  ],

  // Velo del hueco en el HUD (systems/hud.js): con la EVO, lo que falta para la descarga.
  hudCooldown(scene, st) {
    if (!st?.evolved?.tamper) return 0;
    return Math.max(0, 1 - (st.tamper.static || 0));
  },

  update(scene, st, dt, rate, enemies) {
    const tp = st.tamper;
    tp.timer = (tp.timer ?? 0) - dt * rate;
    if (tp.timer <= 0) {
      tp.timer = tp.cooldown || 3.0;
      fireTamperAttack(scene, st, enemies);
    }
    if (!st.evolved?.tamper) return;
    // Ataque estático: se carga con lo que andas (no con empujones ni teletransportes grandes).
    const p = scene.player;
    const last = scene._staticLast;
    if (last) {
      const moved = Math.hypot(p.x - last.x, p.y - last.y);
      if (moved < 40) tp.static = Math.min(1, (tp.static || 0) + (moved * rate) / STATIC.chargeDist);
    }
    scene._staticLast = { x: p.x, y: p.y };
    if (tp.static >= 1) {
      const { targets } = scene.findNearestEnemies(enemies, 1, STATIC.radius * (st.areaMult || 1), p.x, p.y);
      // Llena y sin nadie cerca: espera cargada hasta que haya a quien darle.
      if (targets.length) {
        tp.static = 0;
        fireStaticDischarge(scene, st, enemies);
      }
    }
    drawStaticCharge(scene, tp.static || 0);
  },

  evolution: {
    id: 'tormenta', // (se llamaba Tormenta Eléctrica; el id se queda para los logros y partidas guardadas)
    name: 'Ataque estático',
    icon: '⚡',
    desc: `Al andar te <strong>cargas de estática</strong> (quieto, no). Al llenarte, <strong>¡DESCARGA!</strong>: arcos a ${STATIC.targets} enemigos cercanos con el ${Math.round(STATIC.damageMult * 100)} % del daño del rayo, que <strong>saltan en cadena</strong> a ${STATIC.jumps} más cada uno.`,
    passive: 'global_firerate', // Cafeína
    apply: () => {}
  }
};
