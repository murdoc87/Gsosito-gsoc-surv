// @ts-nocheck
// JEFES DEL TURNO DE TARDE: Técnico de limpieza, Rabito (mini-jefes) y Personal de mantenimiento
// (jefe final). Ajustes en data/shiftBosses.js; gráficos provisionales en js/shiftBossTextures.js.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// Cómo funcionan (igual para los tres):
//   updateShiftBossAI()  (desde updateEnemies) se mueve hacia ti y, tras un descanso, lanza el
//                        siguiente ataque de su rotación. Al 50 % de vida pasa a la fase 2.
//   updateShiftBossFx()  (desde update) avanza los avisos del suelo (zonas que se iluminan antes
//                        de golpear), rayos, la paella bumerán, la barrera y el esqueleto.
// Los ataques que golpean una zona siempre avisan antes (zona roja/azul en el suelo).
import Phaser from '../../phaser.js?v=79';
import { AudioSys } from '../../audio.js?v=79';
import { SHIFT_BOSSES } from '../../data/shiftBosses.js?v=79';
import { getShiftToughness } from '../../data/shifts/index.js?v=79';
import { getWorldEntityDepth, getEnemyDepth, WORLD_BASE_DEPTH } from '../../utils.js?v=79';

const GROUND_DEPTH = WORLD_BASE_DEPTH - 6;       // avisos: bajo los personajes
const AIR_DEPTH = getWorldEntityDepth(0, 10500); // rayos, barrera: sobre los personajes
const TAU = Math.PI * 2;
const SCRAP_KEYS = ['scrap_nut', 'scrap_plate', 'scrap_hubcap'];

