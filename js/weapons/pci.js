// @ts-nocheck
// Señal PCI (Protección Contra Incendios): cada pocos segundos salta la alarma y caen llamitas al
// suelo cerca del jugador (la primera, sobre el enemigo más cercano si está a tiro). Cada llamita
// dura unos segundos: a cada enemigo que la pisa le hace daño una vez y le prende fuego
// (QUEMADURA: tics de daño durante unos segundos, ver igniteEnemy() en systems/combat.js y
// updateEnemies() en systems/enemies.js).
// Evolución: PASOS CRI (Señal PCI al máximo + Botas de seguridad): ya no lanza llamas; por donde
// camina el jugador queda un rastro de fuego que quema a los enemigos y se va apagando, y si se queda
// quieto, brota cada poco un anillo de llamas a su alrededor.
// Gráfico: texturas 'pci_flame_0' / 'pci_flame_1' generadas en js/textures.js.
import { AudioSys } from '../audio.js?v=219';
import { getWorldEntityDepth } from '../utils.js?v=219';
import { getWeaponDamageMult } from './damage.js?v=219';

const ICON = '🚨';

// Ajustes de las llamitas:
//   minDist     distancia mínima al jugador donde caen (px)
//   burnTime    segundos que arde un enemigo · burnEvery: segundos entre tics de quemadura
//   minCooldown recarga mínima con Simulacro
// Cuentas (al empezar): 6 al pisar la llama + 5 tics de 2 = 16 por enemigo, en área.
// Con todo mejorado: 15 + 5 tics de 5 = 40 por enemigo, 3 llamas cada 2 s.
export const PCI = { minDist: 40, burnTime: 2.5, burnEvery: 0.5, minCooldown: 2.0 };

// Pasos CRI (evolución): un parche de fuego cada `step` px recorridos, de `radius` px (× Sentidos),
// que dura `life` s y se va apagando. Como mucho `max` a la vez (el más viejo se quita).
// Daño al pisarlo: el de las llamas × dmgMult, y como mucho una vez cada `hitCd` s por enemigo
// (aunque pise varios parches seguidos); además le prende fuego (quemadura normal de la PCI).
// ring: quieto al menos `still` s, cada `every` s brota un anillo de `count` llamas (las normales de
// la PCI, con su daño y quemadura) a `radius` px (× Sentidos).
// (7/12/2026: dmgMult 1 y life 3, antes 0,6 y 2,2, y el anillo nuevo: si no te movías, no hacía nada.)
// CONTAGIO (16/12/2026): un enemigo que muere ardiendo pasa el fuego a los `spread` más cercanos a menos de
// `radius` px (con la quemadura de la PCI). Como mucho `maxPerFrame` saltos por fotograma (cadenas en multitud).
export const SPREAD = { radius: 70, maxPerFrame: 6, fxMs: 180 };

// La llama combat.js → damageEnemy cuando muere un enemigo que ardía.
export function spreadPciFire(scene, enemy) {
  const st = scene.player?.getData('stats');
  const pc = st?.pci;
  const n = pc?.enabled ? (pc.spread || 0) : 0;
  if (n <= 0 || !enemy) return;
  const now = scene.time.now;
  if (scene._pciSpreadAt !== now) { scene._pciSpreadAt = now; scene._pciSpreadCount = 0; }
  if (scene._pciSpreadCount >= SPREAD.maxPerFrame) return;
  const x = enemy.x;
  const y = enemy.y;
  // Los más cercanos (sin objetos rompibles), primero los que aún no arden.
  const near = scene.findNearestEnemies(scene.enemies.getChildren(), n + 4, SPREAD.radius, x, y).targets
    .filter(e => e !== enemy && e.active && !e.getData('enemy')?.isBreakable && (e.getData('enemy')?.hp || 0) > 0);
  near.sort((a, b) => ((a.getData('enemy').burnT > 0) ? 1 : 0) - ((b.getData('enemy').burnT > 0) ? 1 : 0));
  const dmg = Math.max(1, Math.round((pc.burn || 2) * getWeaponDamageMult(st, 'aura')));
  const secs = (pc.burnTime || PCI.burnTime) * (st.durationMult || 1);
  near.slice(0, n).forEach(t => {
    if (scene._pciSpreadCount >= SPREAD.maxPerFrame) return;
    scene._pciSpreadCount++;
    scene.igniteEnemy(t, dmg, secs);
    // Una llamita salta de uno a otro.
    const fx = scene.add.image(x, y - 6, 'pci_flame_0').setOrigin(0.5, 0.85).setScale(0.9).setDepth(getWorldEntityDepth(y, 6));
    scene.tweens.add({ targets: fx, x: t.x, y: t.y - 6, scale: 0.5, duration: SPREAD.fxMs, ease: 'Quad.easeIn', onComplete: () => fx.destroy() });
  });
}

