// @ts-nocheck
// Drones de Vigilancia: giran alrededor del jugador y dañan a los enemigos que tocan. Como la Biblia de
// Vampire Survivors (16/12/2026), salen un rato (CYCLE.on s, más con «Batería de dron» y la pasiva
// Convenio colectivo) y se recogen a recargar (CYCLE.off s).
// Evolución: Enjambre Autónomo (Drones MAX + Imán): ya no se recogen nunca y cada dron dispara láseres.
import Phaser from '../phaser.js?v=224';
import { AudioSys } from '../audio.js?v=224';
import { getWorldEntityDepth, setDepthIfChanged } from '../utils.js?v=224';
import { getWeaponDamageMult } from './damage.js?v=224';

const ICON = '🤖';

// Cada enemigo puede recibir un golpe de dron como mucho cada HIT_INTERVAL s, venga del dron que
// venga (reloj propio de los drones, que solo avanza jugando).
const HIT_INTERVAL = 0.35;
const HIT_RADIUS = 26;
// Radio de órbita máximo con la pasiva Sentidos (sin ella, el tope es 145 de 'Alcance de Dron').
const MAX_ORBIT_WITH_SENSES = 190;
// Enjambre Autónomo: cada dron dispara cada SHOT_INTERVAL s (se turnan, así los disparos van seguidos).
// Con el Enjambre, los drones son negros (textura 'drone_swarm') y disparan láseres verdes ('swarm_laser').
const SWARM = { shotInterval: 1.2, range: 260, speed: 380, damageMult: 1.1 };
// Ciclo: on = segundos fuera (+1 por «Batería de dron», × Duración), off = segundos recargando,
// fade = segundos que tardan en salir (la órbita crece desde el jugador) y en volver.
// damage: golpe de cada dron (antes 14, siempre fuera; con el ciclo, 18).
const CYCLE = { on: 3, off: 3, fade: 0.25 };
const DRONE_DAMAGE = 18;

// 0 (recogidos) a 1 (fuera del todo) según el momento del ciclo. Con la evolución, siempre 1.
function droneCycleK(st, dt) {
  if (st.evolved?.drones) return 1;
  const on = (st.droneOn || CYCLE.on) * (st.durationMult || 1);
  st.droneCycleT = ((st.droneCycleT || 0) + dt) % (on + CYCLE.off);
  const t = st.droneCycleT;
  if (t >= on) return 0;
  return Math.max(0, Math.min(1, t / CYCLE.fade, (on - t) / CYCLE.fade));
}

function updateDrones(scene, st, dt, rate, enemies) {
  scene.syncDrones(st.orbitals);
  const player = scene.player;
  st.orbitalAngle += (st.droneOrbitSpeed || 2.1) * dt;
  // Sentidos amplía la órbita, con tope: muy lejos dejarían sin cubrir la zona del jugador.
  const cycleK = droneCycleK(st, dt);
  const orbitR = Math.min(MAX_ORBIT_WITH_SENSES, (st.droneOrbitRadius || 68) * (st.areaMult || 1)) * cycleK;
  const droneDmg = Math.max(1, Math.round(DRONE_DAMAGE * getWeaponDamageMult(st, 'aura')));
  const hitRSq = HIT_RADIUS * HIT_RADIUS;
  scene._droneClock = (scene._droneClock || 0) + dt;
  const clock = scene._droneClock;

  const drones = scene.drones;
  const droneKey = st.evolved?.drones ? 'drone_swarm' : 'drone';
  for (let idx = 0; idx < drones.length; idx++) {
    const drone = drones[idx];
    if (drone.texture.key !== droneKey) drone.setTexture(droneKey);
    if (idx >= st.orbitals || cycleK <= 0) {
      drone.setVisible(false); // recargando (o sobrante)
      continue;
    }
    drone.setVisible(true).setAlpha(cycleK).setScale(0.5 + 0.5 * cycleK);
    const a = st.orbitalAngle + (idx * Math.PI * 2) / st.orbitals;
    drone.x = player.x + Math.cos(a) * orbitR;
    drone.y = player.y - 6 + Math.sin(a) * orbitR;
    setDepthIfChanged(drone, getWorldEntityDepth(drone.y, 7000));
    scene.breakBreakablesInRadius?.(drone.x, drone.y, HIT_RADIUS); // objetos rompibles (systems/breakables.js)

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (!enemy.active) continue;
      // Descarte rápido por caja antes de calcular la distancia.
      const dx = enemy.x - drone.x;
      if (dx >= HIT_RADIUS || dx <= -HIT_RADIUS) continue;
      const dy = enemy.y - drone.y;
      if (dy >= HIT_RADIUS || dy <= -HIT_RADIUS) continue;
      if (dx * dx + dy * dy >= hitRSq) continue;
      const eData = enemy.getData('enemy');
      if (!eData || eData.hp <= 0) continue;
      if (eData.droneNextHitAt == null || clock >= eData.droneNextHitAt) {
        eData.droneNextHitAt = clock + HIT_INTERVAL;
        scene.damageEnemy(enemy, droneDmg);
      }
    }
  }

  if (st.evolved?.drones) updateSwarmShots(scene, st, dt, rate, enemies, droneDmg);
}

