// @ts-nocheck
// TORRETA AUTOMÁTICA (arma inicial del Técnico; los demás personajes la compran en Armas Chang Choo
// Yo: data/weaponShop.js). El jugador coloca solo una torreta cerca, del lado donde hay más
// enemigos. La torreta dispara al enemigo más cercano; una barrita encima marca lo que le queda y,
// al acabarse, EXPLOTA (daño en área y un empujón). Unos segundos después se coloca otra.
// Si el jugador se aleja demasiado de una torreta, esta explota antes de tiempo y se coloca la
// siguiente antes: así el arma va con el jugador y no se quedan torretas olvidadas.
//
// EQUILIBRIO (comparado con el Láser inicial: 18 de daño cada 1 s, que mata de un tiro a ratas y gatos):
//   Hay 10 mejoras para 7 niveles (daño ×3, cadencia ×3, duración ×2, torretas ×2): hay que elegir.
//                         Inicio (NV.1)     Máximo de cada mejora
//   Torretas a la vez     1                 3
//   Daño por disparo      14 (cada 0,6 s)   26 (cada 0,39 s)
//   Alcance               270 px            270 px
//   Duración / recarga    8 s / 2,5 s       14 s / 2,5 s
//   Explosión (r 85 px)   4 × el disparo    (56 → 104), y aparta a los enemigos del jugador ~85 px
// 14 de daño: mata de un tiro a lo que sale al principio (con 7-9 hacían falta dos y se quedaba
// muy atrás). Probado con el jugador quieto 90 s en el turno de día (7/12/2026): la torreta hizo el
// mismo daño que el Láser (62 bajas frente a 66). Su punto débil es moverse mucho: las torretas no
// te siguen (en el simulador, cuyo bot no para de dar vueltas, el Técnico aguanta algo menos).
// Por eso el Técnico lleva +50 % de radio de recogida (data/characters.js): sus torretas matan
// lejos de él y así le llega la experiencia.
// Gráficos: texturas 'turret_base', 'turret_gun' y 'turret_bullet' generadas en js/textures.js.
import Phaser from '../phaser.js?v=165';
import { AudioSys } from '../audio.js?v=165';
import { getWorldEntityDepth, pixelIconHtml } from '../utils.js?v=165';
import { getWeaponDamageMult } from './damage.js?v=165';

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
  blastRadius: 85, blastMult: 4, bossBlastMult: 0.6, knock: 425, knockTime: 0.2, bulletSpeed: 430,
  scale: 1.5 // tamaño del dibujo de la torreta
};
const GUN_Y = 10; // altura del cañón sobre el punto de la torreta (px, ya escalado)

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

function placeTurret(scene, st, enemies) {
  const spot = pickSpot(scene, enemies);
  const depth = getWorldEntityDepth(spot.y);
  const base = scene.add.image(spot.x, spot.y, 'turret_base').setDepth(depth).setScale(0.2);
  const gun = scene.add.image(spot.x, spot.y - GUN_Y, 'turret_gun').setOrigin(0.25, 0.5).setDepth(depth + 0.1).setScale(0.2);
  scene.tweens.add({ targets: [base, gun], scale: TURRET.scale, duration: 220, ease: 'Back.easeOut' });
  AudioSys.batonSwing();
  return { x: spot.x, y: spot.y, base, gun, t: 0, life: st.turret.life, fireT: 0.35, flash: 0 };
}

