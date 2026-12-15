// @ts-nocheck
// Pérdida de comunicación parcial: aturde en el sitio a unos pocos enemigos al azar.
// Evolución: Apagón General (Pérdida de com. MAX + Suerte): aturde a TODOS los enemigos en pantalla.
import Phaser from '../phaser.js?v=219';
import { AudioSys } from '../audio.js?v=219';
import { HUD_BASE_DEPTH } from '../utils.js?v=219';

const ICON = '📡';

// Apagón General: aturdir a toda la pantalla es muy fuerte, así que va lento y aturde poco.
//   cooldown   segundos entre apagones (fijo: NO lo acortan Cafeína, ZDRINK ni el Frenesí; antes
//              eran 10 s acortados por la cadencia, ~6-7 s con una build normal)
//   maxStun    segundos máximos de aturdimiento (los jefes, el 55 %; antes 3,5)
//   dim        oscurecimiento de la pantalla (0-1) y su duración: sutil, para no desorientar
//              (antes, un fundido a casi negro de toda la pantalla)
//   vulnMult   los aturdidos quedan "desconectados": reciben ×vulnMult de daño mientras dura
//              (combat.js → damageEnemy). 10/12/2026: cooldown 20 → 16 y esto nuevo.
const BLACKOUT = { cooldown: 16, maxStun: 2.5, screenPad: 40, dim: 0.18, dimMs: 260, vulnMult: 1.3 };

// Pérdida de comunicación (sin evolucionar): solo aturde a enemigos a menos de COMM_RANGE px del
// jugador (× Sentidos). Antes elegía al azar entre TODOS los del mapa, también fuera de la pantalla.
const COMM_RANGE = 300;

// Aturde a un enemigo. Devuelve false si no se ha podido (Operador Corrupto inmune).
function stunEnemy(scene, target, baseStun, showText) {
  const d = target.getData('enemy');
  if (!d || d.hp <= 0) return false;
  let duration = d.isBoss ? Math.max(1.0, baseStun * 0.55) : baseStun;
  // El Operador Corrupto solo se aturde un momento y luego es inmune unos segundos.
  if (d.isCorruptOperator) {
    duration = scene.getCorruptStunDuration(d);
    if (duration <= 0) {
      scene.addFloatingText(target.x, target.y - 24, '🛡️ ¡SEÑAL BLINDADA!', '#94a3b8');
      return false;
    }
  }
  d.stunTimer = Math.max(d.stunTimer || 0, duration);
  target.setVelocity(0, 0);
  if (showText) scene.addFloatingText(target.x, target.y - 24, '📡 ¡SIN SEÑAL!', '#38bdf8');
  return true;
}

function fireCommLossAttack(scene, st, enemies) {
  const cl = st.commLoss;
  const px = scene.player.x;
  const py = scene.player.y;
  const range = COMM_RANGE * (st.areaMult || 1);
  const maxSq = range * range;
  const candidates = enemies.filter(e => {
    if (!e.active) return false;
    const d = e.getData('enemy');
    if (!d || d.hp <= 0) return false;
    const dx = e.x - px;
    const dy = e.y - py;
    return dx * dx + dy * dy <= maxSq;
  });
  if (candidates.length === 0) return;

  const minT = Math.max(1, cl.minTargets || 1);
  const maxT = Math.max(minT, cl.maxTargets || 2);
  const count = Math.min(candidates.length, Phaser.Math.Between(minT, maxT));
  // × Duración (pasiva Convenio colectivo: st.durationMult).
  const baseStun = (cl.stunDuration || 2.4) * (st.durationMult || 1);
  Phaser.Utils.Array.Shuffle(candidates).slice(0, count).forEach(t => stunEnemy(scene, t, baseStun, true));
  AudioSys.commLossStun();
}

// Apagón General: todos los enemigos visibles (con un pequeño margen) se quedan sin señal.
function fireBlackout(scene, st, enemies) {
  const cl = st.commLoss;
  const view = scene.cameras.main.worldView;
  const pad = BLACKOUT.screenPad;
  const baseStun = Math.min((cl.stunDuration || 2.4) * (st.durationMult || 1), BLACKOUT.maxStun);
  let stunned = 0;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.active) continue;
    if (e.x < view.x - pad || e.x > view.right + pad || e.y < view.y - pad || e.y > view.bottom + pad) continue;
    if (stunEnemy(scene, e, baseStun, false)) {
      stunned++;
      const d = e.getData('enemy');
      d.vulnT = d.stunTimer; // desconectado: más daño mientras dura el aturdimiento
      d.vulnMult = BLACKOUT.vulnMult;
    }
  }
  // Se va la luz un instante: la pantalla se oscurece un poco y vuelve (sin fundido a negro).
  const shade = scene.add.rectangle(scene.scale.width / 2, scene.scale.height / 2, scene.scale.width + 8, scene.scale.height + 8, 0x050816, 0)
    .setScrollFactor(0).setDepth(HUD_BASE_DEPTH - 40);
  scene.tweens.add({
    targets: shade, alpha: BLACKOUT.dim, duration: BLACKOUT.dimMs * 0.35, yoyo: true, hold: BLACKOUT.dimMs * 0.3,
    onComplete: () => shade.destroy()
  });
  scene.addFloatingText(scene.player.x, scene.player.y - 30, `🌑 ¡APAGÓN GENERAL! (${stunned})`, '#a5b4fc');
  AudioSys.commLossStun();
}

