// @ts-nocheck
// TORRETA AUTOMÁTICA (arma inicial del Técnico; los demás personajes la compran en Armas Chang Choo
// Yo: data/weaponShop.js). El jugador coloca solo una torreta cerca, del lado donde hay más
// enemigos. La torreta dispara al enemigo más cercano; una barrita encima marca lo que le queda y,
// al acabarse, EXPLOTA (daño en área y un empujón). Unos segundos después se coloca otra.
// Si el jugador se aleja demasiado de una torreta, esta explota antes de tiempo y se coloca la
// siguiente antes: así el arma va con el jugador y no se quedan torretas olvidadas.
//
// EQUILIBRIO (comparado con el Láser inicial: 18 de daño cada 1 s, que mata de un tiro a ratas y gatos):
//   Hay 11 mejoras para 7 niveles (daño ×3, cadencia ×3, duración ×2, torretas ×3): hay que elegir.
//                         Inicio (NV.1)     Máximo de cada mejora
//   Torretas a la vez     1                 4 (10/12/2026; antes 3)
//   Daño por disparo      14 (cada 0,6 s)   26 (cada 0,39 s)
//   Alcance               270 px            270 px
//   Duración / recarga    6 s / 1,5 s       12 s / 1,5 s
//   Explosión (r 85 px)   5 × el disparo    (70 → 130), y aparta a los enemigos del jugador ~85 px
//   Balas                 atraviesan 1 enemigo (perforan: pierce 2)
// 10/12/2026: duran menos (8 → 6 s), se recolocan antes (2,5 → 1,5 s), explotan más (×4 → ×5) y sus
// balas perforan. Así rinden más sin premiar quedarse quieto: cada torreta nueva se pone donde estás
// y la explosión es el golpe gordo, así que moverse no hace perder daño.
// 14 de daño: mata de un tiro a lo que sale al principio (con 7-9 hacían falta dos y se quedaba
// muy atrás). Probado con el jugador quieto 90 s en el turno de día (7/12/2026): la torreta hizo el
// mismo daño que el Láser (62 bajas frente a 66). Su punto débil es moverse mucho: las torretas no
// te siguen (en el simulador, cuyo bot no para de dar vueltas, el Técnico aguanta algo menos).
// Por eso el Técnico lleva +50 % de radio de recogida (data/characters.js): sus torretas matan
// lejos de él y así le llega la experiencia.
// Gráficos: texturas 'turret_base', 'turret_gun' y 'turret_bullet' generadas en js/textures.js.
import Phaser from '../phaser.js?v=182';
import { AudioSys } from '../audio.js?v=182';
import { getWorldEntityDepth, pixelIconHtml } from '../utils.js?v=182';
import { getWeaponDamageMult } from './damage.js?v=182';

// No hay emoji de torreta: icono propio en pixel art (16x16), como la Defensa. En el HUD se usa la
// imagen (iconImage) y en los textos HTML, la misma imagen como <img>.
const ICON_IMAGE = 'img/Items/icon_turret.png';
const ICON = pixelIconHtml(ICON_IMAGE);

// Ajustes fijos de la torreta:
//   placeMin/placeMax  distancia al jugador donde se coloca (px) · scan: radio para contar enemigos
//   leash              si el jugador se aleja más de esto (px, ya fuera de la pantalla), la torreta
//                      explota antes de tiempo (con 450 explotaban casi todas: el jugador se mueve)
//   leashRespawn       recarga tras explotar por alejarse (más corta que la normal)
//   blastRadius        radio de la explosión · blastMult: daño de la explosión = disparo × blastMult
//   bossBlastMult      los jefes reciben menos de la explosión (y no se mueven)
//   knock / knockTime  empujón de la explosión: knock px/s durante knockTime s (~85 px en el centro;
//                      la mitad en el borde del círculo)
//   bulletSpeed        velocidad de las balas · minLife: duración máxima con Batería ampliada
export const TURRET = {
  placeMin: 30, placeMax: 60, scan: 250, leash: 650, leashRespawn: 1.0,
  blastRadius: 85, blastMult: 5, bossBlastMult: 0.6, knock: 425, knockTime: 0.2, bulletSpeed: 430,
  scale: 1.5 // tamaño del dibujo de la torreta
};
const GUN_Y = 10; // altura del cañón sobre el punto de la torreta (px, ya escalado)
const PIERCE = 2; // enemigos que atraviesa cada bala (1 = se para en el primero)
// EVO: dos cañones; cada disparo saca una bala por cada uno, separadas ±TWIN_GAP px.
const TWIN_GAP = 4;

