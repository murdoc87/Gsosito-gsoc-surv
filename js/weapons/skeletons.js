// @ts-nocheck
// ESQUELETOS (arma inicial del Responsable de Sala, el Nigromante; los demás personajes la compran en
// Armas Chang Choo Yo: data/weaponShop.js). El jugador invoca operadores esqueleto que se quedan a su
// alrededor y LANZAN HUESOS al enemigo más cercano (15/12/2026; antes iban andando a pegarle y las demás
// armas lo mataban antes de que llegaran). Tienen vida (los enemigos que los tocan se la quitan) y duración:
// al acabarse cualquiera de las dos se rompen en un montón de huesos y, unos segundos después, se
// levanta otro. No se alejan del jugador: si se quedan muy lejos, se deshacen y vuelven a su lado.
//
// Los esqueletos que levantan "Alzar caídos" (scenes/systems/raiseDead.js) y ASSEMBLE
// (scenes/systems/assemble.js) del Responsable usan este mismo código (createSkeleton /
// updateSkeleton / breakSkeleton / boneBlast) y también reciben el Placaje y la Metralla.
//
// EQUILIBRIO (comparado con el Láser inicial: 18 de daño cada 1 s):
//   Hay 16 mejoras para 7 niveles (cantidad ×2, daño ×3, vida ×2, rapidez ×3, recarga ×2,
//   Placaje ×2, Metralla ×2): hay que elegir.
//                         Inicio (NV.1)     Máximo de cada mejora
//   Esqueletos a la vez   1 (Responsable 2) 4
//   Daño por golpe        12 (cada 0,8 s)   24 (cada 0,5 s)
//   Vida / duración       40 / 10 s         80 / 14 s
//   Recarga al romperse   3 s               1,5 s
//   Empujón al golpear    no                ~40 px (NV.1) / ~70 px (NV.2), los jefes no se mueven
//   Huesos de metralla    no                al romperse: golpe ×1,5 / ×2,5 en 50 px (no por la correa)
// Gráficos: hoja 'esqueleto_sheet' (img/Player/responsable/esqueleto.png, mismo formato que un
// personaje) con las animaciones esqueleto_down / _up / _side (SurvivorScene.registerCharacterSheets).
import Phaser from '../phaser.js?v=219';
import { AudioSys } from '../audio.js?v=219';
import { getWorldEntityDepth, setDepthIfChanged } from '../utils.js?v=219';
import { getWeaponDamageMult } from './damage.js?v=219';

const ICON = '💀';
const SHEET = 'esqueleto';

// Ajustes fijos de los esqueletos:
//   scale        tamaño del dibujo (el jugador va a 1)
//   reach        distancia a la que pega (px, más el tamaño del enemigo)
//   seek         radio en el que busca enemigos (desde el esqueleto)
//   guard        solo persigue enemigos que estén a menos de esto del jugador (px)
//   follow       sin enemigos, se queda a esta distancia del jugador
//   leash        si se aleja más de esto del jugador, se deshace y vuelve (leashRespawn s después)
//   retarget     cada cuánto busca un objetivo nuevo (s)
//   touchR       radio en el que los enemigos le hacen daño · touchEvery: cada cuánto (s)
//   touchMult    daño que recibe = daño de contacto del enemigo × touchMult (hasta touchMax a la vez)
//   spread       distancia mínima entre esqueletos (se separan un poco para no amontonarse)
//   post         distancia al jugador a la que se quedan (cada uno en su ángulo, que gira despacio)
//   throwRange   alcance del hueso (busca enemigos a esta distancia del esqueleto)
//   bone         hueso: { speed px/s, life s, spin grados/s, scale, legionPierce, legionScale }
export const SKELETON = {
  scale: 0.9, reach: 16, seek: 240, guard: 300, follow: 46, leash: 420, leashRespawn: 1,
  retarget: 0.25, touchR: 18, touchEvery: 0.5, touchMult: 0.6, touchMax: 3, spread: 18,
  post: 62, throwRange: 220,
  bone: { speed: 280, life: 0.9, spin: 720, scale: 1.3, legionPierce: 3, legionScale: 1.8 }
};
// Evolución "Legión de la CRA": no caducan, son más grandes y el golpe hace daño en área.
const LEGION = { scale: 1.15, splashR: 42, splashMult: 0.6 };
// Placaje: velocidad del empujón (px/s) durante KNOCK_TIME s según el nivel (1 o 2).
const KNOCK_SPEED = [0, 200, 350];
const KNOCK_TIME = 0.2;
// Huesos de metralla: daño = golpe × BLAST_MULT[nivel] en BLAST_R px.
const BLAST_MULT = [0, 1.5, 2.5];
const BLAST_R = 50;

