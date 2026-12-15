// @ts-nocheck
// Defensa (porra reglamentaria): golpe cuerpo a cuerpo en abanico delante de hacia donde mira el
// jugador. Arma inicial del Vigilante (data/characters.js → startingWeapon: 'baton').
// Con "Molinete" golpea en varias direcciones a la vez (2 arcos: delante y detrás; 4: todo alrededor).
// El alcance crece con la pasiva Sentidos (stats.areaMult).
// Evolución: PORRA DE CHOQUE (Defensa MAX + la pasiva Sentidos; 16/12/2026, antes «Sexto Sentido», un
// parry cada 6 s que apenas se veía): cada porrazo lanza una ONDA DE CHOQUE dorada por cada arco que
// atraviesa a todos los enemigos a su paso, y cada porrazo que acierta te cura 1 PS (como mucho 1 por
// segundo). Además, la porra llega más lejos.
import { AudioSys } from '../audio.js?v=219';
import { getWorldEntityDepth, pixelIconHtml } from '../utils.js?v=219';
import { getWeaponDamageMult } from './damage.js?v=219';

// No hay emoji de porra: icono propio en pixel art (16x16). En el HUD se usa la imagen (iconImage)
// y en los textos HTML, la misma imagen como <img>.
const ICON_IMAGE = 'img/Items/icon_baton.png';
const ICON = pixelIconHtml(ICON_IMAGE);

// Ajustes del golpe:
//   knockback   retroceso de los enemigos normales (los jefes no se mueven): durante `time` segundos
//               salen despedidos a `speed` px/s (≈23 px), +perLevel por cada nivel de Golpe seco
//               (al máximo ≈40 px). Lo aplica updateEnemies() (systems/enemies.js) con velocidad, así
//               respeta los obstáculos (antes se movía al enemigo 12 px de golpe y podía quedar dentro
//               de uno).
//   maxArcDeg   ángulo máximo de cada arco (con Barrido amplio)
//   maxArcs     arcos como máximo (con Molinete)
//   swingTime   segundos que tarda en dibujarse el barrido · fadeTime: segundos que tarda en desaparecer
const BATON = { knockback: { speed: 190, time: 0.12, perLevel: 35 }, maxArcDeg: 150, maxArcs: 4, swingTime: 0.12, fadeTime: 0.14 };

// Porra de choque (la EVO):
//   reachMult  el porrazo llega más lejos (× su alcance)
//   wave       onda de choque: velocidad (px/s), vida (ms: ~260 px), tamaño, daño (× un porrazo) y empujón
//   heal       PS que cura cada porrazo que acierta · healEvery: como mucho cada tantos segundos
const EVO = { reachMult: 1.2, wave: { speed: 420, lifeMs: 620, scale: 1.4, dmgMult: 1, knock: 1 }, heal: 1, healEvery: 1 };
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const GOLD = 0xfacc15;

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
  return (st.baton?.radius || 52) * (st.areaMult || 1) * (st.evolved?.baton ? EVO.reachMult : 1);
}