// Explosión de una torreta: daño en área y empujón (los jefes no se mueven y reciben menos).
function explodeTurret(scene, st, tur, enemies) {
  const dmgShot = Math.max(1, Math.round((st.turret.damage || 14) * getWeaponDamageMult(st, 'ranged')));
  const blast = Math.round(dmgShot * TURRET.blastMult);
  const r2 = TURRET.blastRadius * TURRET.blastRadius;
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
    if (e.active && !d.isBoss) {
      // Empujón ALEJÁNDOLOS DEL JUGADOR (no desde el centro de la explosión: la torreta suele estar
      // entre el jugador y los enemigos, y así se lanzaban algunos contra él). Más fuerte cuanto más
      // cerca del centro (×1 en el centro, ×0,5 en el borde).
      const k = 1 - 0.5 * Math.min(1, Math.sqrt(dsq) / TURRET.blastRadius);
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
  const flash = scene.add.circle(tur.x, tur.y, TURRET.blastRadius, 0xfff7ed, 0.45).setDepth(depth);
  scene.tweens.add({ targets: flash, alpha: 0, duration: 180, onComplete: () => flash.destroy() });
  const ring = scene.add.circle(tur.x, tur.y, 10, 0xf97316, 0.55).setDepth(depth + 0.1);
  scene.tweens.add({ targets: ring, scale: TURRET.blastRadius / 10, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
  const wave = scene.add.circle(tur.x, tur.y, 10).setStrokeStyle(3, 0xfdba74, 0.9).setDepth(depth + 0.2);
  scene.tweens.add({ targets: wave, scale: (TURRET.blastRadius * 1.25) / 10, alpha: 0, duration: 380, ease: 'Cubic.easeOut', onComplete: () => wave.destroy() });
  for (let i = 0; i < 9; i++) {
    const puff = scene.add.circle(tur.x + (Math.random() - 0.5) * 30, tur.y + (Math.random() - 0.5) * 20, 5 + Math.random() * 5, 0x57534e, 0.6)
      .setDepth(getWorldEntityDepth(tur.y, 51));
    scene.tweens.add({ targets: puff, y: puff.y - 24, alpha: 0, scale: 2, duration: 600 + Math.random() * 300, onComplete: () => puff.destroy() });
  }
  scene.cameras.main.shake(130, 0.006);
  AudioSys.bombExplosion();
  tur.base.destroy();
  tur.gun.destroy();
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
    turret: { enabled: false, damage: 14, fireRate: 0.6, range: 270, life: 8, respawn: 2.5, count: 1 }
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
      apply: (p) => { p.turret.life = (p.turret.life || 8) + 3; }
    },
    {
      id: 'turret_count',
      maxLevel: 2,
      icon: ICON,
      title: 'Segunda unidad',
      desc: '+1 torreta a la vez',
      // Como mucho 3 a la vez: el Técnico, que ya empieza con 2 (turretBonus), solo la ve una vez.
      requires: (p) => Boolean(p.turret?.enabled) && (p.turret.count || 1) < 3,
      apply: (p) => { p.turret.count = (p.turret.count || 1) + 1; }
    }
  ],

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
        slot.wait = far ? TURRET.leashRespawn : (tc.respawn || 2.5);
        slot.waitTotal = slot.wait; // para el indicador de espera del HUD (hudCooldown)
        return;
      }
      // Disparo al más cercano (la cadencia global, como en todas las armas).
      tur.fireT -= dt * rate;
      if (tur.fireT <= 0) {
        const { targets } = scene.findNearestEnemies(enemies, 1, tc.range || 270, tur.x, tur.y - GUN_Y);
        if (targets.length) {
          const tgt = targets[0];
          const ang = Phaser.Math.Angle.Between(tur.x, tur.y - GUN_Y, tgt.x, tgt.y);
          tur.gun.setRotation(ang).setFlipY(Math.cos(ang) < 0);
          scene.spawnPlayerProjectile('turret_bullet', ang, TURRET.bulletSpeed, getWorldEntityDepth(tur.y, 6000), dmg, 1, 700, {
            x: tur.x + Math.cos(ang) * 16, y: tur.y - GUN_Y + Math.sin(ang) * 16
          });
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
    });
    drawBars(scene, slots);
  }
};

// Quita las torretas (al empezar o terminar una partida: systems/run.js).
export function clearTurrets(scene) {
  (scene._turretSlots || []).forEach(s => {
    if (s.turret) { s.turret.base.destroy(); s.turret.gun.destroy(); }
  });
  scene._turretSlots = [];
  if (scene._turretBars) scene._turretBars.clear();
}
