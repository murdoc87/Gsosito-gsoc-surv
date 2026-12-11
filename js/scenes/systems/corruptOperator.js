// @ts-nocheck
// Operador Corrupto: el jefe de la Sala CRA (es raro, solo sale por el portal dimensional).
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// Comportamiento:
//   · Entre ataques ANDA a tu alrededor (a 170-260 px) y se queda quieto mientras prepara cada
//     ataque, que siempre tiene aviso previo (todos se pueden esquivar).
//   · Si el jugador se queda lejos un rato, "Cambio de silla": se teletransporta a su lado y le
//     dispara; y "Audito... ¡TU MUERTE!" (embestida) le lanza en línea recta hacia él.
//   · Ataques de cámara (versión 162): "¡Te tengo en el punto de mira!" (recuadro que te sigue y
//     rayo desde su ojo), y en sobrecarga "Pérdida de señal corrupta" (3 de las 4 pantallas de la
//     sala estallan) y "Revisar grabación" (tu recorrido de 2 s estalla al revés).
//   · Animación: glitches (copias de color que se separan), el ojo de la cámara brilla y cada
//     ataque tiene su gesto (flota, retrocede, coge impulso, se inclina...).
//   · Con el 50 % de vida entra en SOBRECARGA: escudo (−75 % de daño mientras se transforma y −5 %
//     el resto de la fase 2, OVERLOAD_SHIELD), onda que empuja, ataques más rápidos y
//     densos y un ataque nuevo (Barrido de cortafuegos).
//   · Pérdida de comunicación solo le aturde 1,2 s y luego es inmune un rato (si no, se le podía
//     tener aturdido siempre). Aturdirle cancela el ataque que esté preparando.
//   · Al morir deja un cofre con un halo morado; al cogerlo se muestra el botín en un aviso y, al
//     aceptar, se vuelve al mapa.
//
// Separación lógica / dibujo: updateCorruptOperatorAI() (desde updateEnemies) solo decide y mueve;
// updateCorruptRoom() (desde update(), después) dibuja avisos, auras y efectos y avanza las runas.
import Phaser from '../../phaser.js?v=204';
import { AudioSys } from '../../audio.js?v=204';
import { getWorldEntityDepth, getEnemyDepth, WORLD_BASE_DEPTH, getBossHpScale } from '../../utils.js?v=204';
import { removeDomElement } from '../../dom.js?v=204';
import { checkOrientation } from '../../orientation.js?v=204';

// Capas de efectos: el suelo va por debajo de todo lo del mundo; el aire, por encima de los
// personajes pero por debajo de los textos flotantes (getWorldEntityDepth(y, 11000)).
const FX_GROUND_DEPTH = WORLD_BASE_DEPTH - 6;
const FX_AIR_DEPTH = getWorldEntityDepth(0, 10500);
const MAX_FX = 260;

const BOSS_BASE_HP = 2400;           // antes 1150
// Vida según el nivel del jugador al entrar en la sala: ×(1 + (nivel - 1)/13)^1,15, tope en el nivel 90
// (utils.js → getBossHpScale). Antes ×(1 + t/200): a los 90 s ~3500, a los 300 s ~6000.
const BOSS_HP_PER_LEVEL = 13;
const PHASE2_AT = 0.5;               // fracción de vida a la que entra en sobrecarga
const PRESSURE_DIST = 230;           // más lejos que esto cuenta como "alejarse"...
const PRESSURE_TIME = [2.4, 1.7];    // ...durante este tiempo (fase 1 / fase 2): teletransporte
const BLINK_COOLDOWN = [5, 3.5];
const ATTACK_GAP = [1.2, 0.8];       // descanso entre ataques
const ROTATION = [
  ['fan', 'rec', 'zones', 'nova', 'dash'],
  ['fan', 'rec', 'signal', 'zones', 'sweep', 'loop', 'dash', 'nova']
];
// Andar entre ataques: rodea al jugador a esta distancia y velocidad (fase 1 / fase 2).
const ORBIT_MIN = 170;
const ORBIT_MAX = 260;
const ORBIT_SPEED = [50, 70];
// Glitch: cada cuántos segundos (al azar entre los dos) en fase 1 / fase 2.
const GLITCH_EVERY = [[2, 4], [1.1, 2.2]];
// Ojo de la cámara en cada pose: [px desde el centro hacia donde mira, px desde los pies], medido
// sobre img/Bosses/corrupt_operator.png (de espaldas no se ve).
const EYE = { front: [-2.5, 78], side: [6, 72] };
// Frases de los ataques.
const SAY = {
  fan: ['❓ ¿Te sabes ésta? ¡DEBERÍAS!', '#c084fc'],
  zones: ['📧 TIENES CORREITO', '#f97316'],
  nova: ['📡 ¡PulSo de ApeRtURa!', '#38bdf8'],
  dash: ['🌀 Audito... ¡TU MUERTE!', '#f87171'],
  sweep: ['🔥 ¡NO VAS A DURAR NI 1 MES!', '#f87171'],
  blink: ['🪑 Cambio de silla', '#c084fc'],
  rec: ['🎯 ¡TE TENGO EN EL PUNTO DE MIRA!', '#fde047'],
  signal: ['📺 PÉRDIDA DE SEÑAL CORRUPTA', '#f87171'],
  loop: ['🔁 REVISAR GRABACIÓN', '#67e8f9']
};
const STUN_DURATION = 1.2;
const OVERLOAD_SHIELD = 0.95; // daño recibido en la fase 2 (escudo de la sobrecarga: −5 %)

// Gráfico: img/Bosses/corrupt_operator.png con 3 poses (frente, lado, espaldas; ver
// registerCorruptOperatorFrames en SurvivorScene.js). La pose de lado del dibujo mira a la derecha.
const CORRUPT_SIDE_FACES_LEFT = false;
const CORRUPT_TARGET_HEIGHT = 120;  // alto aproximado en pantalla (se usa escala entera: pixel art nítido)
const CHARGE_TYPES = new Set(['fan', 'nova', 'dash', 'sweep', 'rec', 'loop']);
const STUN_IMMUNITY = 6;

const PURPLE = 0xa855f7;
const LILAC = 0xd8b4fe;
const RED = 0xef4444;
const CYAN = 0x38bdf8;

function phaseIdx(ai) { return ai.phase === 2 ? 1 : 0; }

// Distancia de un punto a un segmento (para el láser del barrido).
function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby || 1;
  const t = Phaser.Math.Clamp(((px - ax) * abx + (py - ay) * aby) / len2, 0, 1);
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

// Distancia desde (ox, oy) hasta la pared de la sala en la dirección `angle` (como máximo maxLen).
function rayToWall(ox, oy, angle, b, maxLen) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  let len = maxLen;
  if (c > 1e-6) len = Math.min(len, (b.maxX - ox) / c);
  else if (c < -1e-6) len = Math.min(len, (b.minX - ox) / c);
  if (s > 1e-6) len = Math.min(len, (b.maxY - oy) / s);
  else if (s < -1e-6) len = Math.min(len, (b.minY - oy) / s);
  return Math.max(0, len);
}

