// @ts-nocheck
// CHICOTE: jefe final del turno de día ("Auditoría sorpresa"; antes el Inspector de OWLEN, con los
// mismos ataques). Gráfico: img/Bosses/rrhh.png. Ajustes en data/inspector.js.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// No pega mucho: te pone PARTES (penalizaciones temporales), te estampa sellos DENEGADO, te exige
// cumplir el protocolo y llama a su equipo. Al 50 % de vida, "Inspección exhaustiva": más rápido,
// sellos en fila, zonas más pequeñas y tormenta de papeleo. Al morir estampa un APROBADO gigante y
// deja el cofre y la puerta de salida (onSupremeBossDefeated).
//
// Igual que el Operador Corrupto: updateInspectorAI() (desde updateEnemies) decide y mueve;
// updateInspector() (desde update()) avanza sellos, zonas, marcas y efectos y anima la marioneta.
import Phaser from '../../phaser.js?v=183';
import { AudioSys } from '../../audio.js?v=183';
import { getWorldEntityDepth, getEnemyDepth, WORLD_BASE_DEPTH, getDpr, getBossHpScale } from '../../utils.js?v=183';
import { INSPECTOR, PARTES, PARTE_DURATION } from '../../data/inspector.js?v=183';

const GROUND_DEPTH = WORLD_BASE_DEPTH - 6;           // marcas y zonas: bajo todo lo del mundo
const MARK_DEPTH = WORLD_BASE_DEPTH - 5;
const AIR_DEPTH = getWorldEntityDepth(0, 10500);     // efectos: sobre los personajes, bajo los textos
const TOOL_DEPTH = getWorldEntityDepth(0, 10400);
const MAX_FX = 220;

const pi = (eData) => (eData.ai.phase === 2 ? 1 : 0);

// Mano con los papeles en cada pose de img/Bosses/rrhh.png [x, y], en px desde el centro del dibujo
// (mirando a la derecha): de ahí salen las hojas de "Parte de incidencia". Medidas sobre el dibujo
// de 320x200 (5/12/2026); si se vuelve a cambiar rrhh.png, hay que volver a medirlas.
const CHICOTE_PAPER_HAND = { front: [-27, -12], side: [5, -11], back: [37, -14] };

