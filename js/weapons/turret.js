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
import Phaser from '../phaser.js?v=224';
import { AudioSys } from '../audio.js?v=224';
import { getWorldEntityDepth, pixelIconHtml, WORLD_BASE_DEPTH } from '../utils.js?v=224';
import { getWeaponDamageMult } from './damage.js?v=224';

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

// EVOLUCIÓN «Ejército Esquirlado» (Torreta al máximo + Cafeína; 12/12/2026, sustituye a «Café y
// cigarro...», que las ataba en un anillo a tu alrededor): torretas de DIAMANTE sobre ruedas que te
// SIGUEN en formación y disparan con doble cañón. Si te quedas quieto, SE ANCLAN y disparan más rápido.
// Al acabarse la batería, cada una CARGA contra el grupo de enemigos más denso y explota (más fuerte).
//   follow     radius: distancia de su sitio en la formación (px) · speed: velocidad (px/s; el jugador
//              va a 100) · warp: si se queda más lejos (teletransporte, sala CRA), aparece junto a ti
//   anchor     delay: segundos quieto para anclarse · rateMult: cadencia anclada (×)
//   kamikaze   range: distancia a la que busca el grupo más denso · cluster: radio para contar un grupo
//              · sample: enemigos que mira como mucho · speed / maxTime: carrera (px/s, s) ·
//              radiusMult / blastMult: explosión (× la normal: radio y daño)
//   rateMult   cadencia al evolucionar (× tiempo entre disparos; el doble cañón ya dobla el daño)
//   sparkles   estrellitas por segundo de cada torreta (solo se ven)
export const TURRET_PATROL = {
  follow: { radius: 75, speed: 150, warp: 500 },
  anchor: { delay: 1, rateMult: 1.4 },
  kamikaze: { range: 340, cluster: 70, sample: 60, speed: 460, maxTime: 0.8, radiusMult: 1.4, blastMult: 1.5 },
  rateMult: 0.85,
  sparkles: 3
};
const TAU = Math.PI * 2;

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
  // La EVO («Ejército Esquirlado») tiene su dibujo: diamante sobre ruedas y doble cañón (js/textures.js).
  const evo = Boolean(st.evolved?.turret);
  const base = scene.add.image(spot.x, spot.y, evo ? 'turret_base_evo' : 'turret_base').setDepth(depth).setScale(0.2);
  const gun = scene.add.image(spot.x, spot.y - GUN_Y, evo ? 'turret_gun_evo' : 'turret_gun').setOrigin(0.25, 0.5).setDepth(depth + 0.1).setScale(0.2);
  scene.tweens.add({ targets: [base, gun], scale: TURRET.scale, duration: 220, ease: 'Back.easeOut' });
  AudioSys.batonSwing();
  let glow = null;
  if (evo) {
    // Brillo celeste a los pies (parpadea) y destello al desplegarse.
    glow = scene.add.ellipse(spot.x, spot.y + 14, 46, 16, 0x7dd3fc, 0.32).setDepth(getWorldEntityDepth(spot.y, -3));
    scene.tweens.add({ targets: glow, alpha: 0.1, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const fl = scene.add.circle(spot.x, spot.y - GUN_Y, 22, 0xe0f2fe, 0.75).setDepth(depth + 0.2);
    scene.tweens.add({ targets: fl, scale: 2, alpha: 0, duration: 260, onComplete: () => fl.destroy() });
  }
  // Batería × Duración (pasiva Convenio colectivo: st.durationMult).
  return { x: spot.x, y: spot.y, base, gun, glow, t: 0, life: st.turret.life * (st.durationMult || 1), fireT: 0.35, flash: 0, evo };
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

// Puesto fijo del Técnico (systems/standStill.js): quieto, sus torretas a menos de turretRange px
// disparan turretRateMult más rápido. Devuelve el multiplicador de cadencia de esta torreta.
function turretRateBoost(scene, st, tur) {
  const cfg = scene.standStillCfg;
  if (!st.standStillActive || !cfg?.turretRateMult) return 1;
  const r = cfg.turretRange || 200;
  return Phaser.Math.Distance.Between(scene.player.x, scene.player.y, tur.x, tur.y) <= r ? cfg.turretRateMult : 1;
}

// Coloca el dibujo de una torreta que se mueve (EVO): base (con un botecito si rueda), brillo y capas.
function moveTurretSprites(tur, bob) {
  const depth = getWorldEntityDepth(tur.y);
  tur.base.setPosition(tur.x, tur.y + bob).setDepth(depth);
  tur.gun.setDepth(depth + 0.1);
  if (tur.glow) tur.glow.setPosition(tur.x, tur.y + 14).setDepth(getWorldEntityDepth(tur.y, -3));
}

// Centro del grupo de enemigos más denso a menos de `range` px de (x, y): para cada enemigo cercano
// (como mucho `sample`) cuenta cuántos tiene a `cluster` px. null si no hay nadie.
function densestCluster(enemies, x, y) {
  const K = TURRET_PATROL.kamikaze;
  const near = [];
  const r2 = K.range * K.range;
  for (let i = 0; i < enemies.length && near.length < K.sample; i++) {
    const e = enemies[i];
    if (!e.active) continue;
    const d = e.getData('enemy');
    if (!d || d.hp <= 0) continue;
    if ((e.x - x) ** 2 + (e.y - y) ** 2 <= r2) near.push(e);
  }
  if (!near.length) return null;
  const c2 = K.cluster * K.cluster;
  let best = near[0];
  let bestN = -1;
  for (const a of near) {
    let n = 0;
    for (const b of near) if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= c2) n++;
    if (n > bestN) { bestN = n; best = a; }
  }
  return { x: best.x, y: best.y };
}

// «Ejército Esquirlado»: torretas que te siguen, se anclan si estás quieto y acaban en kamikaze.
function updateTurretPatrol(scene, st, tc, slots, dt, rate, enemies, dmg) {
  const P = TURRET_PATROL;
  const p = scene.player;
  const pat = scene._turretPatrol || (scene._turretPatrol = { stillT: 0, sparks: [] });
  const moving = Math.hypot(p.body?.velocity.x || 0, p.body?.velocity.y || 0) > 5;
  pat.stillT = moving ? 0 : pat.stillT + dt;
  const anchored = pat.stillT >= P.anchor.delay;
  const n = slots.length;
  const now = scene.time.now / 1000;
  slots.forEach((slot, i) => {
    const tur = slot.turret;
    // Su sitio en la formación (gira despacio alrededor de ti).
    const a = (i / n) * TAU + now * 0.25;
    const fx = p.x + Math.cos(a) * P.follow.radius;
    const fy = p.y + 10 + Math.sin(a) * P.follow.radius * 0.8;
    if (!tur) {
      slot.wait -= dt;
      if (slot.wait <= 0) slot.turret = placeTurret(scene, st, enemies, clampToCraRoom(scene, { x: fx, y: fy }));
      return;
    }
    // Kamikaze en curso: corre hacia el grupo y explota al llegar (o al acabarse el tiempo).
    if (tur.dive) {
      const dv = tur.dive;
      dv.t += dt;
      const dx = dv.x - tur.x;
      const dy = dv.y - tur.y;
      const d = Math.hypot(dx, dy);
      const step = P.kamikaze.speed * dt;
      if (d <= Math.max(12, step) || dv.t >= P.kamikaze.maxTime) {
        if (d <= step) { tur.x = dv.x; tur.y = dv.y; }
        explodeTurret(scene, st, tur, enemies, {
          radius: TURRET.blastRadius * P.kamikaze.radiusMult, mult: TURRET.blastMult * P.kamikaze.blastMult, blue: true, shards: true
        });
        slot.turret = null;
        slot.wait = tc.respawn || 1;
        slot.waitTotal = slot.wait;
        return;
      }
      tur.x += (dx / d) * step;
      tur.y += (dy / d) * step;
      tur.gun.setRotation(Math.atan2(dy, dx)).setFlipY(dx < 0).setPosition(tur.x, tur.y - GUN_Y);
      moveTurretSprites(tur, Math.sin(now * 40) * 1.5);
      // Estela de esquirlas
      if (Math.random() < dt * 30) pat.sparks.push({ x: tur.x + (Math.random() - 0.5) * 10, y: tur.y - 6 + (Math.random() - 0.5) * 10, t: 0, life: 0.35, rot: Math.random() * TAU });
      return;
    }
    tur.t += dt;
    if (tur.t >= tur.life) {
      // Batería agotada: ¡a por el grupo más denso!
      const target = densestCluster(enemies, tur.x, tur.y);
      if (target) {
        tur.dive = { x: target.x, y: target.y, t: 0 };
        tur.anchored = false;
        AudioSys.corruptDash();
      } else {
        explodeTurret(scene, st, tur, enemies, { blue: true, shards: true });
        slot.turret = null;
        slot.wait = tc.respawn || 1;
        slot.waitTotal = slot.wait;
      }
      return;
    }
    // Te sigue; si se ha quedado muy lejos (teletransporte), aparece en su sitio.
    const gx = fx - tur.x;
    const gy = fy - tur.y;
    const gd = Math.hypot(gx, gy);
    let rolling = false;
    if (Math.hypot(p.x - tur.x, p.y - tur.y) > P.follow.warp) {
      const spot = clampToCraRoom(scene, { x: fx, y: fy });
      tur.x = spot.x;
      tur.y = spot.y;
    } else if (!anchored && gd > 2) {
      // Suavizado: más deprisa cuanto más lejos, sin pasar de follow.speed.
      const sp = Math.min(P.follow.speed, gd * 4);
      const k = Math.min(1, (sp * dt) / gd);
      tur.x += gx * k;
      tur.y += gy * k;
      rolling = sp > 20;
    }
    if (anchored && !tur.anchored) {
      // Se ancla: pequeño destello.
      const fl = scene.add.circle(tur.x, tur.y + 6, 14, 0xe0f2fe, 0.6).setDepth(getWorldEntityDepth(tur.y, -2));
      scene.tweens.add({ targets: fl, scale: 2, alpha: 0, duration: 240, onComplete: () => fl.destroy() });
    }
    tur.anchored = anchored;
    moveTurretSprites(tur, rolling ? Math.abs(Math.sin(now * 18 + i)) * -1.5 : 0);
    const boost = (anchored ? P.anchor.rateMult : 1) * turretRateBoost(scene, st, tur);
    fireTurret(scene, tc, tur, dt, rate * boost, enemies, dmg);
    // Estrellitas
    if (Math.random() < dt * P.sparkles) {
      pat.sparks.push({ x: tur.x + (Math.random() - 0.5) * 30, y: tur.y - 8 - Math.random() * 22, t: 0, life: 0.6, rot: Math.random() * TAU });
    }
  });
}

// Púas de anclaje (EVO): bajan al suelo desde la base de cada torreta anclada. Capa del suelo.
function drawPatrolGround(scene, slots) {
  const g = scene._turretGround || (scene._turretGround = scene.add.graphics().setDepth(WORLD_BASE_DEPTH - 1));
  g.clear();
  slots.forEach(s => {
    const t = s.turret;
    if (!t || !t.anchored || t.dive) return;
    // Púas de cristal clavadas en el suelo: [x de la base, y de la base, x de la punta, y de la punta].
    const legs = [[-16, 12, -24, 30], [16, 12, 24, 30], [0, 16, 0, 32]];
    legs.forEach(([x0, y0, x1, y1]) => {
      const ax = t.x + x0;
      const ay = t.y + y0;
      const bx = t.x + x1;
      const by = t.y + y1;
      g.fillStyle(0x0c1a2e, 0.95).fillTriangle(ax - 5, ay, ax + 5, ay, bx, by + 2);
      g.fillStyle(0x7dd3fc, 1).fillTriangle(ax - 3, ay + 1, ax + 3, ay + 1, bx, by);
      g.fillStyle(0xe0f2fe, 1).fillTriangle(ax - 3, ay + 1, ax, ay + 1, bx, by);
    });
  });
}

// Explosión de una torreta: daño en área y empujón (los jefes no se mueven y reciben menos).
// opts (EVO): radius, mult, stun (s, no a los jefes), blue (efecto azul), shards (esquirlas de cristal).
function explodeTurret(scene, st, tur, enemies, opts = {}) {
  const dmgShot = Math.max(1, Math.round((st.turret.damage || 14) * getWeaponDamageMult(st, 'ranged')));
  const blast = Math.round(dmgShot * (opts.mult || TURRET.blastMult));
  const radius = opts.radius || TURRET.blastRadius;
  const r2 = radius * radius;
  scene.breakBreakablesInRadius?.(tur.x, tur.y, radius); // objetos rompibles (systems/breakables.js)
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
  if (opts.shards) {
    // Esquirlas de diamante que saltan en todas direcciones.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + Math.random() * 0.5;
      const dist = radius * (0.5 + Math.random() * 0.6);
      const sh = scene.add.image(tur.x, tur.y - 6, 'turret_bullet_evo').setScale(1.4).setRotation(a).setDepth(getWorldEntityDepth(tur.y, 60));
      scene.tweens.add({ targets: sh, x: tur.x + Math.cos(a) * dist, y: tur.y - 6 + Math.sin(a) * dist * 0.8, alpha: 0, angle: sh.angle + 220, duration: 420 + Math.random() * 160, ease: 'Cubic.easeOut', onComplete: () => sh.destroy() });
    }
  }
  scene.cameras.main.shake(130, 0.006);
  AudioSys.bombExplosion();
  tur.base.destroy();
  tur.gun.destroy();
  if (tur.glow) { scene.tweens.killTweensOf(tur.glow); tur.glow.destroy(); } // su tween es infinito
}