export const PCI_TRAIL = { step: 14, radius: 16, life: 3, max: 70, dmgMult: 1.0, hitCd: 0.5, ring: { still: 0.4, every: 1.5, radius: 70, count: 10 } };

// Lanza las llamitas de una vez. Devuelve false si no hay ningún enemigo cerca (no gasta la alarma).
function throwFlames(scene, st, enemies) {
  const pc = st.pci;
  const p = scene.player;
  const range = pc.range || 150;
  const { targets } = scene.findNearestEnemies(enemies, 1, range, p.x, p.y);
  if (!targets.length) return false;
  const list = scene._pciFlames || (scene._pciFlames = []);
  const mult = getWeaponDamageMult(st, 'aura');
  const radius = (pc.radius || 24) * (st.areaMult || 1); // Sentidos amplía el área
  const dmg = Math.max(1, Math.round((pc.damage || 6) * mult));
  const burnDmg = Math.max(1, Math.round((pc.burn || 2) * mult));
  for (let i = 0; i < (pc.flames || 1); i++) {
    let x;
    let y;
    if (i === 0) {
      // La primera, sobre el enemigo más cercano.
      x = targets[0].x;
      y = targets[0].y + 6;
    } else {
      const a = Math.random() * Math.PI * 2;
      const d = PCI.minDist + Math.random() * (range - PCI.minDist);
      x = p.x + Math.cos(a) * d;
      y = p.y + Math.sin(a) * d;
    }
    const ground = scene.add.ellipse(x, y + 4, radius * 2, radius * 1.2, 0xf97316, 0.28).setDepth(getWorldEntityDepth(y, -8));
    const spr = scene.add.image(x, y, 'pci_flame_0').setOrigin(0.5, 0.85).setScale(radius / 16).setDepth(getWorldEntityDepth(y, 4));
    // Duración (pasiva Convenio colectivo: st.durationMult): llamas y quemadura duran más.
    const dur = st.durationMult || 1;
    list.push({ x, y, radius, t: 0, life: (pc.life || 3) * dur, burnTime: (pc.burnTime || PCI.burnTime) * dur, dmg, burnDmg, hit: new Set(), spr, ground });
  }
  AudioSys.pciFlame();
  return true;
}