// Enjambre Autónomo: un dron dispara cada SHOT_INTERVAL / nº de drones, por turnos.
function updateSwarmShots(scene, st, dt, rate, enemies, droneDmg) {
  const count = Math.min(st.orbitals, scene.drones.length);
  if (count <= 0) return;
  st.droneShotTimer = (st.droneShotTimer ?? 0) - dt * rate;
  if (st.droneShotTimer > 0) return;
  st.droneShotTimer = SWARM.shotInterval / count;
  st.droneShotIdx = ((st.droneShotIdx || 0) + 1) % count;
  const drone = scene.drones[st.droneShotIdx];
  const { targets } = scene.pickAimTargets(enemies, 1, SWARM.range, drone.x, drone.y);
  if (targets.length === 0) return;
  const angle = Phaser.Math.Angle.Between(drone.x, drone.y, targets[0].x, targets[0].y);
  scene.spawnPlayerProjectile('swarm_laser', angle, SWARM.speed, getWorldEntityDepth(drone.y, 6020),
    Math.max(1, Math.round(droneDmg * SWARM.damageMult)), 1, 800, { x: drone.x, y: drone.y, scale: 0.9 });
  AudioSys.shoot();
}

export const DRONES = {
  kind: 'aura',
  id: 'drones',
  name: 'Drones de Vigilancia',
  icon: ICON,

  initStats: () => ({
    dronesEnabled: false,
    orbitals: 0,
    orbitalAngle: 0,
    droneOrbitRadius: 68,
    droneOrbitSpeed: 2.1,
    droneShotTimer: 0,
    droneShotIdx: 0,
    droneOn: CYCLE.on, // segundos fuera en cada ciclo (Batería de dron)
    droneCycleT: 0
  }),
  isActive: (p) => Boolean(p.dronesEnabled) && p.orbitals > 0,
  // Inventario (tienda, data/shop.js → perm_amount): +n proyectiles/unidades al activarse el arma.
  amount: (p, n) => { p.orbitals = Math.min(8, (p.orbitals || 2) + n); },

  upgrades: [
    {
      id: 'orbital',
      activator: true,
      maxLevel: 1,
      icon: ICON,
      title: 'Dron de Vigilancia',
      desc: 'Dos drones salen a girar a tu alrededor un rato, golpean a los enemigos que tocan y vuelven a recargar',
      requires: (p) => !p.dronesEnabled,
      apply: (p) => {
        p.dronesEnabled = true;
        // Empiezan 2 (16/12/2026: con el ciclo de salir y recargar, uno solo apenas cubría nada).
        p.orbitals = Math.max(2, p.orbitals || 0);
      }
    },
    {
      id: 'drone_count',
      maxLevel: 5,
      icon: ICON,
      title: 'Enjambre de Drones',
      desc: '+1 dron defensor orbital girando a tu alrededor',
      requires: (p) => Boolean(p.dronesEnabled) && (p.orbitals || 1) < 8,
      apply: (p) => { p.orbitals = Math.min(8, (p.orbitals || 1) + 1); }
    },
    {
      id: 'drone_speed',
      maxLevel: 4,
      icon: ICON,
      title: 'Propulsores de Dron',
      desc: 'Los drones orbitales giran más rápido (+0,7)',
      requires: (p) => Boolean(p.dronesEnabled),
      apply: (p) => { p.droneOrbitSpeed = Number(((p.droneOrbitSpeed || 2.1) + 0.7).toFixed(3)); }
    },
    {
      id: 'drone_area',
      maxLevel: 5,
      icon: ICON,
      title: 'Alcance de Dron',
      desc: 'Aumenta el radio de órbita y mayor área de patrulla de los drones',
      requires: (p) => Boolean(p.dronesEnabled) && (p.droneOrbitRadius || 68) < 145,
      apply: (p) => { p.droneOrbitRadius = Math.min(145, p.droneOrbitRadius + 12); }
    },
    {
      id: 'drone_battery',
      maxLevel: 3,
      icon: ICON,
      title: 'Batería de dron',
      desc: 'Los drones se quedan fuera +1 s antes de recogerse a recargar',
      requires: (p) => Boolean(p.dronesEnabled),
      apply: (p) => { p.droneOn = (p.droneOn || CYCLE.on) + 1; }
    }
  ],

  update: updateDrones,

  evolution: {
    id: 'enjambre',
    name: 'Enjambre Autónomo',
    icon: '🛰️',
    desc: 'Los drones ganan autonomía: <strong>ya no vuelven a recargar</strong> y, además de golpear al pasar, <strong>disparan láseres por turnos</strong> al enemigo más cercano.',
    passive: 'magnet', // Imán de Suministros
    apply: (p) => { p.droneShotTimer = 0.3; }
  }
};
