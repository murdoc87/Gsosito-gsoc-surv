// @ts-nocheck
// Defensa (porra reglamentaria): golpe cuerpo a cuerpo en abanico delante de hacia donde mira el
// jugador. Arma inicial del Vigilante (data/characters.js → startingWeapon: 'baton').
// Con "Molinete" golpea en varias direcciones a la vez (2 arcos: delante y detrás; 4: todo alrededor).
// El alcance crece con la pasiva Sentidos (stats.areaMult).
import { AudioSys } from '../audio.js?v=81';
import { getWorldEntityDepth, pixelIconHtml } from '../utils.js?v=81';
import { getWeaponDamageMult } from './damage.js?v=81';

// No hay emoji de porra: icono propio en pixel art (16x16). En el HUD se usa la imagen (iconImage)
// y en los textos HTML, la misma imagen como <img>.
const ICON_IMAGE = 'img/Items/icon_baton.png';
const ICON = pixelIconHtml(ICON_IMAGE);

// Ajustes del golpe:
//   push        empujón a los enemigos normales (px; los jefes no se mueven)
//   maxArcDeg   ángulo máximo de cada arco (con Barrido amplio)
//   maxArcs     arcos como máximo (con Molinete)
//   swingTime   segundos que tarda en dibujarse el barrido · fadeTime: segundos que tarda en desaparecer
const BATON = { push: 12, maxArcDeg: 150, maxArcs: 4, swingTime: 0.12, fadeTime: 0.14 };

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// Diferencia entre dos ángulos, entre -π y π.
function angleDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// Centro del golpe: el cuerpo del jugador (un poco por debajo del centro del sprite).
function getOrigin(scene) {
  return { x: scene.player.x, y: scene.player.y + 4 };
}

// Alcance real del golpe (con la pasiva Sentidos).
export function getBatonRadius(st) {
  return (st.baton?.radius || 52) * (st.areaMult || 1);
}

// Golpea a todos los enemigos dentro de alguno de los arcos (cada uno, como mucho una vez).
function swingBaton(scene, st, enemies) {
  const bt = st.baton;
  const { x: ox, y: oy } = getOrigin(scene);
  const radius = getBatonRadius(st);
  const half = (bt.arcDeg || 100) * DEG / 2;
  const arcs = Math.max(1, Math.min(BATON.maxArcs, bt.arcs || 1));
  const facing = scene.facingAngle ?? Math.PI / 2;
  const dirs = [];
  for (let i = 0; i < arcs; i++) dirs.push(facing + (i * TAU) / arcs);

  const dmg = Math.max(1, Math.round((bt.damage || 20) * getWeaponDamageMult(st, 'melee')));
  let hits = 0;
  for (let i = 0; i < enemies.length; i++) {
    const enemy = enemies[i];
    if (!enemy.active) continue;
    const eData = enemy.getData('enemy');
    if (!eData || eData.hp <= 0) continue;
    // Se cuenta el tamaño del enemigo: basta con que el golpe le roce.
    const er = enemy.body ? Math.max(enemy.body.halfWidth, enemy.body.halfHeight) : 10;
    const dx = enemy.x - ox;
    const dy = enemy.y - oy;
    const reach = radius + er;
    if (dx >= reach || dx <= -reach || dy >= reach || dy <= -reach) continue;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist >= reach) continue;
    const angle = Math.atan2(dy, dx);
    const tolerance = dist > 0 ? Math.atan2(er, dist) : Math.PI;
    let inArc = false;
    for (let k = 0; k < dirs.length; k++) {
      if (Math.abs(angleDiff(angle, dirs[k])) <= half + tolerance) { inArc = true; break; }
    }
    if (!inArc) continue;

    hits++;
    scene.damageEnemy(enemy, dmg);
    if (enemy.active && !eData.isBoss && dist > 0) {
      enemy.x += (dx / dist) * BATON.push;
      enemy.y += (dy / dist) * BATON.push;
    }
  }

  // Datos para el dibujo del barrido (alterna el sentido en cada golpe).
  bt.swingReverse = !bt.swingReverse;
  bt.fx = { t: 0, dirs, half, radius, reverse: bt.swingReverse };
  AudioSys.batonSwing();
  if (hits > 0) AudioSys.batonHit();
}