// ---------------------------------------------------------------------------------------------
// UN ESQUELETO (lo usan el arma y "Alzar caídos")
// ---------------------------------------------------------------------------------------------

// Crea un esqueleto con el cuerpo en (x, y) que se levanta del suelo. opts: { hp, life, tint, scale, smoke }.
// Como el jugador y los enemigos, (x, y) es el CENTRO del cuerpo (lo que se usa para distancias y
// profundidad); el dibujo se ancla por los pies (BODY_UP px más abajo) para que "salga del suelo".
const BODY_UP = 22;
const feetY = (sk) => sk.spr.y;
const bodyY = (sk) => sk.spr.y - BODY_UP * sk.scale;

export function createSkeleton(scene, x, y, opts = {}) {
  const scale = opts.scale || SKELETON.scale;
  const frames = scene.characterFrames?.[SHEET];
  const fy = y + BODY_UP * scale;
  const spr = scene.add.sprite(x, fy, `${SHEET}_sheet`, frames?.idle?.down ?? 0)
    .setOrigin(0.5, 1).setScale(scale, 0).setDepth(getWorldEntityDepth(y));
  if (opts.tint) spr.setTint(opts.tint);
  // Sale del suelo: crece de abajo arriba.
  scene.tweens.add({ targets: spr, scaleY: scale, duration: 260, ease: 'Back.easeOut' });
  // Humo a los pies (morado del arma; verde si es un caído levantado)
  const smoke = opts.smoke ?? 0x7c3aed;
  for (let i = 0; i < 6; i++) {
    const puff = scene.add.circle(x + (Math.random() - 0.5) * 22, fy - 2 + (Math.random() - 0.5) * 6, 3 + Math.random() * 3, smoke, 0.55)
      .setDepth(getWorldEntityDepth(y, 1));
    scene.tweens.add({ targets: puff, y: puff.y - 14, alpha: 0, scale: 2, duration: 420 + Math.random() * 200, onComplete: () => puff.destroy() });
  }
  return {
    spr, x, y, scale,
    hp: opts.hp || 25, maxHp: opts.hp || 25,
    // × Duración (pasiva Convenio colectivo: st.durationMult), también los de Alzar caídos y ¡ASSEMBLE!.
    t: 0, life: (opts.life || 10) * (scene.player?.getData('stats')?.durationMult || 1),
    target: null, retargetT: 0, hitT: 0.3, touchT: SKELETON.touchEvery,
    dir: 'down', flip: false, tint: opts.tint || null, flashT: 0
  };
}