// Anima las llamas, quema a los que las pisan y las quita al apagarse.
function updateFlames(scene, dt, enemies) {
  const list = scene._pciFlames;
  if (!list || !list.length) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i];
    f.t += dt;
    if (f.t >= f.life || !f.spr.active) {
      f.spr.destroy();
      f.ground.destroy();
      list.splice(i, 1);
      continue;
    }
    // Parpadeo de la llama (dos fotogramas) y se apaga el último medio segundo.
    f.spr.setTexture(Math.floor(f.t * 8) % 2 ? 'pci_flame_1' : 'pci_flame_0');
    const fade = Math.min(1, (f.life - f.t) / 0.5);
    f.spr.setAlpha(fade);
    f.ground.setAlpha(fade);
    scene.breakBreakablesInRadius?.(f.x, f.y, f.radius); // objetos rompibles (systems/breakables.js)
    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (!e.active || f.hit.has(e)) continue;
      const d = e.getData('enemy');
      if (!d || d.hp <= 0) continue;
      const er = e.body ? Math.max(e.body.halfWidth, e.body.halfHeight) : 10;
      const reach = f.radius + er;
      const dx = e.x - f.x;
      const dy = e.y - f.y;
      if (dx * dx + dy * dy > reach * reach) continue;
      f.hit.add(e);
      scene.damageEnemy(e, f.dmg);
      if (e.active) scene.igniteEnemy(e, f.burnDmg, f.burnTime || PCI.burnTime);
    }
  }
}

export const PCI_WEAPON = {
  kind: 'aura',
  id: 'pci',
  name: 'Señal PCI',
  icon: ICON,

  initStats: () => ({
    pci: { enabled: false, damage: 6, burn: 2, cooldown: 3.0, range: 150, flames: 1, radius: 24, life: 3, burnTime: PCI.burnTime, spread: 0, timer: 0 }
  }),
  isActive: (p) => Boolean(p.pci?.enabled),
  // Inventario (tienda, data/shop.js → perm_amount): +n proyectiles/unidades al activarse el arma.
  amount: (p, n) => { p.pci.flames = (p.pci.flames || 1) + n; },

  upgrades: [
    {
      id: 'pci',
      activator: true,
      maxLevel: 1,
      icon: ICON,
      title: 'Señal PCI',
      desc: 'Cada poco caen llamitas cerca: dañan al pisarlas y prenden fuego a los enemigos',
      requires: (p) => !p.pci?.enabled,
      apply: (p) => {
        p.pci.enabled = true;
        p.pci.timer = 0.5;
      }
    },
    {
      // (Ver también «Brasas», 16/12/2026.) Una línea más de mejoras (7/12/2026): con 7 en total se acababan cogiendo todas; ahora hay 10
      // para 7 niveles y hay que elegir.
      // 16/12/2026: «Contagio» en lugar de «Incendio extenso» (+4 px de radio no se notaba).
      id: 'pci_spread',
      maxLevel: 3,
      icon: ICON,
      title: 'Contagio',
      desc: 'Un enemigo que muere ardiendo pasa el fuego a +1 enemigo cercano',
      requires: (p) => Boolean(p.pci?.enabled),
      apply: (p) => { p.pci.spread = (p.pci.spread || 0) + 1; }
    },
    {
      id: 'pci_dmg',
      maxLevel: 4, // 16/12/2026: antes 3
      icon: ICON,
      title: 'Combustible',
      desc: '+3 de daño de las llamas y +1 a cada tic de quemadura',
      requires: (p) => Boolean(p.pci?.enabled),
      apply: (p) => {
        p.pci.damage = (p.pci.damage || 6) + 3;
        p.pci.burn = (p.pci.burn || 2) + 1;
      }
    },
    {
      id: 'pci_cd',
      maxLevel: 3, // 16/12/2026: antes 2 de −0,5 s (el total, −1 s, es el mismo)
      icon: ICON,
      title: 'Simulacro',
      desc: '−0,35 s entre alarmas',
      requires: (p) => Boolean(p.pci?.enabled) && (p.pci.cooldown || 3) > PCI.minCooldown,
      apply: (p) => { p.pci.cooldown = Math.max(PCI.minCooldown, Number(((p.pci.cooldown || 3) - 0.35).toFixed(2))); }
    },
    {
      id: 'pci_count',
      maxLevel: 2,
      icon: ICON,
      title: 'Propagación',
      desc: '+1 llamita en cada alarma',
      requires: (p) => Boolean(p.pci?.enabled),
      apply: (p) => { p.pci.flames = (p.pci.flames || 1) + 1; }
    },
    {
      id: 'pci_life',
      maxLevel: 2,
      icon: ICON,
      title: 'Brasas',
      desc: 'Las llamas duran +1 s y los enemigos arden +0,5 s',
      requires: (p) => Boolean(p.pci?.enabled),
      apply: (p) => {
        p.pci.life = (p.pci.life || 3) + 1;
        p.pci.burnTime = Number(((p.pci.burnTime || PCI.burnTime) + 0.5).toFixed(2));
      }
    }
  ],

  // Pasos CRI: Señal PCI al máximo + Botas de seguridad.
  evolution: {
    id: 'pasos_cri',
    name: 'Pasos CRI',
    icon: '👣',
    desc: 'Ya no lanzas llamas: <strong>por donde caminas dejas un rastro de fuego</strong> que quema a los enemigos que lo pisan y se va apagando poco a poco. <strong>Si te paras, brota un anillo de llamas a tu alrededor.</strong>',
    passive: 'speed', // Botas de seguridad
    apply: () => {}
  },

  update(scene, st, dt, rate, enemies) {
    const pc = st.pci;
    // Pasos CRI: en vez de lanzar llamas, rastro de fuego al caminar (las llamas que quedaran se apagan).
    // (También en la sala CRA: al entrar y al salir se apaga todo, systems/dimension.js.)
    if (st.evolved?.pci) {
      dropTrail(scene, st);
      updateStillRing(scene, st, dt);
      updateTrail(scene, dt, enemies);
      updateFlames(scene, dt, enemies);
      return;
    }
    pc.timer = (pc.timer ?? 0) - dt * rate;
    // Si no hay nadie cerca, vuelve a mirar enseguida (no gasta la alarma).
    if (pc.timer <= 0) pc.timer = throwFlames(scene, st, enemies) ? (pc.cooldown || 3) : 0.2;
    updateFlames(scene, dt, enemies);
  }
};

