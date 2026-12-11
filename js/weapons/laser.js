// @ts-nocheck
// Láser Táctico: arma inicial. Dispara al enemigo más cercano (uno por cada proyectil).
// Evolución: Rayo Omega Solar (Láser MAX + Domo-Fish MAX). Consume el Domo-Fish.
import Phaser from '../phaser.js?v=204';
import { AudioSys } from '../audio.js?v=204';
import { getWorldEntityDepth } from '../utils.js?v=204';
import { getWeaponDamageMult } from './damage.js?v=204';

const ICON = '🔴';

// Rayo Omega Solar (ajustado 3/12/2026: antes era casi igual que Láser + Domo por separado y, contra
// jefes, la mitad de daño apuntado):
//   ringMin/ringMax  rayos del anillo: los mismos que tenía el Domo-Fish (entre estos límites)
//   laserMult/domoMult  daño = daño del Láser × laserMult + daño del Domo × domoMult (× daño global)
//   pierce      enemigos que atraviesa cada rayo
//   cdBase / cdMin  cadencia: cdBase × √(recarga del Láser) segundos, como mínimo cdMin (la
//              Cafeína, el ZDRINK y el Frenesí la aceleran como al resto de armas)
//   aimedMax    rayos apuntados al enemigo más cercano: tantos como disparos tenía el Láser (tope)
// Ajustado 5/12/2026. Objetivo: ~×2 del daño de Láser + Domo por separado (como una evolución de
// Vampire Survivors). Medido en el navegador con Láser NV.8 (3 Bi-Spectrum, 2 Alta Potencia,
// 2 Overclocking) + Domo NV.8 contra 60 enemigos quietos durante 20 s:
//   por separado ~348 de daño/s · Omega con estos valores ~700/s (×2,0)
//   (con los de antes, ×1,05 / atraviesa 3 / cada 0,9 s / 16 rayos / 5 apuntados: ~2.600/s, ×7,5)
const OMEGA = { ringMin: 6, ringMax: 12, laserMult: 0.5, domoMult: 0.5, pierce: 2, cdBase: 1.1, cdMin: 0.7, aimedMax: 3 };

// Láser básico: un disparo hacia cada uno de los enemigos más cercanos (hasta projectileCount);
// si hay menos enemigos que disparos, los sobrantes se abren en abanico.
function fireBasicLaser(scene, st, enemies) {
  const player = scene.player;
  const maxLaserRange = 285;
  const count = st.weapon.projectileCount;
  // Los más cercanos, pero con prioridad a jefes y dorados (systems/enemies.js → pickAimTargets).
  const { targets } = scene.pickAimTargets(enemies, count, maxLaserRange, player.x, player.y);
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

  const ringRays = Math.min(OMEGA.ringMax, Math.max(OMEGA.ringMin, df.rays || 4));
  const step = (Math.PI * 2) / ringRays;
  const ringOffset = st.fusionRingOffset || 0;
  const combinedBaseDmg = Math.max(
    15,
    Math.round(((wp.damage || 18) * OMEGA.laserMult + (df.baseDamage || 16) * OMEGA.domoMult) * globalDmg)
  );
  const pierce = OMEGA.pierce;
  const speed = Math.max(280, Math.min(360, (wp.projectileSpeed || 350) * 0.95));

  for (let i = 0; i < ringRays; i++) {
    const angle = ringOffset + i * step;
    scene.spawnPlayerProjectile('fusion_laser', angle, speed, getWorldEntityDepth(player.y, 6010), combinedBaseDmg, pierce, 1050, { scale: 0.95, isFusion: true });
  }
  st.fusionRingOffset = ringOffset + step * 0.5;

  // Objetivo de la ráfaga: el más cercano, o un jefe o dorado a tiro (pickAimTargets).
  const { targets } = scene.pickAimTargets(enemies, 1, 295, player.x, player.y);
  if (targets.length > 0) {
    const primary = targets[0];
    const baseAngle = Phaser.Math.Angle.Between(player.x, player.y - 8, primary.x, primary.y);
    player.setFlipX(Math.cos(baseAngle) < 0);

    const extraCount = Math.min(OMEGA.aimedMax, Math.max(1, wp.projectileCount || 1));
    const spread = 0.14;
    for (let j = 0; j < extraCount; j++) {
      const aimAngle = baseAngle + (j - (extraCount - 1) / 2) * spread;
      scene.spawnPlayerProjectile('fusion_laser', aimAngle, speed * 1.05, getWorldEntityDepth(player.y, 6015),
        combinedBaseDmg, pierce, 920, { isFusion: true });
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
  // Inventario (tienda, data/shop.js → perm_amount): +n proyectiles/unidades al activarse el arma.
  amount: (p, n) => { p.weapon.projectileCount = (p.weapon.projectileCount || 1) + n; },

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
      // Las mejoras de arma SUMAN una cantidad fija (como en Vampire Survivors), no multiplican lo anterior.
      desc: '−0,1 s entre disparos del láser básico',
      requires: (p) => Boolean(p.weapon?.enabled) && !p.fusionActive && (p.weapon.cooldown || 1) > 0.5,
      apply: (p) => { p.weapon.cooldown = Math.max(0.5, Number(((p.weapon.cooldown || 1) - 0.1).toFixed(3))); }
    },
    {
      id: 'damage',
      maxLevel: 5,
      icon: ICON,
      title: 'Alta Potencia',
      desc: '+6 de daño al láser básico',
      requires: (p) => Boolean(p.weapon?.enabled) && !p.fusionActive,
      apply: (p) => { p.weapon.damage += 6; }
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
        const effectiveCd = Math.max(OMEGA.cdMin, OMEGA.cdBase * Math.sqrt(st.weapon.cooldown || 1));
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
    desc: 'Tras revisión de OWLEN, tus dos sistemas láser se funden en un único plasma dorado: un <strong>anillo giratorio de 360°</strong> con todos los rayos del Domo-Fish y <strong>una ráfaga apuntada (hasta 3 rayos)</strong> contra el objetivo más cercano, todos perforantes. Libera el hueco del Domo-Fish.',
    // Receta de arma + arma (como las uniones de Vampire Survivors): en lugar de una pasiva pide el
    // Domo-Fish al máximo (NV.8) y lo consume.
    requiresWeapons: { domofish: 8 },
    consumes: ['domofish'],
    apply: (p) => {
      p.fusionActive = true;
      p.fusionTimer = 0.05;
    }
  }
};