// Se rompe en un montón de huesos que saltan y caen.
export function breakSkeleton(scene, sk, quiet = false) {
  const x = sk.spr.x;
  const y = feetY(sk);
  if (!quiet) {
    const depth = getWorldEntityDepth(bodyY(sk), 2);
    for (let i = 0; i < 10; i++) {
      const bone = scene.add.rectangle(x + (Math.random() - 0.5) * 10, y - 20 - Math.random() * 16, 5 + Math.random() * 4, 2, 0xf5f5f4)
        .setRotation(Math.random() * Math.PI).setDepth(depth);
      const dx = (Math.random() - 0.5) * 40;
      scene.tweens.add({ targets: bone, x: bone.x + dx, y: y - 2 + Math.random() * 4, rotation: bone.rotation + (Math.random() - 0.5) * 6, duration: 340, ease: 'Quad.easeIn' });
      scene.tweens.add({ targets: bone, alpha: 0, delay: 600, duration: 400, onComplete: () => bone.destroy() });
    }
    const skull = scene.add.circle(x, y - 34, 4, 0xf5f5f4).setDepth(depth);
    scene.tweens.add({ targets: skull, y: y - 3, x: x + (Math.random() - 0.5) * 16, duration: 380, ease: 'Bounce.easeOut' });
    scene.tweens.add({ targets: skull, alpha: 0, delay: 700, duration: 400, onComplete: () => skull.destroy() });
    AudioSys.batonSwing();
  }
  scene.tweens.killTweensOf(sk.spr);
  sk.spr.destroy();
}

// Animación según hacia dónde va (como el jugador: la hoja de lado mira a la derecha).
function animate(scene, sk, vx, vy) {
  const spr = sk.spr;
  const moving = Math.abs(vx) > 1 || Math.abs(vy) > 1;
  if (moving) {
    sk.dir = Math.abs(vx) > Math.abs(vy) ? 'side' : (vy < 0 ? 'up' : 'down');
    if (sk.dir === 'side') sk.flip = vx < 0;
  }
  const flip = sk.dir === 'side' ? Boolean(sk.flip) : false;
  if (spr.flipX !== flip) spr.setFlipX(flip);
  if (moving) {
    const key = `${SHEET}_${sk.dir}`;
    if (!spr.anims.isPlaying || spr.anims.currentAnim?.key !== key) spr.play(key, true);
  } else {
    if (spr.anims.isPlaying) spr.anims.stop();
    const idle = scene.characterFrames?.[SHEET]?.idle?.[sk.dir] ?? 0;
    if (spr.frame.name != idle) spr.setFrame(idle);
  }
}

// (Sin uso desde el 15/12/2026, cuando dejaron de pegar cuerpo a cuerpo: lanzan huesos, throwBone.)
// Daño de un golpe al objetivo (y, con la Legión, a los que tenga alrededor). Con Placaje, lo empuja.
function strike(scene, sk, target, dmg, enemies, splash, source, knock) {
  const opts = source ? { source } : undefined;
  scene.damageEnemy(target, dmg, opts);
  if (knock > 0 && target.active) {
    const d = target.getData('enemy');
    if (d && d.hp > 0 && !d.isBoss) {
      const dx = target.x - sk.spr.x;
      const dy = target.y - bodyY(sk);
      const len = Math.hypot(dx, dy) || 1;
      const sp = KNOCK_SPEED[Math.min(KNOCK_SPEED.length - 1, knock)];
      d.knockT = KNOCK_TIME;
      d.knockVx = (dx / len) * sp;
      d.knockVy = (dy / len) * sp;
    }
  }
  if (splash) {
    const r2 = LEGION.splashR * LEGION.splashR;
    const sdmg = Math.max(1, Math.round(dmg * LEGION.splashMult));
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e === target || !e.active) continue;
      const d = e.getData('enemy');
      if (!d || d.hp <= 0) continue;
      const dx = e.x - target.x;
      const dy = e.y - target.y;
      if (dx * dx + dy * dy <= r2) scene.damageEnemy(e, sdmg, { noCrit: true, ...(opts || {}) });
    }
  }
  // Efecto: tajo blanco entre el esqueleto y el objetivo, y un saltito del esqueleto hacia él.
  const mx = (sk.spr.x + target.x) / 2;
  const my = (bodyY(sk) + target.y) / 2;
  const slash = scene.add.circle(mx, my, splash ? 10 : 6, 0xe7e5e4, 0.85).setDepth(getWorldEntityDepth(target.y, 30));
  scene.tweens.add({ targets: slash, scale: splash ? 4 : 2.2, alpha: 0, duration: 160, onComplete: () => slash.destroy() });
  const lean = Math.sign(target.x - sk.spr.x) * 3;
  scene.tweens.add({ targets: sk.spr, x: sk.spr.x + lean, duration: 70, yoyo: true });
}