export const CorruptOperatorMethods = {
  // ---------------------------------------------------------------------------
  // APARICIÓN Y ESTADO
  // ---------------------------------------------------------------------------

  resetCorruptBossState() {
    this.clearCorruptBossEffects();
    this._corruptT = 0;
  },

  spawnCorruptOperatorBoss(bx, by) {
    const diff = getBossHpScale(this.player?.getData('stats')?.level, BOSS_HP_PER_LEVEL);
    // Con la imagen propia: 3 poses. Si no, el dibujo generado (una sola pose, se voltea).
    const hasPoses = this.hasValidTexture('corrupt_operator_img') && this.textures.get('corrupt_operator_img').has('front');
    const texKey = hasPoses ? 'corrupt_operator_img' : 'corrupt_operator_boss';
    const boss = this.enemies.create(bx, by, texKey, hasPoses ? 'front' : undefined)
      .setDepth(getEnemyDepth({ y: by }, true));

    const maxHp = Math.round(BOSS_BASE_HP * Math.max(1, diff) * this.getShopMult('hp')); // × tienda (pressure.js)

    boss.setData('enemy', {
      name: 'OPERADOR CORRUPTO',
      hp: maxHp,
      maxHp,
      speed: 0,
      damage: 28,
      xp: 220,
      isBoss: true,
      isCorruptOperator: true,
      facingLeftByDefault: false,
      orbCd: 0,
      stunImmune: 0,
      animKey: null,
      ai: {
        phase: 1,
        action: null,
        gap: 1.4,          // primer ataque a los 1,4 s
        index: 0,
        pressure: 0,
        blinkCd: 3,
        forceNext: null,
        orbitDir: Math.random() < 0.5 ? 1 : -1,
        orbitT: 3,
        glitchT: 2
      }
    });

    this._corruptBoss = boss;
    this.lastHitBossSprite = boss;
    // El sprite con física se queda invisible: lo que se ve es la marioneta (systems/puppet.js).
    if (this._corruptPuppet) this._corruptPuppet.destroy();
    this._corruptPuppet = this.setupBossPuppet(boss, boss.getData('enemy'), texKey, hasPoses, {
      targetHeight: CORRUPT_TARGET_HEIGHT,
      sideFacesLeft: CORRUPT_SIDE_FACES_LEFT,
      scale: hasPoses ? null : 1.2,
      bodyCircle: hasPoses ? null : [20, 12, 22]
    });
    this.ensureCorruptFxGraphics();
    this.corruptBurst(bx, by, PURPLE, { rings: 2, sparks: 18, radius: 70 });
    this.showBossWarning(); // sin texto de aviso (hud.js)
  },

  ensureCorruptFxGraphics() {
    if (!this.corruptGroundGfx || !this.corruptGroundGfx.scene) {
      this.corruptGroundGfx = this.add.graphics().setDepth(FX_GROUND_DEPTH);
    }
    if (!this.corruptAirGfx || !this.corruptAirGfx.scene) {
      this.corruptAirGfx = this.add.graphics().setDepth(FX_AIR_DEPTH);
    }
    if (!Array.isArray(this.corruptFx)) this.corruptFx = [];
    if (!Array.isArray(this.corruptHazards)) this.corruptHazards = [];
  },

  clearCorruptBossEffects() {
    this.clearCorruptLabels();
    if (this._corruptPuppet) this._corruptPuppet.destroy();
    this._corruptPuppet = null;
    if (this.corruptGroundGfx) this.corruptGroundGfx.destroy();
    if (this.corruptAirGfx) this.corruptAirGfx.destroy();
    this.corruptGroundGfx = null;
    this.corruptAirGfx = null;
    this.corruptFx = [];
    this.corruptHazards = [];
    this._corruptBoss = null;
    this.corruptChest = null;
    this._corruptChestOpening = false;
    this._corruptPendingLevelUps = 0;
  },

  // Textos sobre el suelo de algunos ataques ("● REC", "SEÑAL OK"): se borran al acabar.
  addCorruptLabel(x, y, text, color) {
    if (!Array.isArray(this._corruptLabels)) this._corruptLabels = [];
    const t = this.add.text(x, y, text, {
      fontFamily: '"Chakra Petch", monospace', fontSize: '13px', fontStyle: 'bold', color,
      stroke: '#0b0f19', strokeThickness: 4
    }).setOrigin(0.5).setDepth(FX_AIR_DEPTH + 1);
    this._corruptLabels.push(t);
    return t;
  },
  dropCorruptLabel(t) {
    if (!t) return;
    t.destroy();
    if (Array.isArray(this._corruptLabels)) this._corruptLabels = this._corruptLabels.filter(x => x !== t);
  },
  clearCorruptLabels() {
    (this._corruptLabels || []).forEach(t => t.destroy());
    this._corruptLabels = [];
  },

  // Dónde está el ojo de la cámara ahora (sigue a la marioneta: pose, volteo, estirones). Si está
  // de espaldas, `visible` es false y se usa el centro de la cabeza.
  getCorruptEye(boss, eData) {
    const pup = this._corruptPuppet;
    const pose = eData?.puppetState?.pose || 'front';
    if (!pup || !pup.scene) return { x: boss.x, y: boss.y - 30, visible: false };
    const [ex, ey] = EYE[pose] || [0, 76];
    const dir = pup.flipX ? -1 : 1;
    return { x: pup.x + ex * dir * Math.abs(pup.scaleX), y: pup.y - ey * pup.scaleY, visible: pose !== 'back' };
  },

  // Límites para el centro del jefe y del jugador (posiciones, runas, teletransporte).
  getCorruptRoomBounds() {
    return this.dimensionRoomBounds || { minX: -386, maxX: 386, minY: -266, maxY: 266 };
  },

  // Paredes de la sala: donde se deshacen los proyectiles y se corta el láser.
  getCorruptRoomWalls() {
    return this.dimensionRoomWalls || { minX: -400, maxX: 400, minY: -280, maxY: 280 };
  },

  clampToCorruptRoom(x, y, pad = 16) {
    const b = this.getCorruptRoomBounds();
    return {
      x: Phaser.Math.Clamp(x, b.minX + pad, b.maxX - pad),
      y: Phaser.Math.Clamp(y, b.minY + pad, b.maxY - pad)
    };
  },

  // Daño escalado por fase (la sobrecarga pega un 15 % más).
  corruptDmg(eData, mult) {
    const phaseMult = eData.ai.phase === 2 ? 1.15 : 1;
    return Math.max(8, Math.round((eData.damage || 28) * mult * phaseMult));
  },

  // ---------------------------------------------------------------------------
  // IA (se llama desde updateEnemies cuando no está aturdido)
  // ---------------------------------------------------------------------------

  updateCorruptOperatorAI(boss, eData, dt) {
    if (!boss.active || !this.player || !this.player.active) return;
    const ai = eData.ai;
    const pi = phaseIdx(ai);

    if (eData.stunImmune > 0) eData.stunImmune = Math.max(0, eData.stunImmune - dt);
    if (ai.blinkCd > 0) ai.blinkCd -= dt;

    // Sobrecarga: interrumpe lo que esté haciendo.
    if (ai.phase === 1 && eData.hp <= eData.maxHp * PHASE2_AT) {
      this.startCorruptOverload(boss, eData);
    }

    const dxP = this.player.x - boss.x;
    const dyP = this.player.y - boss.y;
    const distP = Math.hypot(dxP, dyP);

    // Contador de "presión": cuánto tiempo lleva el jugador manteniéndose lejos.
    if (distP > PRESSURE_DIST) ai.pressure += dt;
    else ai.pressure = Math.max(0, ai.pressure - dt * 2);

    if (ai.action) {
      this.runCorruptAction(boss, eData, ai.action, dt);
      if (!boss.active || !this.inCraDimension) return;
    } else {
      this.corruptOrbit(boss, eData, dt, dxP, dyP, distP);

      if (ai.pressure >= PRESSURE_TIME[pi] && ai.blinkCd <= 0) {
        this.startCorruptAction(boss, eData, 'blink');
      } else {
        ai.gap -= dt;
        if (ai.gap <= 0) {
          let type = ai.forceNext;
          ai.forceNext = null;
          if (!type) {
            const rot = ROTATION[pi];
            type = rot[ai.index % rot.length];
            ai.index++;
          }
          this.startCorruptAction(boss, eData, type);
        }
      }
    }
  },

  // Andar entre ataques: rodea al jugador (orbitDir: sentido) acercándose o alejándose para
  // quedarse entre ORBIT_MIN y ORBIT_MAX. Cambia de sentido al acercarse a una pared o de vez en cuando.
  corruptOrbit(boss, eData, dt, dx, dy, dist) {
    const ai = eData.ai;
    const sp = ORBIT_SPEED[phaseIdx(ai)];
    const d = dist || 1;
    const ux = dx / d;
    const uy = dy / d;
    const radial = dist < ORBIT_MIN ? -1 : (dist > ORBIT_MAX ? 1 : 0);
    ai.orbitT -= dt;
    if (ai.orbitT <= 0) {
      ai.orbitT = Phaser.Math.FloatBetween(2.5, 5);
      if (Math.random() < 0.5) ai.orbitDir *= -1;
    }
    let vx = -uy * ai.orbitDir * sp + ux * radial * sp;
    let vy = ux * ai.orbitDir * sp + uy * radial * sp;
    const b = this.getCorruptRoomBounds();
    const nx = boss.x + vx * 0.5;
    const ny = boss.y + vy * 0.5;
    if (nx < b.minX + 40 || nx > b.maxX - 40 || ny < b.minY + 40 || ny > b.maxY - 40) {
      ai.orbitDir *= -1;
      ai.orbitT = Phaser.Math.FloatBetween(2.5, 5);
      vx = -uy * ai.orbitDir * sp + ux * radial * sp;
      vy = ux * ai.orbitDir * sp + uy * radial * sp;
    }
    boss.setVelocity(vx, vy);
  },

  startCorruptAction(boss, eData, type) {
    const ai = eData.ai;
    const p2 = ai.phase === 2;
    const act = { type, stage: 'charge', t: 0 };

    boss.setVelocity(0, 0);
    if (SAY[type] && type !== 'fan') this.bossSay(boss, SAY[type][0], SAY[type][1]);
    if (type === 'fan') {
      act.chargeDur = p2 ? 0.45 : 0.55;
      act.volleys = p2 ? 2 : 1;
      act.fired = 0;
      AudioSys.corruptCharge();
      // La del abanico la dice solo a veces (es su ataque más frecuente).
      if (Math.random() < 0.45) this.bossSay(boss, SAY.fan[0], SAY.fan[1]);
    } else if (type === 'rec') {
      // ¡Te tengo en el punto de mira!: el recuadro te sigue (charge), se bloquea (lock) y dispara.
      act.chargeDur = p2 ? 1.3 : 1.6;
      act.lockDur = p2 ? 0.35 : 0.42;
      act.rx = this.player.x;
      act.ry = this.player.y;
      act.label = this.addCorruptLabel(act.rx, act.ry - 40, '● REC', '#f87171');
      AudioSys.corruptCharge();
    } else if (type === 'signal') {
      act.chargeDur = 0.7;
      this.spawnCorruptSignalLoss(boss, eData);
    } else if (type === 'loop') {
      // Revisar grabación: graba 2 s tu recorrido (record) y luego estalla al revés.
      act.chargeDur = 2.0;
      act.pts = [{ x: this.player.x, y: this.player.y }];
      act.sampleT = 0;
      act.label = this.addCorruptLabel(this.player.x, this.player.y - 44, '● REC', '#67e8f9');
      AudioSys.corruptCharge();
    } else if (type === 'zones') {
      act.chargeDur = 0.5;
      this.spawnCorruptRunes(boss, eData);
    } else if (type === 'nova') {
      act.chargeDur = 0.7;
      act.rings = p2 ? 2 : 1;
      act.fired = 0;
      AudioSys.corruptCharge();
    } else if (type === 'dash') {
      const angle = Phaser.Math.Angle.Between(boss.x, boss.y, this.player.x, this.player.y);
      // Apunta un poco más allá del jugador: quedarse quieto no sirve, hay que apartarse.
      const reach = Phaser.Math.Distance.Between(boss.x, boss.y, this.player.x, this.player.y) + 70;
      const target = this.clampToCorruptRoom(boss.x + Math.cos(angle) * reach, boss.y + Math.sin(angle) * reach, 24);
      act.tx = target.x;
      act.ty = target.y;
      act.chargeDur = p2 ? 0.6 : 0.78;
      // Aviso: siluetas del Operador a lo largo del recorrido (shiftBosses.js → spawnChargeGhosts).
      const aim = Math.atan2(act.ty - boss.y, act.tx - boss.x);
      this.spawnChargeGhosts(this.chargeGhostLook(boss, eData, aim), boss.x, boss.y, aim, Phaser.Math.Distance.Between(boss.x, boss.y, act.tx, act.ty), [p2 ? RED : 0xf87171], {
        count: 3,
        progress: () => (boss.active && eData.ai.action === act && act.stage === 'charge' ? Math.min(1, act.t / act.chargeDur) : null)
      });
      AudioSys.corruptCharge();
    } else if (type === 'sweep') {
      const toPlayer = Phaser.Math.Angle.Between(boss.x, boss.y, this.player.x, this.player.y);
      act.arc = Phaser.Math.DegToRad(150);
      act.dir = Math.random() < 0.5 ? 1 : -1;
      act.a0 = toPlayer - act.dir * act.arc / 2;
      act.length = 270;
      act.chargeDur = 0.95;
      act.fireDur = 1.35;
      act.hit = false;
      AudioSys.corruptCharge();
    } else if (type === 'blink') {
      // Aparece a ~110 px del jugador, por el lado que da al centro de la sala (nunca contra la pared).
      const toCenter = Math.atan2(-this.player.y, -this.player.x) + Phaser.Math.FloatBetween(-1, 1);
      const dest = this.clampToCorruptRoom(this.player.x + Math.cos(toCenter) * 110, this.player.y + Math.sin(toCenter) * 110, 30);
      act.dx = dest.x;
      act.dy = dest.y;
      act.stage = 'out';
      act.outDur = 0.4;
      act.inDur = 0.3;
      ai.pressure = 0;
      ai.blinkCd = BLINK_COOLDOWN[phaseIdx(ai)];
      AudioSys.corruptBlink();
    }

    ai.action = act;
  },

  // Termina la acción actual y fija el descanso hasta la siguiente.
  endCorruptAction(boss, eData, gap = null) {
    const ai = eData.ai;
    if (ai.action?.label) this.dropCorruptLabel(ai.action.label);
    ai.action = null;
    ai.gap = gap != null ? gap : ATTACK_GAP[phaseIdx(ai)];
    boss.setVelocity(0, 0);
  },

  runCorruptAction(boss, eData, act, dt) {
    act.t += dt;
    const p2 = eData.ai.phase === 2;

    switch (act.type) {
      case 'fan': {
        boss.setVelocity(0, 0);
        if (act.stage === 'charge' && act.t >= act.chargeDur) {
          act.stage = 'fire';
          act.t = 0;
        }
        if (act.stage === 'fire') {
          // Segunda ráfaga (fase 2) 0,35 s después, desplazada medio hueco.
          const due = act.fired === 0 ? 0 : 0.35;
          if (act.fired < act.volleys && act.t >= due) {
            this.fireCorruptFan(boss, eData, act.fired);
            act.fired++;
          }
          if (act.fired >= act.volleys && act.t >= due + 0.15) this.endCorruptAction(boss, eData);
        }
        break;
      }

      case 'zones': {
        boss.setVelocity(0, 0);
        if (act.t >= act.chargeDur) this.endCorruptAction(boss, eData, ATTACK_GAP[p2 ? 1 : 0] + 0.3);
        break;
      }

      case 'nova': {
        boss.setVelocity(0, 0);
        if (act.stage === 'charge' && act.t >= act.chargeDur) {
          act.stage = 'fire';
          act.t = 0;
        }
        if (act.stage === 'fire') {
          const due = act.fired === 0 ? 0 : 0.32;
          if (act.fired < act.rings && act.t >= due) {
            this.fireCorruptNova(boss, eData, act.fired);
            act.fired++;
          }
          if (act.fired >= act.rings && act.t >= due + 0.2) this.endCorruptAction(boss, eData);
        }
        break;
      }

      case 'dash': {
        if (act.stage === 'charge') {
          boss.setVelocity(0, 0);
          if (act.t >= act.chargeDur) {
            const angle = Phaser.Math.Angle.Between(boss.x, boss.y, act.tx, act.ty);
            const dist = Phaser.Math.Distance.Between(boss.x, boss.y, act.tx, act.ty);
            const speed = p2 ? 520 : 460;
            act.vx = Math.cos(angle) * speed;
            act.vy = Math.sin(angle) * speed;
            act.dashDur = Math.max(0.12, dist / speed);
            act.stage = 'dash';
            act.t = 0;
            act.ghostT = 0;
            AudioSys.corruptDash();
            this.cameras.main.shake(90, 0.005);
          }
        } else if (act.stage === 'dash') {
          boss.setVelocity(act.vx, act.vy);
          act.ghostT -= dt;
          if (act.ghostT <= 0) {
            act.ghostT = 0.035;
            this.spawnCorruptAfterimage(boss, p2 ? RED : PURPLE);
          }
          if (act.t >= act.dashDur) {
            boss.setVelocity(0, 0);
            act.stage = 'recover';
            act.t = 0;
            this.corruptShockwave(boss.x, boss.y, 72, this.corruptDmg(eData, 0.6), p2 ? RED : PURPLE);
            if (!this.inCraDimension) return;
            if (p2) this.fireCorruptRadial(boss, eData, 10, 165, 0, 'purple_orb', PURPLE);
          }
        } else if (act.t >= 0.45) {
          this.endCorruptAction(boss, eData);
        }
        break;
      }

      case 'sweep': {
        boss.setVelocity(0, 0);
        if (act.stage === 'charge' && act.t >= act.chargeDur) {
          act.stage = 'fire';
          act.t = 0;
          AudioSys.corruptLaser();
          this.cameras.main.shake(act.fireDur * 1000, 0.003);
        }
        if (act.stage === 'fire') {
          const p = Math.min(1, act.t / act.fireDur);
          act.angle = act.a0 + act.dir * act.arc * p;
          // Sale del ojo de la cámara y se corta en la pared de la sala.
          const eye = this.getCorruptEye(boss, eData);
          act.ox = eye.x;
          act.oy = eye.y;
          act.curLength = rayToWall(act.ox, act.oy, act.angle, this.getCorruptRoomWalls(), act.length);
          if (!act.hit) {
            const ex = act.ox + Math.cos(act.angle) * act.curLength;
            const ey = act.oy + Math.sin(act.angle) * act.curLength;
            if (distToSegment(this.player.x, this.player.y, act.ox, act.oy, ex, ey) < 20) {
              act.hit = true;
              this.damagePlayer(this.corruptDmg(eData, 0.75), { color: '#f87171', shakeIntensity: 0.014 });
              if (!this.inCraDimension) return;
            }
          }
          if (act.t >= act.fireDur) this.endCorruptAction(boss, eData, ATTACK_GAP[1] + 0.2);
        }
        break;
      }

      case 'blink': {
        boss.setVelocity(0, 0);
        if (act.stage === 'out') {
          boss.setAlpha(Math.max(0, 1 - act.t / act.outDur));
          if (Math.random() < 0.5) this.addCorruptFx({ k: 'glitch', x: boss.x, y: boss.y, dur: 0.12 });
          if (act.t >= act.outDur) {
            boss.x = act.dx;
            boss.y = act.dy;
            act.stage = 'in';
            act.t = 0;
          }
        } else {
          boss.setAlpha(Math.min(1, act.t / act.inDur));
          if (!act.landed) {
            act.landed = true;
            this.corruptShockwave(boss.x, boss.y, 62, this.corruptDmg(eData, 0.6), PURPLE);
            if (!this.inCraDimension) return;
          }
          if (act.t >= act.inDur) {
            boss.setAlpha(1);
            // Tras plantarse a tu lado, dispara enseguida.
            eData.ai.forceNext = 'fan';
            this.endCorruptAction(boss, eData, 0.2);
          }
        }
        break;
      }

      case 'rec': {
        boss.setVelocity(0, 0);
        if (act.stage === 'charge') {
          // El recuadro persigue al jugador con un poco de retraso.
          const k = Math.min(1, dt * (p2 ? 7 : 5.5));
          act.rx += (this.player.x - act.rx) * k;
          act.ry += (this.player.y - act.ry) * k;
          if (act.t >= act.chargeDur) { act.stage = 'lock'; act.t = 0; AudioSys.corruptCharge(); }
        } else if (act.stage === 'lock') {
          if (act.t >= act.lockDur) {
            act.stage = 'recover';
            act.t = 0;
            this.fireCorruptRec(boss, eData, act);
            if (!this.inCraDimension) return;
          }
        } else if (act.t >= 0.3) {
          this.endCorruptAction(boss, eData);
        }
        if (act.label) act.label.setPosition(act.rx, act.ry - 40).setColor(act.stage === 'charge' ? '#f87171' : '#fde047');
        break;
      }

      case 'signal': {
        boss.setVelocity(0, 0);
        if (act.t >= act.chargeDur) this.endCorruptAction(boss, eData, 1.1);
        break;
      }

      case 'loop': {
        boss.setVelocity(0, 0);
        act.sampleT -= dt;
        if (act.sampleT <= 0) {
          act.sampleT = 0.1;
          const last = act.pts[act.pts.length - 1];
          if (Math.hypot(this.player.x - last.x, this.player.y - last.y) > 26) act.pts.push({ x: this.player.x, y: this.player.y });
        }
        if (act.label) act.label.setPosition(this.player.x, this.player.y - 44);
        if (act.t >= act.chargeDur) {
          this.spawnCorruptReplay(boss, eData, act.pts);
          this.endCorruptAction(boss, eData, ATTACK_GAP[1] + 0.5);
        }
        break;
      }

      case 'overload': {
        boss.setVelocity(0, 0);
        if (act.t >= act.dur) {
          // Escudo de la sobrecarga: −5 % de daño recibido toda la fase 2 (drawCorruptAura lo dibuja).
          eData.damageTakenMult = OVERLOAD_SHIELD;
          this.endCorruptAction(boss, eData, 0.6);
        }
        break;
      }

      default:
        this.endCorruptAction(boss, eData);
    }
  },

  // Llamado desde updateEnemies mientras está aturdido: cancela lo que estuviera preparando.
  onCorruptOperatorStunned(boss, eData) {
    const act = eData.ai.action;
    if (!act || act.type === 'overload') return;
    if (act.type === 'blink' && act.stage === 'out') {
      boss.x = act.dx;
      boss.y = act.dy;
    }
    boss.setAlpha(1);
    this.endCorruptAction(boss, eData, 0.5);
  },

  // Pérdida de comunicación contra el Operador: aturdimiento corto y luego inmunidad.
  // Devuelve la duración del aturdimiento, o 0 si lo resiste.
  getCorruptStunDuration(eData) {
    if (eData.stunImmune > 0) return 0;
    eData.stunImmune = STUN_IMMUNITY;
    return STUN_DURATION;
  },

  // ---------------------------------------------------------------------------
  // MARIONETA: pose (frente/lado/espaldas), volteo y animación por código
  // ---------------------------------------------------------------------------

  // Traduce el estado de la IA a la animación de la marioneta común (systems/puppet.js).
  updateCorruptPuppet(boss, eData, dt, T) {
    const act = eData.ai.action;
    const stunned = eData.stunTimer > 0;

    // Momentos clave: estirón al disparar o lanzar runas, aplastamiento al aterrizar.
    const key = act ? `${act.type}:${act.stage}` : null;
    if (key !== eData.animKey) {
      if (act && (act.stage === 'fire' || act.type === 'zones')) this.puppetPop(eData);
      if (act && act.type === 'blink' && act.stage === 'in') this.puppetLand(eData, 0.22);
      if (eData.animKey === 'dash:dash') this.puppetLand(eData, 0.18);
      eData.animKey = key;
    }

    // Hacia dónde mira: hacia donde embiste, o hacia el jugador.
    let dx = this.player.x - boss.x;
    let dy = this.player.y - boss.y;
    if (act && act.type === 'dash' && act.stage === 'dash') { dx = act.vx; dy = act.vy; }
    else if (act && act.type === 'dash' && act.stage === 'charge') { dx = act.tx - boss.x; dy = act.ty - boss.y; }

    let mode = 'idle';
    const p2 = eData.ai.phase === 2;
    const opts = { fast: p2, ox: 0, oy: 0, rot: 0, sx: 1, sy: 1 };
    const moving = Math.abs(boss.body.velocity.x) + Math.abs(boss.body.velocity.y) > 5;
    const chargeK = act ? Math.min(1, act.t / (act.chargeDur || 0.5)) : 0;
    if (stunned) mode = 'stunned';
    else if (act && act.type === 'overload') mode = 'shake';
    else if (act && act.stage === 'charge' && CHARGE_TYPES.has(act.type)) {
      mode = 'charge';
      opts.chargeK = chargeK;
    } else if (act && act.type === 'dash' && act.stage === 'dash') {
      mode = 'dash';
      opts.dashDir = Math.abs(act.vx) > Math.abs(act.vy) * 0.4 ? Math.sign(act.vx) : 0;
    } else if (!act && moving) {
      mode = 'walk';
    }

    // Gestos de cada ataque (se suman a los del modo).
    if (act && !stunned) {
      if (act.type === 'nova' && act.stage === 'charge') {
        // ¡PulSo de ApeRtURa!: se eleva flotando mientras carga (y cae al disparar: fireCorruptNova).
        opts.oy -= 16 * chargeK + Math.sin(T * 6) * 2 * chargeK;
      } else if (act.type === 'zones') {
        // TIENES CORREITO: se eleva un poco con los brazos arriba.
        opts.oy -= 10 * Math.sin(Math.min(1, act.t / act.chargeDur) * Math.PI);
        opts.sy *= 1 + 0.06 * chargeK;
      } else if (act.type === 'dash' && act.stage === 'charge') {
        // Audito...: se echa hacia atrás para coger impulso.
        const a = Math.atan2(act.ty - boss.y, act.tx - boss.x);
        opts.ox -= Math.cos(a) * 10 * chargeK;
        opts.oy -= Math.sin(a) * 4 * chargeK;
        opts.rot -= Math.sign(Math.cos(a)) * 0.12 * chargeK;
      } else if (act.type === 'dash' && act.stage === 'dash') {
        opts.sx *= 1.06;
      } else if (act.type === 'sweep' && act.stage === 'fire' && act.angle != null) {
        // ¡No vas a durar ni 1 mes!: se inclina siguiendo el láser.
        opts.rot += Math.cos(act.angle) * 0.14;
      } else if (act.type === 'blink') {
        // Cambio de silla: se deshace en una raya (sale) y se rehace (entra).
        const k = act.stage === 'out' ? Math.min(1, act.t / act.outDur) : 1 - Math.min(1, act.t / act.inDur);
        opts.sx *= 1 + 0.7 * k;
        opts.sy *= 1 - 0.8 * k;
        opts.ox += (Math.random() - 0.5) * 10 * k;
      } else if ((act.type === 'rec' || act.type === 'loop') && act.stage !== 'recover') {
        // Apunta con la cámara: un poco agachado y quieto.
        opts.sy *= 1 - 0.03 * chargeK;
      }
    }
    // Retroceso al disparar (eData.recoil: { t, a }).
    if (eData.recoil && eData.recoil.t > 0) {
      eData.recoil.t -= dt;
      const k = Math.max(0, eData.recoil.t / 0.18);
      opts.ox -= Math.cos(eData.recoil.a) * 7 * k;
      opts.oy -= Math.sin(eData.recoil.a) * 3 * k;
    }
    // Respingo al recibir un golpe fuerte (más del 1,5 % de su vida de una vez).
    if (eData.lastHp != null && eData.lastHp - eData.hp > eData.maxHp * 0.015) eData.flinch = 0.16;
    eData.lastHp = eData.hp;
    if (eData.flinch > 0) {
      eData.flinch -= dt;
      const k = Math.max(0, eData.flinch / 0.16);
      opts.ox -= Math.sign(dx || 1) * 5 * k;
      opts.rot -= Math.sign(dx || 1) * 0.1 * k;
    }
    // Glitch: de vez en cuando el dibujo salta de lado y deja dos copias de colores separados.
    eData.ai.glitchT -= dt;
    if (eData.ai.glitchT <= 0 && !stunned) {
      const [mn, mx] = GLITCH_EVERY[p2 ? 1 : 0];
      eData.ai.glitchT = Phaser.Math.FloatBetween(mn, mx);
      eData.glitch = 0.1;
      eData.glitchDx = (Math.random() < 0.5 ? -1 : 1) * Phaser.Math.Between(3, 6);
      this.spawnCorruptAfterimage(boss, p2 ? RED : PURPLE, -5, 160, 0.5);
      this.spawnCorruptAfterimage(boss, CYAN, 5, 160, 0.45);
      this.addCorruptFx({ k: 'glitch', x: boss.x, y: boss.y, dur: 0.14 });
    }
    if (eData.glitch > 0) {
      eData.glitch -= dt;
      opts.ox += eData.glitchDx;
    }
    // En sobrecarga echa chispas y humo.
    if (p2 && Math.random() < dt * 3) {
      const sx = boss.x + Phaser.Math.Between(-16, 16);
      const sy = boss.y + Phaser.Math.Between(-30, 10);
      if (Math.random() < 0.5) this.corruptSparks(sx, sy, 3, RED, 120);
      else this.addCorruptFx({ k: 'smoke', x: sx, y: sy, r: 6, dur: 0.9, vy: -26, color: 0x475569 });
    }
    if (eData.eyeFlash > 0) eData.eyeFlash -= dt;
    this.updateBossPuppet(this._corruptPuppet, boss, eData, dt, T, { dx, dy }, mode, opts);
  },

  // ---------------------------------------------------------------------------
  // ATAQUES
  // ---------------------------------------------------------------------------

  fireCorruptFan(boss, eData, volleyIdx) {
    const p2 = eData.ai.phase === 2;
    const count = p2 ? 7 : 5;
    const spread = p2 ? 1.35 : 1.05;
    const speed = p2 ? 215 : 190;
    const dmg = this.corruptDmg(eData, 0.55);
    // Salen del ojo de la cámara (o de la cabeza si está de espaldas).
    const eye = this.getCorruptEye(boss, eData);
    const base = Phaser.Math.Angle.Between(eye.x, eye.y, this.player.x, this.player.y);
    const shift = volleyIdx % 2 === 1 ? spread / (count - 1) / 2 : 0;
    eData.recoil = { t: 0.18, a: base };
    eData.eyeFlash = 0.2;

    for (let i = 0; i < count; i++) {
      const a = base - spread / 2 + (spread * i) / (count - 1) + shift;
      this.spawnEnemyProjectile(eye.x + Math.cos(a) * 8, eye.y + Math.sin(a) * 8, 'purple_orb', a, speed, dmg, 3200, {
        depth: getEnemyDepth(boss, true) + 2,
        bodyCircle: [6, 2, 2],
        scale: 1.25,
        trail: PURPLE
      });
    }
    // Fogonazo en el ojo
    this.addCorruptFx({ k: 'flash', x: eye.x + Math.cos(base) * 8, y: eye.y + Math.sin(base) * 8, r: 20, dur: 0.16, color: LILAC });
    this.addCorruptFx({ k: 'ring', x: eye.x, y: eye.y, r0: 6, r1: 40, w: 3, dur: 0.28, color: PURPLE });
    this.corruptSparks(eye.x + Math.cos(base) * 8, eye.y + Math.sin(base) * 8, 7, PURPLE, 160, base, 0.9);
    AudioSys.bossOrbShoot();
  },

  fireCorruptNova(boss, eData, ringIdx) {
    const p2 = eData.ai.phase === 2;
    const count = p2 ? 18 : 14;
    const offset = ringIdx * Math.PI / count + Math.random() * 0.3;
    this.fireCorruptRadial(boss, eData, count, p2 ? 170 : 150, offset, 'bolt', CYAN);
    this.addCorruptFx({ k: 'ring', x: boss.x, y: boss.y, r0: 16, r1: 220, w: 5, dur: 0.5, color: CYAN });
    this.addCorruptFx({ k: 'ring', x: boss.x, y: boss.y, r0: 8, r1: 140, w: 2, dur: 0.38, color: 0xe0f2fe });
    this.addCorruptFx({ k: 'flash', x: boss.x, y: boss.y, r: 42, dur: 0.2, color: 0xe0f2fe });
    // Cae de golpe tras flotar: aplastamiento y polvo a sus pies.
    if (ringIdx === 0) {
      this.puppetLand(eData, 0.24);
      const fy = boss.y + boss.displayHeight / 2 - 4;
      this.addCorruptFx({ k: 'ring', x: boss.x, y: fy, r0: 10, r1: 70, w: 4, dur: 0.4, color: 0x94a3b8 });
      for (let i = 0; i < 6; i++) this.addCorruptFx({ k: 'smoke', x: boss.x + Phaser.Math.Between(-30, 30), y: fy, r: 8, dur: 0.6, vy: -14, color: 0x64748b });
    }
    eData.eyeFlash = 0.25;
    this.cameras.main.shake(120, 0.006);
    AudioSys.novaShoot();
  },

  fireCorruptRadial(boss, eData, count, speed, offset, tex, color) {
    const dmg = this.corruptDmg(eData, 0.45);
    for (let i = 0; i < count; i++) {
      const a = offset + (i * Math.PI * 2) / count;
      this.spawnEnemyProjectile(boss.x + Math.cos(a) * 18, boss.y + Math.sin(a) * 18, tex, a, speed, dmg, 3200, {
        depth: getEnemyDepth(boss, true) + 2,
        bodyCircle: tex === 'bolt' ? [6, 2, 2] : [6, 2, 2],
        tint: tex === 'bolt' ? 0x7dd3fc : null,
        scale: 1.2,
        trail: color
      });
    }
  },

  // ¡Te tengo en el punto de mira!: rayo desde el ojo hasta el recuadro (act.rx, act.ry). Daña si
  // estás en el recuadro (radio 36) o en el trayecto del rayo.
  fireCorruptRec(boss, eData, act) {
    const eye = this.getCorruptEye(boss, eData);
    const tx = act.rx;
    const ty = act.ry;
    eData.eyeFlash = 0.3;
    eData.recoil = { t: 0.2, a: Math.atan2(ty - eye.y, tx - eye.x) };
    this.addCorruptFx({ k: 'beam', x0: eye.x, y0: eye.y, x1: tx, y1: ty, w: 16, dur: 0.32, color: 0xfde047 });
    this.addCorruptFx({ k: 'flash', x: tx, y: ty, r: 40, dur: 0.22, color: 0xfffbeb });
    this.addCorruptFx({ k: 'ring', x: tx, y: ty, r0: 10, r1: 56, w: 4, dur: 0.32, color: 0xfacc15 });
    this.addCorruptFx({ k: 'scorch', x: tx, y: ty, r: 26, dur: 1.4 });
    this.corruptSparks(tx, ty, 12, 0xfacc15, 220);
    this.cameras.main.shake(130, 0.008);
    AudioSys.corruptLaser();
    if (act.label) { this.dropCorruptLabel(act.label); act.label = null; }
    const inBox = Phaser.Math.Distance.Between(this.player.x, this.player.y, tx, ty) <= 36;
    const onBeam = distToSegment(this.player.x, this.player.y, eye.x, eye.y, tx, ty) < 12;
    if (inBox || onBeam) this.damagePlayer(this.corruptDmg(eData, 0.9), { color: '#fde047', shakeIntensity: 0.014 });
  },

  // Pérdida de señal corrupta: la sala se parte en 4 pantallas; 3 estallan y una (no la tuya) queda a
  // salvo con "SEÑAL OK".
  spawnCorruptSignalLoss(boss, eData) {
    const p2 = eData.ai.phase === 2;
    const b = this.getCorruptRoomWalls();
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    const quads = [
      [b.minX, b.minY, cx, cy], [cx, b.minY, b.maxX, cy],
      [b.minX, cy, cx, b.maxY], [cx, cy, b.maxX, b.maxY]
    ];
    const mine = quads.findIndex(([x0, y0, x1, y1]) => this.player.x >= x0 && this.player.x < x1 && this.player.y >= y0 && this.player.y < y1);
    const options = [0, 1, 2, 3].filter(i => i !== mine);
    const safe = options[Math.floor(Math.random() * options.length)];
    const warn = p2 ? 1.5 : 1.7;
    const dmg = this.corruptDmg(eData, 0.9);
    quads.forEach(([x0, y0, x1, y1], i) => {
      const h = { k: 'screen', x0, y0, x1, y1, safe: i === safe, warn, damage: dmg, t: 0 };
      if (h.safe) h.label = this.addCorruptLabel((x0 + x1) / 2, (y0 + y1) / 2, '✅ SEÑAL OK', '#4ade80');
      this.corruptHazards.push(h);
    });
    this.cameras.main.shake(200, 0.004);
    AudioSys.hordeAlert();
  },

  // Revisar grabación: tu recorrido grabado estalla al revés (del final al principio).
  spawnCorruptReplay(boss, eData, pts) {
    const dmg = this.corruptDmg(eData, 0.6);
    const list = pts.slice().reverse();
    list.forEach((pt, i) => {
      this.corruptHazards.push({ k: 'tape', x: pt.x, y: pt.y, radius: 32, damage: dmg, warn: 0.45 + i * 0.09, t: 0 });
    });
    this.addCorruptFx({ k: 'glitch', x: this.player.x, y: this.player.y, dur: 0.25 });
    AudioSys.corruptBlink();
  },

  // Runas de impacto: una sobre el jugador, otra donde va a estar, y el resto al azar.
  spawnCorruptRunes(boss, eData) {
    const p2 = eData.ai.phase === 2;
    const count = p2 ? 5 : 3;
    const radius = p2 ? 60 : 56;
    const pv = this.player.body ? this.player.body.velocity : { x: 0, y: 0 };
    const spots = [
      this.clampToCorruptRoom(this.player.x, this.player.y, radius),
      this.clampToCorruptRoom(this.player.x + pv.x * 0.9, this.player.y + pv.y * 0.9, radius)
    ];
    const b = this.getCorruptRoomBounds();
    while (spots.length < count) {
      spots.push({
        x: Phaser.Math.Between(b.minX + radius, b.maxX - radius),
        y: Phaser.Math.Between(b.minY + radius, b.maxY - radius)
      });
    }
    const dmg = this.corruptDmg(eData, 0.8);
    spots.forEach((sp, i) => {
      this.corruptHazards.push({
        k: 'rune',
        x: sp.x,
        y: sp.y,
        radius,
        damage: dmg,
        // Escalonadas un poco: no estallan todas a la vez.
        warn: (p2 ? 1.0 : 1.15) + i * 0.12,
        t: 0,
        spin: Math.random() * Math.PI * 2
      });
    });
    AudioSys.hordeAlert();
  },

  startCorruptOverload(boss, eData) {
    const ai = eData.ai;
    ai.phase = 2;
    ai.index = 0;
    ai.pressure = 0;
    boss.setAlpha(1);
    eData.name = 'OPERADOR CORRUPTO · SOBRECARGA';
    eData.baseTint = 0xffb4b4;
    eData.damageTakenMult = 0.25; // escudo mientras dura la transición
    if (ai.action?.label) this.dropCorruptLabel(ai.action.label); // (p. ej. el "● REC" a medias)
    if (!(eData.hitFlashTimer > 0)) this.restoreEnemyTint(boss);
    ai.action = { type: 'overload', stage: 'charge', t: 0, dur: 1.4 };

    // Onda que limpia los proyectiles y aparta al jugador.
    this.enemyProjectiles.clear(true, true);
    const dx = this.player.x - boss.x;
    const dy = this.player.y - boss.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 170) {
      const push = 170 - d;
      const dest = this.clampToCorruptRoom(this.player.x + (dx / d) * push, this.player.y + (dy / d) * push, 16);
      this.player.setPosition(dest.x, dest.y);
    }
    this.addCorruptFx({ k: 'ring', x: boss.x, y: boss.y, r0: 20, r1: 320, w: 7, dur: 0.7, color: RED });
    this.addCorruptFx({ k: 'ring', x: boss.x, y: boss.y, r0: 10, r1: 220, w: 3, dur: 0.55, color: 0xfecaca });
    this.addCorruptFx({ k: 'pillar', x: boss.x, y: boss.y, w: 60, h: 320, dur: 0.7, color: RED });
    this.corruptSparks(boss.x, boss.y, 26, RED, 260);
    this.cameras.main.flash(380, 239, 68, 68, false);
    this.cameras.main.shake(420, 0.018);
    AudioSys.corruptPhase();
  },

  // Onda de choque instantánea: daña si el jugador está dentro y deja efectos.
  corruptShockwave(x, y, radius, damage, color) {
    this.addCorruptFx({ k: 'ring', x, y, r0: 8, r1: radius * 1.35, w: 5, dur: 0.35, color });
    this.addCorruptFx({ k: 'flash', x, y, r: radius * 0.7, dur: 0.18, color: 0xffffff });
    this.addCorruptFx({ k: 'scorch', x, y, r: radius * 0.6, dur: 1.4 });
    this.corruptSparks(x, y, 12, color, 200);
    this.cameras.main.shake(140, 0.009);
    AudioSys.corruptBlast();
    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y) <= radius) {
      this.damagePlayer(damage, { color: '#f87171', shakeIntensity: 0.014 });
    }
  },

  spawnCorruptAfterimage(boss, color, ox = 0, dur = 280, alpha = 0.55) {
    const img = this.add.image(boss.x + ox, boss.y, boss.texture.key, boss.frame.name)
      .setScale(boss.scaleX, boss.scaleY)
      .setFlipX(boss.flipX)
      .setAlpha(alpha)
      .setDepth(boss.depth - 1);
    img.setTint(color);
    if (typeof img.setTintMode === 'function' && Phaser.TintModes && Phaser.TintModes.FILL !== undefined) {
      img.setTintMode(Phaser.TintModes.FILL);
    }
    this.tweens.add({
      targets: img,
      alpha: 0,
      scaleX: boss.scaleX * 1.1,
      scaleY: boss.scaleY * 1.1,
      duration: dur,
      onComplete: () => img.destroy()
    });
  },

  // ---------------------------------------------------------------------------
  // EFECTOS (lista de partículas y anillos dibujados a mano; nada de objetos por partícula)
  // ---------------------------------------------------------------------------

  addCorruptFx(fx) {
    if (!Array.isArray(this.corruptFx)) this.corruptFx = [];
    if (this.corruptFx.length >= MAX_FX) this.corruptFx.shift();
    fx.t = 0;
    this.corruptFx.push(fx);
  },

  // Chispas que salen de (x, y). Con `dir` y `cone` salen en abanico en esa dirección.
  corruptSparks(x, y, count, color, speed = 180, dir = null, cone = Math.PI * 2) {
    for (let i = 0; i < count; i++) {
      const a = dir == null ? Math.random() * Math.PI * 2 : dir + (Math.random() - 0.5) * cone;
      const s = speed * Phaser.Math.FloatBetween(0.4, 1);
      this.addCorruptFx({
        k: 'spark', x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        dur: Phaser.Math.FloatBetween(0.3, 0.6),
        size: Math.random() < 0.3 ? 3 : 2,
        color: Math.random() < 0.35 ? 0xffffff : color
      });
    }
  },

  corruptBurst(x, y, color, opts = {}) {
    const radius = opts.radius || 60;
    for (let i = 0; i < (opts.rings || 1); i++) {
      this.addCorruptFx({ k: 'ring', x, y, r0: 6 + i * 6, r1: radius * (1 - i * 0.25), w: 4 - i, dur: 0.42 + i * 0.1, color: i % 2 ? 0xffffff : color });
    }
    this.addCorruptFx({ k: 'flash', x, y, r: radius * 0.55, dur: 0.22, color: 0xffffff });
    this.corruptSparks(x, y, opts.sparks || 12, color, opts.sparkSpeed || 220);
  },

  // ---------------------------------------------------------------------------
  // BUCLE DE LA SALA: runas, avisos, auras, estelas, efectos y cofre (llamado desde update())
  // ---------------------------------------------------------------------------

  updateCorruptRoom(dt) {
    if (!this.inCraDimension) return;
    this.ensureCorruptFxGraphics();
    this._corruptT = (this._corruptT || 0) + dt;
    const T = this._corruptT;
    const gg = this.corruptGroundGfx;
    const ag = this.corruptAirGfx;
    gg.clear();
    ag.clear();

    this.updateChargeGhosts();
    const boss = this._corruptBoss && this._corruptBoss.active ? this._corruptBoss : null;
    const eData = boss ? boss.getData('enemy') : null;
    if (boss) this.updateCorruptPuppet(boss, eData, dt, T);
    else if (this._corruptPuppet) { this._corruptPuppet.destroy(); this._corruptPuppet = null; }

    // Borde de la sala en rojo durante la sobrecarga.
    if (eData && eData.ai.phase === 2) {
      const b = this.getCorruptRoomWalls();
      const pulse = 0.35 + Math.sin(T * 6) * 0.25;
      gg.lineStyle(4, RED, pulse);
      gg.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    }

    if (boss) {
      this.drawCorruptAura(gg, ag, boss, eData, T);
      if (eData.ai.action) this.drawCorruptAction(gg, ag, boss, eData, eData.ai.action, T);
    }

    // Runas (siguen aunque el jefe esté aturdido).
    if (!this.updateCorruptHazards(gg, ag, dt, T)) return;

    this.drawCorruptProjectileTrails(gg);
    this.updateCorruptFx(gg, ag, dt);
    if (this.corruptChest && this.corruptChest.active) this.drawCorruptChestHalo(gg, ag, this.corruptChest, T);
  },

  drawCorruptAura(gg, ag, boss, eData, T) {
    const p2 = eData.ai.phase === 2;
    const col = p2 ? RED : PURPLE;
    const alpha = boss.alpha;
    const fx = boss.x;
    const fy = boss.y + boss.displayHeight * 0.45;
    const pulse = 0.5 + Math.sin(T * 4) * 0.5;

    gg.fillStyle(col, (0.16 + pulse * 0.1) * alpha);
    gg.fillEllipse(fx, fy, 86 + pulse * 10, 30 + pulse * 4);
    gg.fillStyle(0x090d14, 0.45 * alpha);
    gg.fillEllipse(fx, fy, 50, 16);

    // Escudo de la sobrecarga (fase 2): hexágono rojo tenue que late y gira a su alrededor.
    if (p2) {
      const cy = boss.y - boss.displayHeight * 0.05;
      const R = Math.max(boss.displayWidth, boss.displayHeight) * 0.55 + pulse * 3;
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = T * 0.6 + (i * Math.PI) / 3;
        pts.push({ x: fx + Math.cos(a) * R, y: cy + Math.sin(a) * R * 0.92 });
      }
      ag.fillStyle(RED, (0.05 + pulse * 0.04) * alpha);
      ag.fillPoints(pts, true);
      ag.lineStyle(2, 0xfca5a5, (0.35 + pulse * 0.25) * alpha);
      ag.strokePoints(pts, true, true);
    }

    // Tres arcos que giran a sus pies (como un círculo de invocación).
    gg.lineStyle(2, p2 ? 0xfca5a5 : LILAC, 0.75 * alpha);
    for (let i = 0; i < 3; i++) {
      const a = T * (p2 ? 2.6 : 1.6) + (i * Math.PI * 2) / 3;
      gg.beginPath();
      gg.arc(fx, fy, 40, a, a + 1.3);
      gg.strokePath();
    }

    // Motas que suben a su alrededor.
    for (let i = 0; i < 6; i++) {
      const life = (T * 0.8 + i / 6) % 1;
      const ang = i * 1.7 + T * 0.6;
      const mx = boss.x + Math.cos(ang) * 26;
      const my = boss.y + 20 - life * 60;
      ag.fillStyle(i % 2 ? col : 0xffffff, (1 - life) * 0.8 * alpha);
      ag.fillRect(Math.round(mx), Math.round(my), 2, 2);
    }

    // Ojo de la cámara: brilla más mientras carga un ataque y da un fogonazo al disparar.
    const eye = this.getCorruptEye(boss, eData);
    if (eye.visible && alpha > 0.2) {
      const act = eData.ai.action;
      const charging = act && (act.stage === 'charge' || act.stage === 'lock') && act.type !== 'overload';
      const ck = charging ? Math.min(1, act.t / (act.chargeDur || 0.5)) : 0;
      const flash = Math.max(0, eData.eyeFlash || 0) / 0.3;
      const r = 3 + ck * 5 + flash * 7 + Math.sin(T * 7) * 0.6;
      ag.fillStyle(p2 ? RED : 0xef4444, (0.3 + ck * 0.3 + flash * 0.4) * alpha);
      ag.fillCircle(eye.x, eye.y, r * 2);
      ag.fillStyle(0xfecaca, (0.7 + flash * 0.3) * alpha);
      ag.fillCircle(eye.x, eye.y, r * 0.7);
      if (charging && act.type !== 'zones') {
        // Destellos que convergen en el ojo
        for (let i = 0; i < 4; i++) {
          const a = T * 5 + i * Math.PI / 2;
          const d = 16 * (1 - ck) + 6;
          ag.fillStyle(0xffffff, 0.5 + ck * 0.4);
          ag.fillRect(Math.round(eye.x + Math.cos(a) * d), Math.round(eye.y + Math.sin(a) * d), 2, 2);
        }
      }
    }

    // Aviso de inmunidad al aturdimiento: un pequeño anillo cian sobre la cabeza.
    if (eData.stunImmune > 0) {
      ag.lineStyle(1.5, CYAN, 0.35 + Math.sin(T * 10) * 0.15);
      ag.strokeEllipse(boss.x, boss.y - boss.displayHeight / 2 - 6, 22, 7);
    }
  },

  drawCorruptAction(gg, ag, boss, eData, act, T) {
    const p2 = eData.ai.phase === 2;
    const eyeNow = this.getCorruptEye(boss, eData);
    const hx = eyeNow.x;
    const hy = eyeNow.y;

    if (act.type === 'rec' && act.stage !== 'recover') {
      // Recuadro de enfoque (esquinas) que te sigue; en amarillo al bloquearse, con la línea de tiro.
      const locked = act.stage === 'lock';
      const col = locked ? 0xfde047 : 0xf87171;
      const s = locked ? 30 - 6 * Math.min(1, act.t / act.lockDur) : 34 + Math.sin(T * 8) * 2;
      const c = 10;
      ag.lineStyle(3, col, 0.95);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => {
        const x = act.rx + sx * s;
        const y = act.ry + sy * s;
        ag.beginPath(); ag.moveTo(x, y - sy * c); ag.lineTo(x, y); ag.lineTo(x - sx * c, y); ag.strokePath();
      });
      ag.lineStyle(1.5, col, 0.7);
      ag.strokeCircle(act.rx, act.ry, 5);
      gg.fillStyle(col, locked ? 0.22 : 0.08);
      gg.fillCircle(act.rx, act.ry, 36);
      if (locked && Math.sin(T * 40) > -0.2) {
        ag.lineStyle(2, 0xfde047, 0.7);
        ag.beginPath(); ag.moveTo(hx, hy); ag.lineTo(act.rx, act.ry); ag.strokePath();
      }
      return;
    }
    if (act.type === 'loop' && act.pts) {
      // Recorrido que se va grabando: puntos cian.
      act.pts.forEach((pt, i) => {
        gg.fillStyle(0x67e8f9, 0.35 + 0.4 * (i / act.pts.length));
        gg.fillCircle(pt.x, pt.y + 10, 4);
      });
      if (Math.sin(T * 10) > 0) { ag.fillStyle(0xef4444, 0.9); ag.fillCircle(hx, hy - 14, 3); }
      return;
    }

    if (act.type === 'fan' && act.stage === 'charge') {
      const p = Math.min(1, act.t / act.chargeDur);
      // Energía que converge en el Operador y esfera que crece.
      for (let i = 0; i < 8; i++) {
        const a = i * (Math.PI / 4) + T * 3;
        const r0 = 70 * (1 - p) + 14;
        ag.lineStyle(2, i % 2 ? LILAC : PURPLE, 0.3 + p * 0.6);
        ag.beginPath();
        ag.moveTo(hx + Math.cos(a) * r0, hy + Math.sin(a) * r0);
        ag.lineTo(hx + Math.cos(a) * (r0 * 0.55), hy + Math.sin(a) * (r0 * 0.55));
        ag.strokePath();
      }
      ag.fillStyle(PURPLE, 0.35);
      ag.fillCircle(hx, hy, 6 + p * 14);
      ag.fillStyle(0xffffff, 0.5 + p * 0.4);
      ag.fillCircle(hx, hy, 2 + p * 5);
      // Línea de puntería tenue
      const aim = Phaser.Math.Angle.Between(hx, hy, this.player.x, this.player.y);
      gg.lineStyle(2, PURPLE, 0.15 + p * 0.25);
      gg.beginPath();
      gg.moveTo(hx, hy);
      gg.lineTo(hx + Math.cos(aim) * 200, hy + Math.sin(aim) * 200);
      gg.strokePath();
    } else if (act.type === 'zones') {
      const p = Math.min(1, act.t / act.chargeDur);
      ag.lineStyle(3, 0xf97316, 1 - p);
      ag.strokeCircle(hx, hy, 12 + p * 40);
    } else if (act.type === 'nova' && act.stage === 'charge') {
      const p = Math.min(1, act.t / act.chargeDur);
      ag.lineStyle(3, CYAN, 0.2 + p * 0.7);
      ag.strokeCircle(boss.x, boss.y, 140 * (1 - p) + 14);
      ag.lineStyle(1.5, 0xe0f2fe, p * 0.8);
      ag.strokeCircle(boss.x, boss.y, 90 * (1 - p) + 10);
      ag.fillStyle(CYAN, 0.2 + p * 0.3);
      ag.fillCircle(boss.x, boss.y, 10 + p * 18);
    } else if (act.type === 'dash' && act.stage === 'charge') {
      // Audito...: las siluetas marcan el recorrido (spawnChargeGhosts); aquí, una línea de puntos.
      const p = Math.min(1, act.t / act.chargeDur);
      const ang = Phaser.Math.Angle.Between(boss.x, boss.y, act.tx, act.ty);
      const len = Phaser.Math.Distance.Between(boss.x, boss.y, act.tx, act.ty);
      for (let d = 0; d <= len; d += 14) {
        gg.fillStyle(RED, 0.45 + 0.4 * p);
        gg.fillCircle(boss.x + Math.cos(ang) * d, boss.y + Math.sin(ang) * d, 3);
      }
      const blink = 0.5 + Math.sin(T * 26) * 0.5;
      ag.fillStyle(RED, 0.15 + p * 0.25 * blink);
      ag.fillCircle(boss.x, boss.y, 30);
    } else if (act.type === 'sweep') {
      const ox = act.ox ?? hx;
      const oy = act.oy ?? hy;
      if (act.stage === 'charge') {
        const p = Math.min(1, act.t / act.chargeDur);
        // Cuña con todo el área que va a barrer
        const b = this.getCorruptRoomWalls();
        const pts = [{ x: ox, y: oy }];
        const steps = 16;
        for (let i = 0; i <= steps; i++) {
          const a = act.a0 + act.dir * act.arc * (i / steps);
          const len = rayToWall(ox, oy, a, b, act.length);
          pts.push({ x: ox + Math.cos(a) * len, y: oy + Math.sin(a) * len });
        }
        gg.fillStyle(RED, 0.08 + p * 0.16);
        gg.fillPoints(pts, true);
        gg.lineStyle(1.5, RED, 0.4 + p * 0.4);
        gg.strokePoints(pts, true);
        // Línea de inicio parpadeando
        const blink = Math.sin(T * 30) > 0 ? 0.9 : 0.3;
        ag.lineStyle(2, 0xfecaca, blink);
        ag.beginPath();
        ag.moveTo(ox, oy);
        const len0 = rayToWall(ox, oy, act.a0, b, act.length);
        ag.lineTo(ox + Math.cos(act.a0) * len0, oy + Math.sin(act.a0) * len0);
        ag.strokePath();
        ag.fillStyle(RED, 0.3 + p * 0.4);
        ag.fillCircle(ox, oy, 8 + p * 10);
      } else if (act.stage === 'fire' && act.angle != null) {
        const len = act.curLength != null ? act.curLength : act.length;
        const ex = ox + Math.cos(act.angle) * len;
        const ey = oy + Math.sin(act.angle) * len;
        const flicker = 0.85 + Math.random() * 0.15;
        ag.lineStyle(22, RED, 0.25 * flicker);
        ag.beginPath(); ag.moveTo(ox, oy); ag.lineTo(ex, ey); ag.strokePath();
        ag.lineStyle(11, 0xf87171, 0.6 * flicker);
        ag.beginPath(); ag.moveTo(ox, oy); ag.lineTo(ex, ey); ag.strokePath();
        ag.lineStyle(4, 0xfff1f2, 0.95);
        ag.beginPath(); ag.moveTo(ox, oy); ag.lineTo(ex, ey); ag.strokePath();
        ag.fillStyle(0xffffff, 0.9);
        ag.fillCircle(ox, oy, 9);
        ag.fillStyle(RED, 0.5);
        ag.fillCircle(ex, ey, 12 * flicker);
        // Quemadura en el suelo por donde pasa y chispas en la punta
        if (Math.random() < 0.6) this.addCorruptFx({ k: 'scorch', x: ex, y: ey, r: 9, dur: 0.9 });
        if (Math.random() < 0.7) this.corruptSparks(ex, ey, 1, RED, 120);
      }
    } else if (act.type === 'blink') {
      const total = act.outDur + act.inDur;
      const p = act.stage === 'out' ? act.t / total : (act.outDur + act.t) / total;
      gg.lineStyle(2, PURPLE, 0.9);
      gg.strokeCircle(act.dx, act.dy, 62);
      gg.fillStyle(PURPLE, 0.1 + p * 0.25);
      gg.fillCircle(act.dx, act.dy, 62 * Math.min(1, p * 1.2));
      gg.lineStyle(1.5, LILAC, 0.8);
      gg.beginPath(); gg.moveTo(act.dx - 10, act.dy); gg.lineTo(act.dx + 10, act.dy); gg.strokePath();
      gg.beginPath(); gg.moveTo(act.dx, act.dy - 10); gg.lineTo(act.dx, act.dy + 10); gg.strokePath();
    } else if (act.type === 'overload') {
      // Escudo hexagonal que gira
      const r = 44 + Math.sin(T * 12) * 3;
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = T * 2 + (i * Math.PI) / 3;
        pts.push({ x: boss.x + Math.cos(a) * r, y: boss.y + Math.sin(a) * r });
      }
      ag.fillStyle(RED, 0.14);
      ag.fillPoints(pts, true);
      ag.lineStyle(3, 0xfca5a5, 0.85);
      ag.strokePoints(pts, true);
      if (Math.random() < 0.5) this.corruptSparks(boss.x, boss.y, 1, RED, 220);
    }
  },

  // Avanza y dibuja las runas. Devuelve false si una detonación ha expulsado al jugador de la sala.
  updateCorruptHazards(gg, ag, dt, T) {
    if (!this.corruptHazards.length) return true;
    const remaining = [];
    for (let i = 0; i < this.corruptHazards.length; i++) {
      const h = this.corruptHazards[i];
      h.t += dt;
      const p = Math.min(1, h.t / h.warn);

      if (h.k === 'screen') {
        if (!this.updateCorruptScreen(gg, ag, h, p, T)) return false;
        if (h.t < h.warn) remaining.push(h);
        continue;
      }
      if (h.k === 'tape') {
        if (h.t < h.warn) {
          // Grabación: círculo cian que se llena y una cinta que gira.
          gg.fillStyle(0x0e7490, 0.12 + p * 0.25);
          gg.fillCircle(h.x, h.y, h.radius);
          gg.lineStyle(2, 0x67e8f9, 0.9);
          gg.strokeCircle(h.x, h.y, h.radius);
          gg.lineStyle(2, 0xe0f2fe, 0.8);
          gg.strokeCircle(h.x, h.y, h.radius * (1 - p) + 3);
          gg.beginPath();
          gg.arc(h.x, h.y, h.radius * 0.6, -T * 8, -T * 8 + 1.6);
          gg.strokePath();
          remaining.push(h);
          continue;
        }
        this.addCorruptFx({ k: 'flash', x: h.x, y: h.y, r: h.radius, dur: 0.18, color: 0xe0f2fe });
        this.addCorruptFx({ k: 'ring', x: h.x, y: h.y, r0: h.radius * 0.5, r1: h.radius * 1.4, w: 3, dur: 0.3, color: 0x22d3ee });
        this.addCorruptFx({ k: 'glitch', x: h.x, y: h.y, dur: 0.15 });
        this.corruptSparks(h.x, h.y, 6, 0x67e8f9, 180);
        AudioSys.corruptBlast();
        if (Phaser.Math.Distance.Between(this.player.x, this.player.y, h.x, h.y) <= h.radius + 6) {
          this.damagePlayer(h.damage, { color: '#67e8f9', shakeIntensity: 0.012 });
          if (!this.inCraDimension) return false;
        }
        continue;
      }

      if (h.t < h.warn) {
        // Círculo rúnico: relleno que se intensifica, anillo exterior, anillo que se cierra
        // y segmentos que giran cada vez más rápido.
        const blink = p > 0.75 && Math.sin(T * 40) > 0 ? 1 : 0;
        gg.fillStyle(RED, 0.1 + p * 0.22 + blink * 0.08);
        gg.fillCircle(h.x, h.y, h.radius);
        gg.lineStyle(2.5, 0xdc2626, 0.9);
        gg.strokeCircle(h.x, h.y, h.radius);
        gg.lineStyle(2, 0xf97316, 0.9);
        gg.strokeCircle(h.x, h.y, h.radius * (1 - p) + 4);
        gg.lineStyle(3, 0xfdba74, 0.8);
        const spin = h.spin + T * (2 + p * 6);
        for (let s = 0; s < 4; s++) {
          const a = spin + (s * Math.PI) / 2;
          gg.beginPath();
          gg.arc(h.x, h.y, h.radius * 0.72, a, a + 0.7);
          gg.strokePath();
        }
        // Rayo que empieza a bajar del cielo en el último tramo
        if (p > 0.7) {
          const q = (p - 0.7) / 0.3;
          ag.fillStyle(0xfed7aa, 0.2 + q * 0.4);
          ag.fillRect(h.x - 1 - q * 2, h.y - 260, 2 + q * 4, 260);
        }
        remaining.push(h);
        continue;
      }

      // ¡Detonación!
      this.addCorruptFx({ k: 'pillar', x: h.x, y: h.y, w: h.radius * 0.9, h: 300, dur: 0.38, color: 0xf97316 });
      this.addCorruptFx({ k: 'flash', x: h.x, y: h.y, r: h.radius, dur: 0.2, color: 0xfff7ed });
      this.addCorruptFx({ k: 'ring', x: h.x, y: h.y, r0: h.radius * 0.6, r1: h.radius * 1.6, w: 4, dur: 0.36, color: RED });
      this.addCorruptFx({ k: 'scorch', x: h.x, y: h.y, r: h.radius * 0.8, dur: 1.6 });
      this.corruptSparks(h.x, h.y, 12, 0xf97316, 240);
      this.cameras.main.shake(120, 0.008);
      AudioSys.corruptBlast();

      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, h.x, h.y) <= h.radius + 8) {
        this.damagePlayer(h.damage, { color: '#fb923c', shakeIntensity: 0.014 });
        if (!this.inCraDimension) return false;
      }
    }
    this.corruptHazards = remaining;
    return true;
  },

  // Una pantalla de la Pérdida de señal corrupta: nieve y rojo creciente; al acabar el aviso, estalla
  // (o, la buena, se apaga). Devuelve false si el estallido ha expulsado al jugador de la sala.
  updateCorruptScreen(gg, ag, h, p, T) {
    const w = h.x1 - h.x0;
    const hh = h.y1 - h.y0;
    if (h.t < h.warn) {
      if (h.safe) {
        gg.fillStyle(0x16a34a, 0.12 + Math.sin(T * 6) * 0.04);
        gg.fillRect(h.x0, h.y0, w, hh);
        gg.lineStyle(4, 0x4ade80, 0.85);
        gg.strokeRect(h.x0 + 3, h.y0 + 3, w - 6, hh - 6);
        return true;
      }
      const blink = p > 0.7 && Math.sin(T * 36) > 0 ? 0.1 : 0;
      gg.fillStyle(RED, 0.08 + p * 0.22 + blink);
      gg.fillRect(h.x0, h.y0, w, hh);
      gg.lineStyle(3, RED, 0.6 + p * 0.4);
      gg.strokeRect(h.x0 + 2, h.y0 + 2, w - 4, hh - 4);
      // Nieve de televisión
      for (let i = 0; i < 26; i++) {
        gg.fillStyle(Math.random() < 0.5 ? 0xffffff : 0x94a3b8, 0.18 + p * 0.25);
        gg.fillRect(h.x0 + Math.random() * w, h.y0 + Math.random() * hh, 2 + Math.random() * 6, 2);
      }
      // Rayas horizontales que bajan
      const ly = h.y0 + ((T * 140) % hh);
      gg.fillStyle(0xffffff, 0.08 + p * 0.1);
      gg.fillRect(h.x0, ly, w, 3);
      return true;
    }
    if (h.label) { this.dropCorruptLabel(h.label); h.label = null; }
    if (h.safe) return true;
    this.addCorruptFx({ k: 'rect', x: h.x0, y: h.y0, w, h: hh, dur: 0.3, color: 0xfff1f2 });
    for (let i = 0; i < 4; i++) this.addCorruptFx({ k: 'glitch', x: h.x0 + Math.random() * w, y: h.y0 + Math.random() * hh, dur: 0.2 });
    this.corruptSparks(h.x0 + w / 2, h.y0 + hh / 2, 10, RED, 260);
    this.cameras.main.shake(160, 0.01);
    AudioSys.corruptBlast();
    if (this.player.x >= h.x0 && this.player.x < h.x1 && this.player.y >= h.y0 && this.player.y < h.y1) {
      this.damagePlayer(h.damage, { color: '#f87171', shakeIntensity: 0.016 });
      if (!this.inCraDimension) return false;
    }
    return true;
  },

  // Estela y halo de los proyectiles del Operador (los que llevan opts.trail). Al llegar a la
  // pared de la sala se deshacen en chispas (antes seguían volando por la zona oscura).
  drawCorruptProjectileTrails(gg) {
    const b = this.getCorruptRoomWalls();
    const list = this.enemyProjectiles.getChildren();
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      if (!p.active || !p.body) continue;
      const pd = p.getData('enemyProj');
      if (!pd || pd.trail == null) continue;
      if (p.x < b.minX || p.x > b.maxX || p.y < b.minY || p.y > b.maxY) {
        this.corruptSparks(Phaser.Math.Clamp(p.x, b.minX, b.maxX), Phaser.Math.Clamp(p.y, b.minY, b.maxY), 4, pd.trail, 110);
        this.releaseProjectile(p);
        continue;
      }
      const vx = p.body.velocity.x;
      const vy = p.body.velocity.y;
      gg.lineStyle(6, pd.trail, 0.18);
      gg.beginPath(); gg.moveTo(p.x, p.y); gg.lineTo(p.x - vx * 0.11, p.y - vy * 0.11); gg.strokePath();
      gg.lineStyle(3, pd.trail, 0.45);
      gg.beginPath(); gg.moveTo(p.x, p.y); gg.lineTo(p.x - vx * 0.06, p.y - vy * 0.06); gg.strokePath();
      gg.fillStyle(pd.trail, 0.28);
      gg.fillCircle(p.x, p.y, 10);
    }
  },

  updateCorruptFx(gg, ag, dt) {
    const list = this.corruptFx;
    if (!list || !list.length) return;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      f.t += dt;
      if (f.t >= f.dur) continue;
      const p = f.t / f.dur;
      const inv = 1 - p;

      if (f.k === 'ring') {
        const e = 1 - inv * inv; // ease-out
        ag.lineStyle(Math.max(1, f.w * inv), f.color, inv);
        ag.strokeCircle(f.x, f.y, f.r0 + (f.r1 - f.r0) * e);
      } else if (f.k === 'spark') {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.vx *= 0.92;
        f.vy *= 0.92;
        ag.fillStyle(f.color, inv);
        ag.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size);
      } else if (f.k === 'flash') {
        ag.fillStyle(f.color, 0.75 * inv);
        ag.fillCircle(f.x, f.y, f.r * (0.6 + p * 0.6));
      } else if (f.k === 'pillar') {
        const pw = f.w * (0.6 + inv * 0.4);
        ag.fillStyle(f.color, 0.35 * inv);
        ag.fillRect(f.x - pw / 2, f.y - f.h, pw, f.h);
        ag.fillStyle(0xffffff, 0.7 * inv);
        ag.fillRect(f.x - pw / 6, f.y - f.h, pw / 3, f.h);
      } else if (f.k === 'scorch') {
        gg.fillStyle(0x1e1b2e, 0.45 * inv);
        gg.fillEllipse(f.x, f.y, f.r * 2, f.r * 1.2);
      } else if (f.k === 'beam') {
        ag.lineStyle(f.w * (0.5 + inv * 0.5), f.color, 0.45 * inv);
        ag.beginPath(); ag.moveTo(f.x0, f.y0); ag.lineTo(f.x1, f.y1); ag.strokePath();
        ag.lineStyle(Math.max(2, f.w * 0.3), 0xffffff, inv);
        ag.beginPath(); ag.moveTo(f.x0, f.y0); ag.lineTo(f.x1, f.y1); ag.strokePath();
      } else if (f.k === 'smoke') {
        f.y += (f.vy || -20) * dt;
        ag.fillStyle(f.color || 0x475569, 0.4 * inv);
        ag.fillCircle(f.x, f.y, f.r * (1 + p * 1.5));
      } else if (f.k === 'rect') {
        ag.fillStyle(f.color, 0.5 * inv);
        ag.fillRect(f.x, f.y, f.w, f.h);
      } else if (f.k === 'glitch') {
        // Cortes horizontales de "señal corrupta"
        for (let s = 0; s < 4; s++) {
          const yy = f.y - 30 + Math.random() * 60;
          const xx = f.x - 26 + Math.random() * 20;
          ag.fillStyle(Math.random() < 0.5 ? PURPLE : CYAN, 0.7 * inv);
          ag.fillRect(xx, yy, 18 + Math.random() * 26, 2);
        }
      }
      list[w++] = f;
    }
    list.length = w;
  },

  // ---------------------------------------------------------------------------
  // DERROTA, COFRE Y BOTÍN
  // ---------------------------------------------------------------------------

  // Llamado desde damageEnemy cuando muere (el sprite ya está destruido).
  onCorruptOperatorDefeated(x, y, texKey, frameName, flipX) {
    this._corruptBoss = null;
    const deathScale = this._corruptPuppet ? this._corruptPuppet.scaleY : 1.2;
    if (this._corruptPuppet) this._corruptPuppet.destroy();
    this._corruptPuppet = null;
    this.clearCorruptLabels();
    this.corruptHazards = [];
    this.enemyProjectiles.clear(true, true);
    this.score += 2500;

    // Silueta blanca que se hincha y se desvanece (con la pose que tenía al morir)
    const ghost = this.add.image(x, y, texKey, frameName).setScale(deathScale).setFlipX(flipX).setDepth(getEnemyDepth({ y }, true));
    ghost.setTint(0xffffff);
    if (typeof ghost.setTintMode === 'function' && Phaser.TintModes && Phaser.TintModes.FILL !== undefined) {
      ghost.setTintMode(Phaser.TintModes.FILL);
    }
    this.tweens.add({ targets: ghost, scale: deathScale * 1.6, alpha: 0, duration: 650, ease: 'Cubic.easeOut', onComplete: () => ghost.destroy() });

    // Cadena de explosiones moradas
    this.corruptBurst(x, y, PURPLE, { rings: 3, sparks: 30, radius: 120, sparkSpeed: 280 });
    this.addCorruptFx({ k: 'pillar', x, y, w: 70, h: 360, dur: 0.8, color: PURPLE });
    [0.18, 0.36, 0.56].forEach((delay, i) => {
      this.time.delayedCall(delay * 1000, () => {
        if (!this.inCraDimension) return;
        const ox = x + Phaser.Math.Between(-30, 30);
        const oy = y + Phaser.Math.Between(-30, 20);
        this.corruptBurst(ox, oy, i % 2 ? CYAN : PURPLE, { rings: 1, sparks: 14, radius: 60 });
        this.addCorruptFx({ k: 'glitch', x: ox, y: oy, dur: 0.25 });
        AudioSys.corruptBlast();
      });
    });
    this.cameras.main.flash(500, 192, 132, 252, false);
    this.cameras.main.shake(480, 0.018);
    AudioSys.corruptDeath();
    this.addFloatingText(x, y - 50, '🏆 ¡OPERADOR CORRUPTO DERROTADO!', '#4ade80');

    // El cofre cae del cielo un momento después.
    const spot = this.clampToCorruptRoom(x, y, 50);
    this.time.delayedCall(1000, () => {
      if (!this.inCraDimension) return;
      this.spawnCorruptRewardChest(spot.x, spot.y);
    });
  },

  spawnCorruptRewardChest(x, y) {
    if (this.corruptChest && this.corruptChest.active) return;
    // Que no caiga justo encima del jugador: se aparta hacia el centro.
    if (Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) < 60) {
      const a = Math.atan2(-y, -x);
      const moved = this.clampToCorruptRoom(x + Math.cos(a) * 90, y + Math.sin(a) * 90, 50);
      x = moved.x;
      y = moved.y;
    }

    const chest = this.gems.create(x, y - 180, 'corrupt_chest')
      .setDepth(getWorldEntityDepth(y, 5))
      .setScale(1.25);
    chest.setData('gem', { type: 'corrupt_chest', isChest: true, ready: false });
    this.corruptChest = chest;
    this._corruptChestLandT = null;
    AudioSys.chestDrop();

    this.tweens.add({
      targets: chest,
      y,
      duration: 560,
      ease: 'Bounce.easeOut',
      onComplete: () => {
        if (!chest.active) return;
        chest.getData('gem').ready = true;
        this._corruptChestLandT = this._corruptT || 0;
        this.corruptBurst(x, y + 6, PURPLE, { rings: 2, sparks: 20, radius: 90 });
        this.cameras.main.shake(160, 0.01);
        AudioSys.corruptBlast();
        this.addFloatingText(x, y - 40, '🟣 ¡COFRE CORRUPTO! RECÓGELO', '#e879f9');
      }
    });
  },

  // Halo morado "de botín legendario": charco de luz en el suelo, columna de luz con motas
  // que suben, anillo rúnico que gira y destellos sobre el cofre.
  drawCorruptChestHalo(gg, ag, chest, T) {
    const gd = chest.getData('gem');
    const cx = chest.x;
    const cy = chest.y;
    const baseY = cy + 12;
    const pulse = 0.5 + Math.sin(T * 3.2) * 0.5;
    const intro = gd && gd.ready && this._corruptChestLandT != null ? Math.min(1, (T - this._corruptChestLandT) / 0.5) : 0.35;

    // Charco de luz
    gg.fillStyle(0x7e22ce, (0.16 + pulse * 0.08) * intro);
    gg.fillEllipse(cx, baseY, 120 + pulse * 14, 40 + pulse * 5);
    gg.fillStyle(PURPLE, (0.22 + pulse * 0.1) * intro);
    gg.fillEllipse(cx, baseY, 74 + pulse * 8, 24 + pulse * 3);
    gg.fillStyle(0xf0abfc, 0.3 * intro);
    gg.fillEllipse(cx, baseY, 36, 11);

    // Anillo rúnico
    gg.lineStyle(1.5, 0xe9d5ff, 0.6 * intro);
    gg.strokeEllipse(cx, baseY, 96, 32);
    for (let i = 0; i < 8; i++) {
      const a = T * 0.9 + (i * Math.PI) / 4;
      gg.fillStyle(0xf5d0fe, 0.8 * intro);
      gg.fillRect(Math.round(cx + Math.cos(a) * 48) - 1, Math.round(baseY + Math.sin(a) * 16) - 1, 3, 3);
    }

    // Columna de luz (por capas que se desvanecen hacia arriba)
    const colH = 230;
    const segs = 10;
    for (let s = 0; s < segs; s++) {
      const fade = 1 - s / segs;
      const sy = baseY - (s + 1) * (colH / segs);
      const sh = colH / segs + 1;
      gg.fillStyle(0x9333ea, (0.1 + pulse * 0.05) * fade * intro);
      gg.fillRect(cx - 22, sy, 44, sh);
      gg.fillStyle(0xc084fc, (0.18 + pulse * 0.08) * fade * intro);
      gg.fillRect(cx - 11, sy, 22, sh);
      gg.fillStyle(0xfae8ff, (0.4 + pulse * 0.2) * fade * intro);
      gg.fillRect(cx - 3, sy, 6, sh);
    }

    // Motas que suben por la columna
    for (let i = 0; i < 12; i++) {
      const life = (T * 0.45 + i / 12) % 1;
      const mx = cx + Math.sin(T * 2 + i * 1.9) * (6 + (i % 4) * 4);
      const my = baseY - life * colH;
      ag.fillStyle(i % 3 === 0 ? 0xffffff : 0xe879f9, (1 - life) * 0.9 * intro);
      ag.fillRect(Math.round(mx), Math.round(my), 2, 2);
    }

    // Destello en estrella que aparece cada poco sobre el cofre
    const tw = (T * 0.7) % 1;
    if (tw < 0.18) {
      const s = Math.sin((tw / 0.18) * Math.PI);
      const sx = cx + 10;
      const sy = cy - 12;
      ag.fillStyle(0xffffff, s);
      ag.fillRect(sx - 6 * s, sy - 1, 12 * s, 2);
      ag.fillRect(sx - 1, sy - 6 * s, 2, 12 * s);
    }
  },

  // Llamado desde onCollectGem al tocar el cofre (ya destruido).
  openCorruptRewardChest(x, y) {
    if (this._corruptChestOpening) return;
    this._corruptChestOpening = true;
    this.corruptChest = null;

    this.corruptBurst(x, y, PURPLE, { rings: 3, sparks: 34, radius: 130, sparkSpeed: 300 });
    this.addCorruptFx({ k: 'pillar', x, y, w: 80, h: 380, dur: 0.7, color: 0xe879f9 });
    this.cameras.main.flash(420, 216, 180, 254, false);
    this.cameras.main.shake(200, 0.01);
    AudioSys.chestPickup();

    // Se deja ver la explosión de luz antes de abrir el aviso.
    this.time.delayedCall(650, () => {
      if (!this.inCraDimension || this.gameState === 'GAMEOVER' || this.gameState === 'VICTORY') return;
      this.showCorruptRewardModal();
    });
  },

  // Aplica el botín y devuelve la lista para el aviso. Los tickets de mejora se dan al aceptar.
  rollCorruptChestRewards(st) {
    const rewards = [];

    const chapas = Phaser.Math.Between(70, 90);
    this.addRunChapas(chapas, 'corrupt');
    rewards.push({ icon: '<span class="icon-euro">€</span>', title: `+${chapas} de chatarra`, desc: 'Para la máquina expendedora de mejoras.' });

    st.maxHp += 25;
    st.hp = st.maxHp;
    rewards.push({ icon: '❤️', title: 'Curación total y +25 PS máximos', desc: 'Durante el resto del turno.' });
    // Lo que dura el resto del turno se ve bajo el retrato como "BONUS CRA:" (hud.js → hudCraBonusText).
    st.craBonuses = ['❤️+25'];

    this._corruptPendingLevelUps = 2;
    rewards.push({ icon: '🎟️', title: '2 tickets de mejora gratis', desc: 'Se imprimen al volver al perímetro.' });

    // Regalo fijo: +1 resurrección solo para este turno (en la tienda, el Protocolo Lázaro es 1 como mucho).
    st.revives = (st.revives || 0) + 1;
    st.craBonuses.push('💖+1');
    rewards.push({ icon: '💖', title: 'Copia de seguridad', desc: '+1 resurrección (Protocolo Lázaro) en este turno.', special: true });

    const pool = [
      // hud: etiqueta corta del "BONUS CRA:" bajo el retrato.
      { icon: '☢️', hud: '☢️+20%', title: 'Credenciales de administrador', desc: '+20 % de daño en todos tus ataques.', apply: () => { st.globalDamageMult = Number(((st.globalDamageMult || 1) * 1.2).toFixed(3)); } },
      { icon: '☕', hud: '☕+15%', title: 'Overclock corrupto', desc: '+15 % de cadencia en todos tus ataques.', apply: () => { st.globalFirerateMult = Number(((st.globalFirerateMult || 1) * 1.15).toFixed(3)); } },
      { icon: '🥾', hud: '🥾+12%', title: 'Ruta de escape', desc: '+12 % de velocidad de movimiento.', apply: () => { st.speed = Math.round(st.speed * 1.12); } },
      { icon: '🍀', hud: '🍀+8%', title: 'Suerte del operador', desc: '+8 % de probabilidad de golpe crítico.', apply: () => { st.critChance = Number(((st.critChance || 0) + 0.08).toFixed(3)); } },
      { icon: '🧲', hud: '🧲+40%', title: 'Señal amplificada', desc: '+40 % de radio de recogida.', apply: () => { st.pickupRange = Math.round(st.pickupRange * 1.4); } }
    ];
    Phaser.Utils.Array.Shuffle(pool).slice(0, 2).forEach(r => {
      r.apply();
      st.craBonuses.push(r.hud);
      rewards.push({ icon: r.icon, title: r.title, desc: r.desc, special: true });
    });

    // Si hay una evolución lista, el cofre del Operador también la entrega (sale en la lista del botín).
    const evolved = this.grantReadyEvolution({ silent: true });
    if (evolved) {
      const evo = evolved.evolution;
      rewards.push({ icon: evo.icon, title: `🧬 EVOLUCIÓN: ${evo.name}`, desc: evo.desc.replace(/<[^>]+>/g, ''), special: true });
    }

    this.score += 3000;
    return rewards;
  },

  showCorruptRewardModal() {
    const st = this.player.getData('stats');
    this.gameState = 'REWARD_MODAL';
    this.physics.pause();
    this.resetJoystick();
    this.updatePauseButtonVisibility();
    AudioSys.fusionUnlock();

    const rewards = this.rollCorruptChestRewards(st);

    // El cofre del aviso es la misma textura del juego, ampliada.
    let chestImg = '';
    try {
      const src = this.textures.get('corrupt_chest').getSourceImage();
      if (src && src.toDataURL) chestImg = `<img class="corrupt-reward-chest-img" src="${src.toDataURL()}" alt="">`;
    } catch (e) {}

    removeDomElement('corrupt-reward-modal');
    const modal = document.createElement('div');
    modal.id = 'corrupt-reward-modal';
    modal.innerHTML = `
      <div id="corrupt-reward-card">
        <div class="corrupt-reward-badge">🟣 BOTÍN DEL OPERADOR CORRUPTO 🟣</div>
        <div class="corrupt-reward-chest">${chestImg || '🧰'}</div>
        <div class="corrupt-reward-title">¡SALA CRA LIBERADA!</div>
        <ul class="corrupt-reward-list">
          ${rewards.map((r, i) => `
            <li class="corrupt-reward-item${r.special ? ' is-special' : ''}" style="animation-delay:${0.15 + i * 0.12}s">
              <span class="corrupt-reward-icon">${r.icon}</span>
              <span class="corrupt-reward-text"><strong>${r.title}</strong><small>${r.desc}</small></span>
            </li>`).join('')}
        </ul>
        <button id="corrupt-reward-accept-btn" type="button" disabled>Volver al perímetro ▶</button>
      </div>
    `;
    document.body.appendChild(modal);

    const btn = document.getElementById('corrupt-reward-accept-btn');
    // Se activa tras un momento: así un toque que iba al joystick no lo cierra sin querer.
    setTimeout(() => { if (btn) btn.disabled = false; }, 800);
    if (btn) {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (btn.disabled) return;
        btn.disabled = true;
        this.acceptCorruptReward();
      };
    }
  },

  acceptCorruptReward() {
    if (this.gameState !== 'REWARD_MODAL') return;
    removeDomElement('corrupt-reward-modal');
    AudioSys.pickup();
    const levels = this._corruptPendingLevelUps || 0;
    this._corruptPendingLevelUps = 0;
    this._corruptChestOpening = false;

    this._pausedByPortrait = false;
    this.gameState = 'PLAYING';
    this.physics.resume();
    this.updatePauseButtonVisibility();
    this.exitCraDimension(true);
    if (levels > 0) this.grantFreeLevelUps(levels, 0.7);
    checkOrientation();
  }
};
