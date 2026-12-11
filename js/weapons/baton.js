// @ts-nocheck
// Defensa (porra reglamentaria): golpe cuerpo a cuerpo en abanico delante de hacia donde mira el
// jugador. Arma inicial del Vigilante (data/characters.js → startingWeapon: 'baton').
// Con "Molinete" golpea en varias direcciones a la vez (2 arcos: delante y detrás; 4: todo alrededor).
// El alcance crece con la pasiva Sentidos (stats.areaMult).
// Evolución: Porra de Alta Tensión (Defensa MAX + Ataque Tamper MAX, que se consume): cada porrazo
// electrifica a los enemigos golpeados y de ellos saltan rayos en cadena a los de alrededor.
import Phaser from '../phaser.js?v=204';
import { AudioSys } from '../audio.js?v=204';
import { getWorldEntityDepth, pixelIconHtml } from '../utils.js?v=204';
import { getWeaponDamageMult } from './damage.js?v=204';
import { drawBolt } from './tamper.js?v=204';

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

// Porra de Alta Tensión (usa los valores que tenía el Tamper al fusionarse: daño y nº de objetivos):
//   sources     enemigos golpeados de los que salta la cadena: max(este mínimo, objetivos del Tamper)
//   jumps       saltos de cada cadena (jumpsStorm si el Tamper ya era Ataque estático)
//   range       alcance de cada salto (px; crece con Sentidos)
//   hitMult     daño eléctrico extra a cada enemigo golpeado (× daño del Tamper)
//   chainMult   daño de cada salto (× daño del Tamper)
//   swingMult   el propio porrazo electrificado pega más (× daño de la Defensa)
//   fxTime      segundos que se ven los rayos
// Medido en el navegador (70 enemigos duros alrededor, 40 s): Defensa + Tamper ~79.000 de daño;
// Porra de Alta Tensión ~1,7× eso. (El 4/12/2026 se subieron hitMult/chainMult a 1,3/1,15 y el
// 5/12/2026 se devolvieron a 1,0/0,9: ahora pide el Tamper a NV.8, que ya trae más daño.)
const SHOCK = { sources: 4, jumps: 3, jumpsStorm: 5, range: 130, hitMult: 1.0, chainMult: 0.9, swingMult: 1.4, fxTime: 0.16 };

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

  const charged = Boolean(st.evolved?.baton);
  const dmg = Math.max(1, Math.round((bt.damage || 20) * getWeaponDamageMult(st, 'melee') * (charged ? SHOCK.swingMult : 1)));
  const hitList = charged ? [] : null;
  const KB = BATON.knockback;
  const knockSpeed = KB.speed + KB.perLevel * (Number(st.upgradeCounts?.baton_dmg) || 0);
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
    if (hitList) hitList.push(enemy);
    scene.damageEnemy(enemy, dmg);
    if (enemy.active && !eData.isBoss && dist > 0) {
      eData.knockT = KB.time;
      eData.knockVx = (dx / dist) * knockSpeed;
      eData.knockVy = (dy / dist) * knockSpeed;
    }
  }

  if (charged && hitList.length) electrify(scene, st, hitList, enemies);

  // Datos para el dibujo del barrido (alterna el sentido en cada golpe).
  bt.swingReverse = !bt.swingReverse;
  bt.fx = { t: 0, dirs, half, radius, reverse: bt.swingReverse, charged };
  AudioSys.batonSwing();
  if (hits > 0) AudioSys.batonHit();
}

// Porra de Alta Tensión: descarga en los golpeados y cadena de rayos a los de alrededor.
function electrify(scene, st, hitList, enemies) {
  const tp = st.tamper || {};
  const shockDmg = Math.max(1, Math.round((tp.damage || 32) * getWeaponDamageMult(st, 'melee')));
  const sourceCount = Math.min(hitList.length, Math.max(SHOCK.sources, tp.targets || 1));
  const jumps = st.evolved?.tamper ? SHOCK.jumpsStorm : SHOCK.jumps;
  const range = SHOCK.range * (st.areaMult || 1);
  const sources = Phaser.Utils.Array.Shuffle(hitList.filter(e => e.active)).slice(0, sourceCount);
  // Saltos calculados ANTES de hacer daño (al morir, un enemigo se desactiva).
  const chains = [];
  sources.forEach(src => {
    const { targets } = scene.findNearestEnemies(enemies, jumps + 1, range, src.x, src.y);
    targets.forEach(t => { if (t !== src) chains.push([src, t]); });
  });
  const bolts = chains.map(([a, b]) => [a.x, a.y, b.x, b.y]);
  const sparks = sources.map(e => [e.x, e.y]);
  const hitDmg = Math.max(1, Math.round(shockDmg * SHOCK.hitMult));
  const chainDmg = Math.max(1, Math.round(shockDmg * SHOCK.chainMult));
  sources.forEach(e => { if (e.active) scene.damageEnemy(e, hitDmg, { noCrit: true }); });
  chains.forEach(([, to]) => { if (to.active) scene.damageEnemy(to, chainDmg); });
  st.baton.shockFx = { t: 0, bolts, sparks };
  if (sources.length) AudioSys.tamperZap();
}

function drawShock(scene, st, dt) {
  const fx = st.baton.shockFx;
  if (!scene.batonShockGraphics) scene.batonShockGraphics = scene.add.graphics().setDepth(getWorldEntityDepth(0, 12000));
  const g = scene.batonShockGraphics;
  g.clear();
  if (!fx) return;
  fx.t += dt;
  if (fx.t >= SHOCK.fxTime) { st.baton.shockFx = null; return; }
  const a = 1 - fx.t / SHOCK.fxTime;
  g.setAlpha(a);
  fx.bolts.forEach(([x1, y1, x2, y2]) => drawBolt(g, x1, y1 - 6, x2, y2 - 6, 0x7c3aed, 0xe0f2fe, 7));
  fx.sparks.forEach(([x, y]) => {
    g.fillStyle(0xe0f2fe, 0.95);
    g.fillCircle(x, y - 6, 6);
    g.lineStyle(2, 0x67e8f9, 0.9);
    g.strokeCircle(x, y - 6, 11);
  });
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

    // Estela (cuña rellena hasta donde ha llegado la porra). Con Alta Tensión, eléctrica.
    g.fillStyle(fx.charged ? 0xc4b5fd : 0xfef3c7, 0.22 * fade);
    g.beginPath();
    g.moveTo(ox, oy);
    for (let s = 0; s <= steps; s++) {
      const a = from + (lead - from) * (s / steps);
      g.lineTo(ox + Math.cos(a) * r, oy + Math.sin(a) * r);
    }
    g.closePath();
    g.fillPath();

    // Borde exterior del barrido.
    g.lineStyle(3, fx.charged ? 0x67e8f9 : 0xfde68a, 0.75 * fade);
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
    if (st.evolved?.baton || st.baton.shockFx) drawShock(scene, st, dt);
  },

  evolution: {
    id: 'alta_tension',
    name: 'Porra de Alta Tensión',
    icon: '⚡',
    desc: `El Tamper se enchufa a tu Defensa: cada porrazo <strong>electrifica a los golpeados</strong> y de ellos <strong>saltan rayos en cadena</strong> a los enemigos cercanos (más saltos si tenías el Ataque estático). La Defensa sigue mejorando. Libera el hueco del Tamper.`,
    // Receta de arma + arma (como las uniones de Vampire Survivors): pide el Ataque Tamper al máximo
    // (NV.8) y lo consume.
    requiresWeapons: { tamper: 8 },
    consumes: ['tamper'],
    apply: () => {}
  }
};