// Lanza un hueso que gira hacia el objetivo (proyectil del jugador: systems/weapons.js → spawnPlayerProjectile).
// Con Placaje (cfg.knock), el hueso empuja al enemigo al darle (combat.js → onProjectileHit). Con la Legión,
// atraviesa varios enemigos y es más grande.
function throwBone(scene, sk, target, cfg) {
  const x = sk.spr.x;
  const y = bodyY(sk) - 6;
  const angle = Math.atan2(target.y - y, target.x - x);
  const B = SKELETON.bone;
  const proj = scene.spawnPlayerProjectile('bone_proj', angle, B.speed, getWorldEntityDepth(y, 30), cfg.damage,
    cfg.legion ? B.legionPierce : 1, B.life * 1000, { x, y, scale: cfg.legion ? B.legionScale : B.scale, source: cfg.source });
  if (proj?.body) proj.body.setAngularVelocity(B.spin);
  const d = proj?.getData('proj');
  if (d) d.knock = cfg.knock || 0;
  AudioSys.batonSwing();
}

// Un frame de un esqueleto. cfg: { damage, hitRate, speed, splash, noExpire, source, knock, blast }.
// Devuelve false cuando se ha roto (vida, duración o correa): quien lo lleva lo quita.
export function updateSkeleton(scene, sk, dt, rate, enemies, cfg, others) {
  const p = scene.player;
  const spr = sk.spr;
  sk.t += dt;
  sk.noExpire = Boolean(cfg.noExpire); // para la barra (drawSkeletonBars)
  if (!cfg.noExpire && sk.t >= sk.life) return 'expired';
  if (sk.hp <= 0) return 'killed';
  const cy = bodyY(sk);
  if (Phaser.Math.Distance.Between(p.x, p.y, spr.x, cy) > SKELETON.leash) return 'leash';

  // Objetivo: el enemigo más cercano a él (a tiro de hueso) que no esté demasiado lejos del jugador.
  sk.retargetT -= dt;
  const tgtData = sk.target && sk.target.active ? sk.target.getData('enemy') : null;
  if (!tgtData || tgtData.hp <= 0) sk.target = null;
  if (!sk.target || sk.retargetT <= 0) {
    sk.retargetT = SKELETON.retarget;
    const { targets } = scene.findNearestEnemies(enemies, 1, SKELETON.throwRange, spr.x, cy);
    const t = targets[0];
    sk.target = t && Phaser.Math.Distance.Between(p.x, p.y, t.x, t.y) <= SKELETON.guard ? t : null;
  }

  // 15/12/2026: ya no van andando hasta el enemigo (las otras armas lo mataban antes de que llegaran y se
  // pasaban el rato paseando): se quedan en su sitio alrededor del jugador y LANZAN HUESOS.
  // Su sitio: a SKELETON.post px del jugador, en su ángulo (cada uno el suyo), que gira despacio.
  if (sk.postAngle == null) sk.postAngle = Math.random() * Math.PI * 2;
  sk.postAngle += dt * 0.35;
  const goalX = p.x + Math.cos(sk.postAngle) * SKELETON.post;
  const goalY = p.y + Math.sin(sk.postAngle) * SKELETON.post * 0.7;
  let vx = 0;
  let vy = 0;
  const speed = cfg.speed || 110;
  {
    const dx = goalX - spr.x;
    const dy = goalY - cy;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 6) {
      const k = Math.min(1, d / 40);
      vx = (dx / d) * speed * 1.3 * k;
      vy = (dy / d) * speed * 1.3 * k;
    }
  }
  sk.hitT -= dt * rate;
  if (sk.target) {
    const t = sk.target;
    const dx = t.x - spr.x;
    const dy = t.y - cy;
    // Mira al objetivo mientras lanza (si está casi quieto).
    if (Math.abs(vx) + Math.abs(vy) < 30) {
      sk.dir = Math.abs(dx) > Math.abs(dy) ? 'side' : (dy < 0 ? 'up' : 'down');
      if (sk.dir === 'side') sk.flip = dx < 0;
    }
    if (sk.hitT <= 0) {
      sk.hitT = cfg.hitRate || 0.8;
      throwBone(scene, sk, t, cfg);
    }
  }
  // Se separan un poco entre ellos para no ir todos en el mismo sitio.
  if (others) {
    for (let i = 0; i < others.length; i++) {
      const o = others[i];
      if (o === sk) continue;
      const dx = spr.x - o.spr.x;
      const dy = spr.y - o.spr.y;
      const dsq = dx * dx + dy * dy;
      if (dsq > 0.01 && dsq < SKELETON.spread * SKELETON.spread) {
        const d = Math.sqrt(dsq);
        vx += (dx / d) * 40;
        vy += (dy / d) * 40;
      }
    }
  }
  spr.x += vx * dt;
  spr.y += vy * dt;
  // En la sala CRA, dentro de sus paredes (las del jugador; spr.y son los pies).
  const rb = scene.inCraDimension && scene.dimensionRoomBounds;
  if (rb) {
    spr.x = Phaser.Math.Clamp(spr.x, rb.minX, rb.maxX);
    spr.y = Phaser.Math.Clamp(spr.y, rb.minY + BODY_UP * sk.scale, rb.maxY + BODY_UP * sk.scale);
  }
  animate(scene, sk, vx, vy);
  setDepthIfChanged(spr, getWorldEntityDepth(bodyY(sk)));

  // Los enemigos que lo tocan le quitan vida (los jefes, el doble).
  sk.touchT -= dt;
  if (sk.touchT <= 0) {
    sk.touchT = SKELETON.touchEvery;
    const r = SKELETON.touchR;
    let hurt = 0;
    let n = 0;
    for (let i = 0; i < enemies.length && n < SKELETON.touchMax; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      const reach = r + (e.body ? e.body.halfWidth : 10);
      const dx = e.x - spr.x;
      if (dx > reach || dx < -reach) continue;
      const dy = e.y - (spr.y - BODY_UP * sk.scale);
      if (dy > reach || dy < -reach) continue;
      if (dx * dx + dy * dy > reach * reach) continue;
      const d = e.getData('enemy');
      if (!d || d.hp <= 0 || d.isStampede) continue;
      hurt += (d.damage || 8) * (d.isBoss ? 2 : 1);
      n++;
    }
    if (hurt > 0) {
      sk.hp -= hurt * SKELETON.touchMult;
      // Parpadeo blanco (como los enemigos al recibir un golpe: combat.js damageEnemy)
      if (typeof spr.setTintMode === 'function' && Phaser.TintModes && Phaser.TintModes.FILL !== undefined) {
        spr.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      } else {
        spr.setTint(0xffffff);
      }
      sk.flashT = 0.07;
    }
  }
  if (sk.flashT > 0) {
    sk.flashT -= dt;
    if (sk.flashT <= 0) {
      spr.clearTint();
      if (sk.tint) spr.setTint(sk.tint);
    }
  }
  return true;
}