// Barrido: la porra recorre el arco dejando una estela que se desvanece.
function drawSwing(scene, st, dt) {
  const bt = st.baton;
  if (!scene.batonGraphics) scene.batonGraphics = scene.add.graphics();
  const g = scene.batonGraphics;
  g.clear();
  const fx = bt.fx;
  if (!fx || !fx.dirs) return; // sin golpe en curso
  fx.t += dt;
  const total = BATON.swingTime + BATON.fadeTime;
  if (fx.t >= total) {
    bt.fx = null;
    return;
  }
  const { x: ox, y: oy } = getOrigin(scene);
  // Justo por encima del jugador (y de los enemigos que tiene a su altura).
  g.setDepth(getWorldEntityDepth(scene.player.y, 2));

  const progress = Math.min(1, fx.t / BATON.swingTime);
  const fade = fx.t <= BATON.swingTime ? 1 : 1 - (fx.t - BATON.swingTime) / BATON.fadeTime;
  const r = fx.radius;
  const steps = 10;

  fx.dirs.forEach(dir => {
    const from = fx.reverse ? dir + fx.half : dir - fx.half;
    const to = fx.reverse ? dir - fx.half : dir + fx.half;
    const lead = from + (to - from) * progress;

    // Estela (cuña rellena hasta donde ha llegado la porra).
    g.fillStyle(0xfef3c7, 0.22 * fade);
    g.beginPath();
    g.moveTo(ox, oy);
    for (let s = 0; s <= steps; s++) {
      const a = from + (lead - from) * (s / steps);
      g.lineTo(ox + Math.cos(a) * r, oy + Math.sin(a) * r);
    }
    g.closePath();
    g.fillPath();

    // Borde exterior del barrido.
    g.lineStyle(3, 0xfde68a, 0.75 * fade);
    g.beginPath();
    for (let s = 0; s <= steps; s++) {
      const a = from + (lead - from) * (s / steps);
      const px = ox + Math.cos(a) * r;
      const py = oy + Math.sin(a) * r;
      if (s === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.strokePath();

    // La porra (solo mientras barre).
    if (fx.t <= BATON.swingTime) {
      const inner = r * 0.3;
      g.lineStyle(5, 0x1f2937, 1);
      g.lineBetween(ox + Math.cos(lead) * inner, oy + Math.sin(lead) * inner, ox + Math.cos(lead) * r, oy + Math.sin(lead) * r);
      g.lineStyle(1.5, 0x9ca3af, 1);
      g.lineBetween(ox + Math.cos(lead) * inner, oy + Math.sin(lead) * inner, ox + Math.cos(lead) * r, oy + Math.sin(lead) * r);
    }
  });
}

export const BATON_WEAPON = {
  kind: 'melee',
  id: 'baton',
  name: 'Defensa',
  icon: ICON,
  iconImage: ICON_IMAGE, // el HUD de la partida no muestra HTML: usa la imagen directamente

  initStats: () => ({
    baton: { enabled: false, damage: 20, cooldown: 1.1, radius: 52, arcDeg: 100, arcs: 1, timer: 0, fx: null, swingReverse: false }
  }),
  isActive: (p) => Boolean(p.baton?.enabled),

  upgrades: [
    {
      id: 'baton',
      activator: true,
      maxLevel: 1,
      icon: ICON,
      title: 'Defensa',
      desc: 'Porra reglamentaria: golpea a los enemigos que tienes delante y los aparta',
      requires: (p) => !p.baton?.enabled,
      apply: (p) => {
        p.baton.enabled = true;
        p.baton.timer = 0.3;
      }
    },
    {
      id: 'baton_dmg',
      maxLevel: 4,
      icon: ICON,
      title: 'Golpe seco',
      desc: 'Aumenta el daño de la Defensa (+30%)',
      requires: (p) => Boolean(p.baton?.enabled),
      apply: (p) => { p.baton.damage = Math.round(p.baton.damage * 1.3); }
    },
    {
      id: 'baton_area',
      maxLevel: 4,
      icon: ICON,
      title: 'Barrido amplio',
      desc: 'La Defensa llega más lejos (+15%) y abarca más ángulo',
      requires: (p) => Boolean(p.baton?.enabled),
      apply: (p) => {
        p.baton.radius = Math.round(p.baton.radius * 1.15);
        p.baton.arcDeg = Math.min(BATON.maxArcDeg, p.baton.arcDeg + 15);
      }
    },
    {
      id: 'baton_arcs',
      maxLevel: BATON.maxArcs - 1,
      icon: ICON,
      title: 'Moliente',
      desc: '+1 arco de golpe en otra dirección (con 4 arcos cubre todo a tu alrededor)',
      requires: (p) => Boolean(p.baton?.enabled) && (p.baton.arcs || 1) < BATON.maxArcs,
      apply: (p) => { p.baton.arcs = Math.min(BATON.maxArcs, (p.baton.arcs || 1) + 1); }
    },
    {
      id: 'baton_cd',
      maxLevel: 3,
      icon: ICON,
      title: 'Reflejos',
      desc: 'La Defensa golpea más a menudo',
      requires: (p) => Boolean(p.baton?.enabled),
      apply: (p) => { p.baton.cooldown = Math.max(0.5, Number((p.baton.cooldown * 0.85).toFixed(3))); }
    }
  ],

  update(scene, st, dt, rate, enemies) {
    const bt = st.baton;
    bt.timer = (bt.timer ?? 0) - dt * rate;
    if (bt.timer <= 0) {
      bt.timer = bt.cooldown || 1.1;
      swingBaton(scene, st, enemies);
    }
    drawSwing(scene, st, dt);
  }
};