// EVOLUCIÓN «Café y cigarro...» (Torreta al máximo + Cafeína, 10/12/2026): todas las torretas se
// despliegan A LA VEZ en un anillo alrededor del jugador (las que tuvieras), con doble cañón (dos
// balas por disparo) y más cadencia, y se unen con rayos azules que dañan a los enemigos que los tocan.
//   radius     distancia de las torretas al jugador (px) · leash: si te alejas más del centro del
//              anillo, explotan todas y se vuelven a desplegar donde estés (tras leashRespawn s)
//   zapEvery   cada cuántos s hacen daño los rayos · zapMult: daño = disparo × zapMult
//   zapWidth   distancia al rayo a la que un enemigo cuenta como tocándolo (px)
//   zapSlow    los que tocan la valla van a ×zapSlow de velocidad durante zapSlowTime s
//   overload*  «¡PAUSA DEL CAFÉ!»: al acabarse la batería explotan todas en una onda azul de radio
//              overloadRadius, daño = disparo × overloadMult y aturden overloadStun s (no a los jefes);
//              se vuelven a desplegar a los overloadRespawn s. (Si te vas del anillo, explosión normal.)
// 10/12/2026: zapMult 0,6 → 1, la valla frena y la Pausa del café es nueva.
export const TURRET_RING = {
  radius: 110, leash: 260, leashRespawn: 0.4, zapEvery: 0.25, zapMult: 1, zapWidth: 14, zapSlow: 0.5, zapSlowTime: 0.6,
  overloadRadius: 130, overloadMult: 6, overloadStun: 0.6, overloadRespawn: 0.6
};
const TAU = Math.PI * 2;

// Distancia de un punto a un segmento.
function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

// Lugar para una torreta: del lado (de 8 posibles) con más enemigos cerca; si no hay, hacia donde mira.
function pickSpot(scene, enemies) {
  const p = scene.player;
  const counts = new Array(8).fill(0);
  const r2 = TURRET.scan * TURRET.scan;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.active) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    if (dx * dx + dy * dy > r2) continue;
    const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) & 7;
    counts[sector]++;
  }
  let best = -1;
  let bestN = 0;
  counts.forEach((n, i) => { if (n > bestN) { bestN = n; best = i; } });
  const facing = scene.isLookingLeft ? Math.PI : 0;
  const angle = (best >= 0 ? best * (Math.PI / 4) : facing) + (Math.random() - 0.5) * 0.5;
  const d = TURRET.placeMin + Math.random() * (TURRET.placeMax - TURRET.placeMin);
  const x = p.x + Math.cos(angle) * d;
  const y = p.y + 10 + Math.sin(angle) * d;
  // Nunca encima de un obstáculo (systems/props.js).
  const spot = scene.findFreeSpot ? scene.findFreeSpot(x, y, 0, 50, 18, 12) : { x, y };
  return clampToCraRoom(scene, spot);
}

// En la sala CRA, dentro de sus paredes (las mismas que limitan al jugador).
export function clampToCraRoom(scene, pos) {
  const b = scene.inCraDimension && scene.dimensionRoomBounds;
  if (!b) return pos;
  return { x: Phaser.Math.Clamp(pos.x, b.minX, b.maxX), y: Phaser.Math.Clamp(pos.y, b.minY, b.maxY) };
}