// Huesos de metralla: al romperse (por vida o por tiempo), sus huesos hacen daño alrededor.
// cfg.blast: nivel de la mejora (0 = nada). Hay que llamarla ANTES de breakSkeleton.
export function boneBlast(scene, sk, enemies, cfg) {
  const lvl = Math.min(BLAST_MULT.length - 1, cfg.blast || 0);
  if (lvl <= 0) return;
  const cx = sk.spr.x;
  const cy = bodyY(sk);
  const dmg = Math.max(1, Math.round(cfg.damage * BLAST_MULT[lvl]));
  const r2 = BLAST_R * BLAST_R;
  const opts = cfg.source ? { noCrit: true, source: cfg.source } : { noCrit: true };
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.active) continue;
    const d = e.getData('enemy');
    if (!d || d.hp <= 0) continue;
    const dx = e.x - cx;
    const dy = e.y - cy;
    if (dx * dx + dy * dy <= r2) scene.damageEnemy(e, dmg, opts);
  }
  // Anillo blanco que se abre hasta el radio del daño
  const ring = scene.add.circle(cx, cy, 8).setStrokeStyle(3, 0xf5f5f4, 0.9).setDepth(getWorldEntityDepth(cy, 40));
  scene.tweens.add({ targets: ring, scale: BLAST_R / 8, alpha: 0, duration: 260, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
}

// Barritas encima de los esqueletos (una sola capa de gráficos para todos). 15/12/2026: la AZUL marca el
// tiempo que le queda antes de deshacerse en huesos (siempre visible; con la Legión no caducan y no sale);
// debajo, una rayita roja con su vida, solo si está herido.
export function drawSkeletonBars(scene, list) {
  const g = scene._skeletonBars || (scene._skeletonBars = scene.add.graphics().setDepth(getWorldEntityDepth(0, 11800)));
  g.clear();
  list.forEach(sk => {
    if (!sk || !sk.spr || !sk.spr.scene) return;
    const w = 18;
    const x = Math.round(sk.spr.x - w / 2);
    let y = Math.round(feetY(sk) - 48 * sk.scale - 5);
    if (!sk.noExpire) {
      const k = Math.max(0, 1 - sk.t / sk.life);
      g.fillStyle(0x020617, 0.85).fillRect(x - 1, y - 1, w + 2, 4);
      g.fillStyle(k > 0.25 ? 0x38bdf8 : 0x7dd3fc, 1).fillRect(x, y, Math.round(w * k), 2);
      y += 4;
    }
    if (sk.hp < sk.maxHp) {
      const k = Math.max(0, sk.hp / sk.maxHp);
      g.fillStyle(0x020617, 0.85).fillRect(x - 1, y - 1, w + 2, 3);
      g.fillStyle(0xef4444, 1).fillRect(x, y, Math.round(w * k), 1);
    }
  });
}

// ---------------------------------------------------------------------------------------------
// EL ARMA
// ---------------------------------------------------------------------------------------------

// Sitio para un esqueleto nuevo: alrededor del jugador, hacia donde hay enemigos si los hay.
function pickSpot(scene, enemies) {
  const p = scene.player;
  const { targets } = scene.findNearestEnemies(enemies, 1, 220, p.x, p.y);
  const base = targets[0] ? Phaser.Math.Angle.Between(p.x, p.y, targets[0].x, targets[0].y) : Math.random() * Math.PI * 2;
  const angle = base + (Math.random() - 0.5) * 1.6;
  const d = 26 + Math.random() * 20;
  const x = p.x + Math.cos(angle) * d;
  const y = p.y + Math.sin(angle) * d;
  const spot = scene.findFreeSpot ? scene.findFreeSpot(x, y, 0, 40, 14, 10) : { x, y };
  // En la sala CRA, dentro de sus paredes.
  const b = scene.inCraDimension && scene.dimensionRoomBounds;
  return b ? { x: Phaser.Math.Clamp(spot.x, b.minX, b.maxX), y: Phaser.Math.Clamp(spot.y, b.minY, b.maxY) } : spot;
}

function skeletonCfg(st) {
  const sc = st.skeletons;
  const legion = Boolean(st.evolved?.skeletons);
  return {
    damage: Math.max(1, Math.round((sc.damage || 12) * getWeaponDamageMult(st, 'melee'))),
    hitRate: sc.hitRate || 0.8,
    speed: sc.speed || 110,
    splash: legion,
    noExpire: legion,
    legion,
    knock: sc.knock || 0,
    blast: sc.blast || 0
  };
}

export const SKELETONS_WEAPON = {
  kind: 'melee',
  id: 'skeletons',
  name: 'Esqueletos',
  icon: ICON,

  initStats: () => ({
    // hp 25 (antes 40, 15/12/2026): ya no van cuerpo a cuerpo, lanzan huesos desde cerca del jugador.
    skeletons: { enabled: false, count: 1, damage: 12, hitRate: 0.8, hp: 25, life: 10, respawn: 3, speed: 110, knock: 0, blast: 0 }
  }),
  isActive: (p) => Boolean(p.skeletons?.enabled),
  // Inventario (tienda, data/shop.js → perm_amount): +n proyectiles/unidades al activarse el arma.
  amount: (p, n) => { p.skeletons.count = Math.min(4, (p.skeletons.count || 1) + n); },

  upgrades: [
    {
      id: 'skeletons',
      activator: true,
      maxLevel: 1,
      icon: ICON,
      title: 'Esqueletos',
      desc: 'Invoca un operador esqueleto que se queda a tu lado y lanza huesos al enemigo más cercano. Al acabar su turno se deshace y se levanta otro',
      requires: (p) => !p.skeletons?.enabled,
      apply: (p) => { p.skeletons.enabled = true; }
    },
    {
      id: 'skeletons_count',
      maxLevel: 2,
      icon: ICON,
      title: 'Más personal',
      desc: '+1 esqueleto a la vez',
      // Como mucho 4: el Responsable de Sala, que ya empieza con 2 (summonBonus), también llega a 4.
      requires: (p) => Boolean(p.skeletons?.enabled) && (p.skeletons.count || 1) < 4,
      apply: (p) => { p.skeletons.count = Math.min(4, (p.skeletons.count || 1) + 1); }
    },
    {
      id: 'skeletons_dmg',
      maxLevel: 3,
      icon: ICON,
      title: 'Huesos afilados',
      desc: '+4 de daño por hueso de los esqueletos',
      requires: (p) => Boolean(p.skeletons?.enabled),
      apply: (p) => { p.skeletons.damage = (p.skeletons.damage || 12) + 4; }
    },
    {
      id: 'skeletons_hp',
      maxLevel: 2,
      icon: ICON,
      title: 'Huesos de calcio',
      desc: '+20 de vida y +2 s de duración de cada esqueleto',
      requires: (p) => Boolean(p.skeletons?.enabled),
      apply: (p) => { p.skeletons.hp = (p.skeletons.hp || 40) + 20; p.skeletons.life = (p.skeletons.life || 10) + 2; }
    },
    {
      id: 'skeletons_rate',
      maxLevel: 3,
      icon: ICON,
      // (Antes 'Horas extra': se confundía con el modo Horas extra de los turnos.)
      title: 'Lanzamiento rápido',
      desc: 'Los esqueletos lanzan huesos más rápido (−0,1 s entre huesos) y se mueven un poco más deprisa',
      requires: (p) => Boolean(p.skeletons?.enabled),
      apply: (p) => {
        p.skeletons.hitRate = Math.max(0.4, Number(((p.skeletons.hitRate || 0.8) - 0.1).toFixed(2)));
        p.skeletons.speed = (p.skeletons.speed || 110) + 10;
      }
    },
    {
      id: 'skeletons_respawn',
      maxLevel: 2,
      icon: ICON,
      title: 'Reincorporación rápida',
      desc: 'Cuando se rompe un esqueleto, el siguiente se levanta antes (−0,75 s de espera)',
      requires: (p) => Boolean(p.skeletons?.enabled),
      apply: (p) => { p.skeletons.respawn = Math.max(1.5, Number(((p.skeletons.respawn || 3) - 0.75).toFixed(2))); }
    },
    {
      id: 'skeletons_knock',
      maxLevel: 2,
      icon: ICON,
      title: 'Placaje',
      desc: 'Los huesos de los esqueletos empujan al enemigo hacia atrás (los jefes no se mueven)',
      requires: (p) => Boolean(p.skeletons?.enabled),
      apply: (p) => { p.skeletons.knock = Math.min(2, (p.skeletons.knock || 0) + 1); }
    },
    {
      id: 'skeletons_blast',
      maxLevel: 2,
      icon: ICON,
      title: 'Huesos de metralla',
      desc: 'Al romperse, los huesos del esqueleto salen disparados y dañan a los enemigos de alrededor',
      requires: (p) => Boolean(p.skeletons?.enabled),
      apply: (p) => { p.skeletons.blast = Math.min(2, (p.skeletons.blast || 0) + 1); }
    }
  ],

  // Espera hasta el siguiente esqueleto, para el hueco del arma en el HUD (systems/hud.js).
  hudCooldown(scene) {
    let best = 0;
    let bestWait = Infinity;
    (scene._skeletonSlots || []).forEach(s => {
      if (s.unit || !(s.waitTotal > 0)) return;
      if (s.wait < bestWait) { bestWait = s.wait; best = Math.max(0, Math.min(1, s.wait / s.waitTotal)); }
    });
    return best;
  },

  update(scene, st, dt, rate, enemies) {
    const sc = st.skeletons;
    const slots = scene._skeletonSlots || (scene._skeletonSlots = []);
    while (slots.length < (sc.count || 1)) {
      const i = slots.length;
      slots.push({ unit: null, wait: 0.3 + i * 0.4 });
    }
    // (En la sala CRA también: al entrar y al salir se quitan todos, systems/dimension.js.)
    const cfg = skeletonCfg(st);
    const units = scene._skeletonUnits || (scene._skeletonUnits = []);
    units.length = 0;
    slots.forEach(s => { if (s.unit) units.push(s.unit); });
    (scene._raisedSkeletons || []).forEach(r => units.push(r));

    slots.forEach(slot => {
      const sk = slot.unit;
      if (!sk) {
        slot.wait -= dt;
        if (slot.wait <= 0) {
          const spot = pickSpot(scene, enemies);
          slot.unit = createSkeleton(scene, spot.x, spot.y, {
            hp: sc.hp, life: sc.life, scale: cfg.legion ? LEGION.scale : SKELETON.scale
          });
        }
        return;
      }
      // La Legión los hace más grandes (también a los que ya estaban).
      const wantScale = cfg.legion ? LEGION.scale : SKELETON.scale;
      if (sk.scale !== wantScale) { sk.scale = wantScale; sk.spr.setScale(wantScale); }
      const res = updateSkeleton(scene, sk, dt, rate, enemies, cfg, units);
      if (res !== true) {
        if (res !== 'leash') boneBlast(scene, sk, enemies, cfg);
        breakSkeleton(scene, sk, res === 'leash');
        slot.unit = null;
        slot.wait = res === 'leash' ? SKELETON.leashRespawn : (sc.respawn || 3);
        slot.waitTotal = slot.wait;
      }
    });
    drawSkeletonBars(scene, units);
  },

  evolution: {
    id: 'legion_cra',
    name: 'Legión de la CRA',
    icon: '☠️',
    desc: 'Los esqueletos ya no se van al acabar el turno: <strong>solo se rompen si los destrozan</strong>, son más grandes y cada golpe <strong>hace daño en área</strong>.',
    passive: 'maxhp', // Restauración
    apply: (p) => { p.skeletons.hp = (p.skeletons.hp || 40) + 30; }
  }
};

// Quita los esqueletos del arma y los levantados (al empezar o terminar una partida: systems/run.js).
export function clearSkeletons(scene) {
  (scene._skeletonSlots || []).forEach(s => { if (s.unit) breakSkeleton(scene, s.unit, true); });
  scene._skeletonSlots = [];
  (scene._raisedSkeletons || []).forEach(r => breakSkeleton(scene, r, true));
  scene._raisedSkeletons = [];
  if (scene._skeletonBars) scene._skeletonBars.clear();
}