// PASOS CRI: si el jugador está quieto, cada PCI_TRAIL.ring.every s brota un anillo de llamas.
function updateStillRing(scene, st, dt) {
  const R = PCI_TRAIL.ring;
  const v = scene.player.body?.velocity;
  const moving = v && Math.abs(v.x) + Math.abs(v.y) > 5;
  if (moving) {
    scene._pciStillT = 0;
    scene._pciRingT = 0;
    return;
  }
  scene._pciStillT = (scene._pciStillT || 0) + dt;
  if (scene._pciStillT < R.still) return;
  scene._pciRingT = (scene._pciRingT || 0) - dt;
  if (scene._pciRingT > 0) return;
  scene._pciRingT = R.every;
  const pc = st.pci;
  const p = scene.player;
  const list = scene._pciFlames || (scene._pciFlames = []);
  const mult = getWeaponDamageMult(st, 'aura');
  const radius = (pc.radius || 24) * (st.areaMult || 1);
  const dmg = Math.max(1, Math.round((pc.damage || 6) * mult));
  const burnDmg = Math.max(1, Math.round((pc.burn || 2) * mult));
  const ringR = R.radius * (st.areaMult || 1);
  const off = Math.random() * Math.PI * 2;
  for (let i = 0; i < R.count; i++) {
    const a = off + (i / R.count) * Math.PI * 2;
    const x = p.x + Math.cos(a) * ringR;
    const y = p.y + 10 + Math.sin(a) * ringR * 0.7;
    const ground = scene.add.ellipse(x, y + 4, radius * 2, radius * 1.2, 0xf97316, 0.28).setDepth(getWorldEntityDepth(y, -8));
    const spr = scene.add.image(x, y, 'pci_flame_0').setOrigin(0.5, 0.85).setScale(radius / 16).setDepth(getWorldEntityDepth(y, 4));
    list.push({ x, y, radius, t: 0, life: 1.4 * (st.durationMult || 1), burnTime: (pc.burnTime || PCI.burnTime) * (st.durationMult || 1), dmg, burnDmg, hit: new Set(), spr, ground });
  }
  AudioSys.pciFlame();
}

