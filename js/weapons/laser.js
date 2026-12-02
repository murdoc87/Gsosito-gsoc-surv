// @ts-nocheck
// Láser Táctico: arma inicial. Dispara al enemigo más cercano (uno por cada proyectil).
// Evolución: Rayo Omega Solar (Láser MAX + Domo-Fish NV.5). Consume el Domo-Fish.
import Phaser from '../phaser.js?v=79';
import { AudioSys } from '../audio.js?v=79';
import { getWorldEntityDepth } from '../utils.js?v=79';
import { getWeaponDamageMult } from './damage.js?v=79';

const ICON = '🔴';

// Láser básico: un disparo hacia cada uno de los enemigos más cercanos (hasta projectileCount);
// si hay menos enemigos que disparos, los sobrantes se abren en abanico.
function fireBasicLaser(scene, st, enemies) {
  const player = scene.player;
  const maxLaserRange = 285;
  const count = st.weapon.projectileCount;
  const { targets } = scene.findNearestEnemies(enemies, count, maxLaserRange, player.x, player.y);
  if (targets.length === 0) return;

  const globalDmg = getWeaponDamageMult(st, 'ranged');
  const primaryTarget = targets[0];
  const primaryAngle = Phaser.Math.Angle.Between(player.x, player.y - 8, primaryTarget.x, primaryTarget.y);
  player.setFlipX(Math.cos(primaryAngle) < 0);
  const spread = 0.14;
  const finalLaserDmg = Math.max(1, Math.round(st.weapon.damage * globalDmg));

  for (let i = 0; i < count; i++) {
    let angle;
    if (i < targets.length) {
      const assignedEnemy = targets[i];
      angle = Phaser.Math.Angle.Between(player.x, player.y - 8, assignedEnemy.x, assignedEnemy.y);
    } else {
      const overflowIdx = i - targets.length;
      angle = primaryAngle + (overflowIdx + 1) * spread * (overflowIdx % 2 === 0 ? 1 : -1);
    }
    scene.spawnPlayerProjectile('laser', angle, st.weapon.projectileSpeed, getWorldEntityDepth(player.y, 6000), finalLaserDmg, st.weapon.pierce, 900);
  }
  AudioSys.shoot();
}

// Rayo Omega Solar: anillo giratorio de plasma + ráfaga concentrada al enemigo más cercano.
function fireFusedLasers(scene, st, enemies) {
  const player = scene.player;
  const globalDmg = getWeaponDamageMult(st, 'ranged');
  const df = st.domoFish || {};
  const wp = st.weapon || {};

  const ringRays = Math.min(8, Math.max(4, Math.round(((df.rays || 4) + 1) * 0.52)));
  const step = (Math.PI * 2) / ringRays;
  const ringOffset = st.fusionRingOffset || 0;
  const combinedBaseDmg = Math.max(
    15,
    Math.round(((wp.damage || 18) * 0.62 + (df.baseDamage || 16) * 0.64) * globalDmg)
  );
  const pierce = Math.max(1, Math.min(3, Math.round(((wp.pierce || 1) + (df.pierce || 2)) * 0.5)));
  const speed = Math.max(255, Math.min(330, (wp.projectileSpeed || 320) * 0.88));

  for (let i = 0; i < ringRays; i++) {
    const angle = ringOffset + i * step;
    scene.spawnPlayerProjectile('fusion_laser', angle, speed, getWorldEntityDepth(player.y, 6010), combinedBaseDmg, pierce, 1050, { scale: 0.95, isFusion: true });
  }
  st.fusionRingOffset = ringOffset + step * 0.5;

  // Solo hace falta el más cercano: se busca sin filtrar ni ordenar la lista entera.
  const { targets } = scene.findNearestEnemies(enemies, 1, 295, player.x, player.y);
  if (targets.length > 0) {
    const primary = targets[0];
    const baseAngle = Phaser.Math.Angle.Between(player.x, player.y - 8, primary.x, primary.y);
    player.setFlipX(Math.cos(baseAngle) < 0);

    const extraCount = Math.min(3, Math.max(1, Math.round((wp.projectileCount || 1) * 0.6)));
    const spread = 0.18;
    for (let j = 0; j < extraCount; j++) {
      const aimAngle = baseAngle + (j - (extraCount - 1) / 2) * spread;
      scene.spawnPlayerProjectile('fusion_laser', aimAngle, speed * 1.02, getWorldEntityDepth(player.y, 6015),
        Math.round(combinedBaseDmg * 0.85), Math.min(3, pierce), 920, { isFusion: true });
    }
  }
  AudioSys.fusionShoot();
}