function placeTurret(scene, st, enemies, at = null) {
  const spot = at || pickSpot(scene, enemies);
  const depth = getWorldEntityDepth(spot.y);
  // La EVO («Café y cigarro...») tiene su dibujo: azul eléctrico y doble cañón (js/textures.js).
  const evo = Boolean(st.evolved?.turret);
  const base = scene.add.image(spot.x, spot.y, evo ? 'turret_base_evo' : 'turret_base').setDepth(depth).setScale(0.2);
  const gun = scene.add.image(spot.x, spot.y - GUN_Y, evo ? 'turret_gun_evo' : 'turret_gun').setOrigin(0.25, 0.5).setDepth(depth + 0.1).setScale(0.2);
  scene.tweens.add({ targets: [base, gun], scale: TURRET.scale, duration: 220, ease: 'Back.easeOut' });
  AudioSys.batonSwing();
  let glow = null;
  if (evo) {
    // Brillo azul a los pies y destello al desplegarse.
    glow = scene.add.ellipse(spot.x, spot.y + 12, 46, 16, 0x38bdf8, 0.3).setDepth(getWorldEntityDepth(spot.y, -3));
    scene.tweens.add({ targets: glow, alpha: 0.12, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const fl = scene.add.circle(spot.x, spot.y - GUN_Y, 22, 0x7dd3fc, 0.7).setDepth(depth + 0.2);
    scene.tweens.add({ targets: fl, scale: 2, alpha: 0, duration: 260, onComplete: () => fl.destroy() });
  }
  return { x: spot.x, y: spot.y, base, gun, glow, t: 0, life: st.turret.life, fireT: 0.35, flash: 0, evo };
}

// Disparo de una torreta al enemigo más cercano (la cadencia global, como en todas las armas) y
// retroceso del cañón.
function fireTurret(scene, tc, tur, dt, rate, enemies, dmg) {
  tur.fireT -= dt * rate;
  if (tur.fireT <= 0) {
    const { targets } = scene.findNearestEnemies(enemies, 1, tc.range || 270, tur.x, tur.y - GUN_Y);
    if (targets.length) {
      const tgt = targets[0];
      const ang = Phaser.Math.Angle.Between(tur.x, tur.y - GUN_Y, tgt.x, tgt.y);
      tur.gun.setRotation(ang).setFlipY(Math.cos(ang) < 0);
      const mx = tur.x + Math.cos(ang) * 16;
      const my = tur.y - GUN_Y + Math.sin(ang) * 16;
      const depth = getWorldEntityDepth(tur.y, 6000);
      if (tur.evo) {
        // Doble cañón: una bala por cada uno, en paralelo.
        const nx = -Math.sin(ang) * TWIN_GAP;
        const ny = Math.cos(ang) * TWIN_GAP;
        for (const s of [-1, 1]) {
          scene.spawnPlayerProjectile('turret_bullet_evo', ang, TURRET.bulletSpeed, depth, dmg, PIERCE, 700, { x: mx + nx * s, y: my + ny * s });
        }
      } else {
        scene.spawnPlayerProjectile('turret_bullet', ang, TURRET.bulletSpeed, depth, dmg, PIERCE, 700, { x: mx, y: my });
      }
      tur.fireT = tc.fireRate || 0.6;
      tur.flash = 0.06;
      AudioSys.shoot();
    } else {
      tur.fireT = 0.15; // nadie a tiro: vuelve a mirar enseguida
    }
  }
  // Fogonazo: el cañón retrocede un poco al disparar
  tur.flash = Math.max(0, tur.flash - dt);
  const back = tur.flash > 0 ? 2 : 0;
  tur.gun.setPosition(tur.x - Math.cos(tur.gun.rotation) * back, tur.y - GUN_Y - Math.sin(tur.gun.rotation) * back);
}

// «Café y cigarro...»: anillo de torretas con rayos entre ellas (ver TURRET_RING).
function updateTurretRing(scene, st, tc, slots, dt, rate, enemies, dmg) {
  const ring = scene._turretRing || (scene._turretRing = { wait: 0.3, cx: 0, cy: 0, zapT: 0, soundT: 0 });
  const p = scene.player;
  const zap = scene._turretZap || (scene._turretZap = scene.add.graphics().setDepth(getWorldEntityDepth(0, 10400)));
  zap.clear();
  const alive = slots.filter(s => s.turret);
  if (!alive.length) {
    ring.wait -= dt;
    if (ring.wait > 0) return;
    // Despliegue: todas a la vez, repartidas alrededor del jugador.
    const n = slots.length;
    const off = Math.random() * TAU;
    slots.forEach((slot, i) => {
      const a = off + (i * TAU) / n;
      let spot = { x: p.x + Math.cos(a) * TURRET_RING.radius, y: p.y + 10 + Math.sin(a) * TURRET_RING.radius };
      if (scene.findFreeSpot) spot = scene.findFreeSpot(spot.x, spot.y, 0, 40, 18, 12);
      slot.turret = placeTurret(scene, st, enemies, clampToCraRoom(scene, spot));
      slot.turret.fireT = 0.2 + i * 0.05;
    });
    ring.cx = p.x;
    ring.cy = p.y;
    AudioSys.tamperZap();
    return;
  }
  // Explotan todas juntas: batería acabada o el jugador se ha ido del anillo.
  const first = alive[0].turret;
  const far = Math.hypot(p.x - ring.cx, p.y - ring.cy) > TURRET_RING.leash;
  if (first.t >= first.life || far) {
    if (far) {
      alive.forEach(s => { explodeTurret(scene, st, s.turret, enemies); s.turret = null; });
    } else {
      // ¡PAUSA DEL CAFÉ!: sobrecarga, explotan todas a la vez en una onda azul grande que aturde.
      alive.forEach(s => {
        explodeTurret(scene, st, s.turret, enemies, { radius: TURRET_RING.overloadRadius, mult: TURRET_RING.overloadMult, stun: TURRET_RING.overloadStun, blue: true });
        s.turret = null;
      });
      scene.addFloatingText(p.x, p.y - 34, '☕ ¡PAUSA DEL CAFÉ!', '#7dd3fc');
    }
    ring.wait = far ? TURRET_RING.leashRespawn : TURRET_RING.overloadRespawn;
    slots.forEach(s => { s.wait = ring.wait; s.waitTotal = ring.wait; });
    return;
  }
  alive.forEach(s => {
    s.turret.t += dt;
    fireTurret(scene, tc, s.turret, dt, rate, enemies, dmg);
    // Humo de "cigarro" de vez en cuando.
    if (Math.random() < dt * 0.7) {
      const t = s.turret;
      const puff = scene.add.circle(t.x + 3, t.y - GUN_Y - 6, 2.5, 0xcbd5e1, 0.55).setDepth(getWorldEntityDepth(t.y, 60));
      scene.tweens.add({ targets: puff, x: puff.x + 6 + Math.random() * 6, y: puff.y - 22, scale: 2.4, alpha: 0, duration: 1100, onComplete: () => puff.destroy() });
    }
  });
  // Rayos: cada torreta con la siguiente del anillo (con 2, uno solo).
  const pts = alive.map(s => ({ x: s.turret.x, y: s.turret.y - GUN_Y }));
  const segs = [];
  for (let i = 0; i < pts.length; i++) {
    if (pts.length === 2 && i === 1) break;
    if (pts.length < 2) break;
    segs.push([pts[i], pts[(i + 1) % pts.length]]);
  }
  segs.forEach(([a, b]) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const path = [{ x: a.x, y: a.y }];
    const steps = Math.max(4, Math.round(len / 18));
    for (let k = 1; k < steps; k++) {
      const off = (Math.random() - 0.5) * 12;
      path.push({ x: a.x + dx * (k / steps) + nx * off, y: a.y + dy * (k / steps) + ny * off });
    }
    path.push({ x: b.x, y: b.y });
    zap.lineStyle(11, 0x38bdf8, 0.28);
    zap.strokePoints(path, false);
    zap.lineStyle(5, 0x7dd3fc, 0.55);
    zap.strokePoints(path, false);
    zap.lineStyle(2.5, 0xf0f9ff, 1);
    zap.strokePoints(path, false);
    // Chispas que recorren la valla.
    const tt = scene.time.now / 1000;
    for (let k = 0; k < 2; k++) {
      const f = (tt * 1.6 + k * 0.5 + (a.x % 7) * 0.1) % 1;
      zap.fillStyle(0xffffff, 0.95);
      zap.fillCircle(a.x + dx * f, a.y + dy * f, 3);
      zap.fillStyle(0x7dd3fc, 0.5);
      zap.fillCircle(a.x + dx * f, a.y + dy * f, 6);
    }
  });
  // Daño de los rayos a quien los toque.
  ring.zapT -= dt;
  ring.soundT -= dt;
  if (ring.zapT <= 0 && segs.length) {
    ring.zapT = TURRET_RING.zapEvery;
    const zapDmg = Math.max(1, Math.round(dmg * TURRET_RING.zapMult));
    let hits = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      const d = e.getData('enemy');
      if (!d || d.hp <= 0) continue;
      const reach = TURRET_RING.zapWidth + (d.radius || 10) * 0.5;
      if (segs.some(([a, b]) => distToSegment(e.x, e.y, a.x, a.y, b.x, b.y) < reach)) {
        // La valla frena (la ralentización de enemies.js: slowTimer / slowMult; como el Voceo).
        if (!d.isBoss) {
          d.slowTimer = Math.max(d.slowTimer || 0, TURRET_RING.zapSlowTime);
          d.slowMult = Math.min(d.slowMult || 1, TURRET_RING.zapSlow);
        }
        scene.damageEnemy(e, zapDmg);
        hits++;
      }
    }
    if (hits && ring.soundT <= 0) { ring.soundT = 0.3; AudioSys.tamperZap(); }
  }
}

