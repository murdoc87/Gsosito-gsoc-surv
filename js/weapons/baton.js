// @ts-nocheck
// Defensa (porra reglamentaria): golpe cuerpo a cuerpo en abanico delante de hacia donde mira el
// jugador. Arma inicial del Vigilante (data/characters.js → startingWeapon: 'baton').
// Con "Molinete" golpea en varias direcciones a la vez (2 arcos: delante y detrás; 4: todo alrededor).
// El alcance crece con la pasiva Sentidos (stats.areaMult).
// Evolución: SEXTO SENTIDO (Defensa MAX + la pasiva Sentidos; 12/12/2026, antes «Porra de Alta
// Tensión» con el Tamper): cada SIXTH.cooldown s el siguiente golpe que te iba a dar lo PARAS
// («PARRY!», sin daño) y respondes con una estocada de largo alcance que hace el doble de daño. Vale
// también contra proyectiles (la estocada sale hacia de donde vino) y ataques de área. Además, la porra
// llega más lejos. El parry lo pide combat.js → damagePlayer (tryBatonParry).
import Phaser from '../phaser.js?v=206';
import { AudioSys } from '../audio.js?v=206';
import { getWorldEntityDepth, pixelIconHtml } from '../utils.js?v=206';
import { getWeaponDamageMult } from './damage.js?v=206';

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

// Sexto Sentido (la EVO):
//   cooldown      segundos entre un parry y el siguiente
//   reachMult     el porrazo llega más lejos (× su alcance)
//   thrustLength  largo de la estocada del contragolpe (px; crece con Sentidos) · thrustWidth: ancho
//   thrustMult    daño de la estocada (× el daño de un porrazo)
//   invuln        s sin recibir daño tras el parry (para que la multitud no te pille justo después)
//   stun / push   aturde (s) y empuja (px/s, durante 0,15 s) a los que toca (no a los jefes)
//   fxTime        s que se ve la estocada
const SIXTH = { cooldown: 6, reachMult: 1.2, thrustLength: 340, thrustWidth: 30, thrustMult: 2, invuln: 0.5, stun: 0.6, push: 260, fxTime: 0.28 };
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
  return (st.baton?.radius || 52) * (st.areaMult || 1) * (st.evolved?.baton ? SIXTH.reachMult : 1);
}

// Daño de un porrazo (con el daño cuerpo a cuerpo del personaje).
function swingDamage(st) {
  return Math.max(1, Math.round((st.baton?.damage || 20) * getWeaponDamageMult(st, 'melee')));
}

// SEXTO SENTIDO: la llama combat.js → damagePlayer antes de quitar vida. Si el parry está listo, lo
// gasta: no hay daño (devuelve true), «PARRY!» y estocada hacia `from` ({ x, y }: de dónde venía el
// golpe; sin él, al enemigo más cercano o hacia donde miras).
export function tryBatonParry(scene, st, opts = {}) {
  if (!st?.evolved?.baton || !st.baton?.enabled || opts.dot) return false;
  if ((st.baton.parryT ?? 0) > 0) return false;
  st.baton.parryT = SIXTH.cooldown;
  st.invulnTimer = Math.max(st.invulnTimer || 0, SIXTH.invuln);
  const p = scene.player;
  let target = opts.from;
  if (!target) {
    const { targets } = scene.findNearestEnemies(scene.enemies.getChildren(), 1, 600, p.x, p.y);
    target = targets[0] || { x: p.x + Math.cos(scene.facingAngle ?? 0) * 100, y: p.y + Math.sin(scene.facingAngle ?? 0) * 100 };
  }
  const aim = Math.atan2(target.y - (p.y + 4), target.x - p.x);
  thrust(scene, st, aim);
  scene.addFloatingText(p.x, p.y - 44, 'PARRY!', '#facc15');
  scene.cameras.main.shake(90, 0.006);
  AudioSys.batonHit();
  return true;
}

// Estocada del contragolpe: línea recta desde el jugador; daña (×thrustMult), aturde y empuja a todos
// los que toca.
function thrust(scene, st, aim) {
  const { x: ox, y: oy } = getOrigin(scene);
  const len = SIXTH.thrustLength * (st.areaMult || 1);
  const half = SIXTH.thrustWidth / 2;
  const ca = Math.cos(aim);
  const sa = Math.sin(aim);
  const dmg = Math.round(swingDamage(st) * SIXTH.thrustMult);
  const enemies = scene.enemies.getChildren();
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.active) continue;
    const d = e.getData('enemy');
    if (!d || d.hp <= 0) continue;
    const dx = e.x - ox;
    const dy = e.y - oy;
    const along = dx * ca + dy * sa;
    const across = Math.abs(-dx * sa + dy * ca);
    const er = e.body ? Math.max(e.body.halfWidth, e.body.halfHeight) : 10;
    if (along < -er || along > len + er || across > half + er) continue;
    scene.damageEnemy(e, dmg);
    if (e.active && !d.isBoss) {
      if (!d.unstoppable) d.stunTimer = Math.max(d.stunTimer || 0, SIXTH.stun);
      d.knockT = 0.15;
      d.knockVx = ca * SIXTH.push;
      d.knockVy = sa * SIXTH.push;
    }
  }
  st.baton.thrustFx = { t: 0, ox, oy, aim, len };
  AudioSys.batonSwing();
}