export const LASER = {
  kind: 'ranged',
  id: 'laser',
  name: 'Láser Táctico',
  icon: ICON,
  // Arma inicial de los personajes con startingWeapon: 'laser' (data/characters.js). Los demás
  // pueden conseguirlo en el ticket como un arma más.

  initStats: () => ({
    // enabled: lo activa getDefaultStats() según el personaje, o la mejora 'laser' del ticket.
    weapon: { enabled: false, damage: 18, cooldown: 1, timer: 0, projectileSpeed: 350, projectileCount: 1, pierce: 1 },
    fusionActive: false,
    fusionTimer: 0,
    fusionCooldown: 1.28,
    fusionRingOffset: 0
  }),
  isActive: (p) => Boolean(p.weapon?.enabled),

  upgrades: [
    {
      id: 'laser',
      activator: true,
      maxLevel: 1,
      icon: ICON,
      title: 'Láser Táctico',
      desc: 'Dispara un láser al enemigo más cercano cada segundo',
      requires: (p) => !p.weapon?.enabled,
      apply: (p) => {
        p.weapon.enabled = true;
        p.weapon.timer = 0.3;
      }
    },
    {
      id: 'firerate',
      maxLevel: 5,
      icon: ICON,
      title: 'Overclocking',
      desc: 'Aumenta cadencia de disparo del láser básico',
      requires: (p) => Boolean(p.weapon?.enabled) && !p.fusionActive,
      apply: (p) => { p.weapon.cooldown *= 0.78; }
    },
    {
      id: 'damage',
      maxLevel: 5,
      icon: ICON,
      title: 'Alta Potencia',
      desc: 'Aumenta daño base del láser básico',
      requires: (p) => Boolean(p.weapon?.enabled) && !p.fusionActive,
      apply: (p) => { p.weapon.damage = Math.round(p.weapon.damage * 1.32); }
    },
    {
      id: 'multishot',
      maxLevel: 4,
      icon: ICON,
      title: 'Bi-Spectrum',
      desc: '+1 disparo láser simultáneo',
      requires: (p) => Boolean(p.weapon?.enabled) && !p.fusionActive,
      apply: (p) => { p.weapon.projectileCount += 1; }
    },
    {
      id: 'pierce',
      maxLevel: 4,
      icon: ICON,
      title: 'Láser Perforante',
      desc: 'Cada láser básico atraviesa +1 enemigo',
      requires: (p) => Boolean(p.weapon?.enabled) && !p.fusionActive,
      apply: (p) => { p.weapon.pierce += 1; }
    }
  ],

  update(scene, st, dt, rate, enemies) {
    if (st.fusionActive) {
      st.fusionTimer = (st.fusionTimer ?? 0) - dt;
      if (st.fusionTimer <= 0) {
        const effectiveCd = Math.max(0.72, (st.fusionCooldown || 1.28) * Math.max(0.75, Math.min(1.2, st.weapon.cooldown)));
        st.fusionTimer = effectiveCd / rate;
        fireFusedLasers(scene, st, enemies);
      }
      return;
    }
    st.weapon.timer -= dt * rate;
    if (st.weapon.timer <= 0) {
      st.weapon.timer = st.weapon.cooldown;
      fireBasicLaser(scene, st, enemies);
    }
  },

  evolution: {
    id: 'rayo_omega',
    name: 'Rayo Omega Solar',
    icon: '☀️',
    desc: 'Tras revisión de OWLEN, tus dos sistemas láser se funden en un único plasma dorado: un <strong>anillo giratorio de 360°</strong> con perforación y <strong>ráfagas concentradas</strong> contra el objetivo más cercano. Libera el hueco del Domo-Fish.',
    // Receta de arma + arma: en lugar de una pasiva pide el Domo-Fish a NV.5 y lo consume.
    requiresWeapons: { domofish: 5 },
    consumes: ['domofish'],
    apply: (p) => {
      p.fusionActive = true;
      p.fusionTimer = 0.05;
    }
  }
};
