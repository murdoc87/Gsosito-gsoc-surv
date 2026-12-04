// @ts-nocheck
// Domo-Fish 360: anillo de láseres alrededor del jugador.
// No tiene evolución propia: es el ingrediente del Rayo Omega Solar (evolución del láser), que lo consume.
import { AudioSys } from '../audio.js?v=98';
import { getWorldEntityDepth } from '../utils.js?v=98';
import { getWeaponDamageMult } from './damage.js?v=98';

const ICON = '🌐';

function registerPickup(p) {
  p.domoFish.enabled = true;
  p.domoFish.pickups = (Number(p.domoFish.pickups) || 0) + 1;
  p.domoFish.level = p.domoFish.pickups;
}

function fireDomoFish360(scene, st) {
  const df = st.domoFish;
  const rays = Math.max(4, df.rays || 4);
  const step = (Math.PI * 2) / rays;
  const offset = df.ringOffset || 0;
  const finalDmg = Math.max(1, Math.round(df.baseDamage * getWeaponDamageMult(st, 'ranged')));

  for (let i = 0; i < rays; i++) {
    const angle = offset + i * step;
    scene.spawnPlayerProjectile('domo_laser', angle, df.projectileSpeed, getWorldEntityDepth(scene.player.y, 6000), finalDmg, df.pierce, 1200);
  }

  df.ringOffset = offset + step * 0.5;
  AudioSys.novaShoot();
}

export const DOMOFISH = {
  kind: 'ranged',
  id: 'domofish',
  name: 'Domo-Fish 360',
  icon: ICON,

  initStats: () => ({
    domoFish: {
      enabled: false, level: 0, pickups: 0, rays: 4, baseDamage: 16, baseCooldown: 3.2,
      timer: 0, ringOffset: 0, projectileSpeed: 290, pierce: 2
    }
  }),
  isActive: (p) => Boolean(p.domoFish?.enabled),

  upgrades: [
    {
      id: 'domofish360',
      activator: true,
      maxLevel: 1,
      icon: ICON,
      title: 'Domo-Fish 360',
      desc: 'Activa un anillo circular de 4 láseres alrededor de ti',
      requires: (p) => !p.domoFish?.enabled && !p.fusionActive,
      apply: (p) => {
        const df = p.domoFish;
        df.enabled = true;
        df.pickups = Math.max(1, Number(df.pickups) || 0);
        df.level = Math.max(1, Number(df.level) || 1);
        df.rays = Math.max(4, df.rays || 4);
        df.baseDamage = Math.max(16, df.baseDamage || 16);
        df.baseCooldown = Math.min(3.2, df.baseCooldown || 3.2);
        df.timer = 0.05;
      }
    },
    {
      id: 'domofish_rays',
      maxLevel: 5,
      icon: ICON,
      title: 'Ráfaga Domo',
      desc: '+2 proyectiles por anillo de Domo-Fish 360',
      requires: (p) => Boolean(p.domoFish?.enabled) && !p.fusionActive && (p.domoFish.rays || 4) < 36,
      apply: (p) => {
        p.domoFish.rays = Math.min(36, (p.domoFish.rays || 4) + 2);
        registerPickup(p);
      }
    },
    {
      id: 'domofish_firerate',
      maxLevel: 5,
      icon: ICON,
      title: 'Cadencia Domo',
      desc: 'Aumenta la velocidad de disparo de Domo-Fish',
      requires: (p) => Boolean(p.domoFish?.enabled) && !p.fusionActive && (p.domoFish.baseCooldown || 3.2) > 1.1,
      apply: (p) => {
        p.domoFish.baseCooldown = Math.max(1.1, Number((p.domoFish.baseCooldown / 1.2).toFixed(3)));
        registerPickup(p);
      }
    },
    {
      id: 'domofish_damage',
      maxLevel: 5,
      icon: ICON,
      title: 'Potencia Domo',
      desc: 'Aumenta el daño de los láseres de Domo-Fish',
      requires: (p) => Boolean(p.domoFish?.enabled) && !p.fusionActive,
      apply: (p) => {
        p.domoFish.baseDamage = Math.round(p.domoFish.baseDamage * 1.3);
        registerPickup(p);
      }
    }
  ],

  update(scene, st, dt, rate) {
    const df = st.domoFish;
    df.timer = (df.timer ?? 0) - dt * rate;
    if (df.timer <= 0) {
      df.timer = df.baseCooldown || 3.2;
      fireDomoFish360(scene, st);
    }
  }
};
