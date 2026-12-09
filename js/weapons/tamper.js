// @ts-nocheck
// Ataque Tamper: rayos que caen del cielo sobre enemigos al azar.
// Evolución: Tormenta Eléctrica (Tamper MAX + Cafeína): cada rayo salta en cadena a enemigos cercanos.
import Phaser from '../phaser.js?v=165';
import { AudioSys } from '../audio.js?v=165';
import { getWeaponDamageMult } from './damage.js?v=165';
import { AUTO_AIM } from '../scenes/systems/enemies.js?v=165';

const ICON = '🌩️';

// Tormenta Eléctrica: a cuántos enemigos salta cada rayo, a qué distancia y con qué daño.
const CHAIN = { jumps: 3, range: 120, damageMult: 0.7 };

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

  const evolved = Boolean(st.evolved?.tamper);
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
  const halo = evolved ? 0x7c3aed : 0x0284c7;
  const core = evolved ? 0xede9fe : 0x38bdf8;

  // Saltos de la Tormenta Eléctrica: se calculan ANTES de hacer daño (al morir, un enemigo se desactiva).
  const chains = [];
  if (evolved) {
    chosen.forEach(target => {
      const { targets } = scene.findNearestEnemies(enemies, CHAIN.jumps + 1, CHAIN.range * (st.areaMult || 1), target.x, target.y);
      targets.forEach(t => { if (t !== target) chains.push([target, t]); });
    });
  }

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
    chains.forEach(([from, to]) => drawBolt(g, from.x, from.y, to.x, to.y, halo, core, 8));
    scene.time.delayedCall(evolved ? 180 : 140, () => {
      if (scene.tamperFxGraphics) scene.tamperFxGraphics.clear();
    });
  }

  chosen.forEach(target => { if (target.active) scene.damageEnemy(target, finalDmg); });
  const chainDmg = Math.max(1, Math.round(finalDmg * CHAIN.damageMult));
  chains.forEach(([, to]) => { if (to.active) scene.damageEnemy(to, chainDmg); });

  AudioSys.tamperZap();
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

  update(scene, st, dt, rate, enemies) {
    const tp = st.tamper;
    tp.timer = (tp.timer ?? 0) - dt * rate;
    if (tp.timer <= 0) {
      tp.timer = tp.cooldown || 3.0;
      fireTamperAttack(scene, st, enemies);
    }
  },

  evolution: {
    id: 'tormenta',
    name: 'Tormenta Eléctrica',
    icon: '⛈️',
    desc: `Cada rayo Tamper <strong>salta en cadena a ${CHAIN.jumps} enemigos cercanos</strong> con el ${Math.round(CHAIN.damageMult * 100)} % de su daño.`,
    passive: 'global_firerate', // Cafeína
    apply: () => {}
  }
};