// Recarga del parry y su aviso: al estar listo, destello blanco alrededor del personaje y «ding»; y
// mientras está listo, una estrellita blanca gira sobre su cabeza.
function updateParry(scene, st, dt) {
  const bt = st.baton;
  const wasReady = (bt.parryT ?? 0) <= 0;
  bt.parryT = Math.max(0, (bt.parryT ?? 0) - dt);
  const ready = bt.parryT <= 0;
  if (ready && !wasReady) {
    AudioSys.popupDing();
    bt.readyFx = 0.3;
  }
  if (!scene.parryGfx || !scene.parryGfx.scene) scene.parryGfx = scene.add.graphics();
  const g = scene.parryGfx;
  g.clear();
  const p = scene.player;
  g.setDepth(getWorldEntityDepth(p.y, 3));
  // Destello al cargarse
  if (bt.readyFx > 0) {
    bt.readyFx -= dt;
    const k = 1 - Math.max(0, bt.readyFx) / 0.3;
    g.fillStyle(0xffffff, 0.55 * (1 - k)).fillCircle(p.x, p.y, 14 + k * 26);
    g.lineStyle(3, 0xffffff, 0.9 * (1 - k)).strokeCircle(p.x, p.y, 18 + k * 34);
  }
  if (!ready) return;
  // Estrellita de 4 puntas sobre la cabeza
  const t = scene.time.now / 1000;
  const sx = p.x;
  const sy = p.y - p.displayHeight / 2 - 10 + Math.sin(t * 4) * 1.5;
  const r = 6 + Math.sin(t * 6) * 1.2;
  const rot = t * 2;
  g.fillStyle(0xffffff, 0.35).fillCircle(sx, sy, r * 1.2);
  g.fillStyle(0xffffff, 1);
  for (let q = 0; q < 4; q++) {
    const a = rot + (q * Math.PI) / 2;
    g.fillTriangle(
      sx + Math.cos(a) * r * 1.6, sy + Math.sin(a) * r * 1.6,
      sx + Math.cos(a + 0.6) * r * 0.35, sy + Math.sin(a + 0.6) * r * 0.35,
      sx + Math.cos(a - 0.6) * r * 0.35, sy + Math.sin(a - 0.6) * r * 0.35
    );
  }
}

// Dibujo de la estocada: la porra estirada con estela blanca y amarilla y chispas al final.
function drawThrust(scene, st, dt) {
  const fx = st.baton.thrustFx;
  if (!scene.batonShockGraphics) scene.batonShockGraphics = scene.add.graphics().setDepth(getWorldEntityDepth(0, 12000));
  const g = scene.batonShockGraphics;
  g.clear();
  if (!fx) return;
  fx.t += dt;
  if (fx.t >= SIXTH.fxTime) { st.baton.thrustFx = null; return; }
  const k = fx.t / SIXTH.fxTime;
  const grow = Math.min(1, fx.t / 0.07);
  const a = 1 - k;
  const ex = fx.ox + Math.cos(fx.aim) * fx.len * grow;
  const ey = fx.oy + Math.sin(fx.aim) * fx.len * grow;
  g.lineStyle(SIXTH.thrustWidth, 0xfacc15, 0.25 * a).lineBetween(fx.ox, fx.oy, ex, ey);
  g.lineStyle(SIXTH.thrustWidth * 0.45, 0xfef9c3, 0.6 * a).lineBetween(fx.ox, fx.oy, ex, ey);
  g.lineStyle(5, 0x1f2937, a).lineBetween(fx.ox, fx.oy, ex, ey);
  g.lineStyle(2, 0xffffff, a).lineBetween(fx.ox, fx.oy, ex, ey);
  for (let i = 0; i < 6; i++) {
    const sa = fx.aim + (i - 2.5) * 0.45;
    const d = 6 + k * 22;
    g.fillStyle(i % 2 ? 0xffffff : 0xfacc15, a).fillCircle(ex + Math.cos(sa) * d, ey + Math.sin(sa) * d, 2.2);
  }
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

  const charged = Boolean(st.evolved?.baton); // con Sexto Sentido el barrido sale dorado
  const dmg = swingDamage(st);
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
    scene.damageEnemy(enemy, dmg);
    if (enemy.active && !eData.isBoss && dist > 0) {
      eData.knockT = KB.time;
      eData.knockVx = (dx / dist) * knockSpeed;
      eData.knockVy = (dy / dist) * knockSpeed;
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

    // Estela (cuña rellena hasta donde ha llegado la porra). Con Sexto Sentido, dorada.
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
    if (st.evolved?.baton) updateParry(scene, st, dt);
    if (st.evolved?.baton || st.baton.thrustFx) drawThrust(scene, st, dt);
  },

  // Recarga del parry (Sexto Sentido) en el hueco del HUD: 1 recién gastado, 0 listo.
  hudCooldown(scene) {
    const st = scene.player?.getData('stats');
    if (!st?.evolved?.baton) return 0;
    return Math.max(0, Math.min(1, (st.baton.parryT || 0) / SIXTH.cooldown));
  },

  // id 'alta_tension': el de la EVO anterior (Porra de Alta Tensión); se queda por los logros y partidas.
  evolution: {
    id: 'alta_tension',
    name: 'Sexto Sentido',
    icon: '🛡️',
    desc: `El Vigilante intuye los golpes: cada ${SIXTH.cooldown} s, el siguiente que te iba a dar lo <strong>paras (PARRY!)</strong> y respondes con una <strong>estocada de largo alcance que hace el doble de daño</strong>. También para proyectiles. Además, la porra llega más lejos.`,
    passive: 'senses', // Sentidos
    apply: (p) => { p.baton.parryT = 0; }
  }
};