export const COMM_LOSS = {
  kind: 'aura',
  id: 'comm_loss',
  name: 'Pérdida de comunicación',
  icon: ICON,

  initStats: () => ({
    commLoss: { enabled: false, level: 0, cooldown: 8, minTargets: 1, maxTargets: 2, stunDuration: 2.4, timer: 0 }
  }),
  isActive: (p) => Boolean(p.commLoss?.enabled),
  // Inventario (tienda, data/shop.js → perm_amount): +n proyectiles/unidades al activarse el arma.
  amount: (p, n) => { p.commLoss.maxTargets = Math.min(12, (p.commLoss.maxTargets || 2) + n); },

  upgrades: [
    {
      id: 'comm_loss_attack',
      activator: true,
      maxLevel: 1,
      icon: ICON,
      title: 'Pérdida de comunicación parcial',
      desc: 'Cada 8s desconecta y aturde en el sitio a 1-2 enemigos aleatorios',
      requires: (p) => !p.commLoss?.enabled,
      apply: (p) => {
        Object.assign(p.commLoss, { enabled: true, level: 1, cooldown: 8, minTargets: 1, maxTargets: 2, stunDuration: 2.4, timer: 0.8 });
      }
    },
    {
      id: 'comm_loss_cd',
      maxLevel: 5,
      icon: ICON,
      title: 'Interferencia Continua',
      desc: '−0,9 s de recarga de Pérdida de comunicación parcial',
      requires: (p) => Boolean(p.commLoss?.enabled) && (p.commLoss.cooldown || 8) > 3.2,
      apply: (p) => { p.commLoss.cooldown = Math.max(3.2, Number(((p.commLoss.cooldown || 8) - 0.9).toFixed(2))); }
    },
    {
      id: 'comm_loss_targets',
      maxLevel: 5,
      icon: ICON,
      title: 'Caída de Red Masiva',
      desc: 'Aumenta el número aleatorio de enemigos stuneados por pulso (+1/+2)',
      requires: (p) => Boolean(p.commLoss?.enabled) && (p.commLoss.maxTargets || 2) < 12,
      apply: (p) => {
        p.commLoss.minTargets = Math.min(8, (p.commLoss.minTargets || 1) + 1);
        p.commLoss.maxTargets = Math.min(12, (p.commLoss.maxTargets || 2) + 2);
      }
    },
    {
      id: 'comm_loss_duration',
      maxLevel: 5,
      icon: ICON,
      title: 'Reconexión Lenta',
      desc: 'Aumenta la duración del aturdimiento por pérdida de señal (+0.7s)',
      requires: (p) => Boolean(p.commLoss?.enabled) && (p.commLoss.stunDuration || 2.4) < 6.0,
      apply: (p) => { p.commLoss.stunDuration = Math.min(6.0, Number(((p.commLoss.stunDuration || 2.4) + 0.7).toFixed(2))); }
    }
  ],

  // Recarga para el velo del hueco en el HUD (systems/hud.js): 1 = acaba de saltar, 0 = lista.
  hudCooldown(scene, st) {
    const cl = st?.commLoss;
    if (!cl) return 0;
    const total = st.evolved?.comm_loss ? BLACKOUT.cooldown : (cl.cooldown || 8);
    return Math.max(0, Math.min(1, (cl.timer || 0) / total));
  },

  update(scene, st, dt, rate, enemies) {
    const cl = st.commLoss;
    // El apagón va a su ritmo fijo; la versión normal sí se acelera con la cadencia.
    cl.timer = (cl.timer ?? 0) - dt * (st.evolved?.comm_loss ? 1 : rate);
    if (cl.timer > 0) return;
    if (st.evolved?.comm_loss) {
      cl.timer = BLACKOUT.cooldown;
      fireBlackout(scene, st, enemies);
    } else {
      cl.timer = cl.cooldown || 8;
      fireCommLossAttack(scene, st, enemies);
    }
  },

  evolution: {
    id: 'apagon',
    name: 'Apagón General',
    icon: '🌑',
    desc: `Cada ${BLACKOUT.cooldown} s se va la luz: <strong>aturde a TODOS los enemigos de la pantalla</strong> (los jefes, menos tiempo) y, mientras dura, quedan <strong>desconectados: +${Math.round((BLACKOUT.vulnMult - 1) * 100)} % de daño recibido</strong>.`,
    passive: 'luck', // Suerte
    apply: (p) => { p.commLoss.timer = Math.min(p.commLoss.timer, 1); }
  }
};