function drawBars(scene, st, slots, dt) {
  const g = scene._turretBars || (scene._turretBars = scene.add.graphics().setDepth(getWorldEntityDepth(0, 11800)));
  g.clear();
  const p = scene.player;
  // Estrellitas de las torretas de diamante (EVO): estrella de 4 puntas que crece, gira y se apaga.
  const pat = scene._turretPatrol;
  if (pat) {
    for (let i = pat.sparks.length - 1; i >= 0; i--) {
      const sp = pat.sparks[i];
      sp.t += dt;
      if (sp.t >= sp.life) { pat.sparks.splice(i, 1); continue; }
      const k = sp.t / sp.life;
      const size = 4 * Math.sin(k * Math.PI);
      const rot = sp.rot + k * 2;
      g.fillStyle(i % 3 ? 0xffffff : 0xbae6fd, 1 - k * 0.5);
      for (let q = 0; q < 4; q++) {
        const a = rot + (q * Math.PI) / 2;
        g.fillTriangle(
          sp.x + Math.cos(a) * size * 1.6, sp.y + Math.sin(a) * size * 1.6,
          sp.x + Math.cos(a + 0.5) * size * 0.4, sp.y + Math.sin(a + 0.5) * size * 0.4,
          sp.x + Math.cos(a - 0.5) * size * 0.4, sp.y + Math.sin(a - 0.5) * size * 0.4
        );
      }
    }
  }
  slots.forEach(s => {
    const tur = s.turret;
    if (!tur || tur.dive) return;
    // Puesto fijo (Técnico quieto): línea azul punteada desde tus pies a cada torreta potenciada.
    if (turretRateBoost(scene, st, tur) > 1) {
      const x0 = p.x;
      const y0 = p.y + 18;
      const len = Math.hypot(tur.x - x0, tur.y - y0) || 1;
      const off = (scene.time.now / 60) % 12;
      g.fillStyle(0x93c5fd, 0.55);
      for (let d = off; d < len; d += 12) g.fillRect(x0 + ((tur.x - x0) * d) / len - 1, y0 + ((tur.y - y0) * d) / len - 1, 3, 3);
      g.fillStyle(0xdbeafe, 0.9).fillRect(tur.x + 12, tur.y - 33, 3, 3);
    }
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
  // Inventario (tienda, data/shop.js → perm_amount): +n proyectiles/unidades al activarse el arma.
  amount: (p, n) => { p.turret.count = Math.min(4, (p.turret.count || 1) + n); },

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
      maxLevel: 3, // 16/12/2026: antes 2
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
    },
    {
      // 16/12/2026: más mejoras entre las que elegir (al menos el doble de las 7 que hacen falta).
      id: 'turret_range',
      maxLevel: 3,
      icon: ICON,
      title: 'Calibrado',
      desc: 'Las torretas apuntan más lejos (+25 de alcance)',
      requires: (p) => Boolean(p.turret?.enabled),
      apply: (p) => { p.turret.range = (p.turret.range || 270) + 25; }
    }
  ],

  // id 'cafe_cigarro' (el de la EVO anterior, «Café y cigarro...»): se guarda en las estadísticas y lo
  // usa el logro evo_cafe_cigarro (data/achievements.js).
  evolution: {
    id: 'cafe_cigarro',
    name: 'Ejército Esquirlado',
    icon: '💎',
    desc: `Tus torretas se vuelven de <strong>diamante</strong>, ganan ruedas y <strong>te siguen</strong> disparando con doble cañón. Si te quedas quieto <strong>se anclan</strong> y disparan un ${Math.round((TURRET_PATROL.anchor.rateMult - 1) * 100)} % más rápido. Al acabarse la batería <strong>cargan contra el grupo de enemigos más denso</strong> y explotan con más fuerza.`,
    passive: 'global_firerate', // Cafeína
    apply: (p) => {
      // Las torretas que tuvieras (como mínimo 2). El doble cañón ya duplica el daño de cada disparo.
      p.turret.count = Math.max(2, p.turret.count || 1);
      p.turret.fireRate = Number(((p.turret.fireRate || 0.6) * TURRET_PATROL.rateMult).toFixed(3));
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
      updateTurretPatrol(scene, st, tc, slots, dt, rate, enemies, dmg);
      drawPatrolGround(scene, slots);
      drawBars(scene, st, slots, dt);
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
      fireTurret(scene, tc, tur, dt, rate * turretRateBoost(scene, st, tur), enemies, dmg);
    });
    drawBars(scene, st, slots, dt);
  }
};

// Quita las torretas (al empezar o terminar una partida: systems/run.js).
export function clearTurrets(scene) {
  (scene._turretSlots || []).forEach(s => {
    if (s.turret) { s.turret.base.destroy(); s.turret.gun.destroy(); if (s.turret.glow) { scene.tweens.killTweensOf(s.turret.glow); s.turret.glow.destroy(); } }
  });
  scene._turretSlots = [];
  scene._turretPatrol = null;
  if (scene._turretBars) scene._turretBars.clear();
  if (scene._turretGround) scene._turretGround.clear();
}
