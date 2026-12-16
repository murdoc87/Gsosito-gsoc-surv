// @ts-nocheck
// Puñito: cada pocos segundos sale un puño desde el personaje hacia el enemigo más cercano (o un
// jefe/dorado a tiro: pickAimTargets), va y vuelve. Hace poco daño, pero empuja un poco a los que
// toca a la ida (el mismo retroceso que la Defensa: eData.knockT en systems/enemies.js; los jefes
// no se mueven). Es un arma de "quitarte gente de encima", no la que mata. Sin evolución, de momento.
// Gráfico: textura 'fist' generada en js/textures.js.
import Phaser from '../phaser.js?v=224';
import { AudioSys } from '../audio.js?v=224';
import { getWorldEntityDepth } from '../utils.js?v=224';
import { getWeaponDamageMult } from './damage.js?v=224';

const ICON = '👊';

// Ajustes del puñetazo:
//   outTime / backTime  segundos de ida y de vuelta del puño
//   hitRadius           radio del puño para golpear (px; se suma el tamaño del enemigo)
//   knockTime           segundos que dura el empujón (a `knock` px/s: 160 → ~19 px)
//   stagger             retraso entre puños cuando salen varios a la vez (Combo)
//   minCooldown         recarga mínima con Uno-dos
//   scale               tamaño del dibujo del puño (textura 'fist' de 24x18 → ~36x27 en pantalla)
const PUNCH = { outTime: 0.1, backTime: 0.12, hitRadius: 16, scale: 1.5, knockTime: 0.12, stagger: 0.07, minCooldown: 0.8 };

// Lanza un puño hacia cada objetivo (hasta `fists`). Devuelve false si no hay nadie a tiro.
function throwPunches(scene, st, enemies) {
  const pn = st.punch;
  const p = scene.player;
  const { targets } = scene.pickAimTargets(enemies, pn.fists || 1, pn.range + 10, p.x, p.y);
  if (!targets.length) return false;
  const list = scene._fists || (scene._fists = []);
  const dmg = Math.max(1, Math.round((pn.damage || 9) * getWeaponDamageMult(st, 'melee')));
  targets.forEach((t, i) => {
    const angle = Phaser.Math.Angle.Between(p.x, p.y + 2, t.x, t.y);
    const spr = scene.add.image(p.x, p.y, 'fist').setScale(PUNCH.scale).setVisible(false);
    spr.setRotation(angle).setFlipY(Math.cos(angle) < 0);
    list.push({ spr, angle, t: -i * PUNCH.stagger, hit: new Set(), dmg, range: pn.range, knock: pn.knock, stun: pn.stun || 0 });
  });
  AudioSys.batonSwing();
  return true;
}

// Mueve los puños (siguen al jugador), golpea a la ida y los quita al volver.
function updateFists(scene, dt, enemies) {
  const list = scene._fists;
  if (!list || !list.length) return;
  const p = scene.player;
  const ox = p.x, oy = p.y + 2;
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i];
    f.t += dt;
    if (f.t < 0) continue;
    const total = PUNCH.outTime + PUNCH.backTime;
    if (f.t >= total || !f.spr.active) {
      f.spr.destroy();
      list.splice(i, 1);
      continue;
    }
    const going = f.t < PUNCH.outTime;
    const k = going ? f.t / PUNCH.outTime : 1 - (f.t - PUNCH.outTime) / PUNCH.backTime;
    const cos = Math.cos(f.angle), sin = Math.sin(f.angle);
    const fx = ox + cos * (12 + k * f.range);
    const fy = oy + sin * (12 + k * f.range);
    f.spr.setPosition(fx, fy).setVisible(true).setDepth(getWorldEntityDepth(p.y, 6000));
    if (!going) continue;
    scene.breakBreakablesInRadius?.(fx, fy, PUNCH.hitRadius); // objetos rompibles (systems/breakables.js)
    let hits = 0;
    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (!e.active || f.hit.has(e)) continue;
      const d = e.getData('enemy');
      if (!d || d.hp <= 0) continue;
      const er = e.body ? Math.max(e.body.halfWidth, e.body.halfHeight) : 10;
      const reach = PUNCH.hitRadius + er;
      const dx = e.x - fx, dy = e.y - fy;
      if (dx * dx + dy * dy > reach * reach) continue;
      f.hit.add(e);
      hits++;
      scene.damageEnemy(e, f.dmg);
      if (e.active && !d.isBoss) {
        // Directo: además lo deja aturdido un momento.
        if (f.stun > 0 && !d.unstoppable) d.stunTimer = Math.max(d.stunTimer || 0, f.stun);
        d.knockT = PUNCH.knockTime;
        d.knockVx = cos * f.knock;
        d.knockVy = sin * f.knock;
      }
    }
    if (hits) AudioSys.batonHit();
  }
}