const pick = (arr, ph) => (Array.isArray(arr) ? arr[ph] : arr);
const between = (range, ph) => {
  const v = pick(range, ph);
  return Array.isArray(v) ? Phaser.Math.Between(v[0], v[1]) : v;
};
function angleDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export const ShiftBossMethods = {
  // ---------------------------------------------------------------------------
  // APARICIÓN Y LIMPIEZA
  // ---------------------------------------------------------------------------
  spawnShiftBoss(id, x = null, y = null) {
    const cfg = SHIFT_BOSSES[id];
    if (!cfg) { console.warn('[jefes] no existe el jefe', id); return null; }
    const pos = (typeof x === 'number' && typeof y === 'number') ? { x, y } : this.computeCutOffSpawnPosition(0, 1);
    const diff = 1 + this.elapsedTime / 270;
    const boss = this.enemies.create(pos.x, pos.y, cfg.texture).setDepth(getEnemyDepth({ y: pos.y }, true));
    // Círculo de colisión en los pies (medidas del dibujo sin escalar: Arcade lo escala con el sprite).
    const r = cfg.bodyRadius;
    boss.body.setCircle(r, boss.width / 2 - r, boss.height - 2 * r - 4);
    boss.setScale(cfg.scale || 1);
    const maxHp = Math.round(cfg.baseHp * (cfg.hpMult || 1) * Math.max(1, diff));
    // Dureza del turno: a los jefes solo se les sube el daño.
    const bossDamage = Math.round(cfg.damage * getShiftToughness(this.shift, this.elapsedTime).damage);
    boss.setData('enemy', {
      name: cfg.name,
      hp: maxHp,
      maxHp,
      speed: pick(cfg.speed, 0),
      damage: bossDamage,
      baseDamage: bossDamage,
      xp: cfg.xp,
      isBoss: true,
      isMiniBoss: !cfg.final,
      isSupremeBoss: Boolean(cfg.final), // final del turno: cofre y puerta de salida
      victoryText: cfg.victoryText,
      shiftBoss: id,
      scale: cfg.scale || 1,
      facingLeftByDefault: false,
      orbCd: 0,
      ai: { phase: 1, action: null, gap: 1.6, index: 0, walkT: 0 }
    });
    this.ensureShiftBossFx();
    this.lastHitBossSprite = boss;
    AudioSys.hordeAlert();
    this.addFloatingText(this.player.x, this.player.y - 38, cfg.announce, '#facc15');
    return boss;
  },

  ensureShiftBossFx() {
    if (this._sb) return;
    this._sb = { tele: [], bolts: [], paellas: [], drops: [], swings: [], tools: [], skel: null };
    this._sbGround = this.add.graphics().setDepth(GROUND_DEPTH);
    this._sbAir = this.add.graphics().setDepth(AIR_DEPTH);
    this._sbArm = this.add.image(0, 0, 'boss_barrier_arm').setOrigin(0.03, 0.5).setDepth(AIR_DEPTH - 1).setVisible(false);
  },

  // Al empezar o terminar la partida: quita avisos, rayos, esqueleto...
  clearShiftBossEffects() {
    if (!this._sb) return;
    const sb = this._sb;
    sb.paellas.forEach(p => { if (p.proj && p.proj.active) this.releaseProjectile(p.proj); });
    sb.tools.forEach(t => t.img && t.img.destroy());
    sb.tele.length = 0; sb.bolts.length = 0; sb.paellas.length = 0; sb.drops.length = 0;
    sb.swings.length = 0; sb.tools.length = 0;
    this.endSkeletonShock();
    this._sbGround.clear();
    this._sbAir.clear();
    this._sbArm.setVisible(false);
  },

  // Si lo aturden, cancela el ataque en curso (las zonas ya marcadas siguen).
  cancelShiftBossAction(boss, eData) {
    const ai = eData.ai;
    if (!ai || !ai.action) return;
    if (ai.action.type === 'bull') eData.damage = eData.baseDamage;
    ai.action = null;
    ai.gap = 0.8;
  },

  // ---------------------------------------------------------------------------
  // IA (cada frame, desde updateEnemies)
  // ---------------------------------------------------------------------------
  updateShiftBossAI(boss, eData, dt) {
    const cfg = SHIFT_BOSSES[eData.shiftBoss];
    const ai = eData.ai;
    if (ai.phase === 1 && eData.hp <= eData.maxHp * 0.5) {
      ai.phase = 2;
      eData.speed = pick(cfg.speed, 1);
      this.cameras.main.flash(220, 255, 80, 80, false);
      this.addFloatingText(boss.x, boss.y - boss.displayHeight / 2 - 12, '🔥 ¡SE HA CABREADO!', '#f87171');
    }
    const ph = ai.phase === 2 ? 1 : 0;
    const px = this.player.x;
    const py = this.player.y;
    const dx = px - boss.x;
    const dy = py - boss.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (ai.action) {
      this.runShiftBossAction(boss, eData, cfg, ai.action, dt, ph);
    } else {
      // Andar: hacia ti, o mantenerse a su distancia (el de mantenimiento pega desde lejos).
      let vx = 0;
      const keep = cfg.keepDistance || 0;
      if (keep && dist < keep - 30) {
        vx = this.steerEnemyTowards(boss, eData.speed * 0.7, boss.x - dx, boss.y - dy);
      } else if (!keep || dist > keep + 30) {
        vx = this.steerEnemyTowards(boss, eData.speed, px, py);
      } else {
        boss.setVelocity(0, 0);
      }
      if (Math.abs(vx) > 1) boss.setFlipX(vx < 0);
      ai.gap -= dt;
      if (ai.gap <= 0 && dist < 560) {
        const list = cfg.rotation[ph];
        const type = list[ai.index++ % list.length];
        ai.action = { type, t: 0, step: 0, aim: Math.atan2(dy, dx) };
        boss.setVelocity(0, 0);
      }
    }

    // Balanceo al andar (los gráficos provisionales no tienen animación).
    const moving = Math.abs(boss.body.velocity.x) + Math.abs(boss.body.velocity.y) > 5;
    ai.walkT += dt * (moving ? 9 : 2);
    boss.setRotation(Math.sin(ai.walkT) * (moving ? 0.06 : 0.015));
    if (!ai.action || ai.action.type !== 'bull') boss.setFlipX(dx < 0);

    // El técnico de limpieza también va fregando.
    if (cfg.waterTrail) this.dropWaterTrail(boss, eData, cfg.footY * eData.scale);
  },

  // Un ataque en curso: a.t cuenta el tiempo desde que empezó. Al terminar, a = null y descanso.
  runShiftBossAction(boss, eData, cfg, a, dt, ph) {
    a.t += dt;
    const ai = eData.ai;
    const end = () => {
      ai.action = null;
      ai.gap = pick(cfg.attackGap, ph);
    };
    const toPlayer = () => Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    const dmg = (mult) => Math.max(1, Math.round(eData.baseDamage * mult));
    const src = cfg.report;
    const sc = eData.scale || 1;                  // tamaño del jefe (los ataques salen de su cuerpo)
    const top = boss.displayHeight / 2 + 8;       // altura de los textos sobre su cabeza
    if (a.type !== 'bull') boss.setVelocity(0, 0);

    switch (a.type) {
      // --- TÉCNICO DE LIMPIEZA ---------------------------------------------------
      case 'drops': {
        const c = cfg.drops;
        this.drawChargeRing(boss, a.t / c.charge, 0x60a5fa, sc);
        if (a.t < c.charge) return;
        const n = between(c.count, ph);
        const spread = pick(c.spread, ph);
        const base = toPlayer();
        for (let i = 0; i < n; i++) {
          const ang = base + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0);
          this.spawnEnemyProjectile(boss.x + Math.cos(ang) * 20 * sc, boss.y + Math.sin(ang) * 20 * sc, 'water_drop', ang, c.speed, dmg(c.damageMult), c.lifeMs, {
            depth: getEnemyDepth(boss, true) + 2, bodyCircle: [4, 1, 3]
          });
          // Donde cae la gota queda un charco
          if (Math.random() < c.puddleChance) {
            const d = c.speed * c.lifeMs / 1000;
            this._sb.drops.push({ x: boss.x + Math.cos(ang) * (d + 20), y: boss.y + Math.sin(ang) * (d + 20), t: c.lifeMs / 1000 });
          }
        }
        AudioSys.voceoPulse();
        return end();
      }
      case 'splash': {
        const c = cfg.splash;
        const n = between(c.count, ph);
        const warn = pick(c.warn, ph);
        for (let i = 0; i < n; i++) {
          const ang = Math.random() * TAU;
          const d = i === 0 ? 0 : 40 + Math.random() * c.spread;
          this.addShiftTelegraph({ kind: 'circle', x: this.player.x + Math.cos(ang) * d, y: this.player.y + 14 + Math.sin(ang) * d, radius: 28, warn: warn + i * 0.08, color: 0x60a5fa, owner: null, damage: 0, puddle: true });
        }
        this.addFloatingText(boss.x, boss.y - top, '🪣 ¡CUBO VA!', '#93c5fd');
        return end();
      }
      case 'shock': {
        const c = cfg.shock;
        const charge = pick(c.charge, ph);
        if (a.step === 0) {
          a.step = 1;
          AudioSys.tamperZap();
          this.addFloatingText(boss.x, boss.y - top, '⚡ ¡CORTOCIRCUITO!', '#67e8f9');
        }
        this.drawSparks(boss.x, boss.y, 26 * sc, a.t / charge);
        if (a.t < charge) return;
        const px = this.player.x;
        const py = this.player.y;
        if (Math.hypot(px - boss.x, py - boss.y) <= c.range) {
          this._sb.bolts.push({ x0: boss.x + 14 * sc, y0: boss.y - 10 * sc, x1: px, y1: py, t: 0, dur: 0.35 });
          const wet = Boolean(this.playerIsWet);
          const hit = this.damagePlayer(dmg(c.damageMult) * (wet ? c.wetMult : 1), { source: src, color: '#67e8f9' });
          if (hit && wet) {
            this.startSkeletonShock(c.skeleton);
            this.addFloatingText(px, py - 40, '⚡ ¡ELECTROCUTADO! ×2', '#67e8f9');
          }
        } else {
          // Fuera de alcance: la descarga se pierde por el suelo.
          this._sb.bolts.push({ x0: boss.x, y0: boss.y, x1: boss.x + Math.cos(a.aim) * c.range * 0.5, y1: boss.y + Math.sin(a.aim) * c.range * 0.5, t: 0, dur: 0.3 });
        }
        AudioSys.tamperZap();
        return end();
      }

      // --- RABITO ---------------------------------------------------------------
      case 'scrap': {
        const c = cfg.scrap;
        this.drawChargeRing(boss, a.t / c.charge, 0xf59e0b, sc);
        if (a.t < c.charge) return;
        const n = between(c.count, ph);
        const spread = pick(c.spread, ph);
        const base = toPlayer();
        for (let i = 0; i < n; i++) {
          const ang = base + (i / (n - 1) - 0.5) * spread + (Math.random() - 0.5) * 0.12;
          this.spawnEnemyProjectile(boss.x + Math.cos(ang) * 26 * sc, boss.y + Math.sin(ang) * 26 * sc, SCRAP_KEYS[i % 3], ang, between(c.speed, ph), dmg(c.damageMult), c.lifeMs, {
            depth: getEnemyDepth(boss, true) + 2, bodyCircle: [5, 1, 1], angularVelocity: 520
          });
        }
        this.addFloatingText(boss.x, boss.y - top, '🔩 ¡CHATARRA!', '#fbbf24');
        AudioSys.sawShoot();
        return end();
      }
      case 'paella': {
        const c = cfg.paella;
        this.drawChargeRing(boss, a.t / c.charge, 0xfacc15, sc);
        if (a.t < c.charge) return;
        const ang = toPlayer();
        const proj = this.spawnEnemyProjectile(boss.x + Math.cos(ang) * 30 * sc, boss.y + Math.sin(ang) * 30 * sc, 'paella_pan', ang, c.speed, dmg(c.damageMult), (c.out * 3 + 2) * 1000, {
          depth: getEnemyDepth(boss, true) + 3, scale: c.scale, bodyCircle: [10, 5, 3], angularVelocity: 300
        });
        this._sb.paellas.push({ proj, t: 0, out: c.out, speed: c.speed, boss });
        this.addFloatingText(boss.x, boss.y - top, '🥘 ¡PAELLA VOLADORA!', '#fde047');
        AudioSys.sawShoot();
        return end();
      }
      case 'bull': {
        const c = cfg.bull;
        const warn = pick(c.warn, ph);
        const len = c.speed * c.duration;
        if (a.step === 0) {
          a.step = 1;
          a.aim = toPlayer();
          this.addShiftTelegraph({ kind: 'line', x: boss.x, y: boss.y, aim: a.aim, length: len, width: cfg.bodyRadius * 2 * sc + 18, warn, color: 0xef4444, owner: boss, damage: 0, visualOnly: true });
          this.addFloatingText(boss.x, boss.y - top, '🐂 ¡EH, TORO!', '#f87171');
        }
        if (a.step === 1) {
          boss.setVelocity(0, 0);
          boss.setFlipX(Math.cos(a.aim) < 0);
          if (a.t < warn) return;
          a.step = 2;
          a.t = 0;
          eData.damage = dmg(c.damageMult);
          this.addFloatingText(boss.x, boss.y - top, '¡OLÉ!', '#facc15');
          AudioSys.corruptDash();
        }
        boss.setVelocity(Math.cos(a.aim) * c.speed, Math.sin(a.aim) * c.speed);
        if (a.t < c.duration) return;
        boss.setVelocity(0, 0);
        eData.damage = eData.baseDamage;
        return end();
      }
      case 'ole': {
        const c = cfg.ole;
        this.drawChargeRing(boss, a.t / c.charge, 0xdc2626, sc);
        if (a.step === 0 && a.t >= c.charge) { a.step = 1; this.addFloatingText(boss.x, boss.y - top, '🇪🇸 ¡VIVA LA CHATARRA!', '#facc15'); }
        const fired = a.step - 1;
        if (a.step >= 1 && fired < c.pulses && a.t >= c.charge + fired * c.gap) {
          const off = fired * (Math.PI / c.count);
          for (let i = 0; i < c.count; i++) {
            const ang = off + (i / c.count) * TAU;
            this.spawnEnemyProjectile(boss.x + Math.cos(ang) * 26 * sc, boss.y + Math.sin(ang) * 26 * sc, SCRAP_KEYS[(i + fired) % 3], ang, c.speed, dmg(c.damageMult), 3000, {
              depth: getEnemyDepth(boss, true) + 2, bodyCircle: [5, 1, 1], angularVelocity: 480
            });
          }
          AudioSys.sawShoot();
          a.step++;
        }
        if (a.step - 1 >= c.pulses) return end();
        return;
      }

      // --- PERSONAL DE MANTENIMIENTO --------------------------------------------
      case 'sweep': {
        const c = cfg.sweep;
        if (a.step === 0) {
          a.step = 1;
          this.addShiftTelegraph({ kind: 'sector', x: boss.x, y: boss.y, aim: toPlayer(), radius: c.radius, arc: c.arcDeg * Math.PI / 180, warn: pick(c.warn, ph), color: 0xef4444, owner: boss, damage: dmg(c.damageMult), source: src, swing: true });
        }
        if (a.t < pick(c.warn, ph) + 0.25) return;
        return end();
      }
      case 'thrust': {
        const c = cfg.thrust;
        if (a.step === 0) {
          a.step = 1;
          this.addShiftTelegraph({ kind: 'line', x: boss.x, y: boss.y, aim: toPlayer(), length: c.length, width: c.width, warn: pick(c.warn, ph), color: 0xef4444, owner: boss, damage: dmg(c.damageMult), source: src, thrust: true });
        }
        if (a.t < pick(c.warn, ph) + 0.25) return;
        return end();
      }
      case 'rain': {
        const c = cfg.rain;
        if (a.step === 0) {
          a.step = 1;
          const n = between(c.count, ph);
          const warn = pick(c.warn, ph);
          for (let i = 0; i < n; i++) {
            const ang = Math.random() * TAU;
            const d = i === 0 ? 0 : 30 + Math.random() * c.spread;
            this.addShiftTelegraph({ kind: 'circle', x: this.player.x + Math.cos(ang) * d, y: this.player.y + 12 + Math.sin(ang) * d, radius: c.radius, warn: warn + i * c.stagger, color: 0xef4444, owner: null, damage: dmg(c.damageMult), source: src, tool: true });
          }
          this.addFloatingText(boss.x, boss.y - top, '🔧 ¡ORDEN DE TRABAJO!', '#fca5a5');
        }
        if (a.t < 0.5) return;
        return end();
      }
      case 'octa': {
        const c = cfg.octa;
        if (a.step < c.slashes && a.t >= a.step * c.interval) {
          const side = a.step % 2 ? 1 : -1;
          this.addShiftTelegraph({ kind: 'sector', x: boss.x, y: boss.y, aim: toPlayer() + side * 0.45, radius: c.radius, arc: c.arcDeg * Math.PI / 180, warn: c.warn, color: 0xdc2626, owner: boss, damage: dmg(c.damageMult), source: src, swing: true });
          a.step++;
        }
        if (a.t < c.slashes * c.interval + c.warn + 0.2) return;
        return end();
      }
      default:
        return end();
    }
  },

  // ---------------------------------------------------------------------------
  // AVISOS DEL SUELO
  // ---------------------------------------------------------------------------
  // t: { kind: 'circle'|'sector'|'line', x, y, radius, aim, arc, length, width, warn, color,
  //      owner (si muere antes, se cancela), damage, source, puddle, tool, swing, thrust, visualOnly }
  addShiftTelegraph(t) {
    this.ensureShiftBossFx();
    t.t = 0;
    t.flash = 0;
    this._sb.tele.push(t);
  },

  // ¿El jugador (sus pies) está dentro de la zona?
  isPlayerInTelegraph(t) {
    const px = this.player.x;
    const py = this.player.y + 12;
    const pr = 10;
    const dx = px - t.x;
    const dy = py - t.y;
    if (t.kind === 'circle') return dx * dx + dy * dy <= (t.radius + pr) ** 2;
    if (t.kind === 'sector') {
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > t.radius + pr) return false;
      return d < 24 || Math.abs(angleDiff(Math.atan2(dy, dx), t.aim)) <= t.arc / 2 + Math.atan2(pr, Math.max(1, d));
    }
    // line
    const along = dx * Math.cos(t.aim) + dy * Math.sin(t.aim);
    const across = -dx * Math.sin(t.aim) + dy * Math.cos(t.aim);
    return along >= -16 && along <= t.length + pr && Math.abs(across) <= t.width / 2 + pr;
  },

  resolveShiftTelegraph(t) {
    if (t.puddle) {
      this.spawnPuddle(t.x, t.y, { scale: 1.9, life: 7 });
      return;
    }
    const sc = t.owner?.getData('enemy')?.scale || 1;
    if (t.swing) this._sb.swings.push({ sc, x: t.owner?.x ?? t.x, y: t.owner?.y ?? t.y, kind: 'swing', from: t.aim - t.arc / 2, to: t.aim + t.arc / 2, len: t.radius, t: 0, dur: 0.18 });
    if (t.thrust) this._sb.swings.push({ sc, x: t.x, y: t.y, kind: 'thrust', from: t.aim, to: t.aim, len: t.length, t: 0, dur: 0.22 });
    if (t.tool) {
      const img = this.add.image(t.x, t.y - 6, 'tool_wrench').setDepth(getWorldEntityDepth(t.y, -4)).setRotation(Math.random() * TAU).setScale(1.6);
      this._sb.tools.push({ img, t: 0 });
      this.cameras.main.shake(70, 0.004);
    }
    if (t.swing || t.thrust) AudioSys.batonSwing();
    if (!t.visualOnly && t.damage > 0 && this.isPlayerInTelegraph(t)) {
      this.damagePlayer(t.damage, { source: t.source });
    }
  },

  // ---------------------------------------------------------------------------
  // EFECTOS (cada frame, desde update)
  // ---------------------------------------------------------------------------
  updateShiftBossFx(dt) {
    const sb = this._sb;
    if (!sb) return;
    const gG = this._sbGround;
    const gA = this._sbAir;
    gG.clear();
    gA.clear();
    const now = this.time.now / 1000;

    // Avisos: se rellenan poco a poco y, al llenarse, golpean.
    for (let i = sb.tele.length - 1; i >= 0; i--) {
      const t = sb.tele[i];
      if (t.flash > 0) {
        t.flash -= dt;
        if (t.flash <= 0) { sb.tele.splice(i, 1); continue; }
        this.drawTelegraph(gG, t, 1, 0.55 * (t.flash / 0.2));
        continue;
      }
      if (t.owner && !t.owner.active) { sb.tele.splice(i, 1); continue; }
      t.t += dt;
      if (t.t >= t.warn) {
        this.resolveShiftTelegraph(t);
        t.flash = 0.2;
        continue;
      }
      this.drawTelegraph(gG, t, t.t / t.warn, 0);
    }

    // Gotas que caen: charco al llegar
    for (let i = sb.drops.length - 1; i >= 0; i--) {
      const d = sb.drops[i];
      d.t -= dt;
      if (d.t <= 0) { this.spawnPuddle(d.x, d.y, { scale: 1.3, life: 5 }); sb.drops.splice(i, 1); }
    }

    // Paella bumerán: a la ida recto; a la vuelta busca a Rabito.
    for (let i = sb.paellas.length - 1; i >= 0; i--) {
      const p = sb.paellas[i];
      p.t += dt;
      if (!p.proj.active) { sb.paellas.splice(i, 1); continue; }
      if (p.t >= p.out) {
        const tx = p.boss && p.boss.active ? p.boss.x : p.proj.x;
        const ty = p.boss && p.boss.active ? p.boss.y : p.proj.y;
        const dx = tx - p.proj.x;
        const dy = ty - p.proj.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 30 || !(p.boss && p.boss.active)) { this.releaseProjectile(p.proj); sb.paellas.splice(i, 1); continue; }
        p.proj.setVelocity((dx / len) * p.speed * 1.15, (dy / len) * p.speed * 1.15);
      }
    }

    // Rayos
    for (let i = sb.bolts.length - 1; i >= 0; i--) {
      const b = sb.bolts[i];
      b.t += dt;
      if (b.t >= b.dur) { sb.bolts.splice(i, 1); continue; }
      this.drawBolt(gA, b.x0, b.y0, b.x1, b.y1, 1 - b.t / b.dur);
    }

    // Barrera: barrido o estocada (una a la vez)
    let armShown = false;
    for (let i = sb.swings.length - 1; i >= 0; i--) {
      const s = sb.swings[i];
      s.t += dt;
      if (s.t >= s.dur + 0.12) { sb.swings.splice(i, 1); continue; }
      if (armShown) continue;
      armShown = true;
      const k = Math.min(1, s.t / s.dur);
      const ease = 1 - (1 - k) * (1 - k);
      const ang = s.from + (s.to - s.from) * ease;
      const len = s.kind === 'thrust' ? s.len * (0.35 + 0.65 * ease) : s.len;
      this._sbArm.setVisible(true).setPosition(s.x, s.y - 6 * s.sc).setRotation(ang).setScale(len / this._sbArm.width, 1.4 * s.sc)
        .setAlpha(s.t > s.dur ? 1 - (s.t - s.dur) / 0.12 : 1);
      if (s.kind === 'swing') {
        // Estela del barrido
        gA.lineStyle(10, 0xfecaca, 0.25 * (1 - k));
        gA.beginPath();
        gA.arc(s.x, s.y - 6 * s.sc, len * 0.85, s.from, ang, false);
        gA.strokePath();
      }
    }
    if (!armShown) this._sbArm.setVisible(false);

    // Herramientas caídas: se quedan un momento y se desvanecen
    for (let i = sb.tools.length - 1; i >= 0; i--) {
      const t = sb.tools[i];
      t.t += dt;
      if (t.t > 1.2) { t.img.destroy(); sb.tools.splice(i, 1); continue; }
      t.img.setAlpha(t.t < 0.8 ? 1 : 1 - (t.t - 0.8) / 0.4);
    }

    this.updateSkeletonShock(dt, now);
  },

  drawTelegraph(g, t, fill, flashAlpha) {
    const col = t.color;
    const a = flashAlpha > 0 ? flashAlpha : 0.12 + 0.16 * fill;
    if (t.kind === 'circle') {
      g.fillStyle(col, a);
      g.fillCircle(t.x, t.y, t.radius * (flashAlpha > 0 ? 1 : 0.25 + 0.75 * fill));
      g.lineStyle(2, col, 0.85);
      g.strokeCircle(t.x, t.y, t.radius);
    } else if (t.kind === 'sector') {
      const r = flashAlpha > 0 ? t.radius : t.radius * (0.2 + 0.8 * fill);
      g.fillStyle(col, a);
      g.slice(t.x, t.y, r, t.aim - t.arc / 2, t.aim + t.arc / 2, false);
      g.fillPath();
      g.lineStyle(2, col, 0.8);
      g.slice(t.x, t.y, t.radius, t.aim - t.arc / 2, t.aim + t.arc / 2, false);
      g.strokePath();
    } else {
      const ca = Math.cos(t.aim);
      const sa = Math.sin(t.aim);
      const nx = -sa * t.width / 2;
      const ny = ca * t.width / 2;
      const L = flashAlpha > 0 ? t.length : t.length * (0.15 + 0.85 * fill);
      const pts = (len) => [
        { x: t.x + nx, y: t.y + ny }, { x: t.x + ca * len + nx, y: t.y + sa * len + ny },
        { x: t.x + ca * len - nx, y: t.y + sa * len - ny }, { x: t.x - nx, y: t.y - ny }
      ];
      g.fillStyle(col, a);
      g.fillPoints(pts(L), true);
      g.lineStyle(2, col, 0.8);
      g.strokePoints(pts(t.length), true);
    }
  },

  // Anillo que se cierra alrededor del jefe mientras carga un ataque.
  drawChargeRing(boss, k, color, sc = 1) {
    if (!this._sbAir || k >= 1) return;
    const r = (40 - 22 * Math.max(0, k)) * sc;
    this._sbAir.lineStyle(2, color, 0.4 + 0.5 * k);
    this._sbAir.strokeCircle(boss.x, boss.y, r);
  },

  drawSparks(x, y, r, k) {
    const g = this._sbAir;
    if (!g) return;
    g.lineStyle(1.5, 0x67e8f9, 0.6 + 0.4 * Math.random());
    const n = 3 + Math.floor(k * 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const rr = r * (0.6 + Math.random() * 0.6);
      g.beginPath();
      g.moveTo(x + Math.cos(a) * rr * 0.4, y + Math.sin(a) * rr * 0.4);
      g.lineTo(x + Math.cos(a + 0.3) * rr * 0.8 + (Math.random() - 0.5) * 6, y + Math.sin(a + 0.3) * rr * 0.8);
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      g.strokePath();
    }
  },

  // Rayo en zigzag de (x0, y0) a (x1, y1).
  drawBolt(g, x0, y0, x1, y1, alpha) {
    const segs = 9;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const pts = [{ x: x0, y: y0 }];
    for (let i = 1; i < segs; i++) {
      const k = i / segs;
      const off = (Math.random() - 0.5) * 26;
      pts.push({ x: x0 + dx * k + nx * off, y: y0 + dy * k + ny * off });
    }
    pts.push({ x: x1, y: y1 });
    g.lineStyle(6, 0x22d3ee, 0.35 * alpha);
    g.strokePoints(pts, false);
    g.lineStyle(2, 0xecfeff, alpha);
    g.strokePoints(pts, false);
  },

  // ---------------------------------------------------------------------------
  // ESQUELETO (descarga con los pies en un charco)
  // ---------------------------------------------------------------------------
  startSkeletonShock(duration) {
    if (!this._sbSkel) this._sbSkel = this.add.image(0, 0, 'player_skeleton').setVisible(false);
    this._sb.skel = { t: 0, dur: duration };
    this.cameras.main.flash(120, 180, 240, 255, false);
    this.cameras.main.shake(200, 0.01);
  },

  updateSkeletonShock(dt, now) {
    const s = this._sb && this._sb.skel;
    if (!s) return;
    s.t += dt;
    if (s.t >= s.dur) { this.endSkeletonShock(); return; }
    // Parpadeo de dibujos animados: jugador / esqueleto, unas 14 veces por segundo.
    const bones = Math.floor(s.t * 14) % 2 === 0;
    this._sbSkel.setVisible(bones).setPosition(this.player.x, this.player.y).setDepth(this.player.depth + 1)
      .setFlipX(this.player.flipX);
    this.player.setVisible(!bones);
    // Chispas alrededor
    this.drawSparks(this.player.x, this.player.y, 22, 1);
  },

  endSkeletonShock() {
    if (this._sb) this._sb.skel = null;
    if (this._sbSkel) this._sbSkel.setVisible(false);
    if (this.player) this.player.setVisible(true);
  }
};