// Explosión de una torreta: daño en área y empujón (los jefes no se mueven y reciben menos).
// opts (Pausa del café de la EVO): radius, mult, stun (s, no a los jefes), blue (efecto azul).
function explodeTurret(scene, st, tur, enemies, opts = {}) {
  const dmgShot = Math.max(1, Math.round((st.turret.damage || 14) * getWeaponDamageMult(st, 'ranged')));
  const blast = Math.round(dmgShot * (opts.mult || TURRET.blastMult));
  const radius = opts.radius || TURRET.blastRadius;
  const r2 = radius * radius;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.active) continue;
    const d = e.getData('enemy');
    if (!d || d.hp <= 0) continue;
    const dx = e.x - tur.x;
    const dy = e.y - tur.y;
    const dsq = dx * dx + dy * dy;
    if (dsq > r2) continue;
    scene.damageEnemy(e, d.isBoss ? Math.round(blast * TURRET.bossBlastMult) : blast);
    if (opts.stun && e.active && !d.isBoss && !d.unstoppable) d.stunTimer = Math.max(d.stunTimer || 0, opts.stun);
    if (e.active && !d.isBoss) {
      // Empujón ALEJÁNDOLOS DEL JUGADOR (no desde el centro de la explosión: la torreta suele estar
      // entre el jugador y los enemigos, y así se lanzaban algunos contra él). Más fuerte cuanto más
      // cerca del centro (×1 en el centro, ×0,5 en el borde).
      const k = 1 - 0.5 * Math.min(1, Math.sqrt(dsq) / radius);
      let ax = e.x - scene.player.x;
      let ay = e.y - scene.player.y;
      let al = Math.hypot(ax, ay);
      if (al < 1) { ax = dx; ay = dy; al = Math.sqrt(dsq) || 1; }
      d.knockT = TURRET.knockTime;
      d.knockVx = (ax / al) * TURRET.knock * k;
      d.knockVy = (ay / al) * TURRET.knock * k;
    }
  }
  // Efecto: destello del tamaño del círculo, onda que se expande y humo
  const depth = getWorldEntityDepth(tur.y, 50);
  const blue = Boolean(opts.blue);
  const flash = scene.add.circle(tur.x, tur.y, radius, blue ? 0xe0f2fe : 0xfff7ed, 0.45).setDepth(depth);
  scene.tweens.add({ targets: flash, alpha: 0, duration: 180, onComplete: () => flash.destroy() });
  const ring = scene.add.circle(tur.x, tur.y, 10, blue ? 0x0ea5e9 : 0xf97316, 0.55).setDepth(depth + 0.1);
  scene.tweens.add({ targets: ring, scale: radius / 10, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
  const wave = scene.add.circle(tur.x, tur.y, 10).setStrokeStyle(blue ? 4 : 3, blue ? 0x7dd3fc : 0xfdba74, 0.9).setDepth(depth + 0.2);
  scene.tweens.add({ targets: wave, scale: (radius * 1.25) / 10, alpha: 0, duration: 380, ease: 'Cubic.easeOut', onComplete: () => wave.destroy() });
  for (let i = 0; i < 9; i++) {
    const puff = scene.add.circle(tur.x + (Math.random() - 0.5) * 30, tur.y + (Math.random() - 0.5) * 20, 5 + Math.random() * 5, 0x57534e, 0.6)
      .setDepth(getWorldEntityDepth(tur.y, 51));
    scene.tweens.add({ targets: puff, y: puff.y - 24, alpha: 0, scale: 2, duration: 600 + Math.random() * 300, onComplete: () => puff.destroy() });
  }
  scene.cameras.main.shake(130, 0.006);
  AudioSys.bombExplosion();
  tur.base.destroy();
  tur.gun.destroy();
  if (tur.glow) tur.glow.destroy();
}

function drawBars(scene, slots) {
  const g = scene._turretBars || (scene._turretBars = scene.add.graphics().setDepth(getWorldEntityDepth(0, 11800)));
  g.clear();
  slots.forEach(s => {
    const tur = s.turret;
    if (!tur) return;
    const k = Math.max(0, 1 - tur.t / tur.life);
    const w = 24;
    const x = tur.x - w / 2;
    const y = tur.y - 32;
    g.fillStyle(0x020617, 0.85).fillRect(x - 1, y - 1, w + 2, 5);
    // De verde a rojo según le queda
    const col = k > 0.5 ? 0x22c55e : k > 0.25 ? 0xfacc15 : 0xef4444;
    g.fillStyle(col, 1).fillRect(x, y, Math.round(w * k), 3);
  });
}

export const TURRET_WEAPON = {
  kind: 'ranged',
  id: 'turret',
  name: 'Torreta automática',
  icon: ICON,
  iconImage: ICON_IMAGE, // el HUD de la partida no muestra HTML: usa la imagen directamente

  initStats: () => ({
    turret: { enabled: false, damage: 14, fireRate: 0.6, range: 270, life: 6, respawn: 1.5, count: 1 }
  }),
  isActive: (p) => Boolean(p.turret?.enabled),

  upgrades: [
    {
      id: 'turret',
      activator: true,
      maxLevel: 1,
      icon: ICON,
      title: 'Torreta automática',
      desc: 'Coloca sola una torreta cerca de los enemigos: dispara y, cuando se le acaba la batería, explota',
      requires: (p) => !p.turret?.enabled,
      apply: (p) => { p.turret.enabled = true; }
    },
    {
      // Una línea más de mejoras (7/12/2026): con 7 en total se acababan cogiendo todas, y el Técnico
      // (que solo ve una "Segunda unidad") no llegaba nunca a NV.8. Ahora hay 10 para 7 niveles.
      id: 'turret_rate',
      maxLevel: 3,
      icon: ICON,
      title: 'Disparo rápido',
      desc: 'Las torretas disparan más rápido (−0,07 s entre disparos)',
      requires: (p) => Boolean(p.turret?.enabled),
      apply: (p) => { p.turret.fireRate = Math.max(0.3, Number(((p.turret.fireRate || 0.6) - 0.07).toFixed(2))); }
    },
    {
      id: 'turret_dmg',
      maxLevel: 3,
      icon: ICON,
      title: 'Munición perforante',
      desc: '+4 de daño por disparo de las torretas (y su explosión, más fuerte)',
      requires: (p) => Boolean(p.turret?.enabled),
      apply: (p) => { p.turret.damage = (p.turret.damage || 14) + 4; }
    },
    {
      id: 'turret_life',
      maxLevel: 2,
      icon: ICON,
      title: 'Batería ampliada',
      desc: '+3 s de duración de cada torreta',
      requires: (p) => Boolean(p.turret?.enabled),
      apply: (p) => { p.turret.life = (p.turret.life || 6) + 3; }
    },
    {
      id: 'turret_count',
      maxLevel: 3,
      icon: ICON,
      title: 'Segunda unidad',
      desc: '+1 torreta a la vez',
      // Como mucho 4 a la vez: el Técnico, que ya empieza con 2 (turretBonus), la ve dos veces. Cada
      // torreta de más es un nivel que no va a daño ni a cadencia.
      requires: (p) => Boolean(p.turret?.enabled) && (p.turret.count || 1) < 4,
      apply: (p) => { p.turret.count = (p.turret.count || 1) + 1; }
    }
  ],

  evolution: {
    id: 'cafe_cigarro',
    name: 'Café y cigarro...',
    icon: '☕',
    desc: `Tus torretas se despliegan <strong>todas a la vez en un anillo a tu alrededor</strong>, con <strong>doble cañón</strong> y más cadencia, unidas por una <strong>valla de rayos azules</strong> que daña y frena. Al acabarse la batería: <strong>¡PAUSA DEL CAFÉ!</strong>, explotan en una onda azul que aturde y se vuelven a desplegar. Si te alejas del anillo, explotan y se despliegan donde estés.`,
    passive: 'global_firerate', // Cafeína
    apply: (p) => {
      // Las torretas que tuvieras (10/12/2026: antes forzaba 4; sin EVO el máximo es 3). El doble cañón
      // ya duplica el daño de cada disparo: la cadencia sube algo menos (×0,7 en vez de ×0,5).
      p.turret.count = Math.max(2, p.turret.count || 1);
      p.turret.fireRate = Number(((p.turret.fireRate || 0.6) * 0.7).toFixed(3));
      p.turret.respawn = 1;
    }
  },

  // Espera hasta la siguiente torreta, para el hueco del arma en el HUD (systems/hud.js): de 1 (acaba
  // de explotar) a 0 (lista o con todas las torretas puestas). Se mira el hueco vacío que antes sale.
  hudCooldown(scene) {
    let best = 0;
    let bestWait = Infinity;
    (scene._turretSlots || []).forEach(s => {
      if (s.turret || !(s.waitTotal > 0)) return;
      if (s.wait < bestWait) { bestWait = s.wait; best = Math.max(0, Math.min(1, s.wait / s.waitTotal)); }
    });
    return best;
  },

  update(scene, st, dt, rate, enemies) {
    const tc = st.turret;
    const slots = scene._turretSlots || (scene._turretSlots = []);
    // Un hueco por torreta; cada hueco empieza desfasado para que no exploten todas a la vez.
    while (slots.length < (tc.count || 1)) {
      const i = slots.length;
      slots.push({ turret: null, wait: i === 0 ? 0.3 : 0.6 + i * ((tc.life + tc.respawn) / (tc.count || 1)) * 0.5 });
    }
    // (En la sala CRA también: al entrar y al salir se quitan todas, systems/dimension.js, y se
    // vuelven a colocar donde esté el jugador.)
    const p = scene.player;
    const dmg = Math.max(1, Math.round((tc.damage || 14) * getWeaponDamageMult(st, 'ranged')));
    if (st.evolved?.turret) {
      updateTurretRing(scene, st, tc, slots, dt, rate, enemies, dmg);
      drawBars(scene, slots);
      return;
    }
    slots.forEach(slot => {
      let tur = slot.turret;
      if (!tur) {
        slot.wait -= dt;
        if (slot.wait <= 0) slot.turret = placeTurret(scene, st, enemies);
        return;
      }
      tur.t += dt;
      // Se acaba la batería o el jugador se ha ido lejos: explota.
      const far = Phaser.Math.Distance.Between(p.x, p.y, tur.x, tur.y) > TURRET.leash;
      if (tur.t >= tur.life || far) {
        explodeTurret(scene, st, tur, enemies);
        slot.turret = null;
        slot.wait = far ? TURRET.leashRespawn : (tc.respawn || 1.5);
        slot.waitTotal = slot.wait; // para el indicador de espera del HUD (hudCooldown)
        return;
      }
      fireTurret(scene, tc, tur, dt, rate, enemies, dmg);
    });
    drawBars(scene, slots);
  }
};

// Quita las torretas (al empezar o terminar una partida: systems/run.js).
export function clearTurrets(scene) {
  (scene._turretSlots || []).forEach(s => {
    if (s.turret) { s.turret.base.destroy(); s.turret.gun.destroy(); if (s.turret.glow) s.turret.glow.destroy(); }
  });
  scene._turretSlots = [];
  scene._turretRing = null;
  if (scene._turretBars) scene._turretBars.clear();
  if (scene._turretZap) scene._turretZap.clear();
}