// PASOS CRI: deja un parche de fuego cada PCI_TRAIL.step px recorridos.
function dropTrail(scene, st) {
  const p = scene.player;
  const feetY = p.y + 14;
  const last = scene._pciTrailLast;
  if (last && Math.hypot(p.x - last.x, feetY - last.y) < PCI_TRAIL.step) return;
  scene._pciTrailLast = { x: p.x, y: feetY };
  const list = scene._pciTrail || (scene._pciTrail = []);
  if (list.length >= PCI_TRAIL.max) {
    const old = list.shift();
    old.spr.destroy();
    old.ground.destroy();
  }
  const pc = st.pci;
  const mult = getWeaponDamageMult(st, 'aura');
  const radius = PCI_TRAIL.radius * (st.areaMult || 1);
  const ground = scene.add.ellipse(p.x, feetY + 2, radius * 2, radius * 1.2, 0xf97316, 0.3).setDepth(getWorldEntityDepth(feetY, -8));
  const spr = scene.add.image(p.x, feetY, 'pci_flame_0').setOrigin(0.5, 0.85).setScale(radius / 16).setDepth(getWorldEntityDepth(feetY, 4));
  list.push({
    x: p.x, y: feetY, radius, t: 0, life: PCI_TRAIL.life * (st.durationMult || 1), spr, ground, baseScale: radius / 16,
    burnTime: (pc.burnTime || PCI.burnTime) * (st.durationMult || 1),
    dmg: Math.max(1, Math.round((pc.damage || 6) * PCI_TRAIL.dmgMult * mult)),
    burnDmg: Math.max(1, Math.round((pc.burn || 2) * mult))
  });
}

// PASOS CRI: anima y apaga el rastro, y quema a los que lo pisan.
function updateTrail(scene, dt, enemies) {
  const list = scene._pciTrail;
  if (!list || !list.length) return;
  const now = scene.time.now / 1000;
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i];
    f.t += dt;
    if (f.t >= f.life) {
      f.spr.destroy();
      f.ground.destroy();
      list.splice(i, 1);
      continue;
    }
    // Se va apagando: más pequeña y más transparente hacia el final.
    const left = 1 - f.t / f.life;
    f.spr.setTexture(Math.floor((f.t + i * 0.07) * 8) % 2 ? 'pci_flame_1' : 'pci_flame_0')
      .setAlpha(Math.min(1, left * 1.6)).setScale(f.baseScale * (0.45 + 0.55 * left));
    f.ground.setAlpha(0.3 * left);
  }
  for (let j = 0; j < enemies.length; j++) {
    const e = enemies[j];
    if (!e.active) continue;
    const d = e.getData('enemy');
    if (!d || d.hp <= 0 || (d.pciTrailCd || 0) > now) continue;
    const er = e.body ? Math.max(e.body.halfWidth, e.body.halfHeight) : 10;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const reach = f.radius + er;
      const dx = e.x - f.x;
      const dy = e.y - f.y;
      if (dx * dx + dy * dy > reach * reach) continue;
      d.pciTrailCd = now + PCI_TRAIL.hitCd;
      scene.damageEnemy(e, f.dmg);
      if (e.active) scene.igniteEnemy(e, f.burnDmg, f.burnTime || PCI.burnTime);
      break;
    }
  }
}

// Quita las llamas y el rastro que queden (al empezar o terminar una partida: systems/run.js).
export function clearPciFlames(scene) {
  (scene._pciFlames || []).forEach(f => { f.spr.destroy(); f.ground.destroy(); });
  scene._pciFlames = [];
  (scene._pciTrail || []).forEach(f => { f.spr.destroy(); f.ground.destroy(); });
  scene._pciTrail = [];
  scene._pciTrailLast = null;
}