export const InspectorMethods = {
  // ---------------------------------------------------------------------------
  // APARICIÓN Y LIMPIEZA
  // ---------------------------------------------------------------------------

  spawnInspectorBoss(x = null, y = null) {
    const pos = (typeof x === 'number' && typeof y === 'number') ? { x, y } : this.computeCutOffSpawnPosition(0, 1);
    // Vida según el nivel del jugador al aparecer (utils.js → getBossHpScale).
    const diff = getBossHpScale(this.player?.getData('stats')?.level);
    // Chicote (rrhh.png); si no cargase, el dibujo del Inspector o el generado por código.
    const posesOf = (k) => this.hasValidTexture(k) && this.textures.get(k).has('front');
    const poseKey = posesOf('rrhh_img') ? 'rrhh_img' : (posesOf('inspector_img') ? 'inspector_img' : null);
    const hasPoses = Boolean(poseKey);
    const texKey = poseKey || 'inspector_boss';
    const boss = this.enemies.create(pos.x, pos.y, texKey, hasPoses ? 'front' : undefined)
      .setDepth(getEnemyDepth({ y: pos.y }, true));
    const maxHp = Math.round(INSPECTOR.baseHp * Math.max(1, diff));
    boss.setData('enemy', {
      name: 'CHICOTE',
      paperHand: poseKey === 'rrhh_img' ? CHICOTE_PAPER_HAND : null,
      hp: maxHp,
      maxHp,
      speed: INSPECTOR.speed[0],
      damage: INSPECTOR.contactDamage,
      xp: 260,
      isBoss: true,
      isSupremeBoss: true, // final del nivel: cofre y puerta de salida (onSupremeBossDefeated)
      isInspector: true,
      facingLeftByDefault: false,
      orbCd: 0,
      animKey: null,
      ai: { phase: 1, action: null, gap: 2.2, index: 0, strafe: 1, strafeT: 2, moving: false }
    });
    const eData = boss.getData('enemy');

    this.clearInspectorEffects();
    this._inspector = boss;
    // Tamaño real del dibujo (escala 1: pixel art nítido). Colisión: un círculo de radio el 20 % del
    // alto, centrado y a la altura de cadera y piernas (el ancho lo inflan el brazo y el portapapeles).
    const fw = boss.frame.width;
    const fh = boss.frame.height;
    const r = Math.round(fh * 0.2);
    this._inspectorPuppet = this.setupBossPuppet(boss, eData, texKey, hasPoses, {
      scale: 1,
      bodyCircle: [r, Math.round(fw / 2 - r), Math.round(fh * 0.72 - r)]
    });
    this.ensureInspectorGfx();
    this._finalBossClean = true; // logro oculto "Jefe sin rasguños"
    this.lastHitBossSprite = boss;

    AudioSys.hordeAlert();
    this.cameras.main.shake(220, 0.01);
    this.showHordeBanner('📋 ¡CHICOTE HA LLEGADO! 📋', '#facc15');
    this.bossSay(boss, '📋 «A ver ese checklist...»', '#fde047');
    this.inspectorPaperBurst(pos.x, pos.y, 18);
  },

  // Altura de los mensajes del Inspector: justo por encima de su cabeza (depende del alto del dibujo).
  inspectorHeadY(boss) {
    return boss.y - boss.displayHeight / 2 - 10;
  },

  ensureInspectorGfx() {
    if (!this.inspectorGroundGfx || !this.inspectorGroundGfx.scene) this.inspectorGroundGfx = this.add.graphics().setDepth(GROUND_DEPTH);
    if (!this.inspectorAirGfx || !this.inspectorAirGfx.scene) this.inspectorAirGfx = this.add.graphics().setDepth(AIR_DEPTH);
    if (!Array.isArray(this.inspectorHazards)) this.inspectorHazards = [];
    if (!Array.isArray(this.inspectorMarks)) this.inspectorMarks = [];
    if (!Array.isArray(this.inspectorFx)) this.inspectorFx = [];
  },

  // Todo lo del Inspector fuera (nueva partida, volver al menú).
  clearInspectorEffects() {
    if (this._inspectorPuppet) this._inspectorPuppet.destroy();
    this._inspectorPuppet = null;
    this._inspector = null;
    (this.inspectorHazards || []).forEach(h => this.destroyInspectorHazard(h));
    (this.inspectorMarks || []).forEach(m => m.img && m.img.destroy());
    this.inspectorHazards = [];
    this.inspectorMarks = [];
    this.inspectorFx = [];
    if (this.inspectorGroundGfx) this.inspectorGroundGfx.clear();
    if (this.inspectorAirGfx) this.inspectorAirGfx.clear();
    this._inspectorSlowMult = 1;
  },

  destroyInspectorHazard(h) {
    if (h.tool) h.tool.destroy();
    if (h.label) h.label.destroy();
  },

  // ---------------------------------------------------------------------------
  // IA (desde updateEnemies cuando no está aturdido)
  // ---------------------------------------------------------------------------

  updateInspectorAI(boss, eData, dt) {
    if (!boss.active) return;
    const ai = eData.ai;
    if (ai.phase === 1 && eData.hp <= eData.maxHp * 0.5) this.startInspectorPhase2(boss, eData);

    if (ai.action) {
      boss.setVelocity(0, 0);
      ai.moving = false;
      this.runInspectorAction(boss, eData, ai.action, dt);
      return;
    }

    // Movimiento: se mantiene a media distancia, rodeándote; si te alejas mucho, acelera.
    const p = pi(eData);
    const dx = this.player.x - boss.x;
    const dy = this.player.y - boss.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    let speed = INSPECTOR.speed[p];
    if (eData.slowTimer > 0) speed *= eData.slowMult || 0.6;
    ai.strafeT -= dt;
    if (ai.strafeT <= 0) { ai.strafe = -ai.strafe; ai.strafeT = Phaser.Math.FloatBetween(1.5, 3); }
    let vx;
    let vy;
    if (dist > INSPECTOR.farDistance) {
      const fast = INSPECTOR.fastSpeed[p] * (eData.slowTimer > 0 ? (eData.slowMult || 0.6) : 1);
      vx = nx * fast; vy = ny * fast;
    } else if (dist > INSPECTOR.keepDistance + 40) {
      vx = nx * speed; vy = ny * speed;
    } else if (dist < INSPECTOR.keepDistance - 40) {
      vx = -nx * speed * 0.8; vy = -ny * speed * 0.8;
    } else {
      vx = -ny * ai.strafe * speed * 0.6; vy = nx * ai.strafe * speed * 0.6;
    }
    boss.setVelocity(vx, vy);
    ai.moving = true;

    ai.gap -= dt;
    if (ai.gap <= 0) {
      const rot = INSPECTOR.rotation[p];
      let type = rot[ai.index % rot.length];
      ai.index++;
      // Solo una zona de protocolo a la vez
      if (type === 'protocol' && this.inspectorHazards.some(h => h.k === 'protocol')) type = 'papers';
      this.startInspectorAction(boss, eData, type);
    }
  },

  startInspectorAction(boss, eData, type) {
    const p = pi(eData);
    const act = { type, stage: 'charge', t: 0 };
    if (type === 'papers') {
      act.chargeDur = INSPECTOR.papers.charge;
      AudioSys.paperRustle();
    } else if (type === 'stamps') {
      act.chargeDur = 0.5;
      this.spawnInspectorStamps(boss, eData);
    } else if (type === 'protocol') {
      act.chargeDur = 0.5;
      this.spawnInspectorProtocol(eData);
    } else if (type === 'audit') {
      act.chargeDur = 0.7;
      this.bossSay(boss, '🧑‍💼 ¡AUDITORÍA! QUE VENGA EL EQUIPO', '#fde047');
    } else if (type === 'storm') {
      act.chargeDur = 0.45;
      act.fired = 0;
      act.angle = Math.random() * Math.PI * 2;
      AudioSys.paperRustle();
      this.bossSay(boss, '🌪️ ¡TORMENTA DE PAPELEO!', '#e2e8f0');
    } else if (type === 'rage') {
      act.chargeDur = 1.3;
    }
    act.gapAfter = INSPECTOR.attackGap[p];
    eData.ai.action = act;
  },

  endInspectorAction(eData, extraGap = 0) {
    const act = eData.ai.action;
    eData.ai.gap = (act ? act.gapAfter : INSPECTOR.attackGap[pi(eData)]) + extraGap;
    eData.ai.action = null;
  },

  runInspectorAction(boss, eData, act, dt) {
    act.t += dt;
    if (act.type === 'papers') {
      if (act.t >= act.chargeDur) {
        this.fireInspectorPapers(boss, eData);
        this.puppetPop(eData);
        this.endInspectorAction(eData);
      }
    } else if (act.type === 'stamps' || act.type === 'protocol') {
      if (act.t >= act.chargeDur) {
        this.puppetPop(eData);
        this.endInspectorAction(eData, act.type === 'stamps' ? 0.4 : 0.2);
      }
    } else if (act.type === 'audit') {
      if (act.t >= act.chargeDur) {
        const c = INSPECTOR.audit.count[pi(eData)];
        this.spawnBlockingFormation(c, true);
        this.puppetPop(eData);
        AudioSys.hordeAlert();
        this.endInspectorAction(eData, 0.6);
      }
    } else if (act.type === 'storm') {
      const S = INSPECTOR.storm;
      if (act.t >= act.chargeDur) {
        // Una tanda cada S.interval segundos desde que acaba la carga.
        const due = Math.min(S.steps, Math.floor((act.t - act.chargeDur) / S.interval) + 1);
        while (act.fired < due) {
          this.fireInspectorStormStep(boss, eData, act);
          act.fired++;
        }
        if (act.fired >= S.steps) this.endInspectorAction(eData, 0.3);
      }
    } else if (act.type === 'rage') {
      if (act.t >= act.chargeDur) {
        eData.damageTakenMult = null;
        this.endInspectorAction(eData, -0.5);
      }
    } else {
      this.endInspectorAction(eData);
    }
  },

  // ---------------------------------------------------------------------------
  // ATAQUES
  // ---------------------------------------------------------------------------

  // Parte de incidencia: abanico de hojas. Las que te tocan te ponen un parte (onEnemyProjectileHit).
  fireInspectorPapers(boss, eData) {
    const P = INSPECTOR.papers;
    const p = pi(eData);
    const count = P.count[p];
    const spread = P.spread[p];
    const speed = P.speed[p];
    const dmg = Math.max(6, Math.round(INSPECTOR.contactDamage * P.damageMult));
    // Salen de la mano con los papeles (si el dibujo la tiene medida) o del pecho.
    const { x: hx, y: hy } = this.inspectorPaperOrigin(boss, eData);
    const base = Phaser.Math.Angle.Between(hx, hy, this.player.x, this.player.y);
    this.puppetPop(eData);
    for (let i = 0; i < count; i++) {
      const a = base - spread / 2 + (spread * i) / (count - 1);
      const proj = this.spawnEnemyProjectile(hx + Math.cos(a) * 8, hy + Math.sin(a) * 8, 'paper_sheet', a, speed, dmg, P.lifeMs, {
        depth: getEnemyDepth(boss, true) + 2,
        bodyCircle: [6, 0, 1],
        angularVelocity: Phaser.Math.Between(260, 420) * (Math.random() < 0.5 ? -1 : 1)
      });
      const pd = proj.getData('enemyProj');
      if (pd) pd.parte = true;
    }
    this.bossSay(boss, '📝 ¡PARTE DE INCIDENCIA!', '#f8fafc');
    this.inspectorPaperBurst(hx + Math.cos(base) * 8, hy + Math.sin(base) * 8, 6, base);
    AudioSys.paperThrow();
  },

  // Punto de donde salen las hojas: la mano con los papeles en la pose que se ve ahora.
  inspectorPaperOrigin(boss, eData) {
    const hand = eData.paperHand;
    const pup = this._inspectorPuppet;
    if (!hand || !pup) return { x: boss.x, y: boss.y - 10 };
    const [dx, dy] = hand[eData.puppetState?.pose || 'front'] || hand.front;
    return { x: boss.x + (pup.flipX ? -dx : dx), y: boss.y + dy };
  },

  fireInspectorStormStep(boss, eData, act) {
    const S = INSPECTOR.storm;
    const dmg = Math.max(5, Math.round(INSPECTOR.contactDamage * S.damageMult));
    act.angle += 0.32;
    for (let arm = 0; arm < S.arms; arm++) {
      const a = act.angle + (arm * Math.PI * 2) / S.arms;
      this.spawnEnemyProjectile(boss.x + Math.cos(a) * 20, boss.y - 10 + Math.sin(a) * 20, 'paper_sheet', a, S.speed, dmg, 3000, {
        depth: getEnemyDepth(boss, true) + 2,
        bodyCircle: [6, 0, 1],
        angularVelocity: 380
      });
    }
    if (act.fired % 3 === 0) AudioSys.paperThrow();
  },

  // Sello DENEGADO: círculos marcados; el sello cae al acabar el aviso.
  spawnInspectorStamps(boss, eData) {
    const S = INSPECTOR.stamps;
    const p = pi(eData);
    const count = S.count[p];
    const spots = [];
    if (p === 0) {
      spots.push({ x: this.player.x, y: this.player.y });
      while (spots.length < count) {
        const a = Math.random() * Math.PI * 2;
        const d = Phaser.Math.Between(60, 150);
        spots.push({ x: this.player.x + Math.cos(a) * d, y: this.player.y + Math.sin(a) * d });
      }
    } else {
      // Fase 2: en fila desde el Inspector, pasando por el jugador y más allá.
      const a = Phaser.Math.Angle.Between(boss.x, boss.y, this.player.x, this.player.y);
      const dist = Phaser.Math.Distance.Between(boss.x, boss.y, this.player.x, this.player.y);
      const start = Math.max(70, dist - 150);
      for (let i = 0; i < count; i++) {
        const d = start + i * 78;
        spots.push({ x: boss.x + Math.cos(a) * d, y: boss.y + Math.sin(a) * d });
      }
    }
    spots.forEach((sp, i) => {
      const tool = this.add.image(sp.x, sp.y - 160, 'stamp_tool_red').setDepth(TOOL_DEPTH).setScale(1.6).setVisible(false);
      this.inspectorHazards.push({
        k: 'stamp', x: Math.round(sp.x), y: Math.round(sp.y), r: S.radius,
        warn: S.warn[p] + i * S.stagger, t: 0, tool
      });
    });
    this.bossSay(boss, '🔴 ¡SELLO: DENEGADO!', '#f87171');
    AudioSys.hordeAlert();
  },

  // Zona de protocolo: hay que estar dentro al acabar la cuenta atrás.
  spawnInspectorProtocol(eData) {
    const P = INSPECTOR.protocol;
    const p = pi(eData);
    const a = Math.random() * Math.PI * 2;
    const d = Phaser.Math.Between(P.distance[0], P.distance[1]);
    const x = Math.round(this.player.x + Math.cos(a) * d);
    const y = Math.round(this.player.y + Math.sin(a) * d);
    const label = this.add.text(x, y, String(P.countdown), {
      fontFamily: '"Chakra Petch", monospace',
      fontSize: '22px',
      fontStyle: 'bold',
      color: '#bbf7d0',
      stroke: '#14532d',
      strokeThickness: 4,
      resolution: getDpr()
    }).setOrigin(0.5).setDepth(AIR_DEPTH + 1);
    this.inspectorHazards.push({ k: 'protocol', x, y, r: P.radius[p], t: 0, dur: P.countdown, label });
    this.addFloatingText(this.player.x, this.player.y - 44, '🟩 ¡CUMPLA EL PROTOCOLO! (entra en la zona)', '#4ade80');
    AudioSys.protocolBeep();
  },

  startInspectorPhase2(boss, eData) {
    const ai = eData.ai;
    ai.phase = 2;
    ai.index = 0;
    eData.name = 'CHICOTE · INSPECCIÓN EXHAUSTIVA';
    eData.baseTint = 0xffcfc4;
    eData.damageTakenMult = 0.3; // mientras se enfada
    if (!(eData.hitFlashTimer > 0)) this.restoreEnemyTint(boss);
    this.enemyProjectiles.clear(true, true);
    ai.action = null;
    this.startInspectorAction(boss, eData, 'rage');
    this.inspectorPaperBurst(boss.x, boss.y - 10, 30);
    this.addInspectorFx({ k: 'ring', x: boss.x, y: boss.y, r0: 20, r1: 260, w: 6, dur: 0.6, color: 0xf87171 });
    this.cameras.main.shake(380, 0.014);
    this.cameras.main.flash(260, 248, 113, 113, false);
    AudioSys.fine();
    this.bossSay(boss, '😤 ¡INSPECCIÓN EXHAUSTIVA!', '#f87171');
  },

  // ---------------------------------------------------------------------------
  // PARTES (penalizaciones temporales del jugador)
  // ---------------------------------------------------------------------------

  applyRandomParte(st) {
    if (!st) return;
    const ids = Object.keys(PARTES);
    const id = ids[Math.floor(Math.random() * ids.length)];
    st.partes = st.partes || {};
    st.partes[id] = PARTE_DURATION;
    const P = PARTES[id];
    this.addFloatingText(this.player.x, this.player.y - 46, `${P.icon} PARTE: ${P.name.toUpperCase()}`, '#f87171');
    this.addFloatingText(this.player.x, this.player.y - 32, `(${P.effect}, ${PARTE_DURATION}s)`, '#fca5a5');
    AudioSys.parte();
  },

  updatePartes(st, dt) {
    if (!st.partes) return;
    for (const id in st.partes) {
      st.partes[id] -= dt;
      if (st.partes[id] <= 0) delete st.partes[id];
    }
  },

  // Botiquín: anula todos los partes.
  clearPartes(st) {
    if (!st.partes || !Object.keys(st.partes).length) return;
    st.partes = {};
    this.addFloatingText(this.player.x, this.player.y - 34, '📋 PARTES ANULADOS', '#4ade80');
  },

  // ---------------------------------------------------------------------------
  // BUCLE: sellos, zonas, marcas, efectos y marioneta (desde update())
  // ---------------------------------------------------------------------------

  updateInspector(dt) {
    const boss = this._inspector && this._inspector.active ? this._inspector : null;
    const busy = boss || (this.inspectorHazards && this.inspectorHazards.length) ||
      (this.inspectorMarks && this.inspectorMarks.length) || (this.inspectorFx && this.inspectorFx.length);
    this._inspectorSlowMult = 1;
    if (!busy) {
      if (this._inspectorPuppet && !boss) { this._inspectorPuppet.destroy(); this._inspectorPuppet = null; }
      return;
    }
    this.ensureInspectorGfx();
    const gg = this.inspectorGroundGfx;
    const ag = this.inspectorAirGfx;
    gg.clear();
    ag.clear();
    this._inspectorT = (this._inspectorT || 0) + dt;
    const T = this._inspectorT;

    if (boss) {
      const eData = boss.getData('enemy');
      if (this._inspectorPuppet) this._inspectorPuppet.setVisible(!this.inCraDimension);
      this.updateInspectorPuppet(boss, eData, dt, T);
      this.drawInspectorTelegraph(gg, ag, boss, eData, T);
    } else if (this._inspectorPuppet) {
      this._inspectorPuppet.destroy();
      this._inspectorPuppet = null;
    }
    if (this.inCraDimension) return;

    if (!this.updateInspectorHazards(gg, ag, dt, T)) return;
    this.updateInspectorMarks(dt);
    this.updateInspectorFx(ag, dt);
  },

  updateInspectorPuppet(boss, eData, dt, T) {
    const act = eData.ai.action;
    const key = act ? `${act.type}:${act.stage}` : null;
    if (key !== eData.animKey) eData.animKey = key;
    const look = { dx: this.player.x - boss.x, dy: this.player.y - boss.y };
    let mode = eData.ai.moving ? 'walk' : 'idle';
    const opts = { fast: eData.ai.phase === 2 };
    if (eData.stunTimer > 0) mode = 'stunned';
    else if (act && act.type === 'rage') mode = 'shake';
    else if (act && act.t < (act.chargeDur || 0)) {
      mode = 'charge';
      opts.chargeK = act.t / act.chargeDur;
    }
    this.updateBossPuppet(this._inspectorPuppet, boss, eData, dt, T, look, mode, opts);
  },

  drawInspectorTelegraph(gg, ag, boss, eData, T) {
    const act = eData.ai.action;
    if (!act) return;
    const k = Math.min(1, act.t / (act.chargeDur || 0.5));
    if (act.type === 'papers') {
      // Hojas que se arremolinan en la mano antes de lanzarlas
      for (let i = 0; i < 5; i++) {
        const a = T * 6 + i * 1.26;
        const r = 22 * (1 - k) + 8;
        ag.fillStyle(0xf8fafc, 0.5 + k * 0.4);
        ag.fillRect(Math.round(boss.x + Math.cos(a) * r) - 2, Math.round(boss.y - 14 + Math.sin(a) * r) - 2, 4, 5);
      }
      const aim = Phaser.Math.Angle.Between(boss.x, boss.y - 10, this.player.x, this.player.y);
      gg.lineStyle(2, 0xf8fafc, 0.12 + k * 0.2);
      gg.beginPath();
      gg.moveTo(boss.x, boss.y - 10);
      gg.lineTo(boss.x + Math.cos(aim) * 180, boss.y - 10 + Math.sin(aim) * 180);
      gg.strokePath();
    } else if (act.type === 'rage') {
      ag.lineStyle(3, 0xf87171, 0.5 + Math.sin(T * 30) * 0.3);
      ag.strokeCircle(boss.x, boss.y, boss.displayHeight * 0.4 + Math.sin(T * 20) * 4);
    } else if (act.type === 'audit' || act.type === 'storm') {
      ag.lineStyle(2, act.type === 'storm' ? 0xe2e8f0 : 0xfde047, 0.8 * (1 - k * 0.5));
      ag.strokeCircle(boss.x, boss.y, 16 + k * boss.displayHeight * 0.4);
    }
  },

  // Devuelve false si una detonación ha terminado la partida.
  updateInspectorHazards(gg, ag, dt, T) {
    const list = this.inspectorHazards;
    if (!list.length) return true;
    const remaining = [];
    for (let i = 0; i < list.length; i++) {
      const h = list[i];
      h.t += dt;
      if (h.k === 'stamp') {
        const p = Math.min(1, h.t / h.warn);
        if (h.t < h.warn) {
          // Sombra del sello que crece y marco rojo
          gg.fillStyle(0x000000, 0.12 + p * 0.25);
          gg.fillEllipse(h.x, h.y, h.r * 2 * (0.4 + 0.6 * p), h.r * 1.1 * (0.4 + 0.6 * p));
          gg.lineStyle(2, 0xdc2626, 0.5 + p * 0.5);
          gg.strokeCircle(h.x, h.y, h.r);
          gg.lineStyle(1.5, 0xfca5a5, 0.7);
          gg.strokeCircle(h.x, h.y, h.r * (1 - p) + 3);
          // El sello baja en el último tramo
          const fall = Math.max(0, (h.t - (h.warn - 0.32)) / 0.32);
          if (fall > 0 && h.tool) {
            h.tool.setVisible(true).setPosition(h.x, h.y - 18 - 150 * (1 - fall * fall));
          }
          remaining.push(h);
          continue;
        }
        // ¡Impacto!
        this.inspectorStampImpact(h.x, h.y, 'stamp_denied', h.tool);
        h.tool = null;
        if (Phaser.Math.Distance.Between(this.player.x, this.player.y, h.x, h.y) <= h.r + 8) {
          this.damagePlayer(Math.round(INSPECTOR.contactDamage * INSPECTOR.stamps.damageMult), { color: '#f87171', shakeIntensity: 0.014 });
          if (this.gameState !== 'PLAYING') return false;
        }
        const mark = this.add.image(h.x, h.y, 'stamp_denied').setDepth(MARK_DEPTH).setAngle(Phaser.Math.Between(-10, 10));
        this.inspectorMarks.push({ img: mark, t: 0, dur: INSPECTOR.stamps.markDuration, slow: INSPECTOR.stamps.markSlow });
      } else if (h.k === 'protocol') {
        const left = Math.max(0, h.dur - h.t);
        const inside = Phaser.Math.Distance.Between(this.player.x, this.player.y + 12, h.x, h.y) <= h.r;
        const pulse = 0.5 + Math.sin(T * 8) * 0.5;
        gg.fillStyle(0x22c55e, (inside ? 0.22 : 0.1) + pulse * 0.06);
        gg.fillCircle(h.x, h.y, h.r);
        gg.lineStyle(3, inside ? 0x86efac : 0x22c55e, 0.95);
        gg.strokeCircle(h.x, h.y, h.r);
        // Arco del tiempo que queda
        gg.lineStyle(5, 0xbbf7d0, 0.9);
        gg.beginPath();
        gg.arc(h.x, h.y, h.r + 6, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * left) / h.dur);
        gg.strokePath();
        if (h.label) h.label.setText(String(Math.ceil(left))).setColor(inside ? '#bbf7d0' : '#fca5a5');
        // Flecha que señala la zona desde el jugador si está fuera
        if (!inside) {
          const a = Phaser.Math.Angle.Between(this.player.x, this.player.y, h.x, h.y);
          const ax = this.player.x + Math.cos(a) * 34;
          const ay = this.player.y + Math.sin(a) * 34;
          ag.fillStyle(0x4ade80, 0.9);
          ag.fillTriangle(
            ax + Math.cos(a) * 8, ay + Math.sin(a) * 8,
            ax + Math.cos(a + 2.4) * 7, ay + Math.sin(a + 2.4) * 7,
            ax + Math.cos(a - 2.4) * 7, ay + Math.sin(a - 2.4) * 7
          );
        }
        if (h.t < h.dur) { remaining.push(h); continue; }
        this.destroyInspectorHazard(h);
        if (inside) {
          this.addFloatingText(h.x, h.y - 20, '✅ PROTOCOLO CUMPLIDO', '#4ade80');
          this.addInspectorFx({ k: 'ring', x: h.x, y: h.y, r0: h.r * 0.5, r1: h.r * 1.4, w: 4, dur: 0.4, color: 0x4ade80 });
          AudioSys.pickup();
        } else {
          this.addFloatingText(this.player.x, this.player.y - 50, '💸 ¡MULTA! NO CUMPLIÓ EL PROTOCOLO', '#f87171');
          AudioSys.fine();
          const st = this.player.getData('stats');
          this.damagePlayer(Math.round(INSPECTOR.contactDamage * INSPECTOR.protocol.fineDamageMult), { color: '#f87171', shakeIntensity: 0.012 });
          if (this.gameState !== 'PLAYING') return false;
          this.applyRandomParte(st);
        }
      }
    }
    this.inspectorHazards = remaining;
    return true;
  },

  // El sello golpea el suelo: aplastamiento, onda, papelitos y temblor. Después vuelve a subir.
  inspectorStampImpact(x, y, markKey, tool) {
    this.cameras.main.shake(120, 0.009);
    AudioSys.stampThud();
    this.addInspectorFx({ k: 'ring', x, y, r0: 10, r1: 62, w: 4, dur: 0.32, color: markKey === 'stamp_denied' ? 0xef4444 : 0x4ade80 });
    this.inspectorPaperBurst(x, y, 6);
    if (tool) {
      tool.setVisible(true).setPosition(x, y - 18).setScale(1.9, 1.3);
      this.tweens.add({ targets: tool, y: y - 170, alpha: 0, scaleX: 1.6, scaleY: 1.6, delay: 140, duration: 320, ease: 'Cubic.easeIn', onComplete: () => tool.destroy() });
    }
  },

  updateInspectorMarks(dt) {
    const list = this.inspectorMarks;
    if (!list.length) return;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      m.t += dt;
      if (m.dur && m.t >= m.dur) { m.img.destroy(); continue; }
      if (m.dur) m.img.setAlpha(Math.min(1, (m.dur - m.t) / 1));
      // Pisar una marca DENEGADO ralentiza
      if (m.slow) {
        const hw = m.img.displayWidth / 2 + 6;
        const hh = m.img.displayHeight / 2 + 8;
        const px = this.player.x;
        const py = this.player.y + 12;
        if (Math.abs(px - m.img.x) <= hw && Math.abs(py - m.img.y) <= hh) this._inspectorSlowMult = Math.min(this._inspectorSlowMult, m.slow);
      }
      list[w++] = m;
    }
    list.length = w;
  },

  addInspectorFx(fx) {
    if (!Array.isArray(this.inspectorFx)) this.inspectorFx = [];
    if (this.inspectorFx.length >= MAX_FX) this.inspectorFx.shift();
    fx.t = 0;
    this.inspectorFx.push(fx);
  },

  // Papelitos que salen volando (confeti si se pasan colores).
  inspectorPaperBurst(x, y, count, dir = null, colors = null) {
    for (let i = 0; i < count; i++) {
      const a = dir == null ? Math.random() * Math.PI * 2 : dir + (Math.random() - 0.5) * 1.2;
      const s = Phaser.Math.Between(60, 200);
      this.addInspectorFx({
        k: 'paper', x, y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40,
        dur: Phaser.Math.FloatBetween(0.5, 0.9),
        color: colors ? colors[i % colors.length] : (Math.random() < 0.8 ? 0xf8fafc : 0xcbd5e1),
        spin: Math.random() * Math.PI
      });
    }
  },

  updateInspectorFx(ag, dt) {
    const list = this.inspectorFx;
    if (!list.length) return;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      f.t += dt;
      if (f.t >= f.dur) continue;
      const p = f.t / f.dur;
      const inv = 1 - p;
      if (f.k === 'ring') {
        const e = 1 - inv * inv;
        ag.lineStyle(Math.max(1, f.w * inv), f.color, inv);
        ag.strokeCircle(f.x, f.y, f.r0 + (f.r1 - f.r0) * e);
      } else if (f.k === 'paper') {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.vx *= 0.93;
        f.vy = f.vy * 0.93 + 120 * dt; // caen un poco
        f.spin += dt * 10;
        const wdt = Math.abs(Math.cos(f.spin)) * 3 + 1; // "giran" estrechándose
        ag.fillStyle(f.color, inv);
        ag.fillRect(Math.round(f.x - wdt / 2), Math.round(f.y - 2), Math.round(wdt), 4);
      }
      list[w++] = f;
    }
    list.length = w;
  },

  // ---------------------------------------------------------------------------
  // DERROTA
  // ---------------------------------------------------------------------------

  // Llamado desde damageEnemy al morir (el sprite ya está destruido): APROBADO gigante con confeti
  // y después el final de siempre (cofre y puerta de salida).
  onInspectorDefeated(x, y, height = 0) {
    // El sello APROBADO cae a la altura de sus pies.
    y = Math.round(y + height * 0.38);
    if (this._inspectorPuppet) {
      const pup = this._inspectorPuppet;
      this._inspectorPuppet = null;
      this.tweens.add({ targets: pup, alpha: 0, scaleY: pup.scaleY * 0.3, duration: 400, onComplete: () => pup.destroy() });
    }
    this._inspector = null;
    this.inspectorHazards.forEach(h => this.destroyInspectorHazard(h));
    this.inspectorHazards = [];
    this.inspectorMarks.forEach(m => m.img.destroy());
    this.inspectorMarks = [];
    const st = this.player.getData('stats');
    if (st) st.partes = {};

    const tool = this.add.image(x, y - 190, 'stamp_tool_green').setDepth(TOOL_DEPTH).setScale(2.4);
    this.tweens.add({
      targets: tool,
      y: y - 26,
      duration: 380,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        const mark = this.add.image(x, y, 'stamp_approved').setDepth(MARK_DEPTH).setAngle(-6).setScale(1.5);
        this.tweens.add({ targets: mark, scale: 1, duration: 180, ease: 'Back.easeOut' });
        this.inspectorMarks.push({ img: mark, t: 0, dur: 0, slow: 0 }); // se queda hasta el final
        this.inspectorStampImpact(x, y, 'stamp_approved', tool);
        this.inspectorPaperBurst(x, y, 40, null, [0xfacc15, 0x4ade80, 0x38bdf8, 0xf472b6, 0xf8fafc]);
        this.addInspectorFx({ k: 'ring', x, y, r0: 20, r1: 220, w: 6, dur: 0.7, color: 0x4ade80 });
        this.cameras.main.flash(300, 134, 239, 172, false);
        AudioSys.approved();
        this.addFloatingText(x, y - 60, '✅ ¡INSPECCIÓN SUPERADA!', '#4ade80');
      }
    });
    this.onSupremeBossDefeated(x, y);
  }
};