// Daño de un porrazo (con el daño cuerpo a cuerpo del personaje).
function swingDamage(st) {
  return Math.max(1, Math.round((st.baton?.damage || 20) * getWeaponDamageMult(st, 'melee')));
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

  const charged = Boolean(st.evolved?.baton); // con la Porra de choque el barrido sale dorado
  const dmg = swingDamage(st);
  const KB = BATON.knockback;
  const knockSpeed = KB.speed + KB.perLevel * (Number(st.upgradeCounts?.baton_dmg) || 0);
  // Objetos rompibles dentro de algún arco (systems/breakables.js).
  scene.breakBreakablesInRadius?.(ox, oy, radius, (b) => {
    const a = Math.atan2(b.y - oy, b.x - ox);
    return dirs.some(dir => Math.abs(angleDiff(a, dir)) <= half + 0.3);
  });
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
      eData.knockT = KB.time;
      eData.knockVx = (dx / dist) * knockSpeed;
      eData.knockVy = (dy / dist) * knockSpeed;
    }
  }

  // PORRA DE CHOQUE: una onda por arco y curación si ha acertado.
  if (charged) {
    const W = EVO.wave;
    const depth = getWorldEntityDepth(scene.player.y, 6000);
    dirs.forEach(dir => {
      const proj = scene.spawnPlayerProjectile('baton_wave', dir, W.speed, depth, Math.max(1, Math.round(dmg * W.dmgMult)), 999, W.lifeMs,
        { x: ox + Math.cos(dir) * radius * 0.5, y: oy + Math.sin(dir) * radius * 0.5, scale: W.scale });
      const d = proj?.getData('proj');
      if (d) d.knock = W.knock;
    });
    bt.healT = (bt.healT ?? 0);
    if (hits > 0 && scene.time.now >= bt.healT && st.hp > 0 && st.hp < st.maxHp) {
      bt.healT = scene.time.now + EVO.healEvery * 1000;
      st.hp = Math.min(st.maxHp, st.hp + EVO.heal);
    }
  }

  // Datos para el dibujo del barrido (alterna el sentido en cada golpe).
  bt.swingReverse = !bt.swingReverse;
  bt.fx = { t: 0, dirs, half, radius, reverse: bt.swingReverse, charged };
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

    // Estela (cuña rellena hasta donde ha llegado la porra). Con la Porra de choque, dorada.
    g.fillStyle(fx.charged ? 0xfde68a : 0xfef3c7, 0.22 * fade);
    g.beginPath();
    g.moveTo(ox, oy);
    for (let s = 0; s <= steps; s++) {
      const a = from + (lead - from) * (s / steps);
      g.lineTo(ox + Math.cos(a) * r, oy + Math.sin(a) * r);
    }
    g.closePath();
    g.fillPath();

    // Borde exterior del barrido.
    g.lineStyle(3, fx.charged ? 0xfacc15 : 0xfde68a, 0.75 * fade);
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
    baton: { enabled: false, damage: 25, cooldown: 1.1, radius: 52, arcDeg: 100, arcs: 1, timer: 0, fx: null, swingReverse: false }
  }),
  isActive: (p) => Boolean(p.baton?.enabled),
  // Inventario (tienda, data/shop.js → perm_amount): +n proyectiles/unidades al activarse el arma.
  amount: (p, n) => { p.baton.arcs = Math.min(BATON.maxArcs, (p.baton.arcs || 1) + n); },

  upgrades: [
    {
      id: 'baton',
      activator: true,
      maxLevel: 1,
      icon: ICON,
      title: 'Defensa',
      desc: 'Porra reglamentaria: golpea a los enemigos que tienes delante y los hace retroceder',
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
      desc: '+8 de daño a la Defensa y golpea con más fuerza (más retroceso)',
      requires: (p) => Boolean(p.baton?.enabled),
      apply: (p) => { p.baton.damage = (p.baton.damage || 25) + 8; }
    },
    {
      id: 'baton_area',
      maxLevel: 4,
      icon: ICON,
      title: 'Barrido amplio',
      desc: 'La Defensa llega más lejos (+8) y abarca más ángulo',
      requires: (p) => Boolean(p.baton?.enabled),
      apply: (p) => {
        p.baton.radius = (p.baton.radius || 52) + 8;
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
      desc: 'La Defensa golpea más a menudo (−0,17 s)',
      requires: (p) => Boolean(p.baton?.enabled),
      apply: (p) => { p.baton.cooldown = Math.max(0.5, Number(((p.baton.cooldown || 1.1) - 0.17).toFixed(3))); }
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
  },

  // id 'alta_tension': el de las EVO anteriores (Porra de Alta Tensión, Sexto Sentido); se queda por los
  // logros y las estadísticas guardadas.
  evolution: {
    id: 'alta_tension',
    name: 'Porra de choque',
    icon: '⚡',
    desc: 'Cada porrazo lanza una <strong>onda de choque</strong> que atraviesa a todos los enemigos a su paso y <strong>te cura 1 PS</strong> al acertar. Además, la porra llega más lejos.',
    passive: 'senses', // Sentidos
    apply: (p) => { p.baton.healT = 0; }
  }
};