export const PUNCH_WEAPON = {
  kind: 'melee',
  id: 'punch',
  name: 'Puñito',
  icon: ICON,

  initStats: () => ({
    punch: { enabled: false, damage: 9, cooldown: 1.3, range: 64, fists: 1, knock: 160, stun: 0, timer: 0 }
  }),
  isActive: (p) => Boolean(p.punch?.enabled),
  // Inventario (tienda, data/shop.js → perm_amount): +n proyectiles/unidades al activarse el arma.
  amount: (p, n) => { p.punch.fists = (p.punch.fists || 1) + n; },

  upgrades: [
    {
      id: 'punch',
      activator: true,
      maxLevel: 1,
      icon: ICON,
      title: 'Puñito',
      desc: 'Cada poco sale un puño hacia el enemigo más cercano: poco daño, pero lo empuja',
      requires: (p) => !p.punch?.enabled,
      apply: (p) => {
        p.punch.enabled = true;
        p.punch.timer = 0.4;
      }
    },
    {
      id: 'punch_dmg',
      maxLevel: 4, // 16/12/2026: antes 3 (más mejoras entre las que elegir)
      icon: ICON,
      title: 'Nudillos de acero',
      desc: '+4 de daño al Puñito',
      requires: (p) => Boolean(p.punch?.enabled),
      apply: (p) => { p.punch.damage = (p.punch.damage || 9) + 4; }
    },
    {
      id: 'punch_cd',
      maxLevel: 3, // antes 2
      icon: ICON,
      title: 'Uno-dos',
      desc: '−0,15 s entre puñetazos',
      requires: (p) => Boolean(p.punch?.enabled) && (p.punch.cooldown || 1.3) > PUNCH.minCooldown,
      apply: (p) => { p.punch.cooldown = Math.max(PUNCH.minCooldown, Number(((p.punch.cooldown || 1.3) - 0.15).toFixed(3))); }
    },
    {
      id: 'punch_count',
      maxLevel: 2,
      icon: ICON,
      title: 'Combo',
      desc: '+1 puño a la vez (a otro enemigo cercano)',
      requires: (p) => Boolean(p.punch?.enabled),
      apply: (p) => { p.punch.fists = (p.punch.fists || 1) + 1; }
    },
    {
      id: 'punch_reach',
      maxLevel: 3, // antes 2
      icon: ICON,
      title: 'Gancho',
      desc: 'El Puñito llega más lejos (+14) y empuja más',
      requires: (p) => Boolean(p.punch?.enabled),
      apply: (p) => {
        p.punch.range = (p.punch.range || 64) + 14;
        p.punch.knock = (p.punch.knock || 160) + 40;
      }
    },
    {
      id: 'punch_stun',
      maxLevel: 2,
      icon: ICON,
      title: 'Directo',
      desc: 'El Puñito deja aturdidos a los que golpea (+0,25 s)',
      requires: (p) => Boolean(p.punch?.enabled),
      apply: (p) => { p.punch.stun = Number(((p.punch.stun || 0) + 0.25).toFixed(2)); }
    }
  ],

  update(scene, st, dt, rate, enemies) {
    const pn = st.punch;
    pn.timer = (pn.timer ?? 0) - dt * rate;
    // Si no hay nadie a tiro, vuelve a mirar enseguida (no gasta el golpe).
    if (pn.timer <= 0) pn.timer = throwPunches(scene, st, enemies) ? (pn.cooldown || 1.3) : 0.15;
    updateFists(scene, dt, enemies);
  }
};

// Quita los puños que queden en el aire (al empezar o terminar una partida: systems/run.js).
export function clearPunchFists(scene) {
  (scene._fists || []).forEach(f => f.spr.destroy());
  scene._fists = [];
}
