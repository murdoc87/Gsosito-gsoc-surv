// @ts-nocheck
// JEFES DEL TURNO DE TARDE: Técnico de limpieza, Rabito (mini-jefes) y Personal de mantenimiento
// (jefe final). Ajustes en data/shiftBosses.js; gráficos provisionales en js/shiftBossTextures.js.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// Cómo funcionan (igual para los tres):
//   updateShiftBossAI()  (desde updateEnemies) se mueve hacia ti y, tras un descanso, lanza el
//                        siguiente ataque de su rotación. Al 50 % de vida pasa a la fase 2.
//   updateShiftBossFx()  (desde update) avanza los avisos del suelo (zonas que se iluminan antes
//                        de golpear), rayos, las bombas de Rabito, la barrera y el esqueleto.
// Los ataques que golpean una zona siempre avisan antes (zona roja/azul en el suelo).
import Phaser from '../../phaser.js?v=123';
import { AudioSys } from '../../audio.js?v=123';
import { SHIFT_BOSSES } from '../../data/shiftBosses.js?v=123';
import { getShiftToughness } from '../../data/shifts/index.js?v=123';
import { getWorldEntityDepth, getEnemyDepth, WORLD_BASE_DEPTH, WORLD_Y_SPAN } from '../../utils.js?v=123';

const GROUND_DEPTH = WORLD_BASE_DEPTH - 6;       // avisos: bajo los personajes
const AIR_DEPTH = getWorldEntityDepth(0, 10500); // rayos, barrera: sobre los personajes
// Contornos de los avisos: por encima de TODO el mundo (enemigos incluidos), bajo el HUD.
const OVER_DEPTH = getWorldEntityDepth(WORLD_Y_SPAN, 20000);
const SHOCK_COLOR = 0xfacc15; // descarga del Técnico de limpieza
const TAU = Math.PI * 2;
const SCRAP_KEYS = ['scrap_nut', 'scrap_bolt', 'scrap_gear', 'scrap_plate', 'scrap_hubcap'];
// Bandera de España para la trayectoria de la embestida: rojo, amarillo (el doble de ancho) y rojo.
const FLAG_BANDS = [[-0.5, -0.25, 0xc60b1e], [-0.25, 0.25, 0xffc400], [0.25, 0.5, 0xc60b1e]];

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
    // Con imagen de 3 poses (cfg.sprite), se anima como el Inspector; si no, el gráfico provisional.
    const useSprite = Boolean(cfg.sprite && this.hasValidTexture(cfg.sprite.texture) && this.textures.get(cfg.sprite.texture).has('front'));
    const boss = useSprite
      ? this.enemies.create(pos.x, pos.y, cfg.sprite.texture, 'front')
      : this.enemies.create(pos.x, pos.y, cfg.texture);
    boss.setDepth(getEnemyDepth({ y: pos.y }, true));
    if (!useSprite) {
      // Círculo de colisión en los pies (medidas del dibujo sin escalar: Arcade lo escala con el sprite).
      const r = cfg.bodyRadius;
      boss.body.setCircle(r, boss.width / 2 - r, boss.height - 2 * r - 4);
      boss.setScale(cfg.scale || 1);
    }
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
      scale: useSprite ? (cfg.sprite.fxScale || 1) : (cfg.scale || 1),
      facingLeftByDefault: false,
      orbCd: 0,
      ai: { phase: 1, action: null, gap: 1.6, index: 0, walkT: 0 }
    });
    this.ensureShiftBossFx();
    if (useSprite) {
      // Marioneta (systems/puppet.js): el sprite con física queda invisible y se ve la imagen que lo
      // sigue. Colisión: círculo a la altura de cadera y piernas, como el Inspector.
      const eData = boss.getData('enemy');
      const fw = boss.frame.width;
      const fh = boss.frame.height;
      const r = Math.round(fh * (cfg.sprite.bodyRadius || 0.2));
      const img = this.setupBossPuppet(boss, eData, cfg.sprite.texture, true, {
        scale: 1,
        bodyCircle: [r, Math.round(fw / 2 - r), Math.round(fh * 0.72 - r)]
      });
      eData.puppet = img;
      // Barrera en la mano (ver updateShiftBossPuppets).
      const hb = cfg.sprite.heldBarrier;
      const held = hb ? this.add.image(boss.x, boss.y, 'boss_barrier_arm').setOrigin(0.03, 0.5) : null;
      this._sb.puppets.push({ boss, img, held, hb });
    }
    this.lastHitBossSprite = boss;
    AudioSys.hordeAlert();
    this.addFloatingText(this.player.x, this.player.y - 38, cfg.announce, '#facc15');
    return boss;
  },

  ensureShiftBossFx() {
    if (this._sb) return;
    this._sb = { tele: [], bolts: [], drops: [], swings: [], tools: [], puppets: [], rings: [], skel: null };
    this._sbGround = this.add.graphics().setDepth(GROUND_DEPTH);
    this._sbAir = this.add.graphics().setDepth(AIR_DEPTH);
    this._sbOver = this.add.graphics().setDepth(OVER_DEPTH);
    this._sbArm = this.add.image(0, 0, 'boss_barrier_arm').setOrigin(0.03, 0.5).setDepth(AIR_DEPTH - 1).setVisible(false);
  },

  // Al empezar o terminar la partida: quita avisos, rayos, esqueleto...
  clearShiftBossEffects() {
    if (!this._sb) return;
    const sb = this._sb;
    sb.tools.forEach(t => t.img && t.img.destroy());
    sb.tele.forEach(t => { if (t.bucket?.img) t.bucket.img.destroy(); if (t.bomb?.img) t.bomb.img.destroy(); });
    sb.puppets.forEach(p => { if (p.img) p.img.destroy(); if (p.held) p.held.destroy(); });
    sb.puppets.length = 0;
    sb.tele.length = 0; sb.bolts.length = 0; sb.drops.length = 0; sb.rings.length = 0;
    sb.swings.forEach(w => { if (w.hand) w.hand.owner.swinging = false; });
    sb.swings.length = 0; sb.tools.length = 0;
    this.endSkeletonShock();
    this._sbGround.clear();
    this._sbAir.clear();
    this._sbOver.clear();
    this._sbArm.setVisible(false);
  },

  // Si lo aturden, cancela el ataque en curso (las zonas ya marcadas siguen).
  cancelShiftBossAction(boss, eData) {
    const ai = eData.ai;
    if (!ai || !ai.action) return;
    if (ai.action.type === 'bull') eData.damage = eData.baseDamage;
    // La descarga cancelada no deja su círculo de aviso.
    if (ai.action.tele && this._sb) {
      const i = this._sb.tele.indexOf(ai.action.tele);
      if (i >= 0) this._sb.tele.splice(i, 1);
    }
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
      this.bossSay(boss, '🔥 ¡SE HA CABREADO!', '#f87171');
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
      // Frases mientras camina (cfg.quips.walking): se prueba una vez por segundo.
      if (cfg.quips?.walking) {
        ai.quipT = (ai.quipT || 0) + dt;
        if (ai.quipT >= 1) { ai.quipT = 0; this.shiftBossQuip(boss, eData, cfg); }
      }
      ai.gap -= dt;
      if (ai.gap <= 0 && dist < 560) {
        const list = cfg.rotation[ph];
        let type;
        // Ataque raro (cfg.rare) cuando le toca; si no, el siguiente de la rotación.
        const rareDue = cfg.rare && this.elapsedTime >= (ai.rareAt ??= this.elapsedTime + cfg.rare.first);
        // minMissing: si aún no le falta tanta vida, lo deja para dentro de unos segundos.
        if (rareDue && cfg.rare.minMissing && eData.hp > eData.maxHp * (1 - cfg.rare.minMissing)) {
          ai.rareAt = this.elapsedTime + 4;
          type = list[ai.index++ % list.length];
        } else if (rareDue) {
          type = cfg.rare.type;
          const [mn, mx] = pick(cfg.rare.every, ph);
          ai.rareAt = this.elapsedTime + Phaser.Math.FloatBetween(mn, mx);
        } else {
          type = list[ai.index++ % list.length];
        }
        ai.action = { type, t: 0, step: 0, aim: Math.atan2(dy, dx) };
        boss.setVelocity(0, 0);
        // Frase antes del ataque (si sus ataques no dicen nada; si no, las dice mientras camina).
        if (type !== 'summon' && !cfg.quips?.walking) this.shiftBossQuip(boss, eData, cfg);
      }
    }

    // Balanceo al andar (los gráficos provisionales no tienen animación). Con marioneta, la anima
    // updateShiftBossPuppets().
    const moving = Math.abs(boss.body.velocity.x) + Math.abs(boss.body.velocity.y) > 5;
    ai.moving = moving;
    if (eData.puppet) {
      if (cfg.waterTrail) this.dropWaterTrail(boss, eData, cfg.sprite.footY ?? cfg.footY * eData.scale, this.shiftTrailOpts(cfg));
      return;
    }
    ai.walkT += dt * (moving ? 9 : 2);
    boss.setRotation(Math.sin(ai.walkT) * (moving ? 0.06 : 0.015));
    if (!ai.action || ai.action.type !== 'bull') boss.setFlipX(dx < 0);

    // El técnico de limpieza también va fregando.
    if (cfg.waterTrail) this.dropWaterTrail(boss, eData, cfg.footY * eData.scale, this.shiftTrailOpts(cfg));
  },

  // Frase antes de atacar (cfg.quips), con probabilidad y un tiempo mínimo entre frases.
  shiftBossQuip(boss, eData, cfg) {
    const q = cfg.quips;
    if (!q) return;
    if ((eData.quipAt ?? -99) + q.cooldown > this.elapsedTime || Math.random() > q.chance) return;
    eData.quipAt = this.elapsedTime;
    const line = q.lines[Math.floor(Math.random() * q.lines.length)];
    this.bossSay(boss, `💬 ${line}`, '#f59e0b');
  },

  shiftTrailOpts(cfg) {
    return typeof cfg.waterTrail === 'object' ? cfg.waterTrail : null;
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
        this.bossSay(boss, '🪣 ¡CUBO VA!', '#93c5fd');
        return end();
      }
      case 'bucket': {
        const c = cfg.bucket;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, '💦 ¡LIMPIESA!', '#93c5fd');
        }
        this.drawChargeRing(boss, a.t / c.charge, 0x60a5fa, sc);
        if (a.t < c.charge) return;
        const n = between(c.count, ph);
        const warn = pick(c.warn, ph);
        const sx = boss.x;
        const sy = boss.y - 24 * sc;
        for (let i = 0; i < n; i++) {
          // El primero, a tus pies; los demás, cerca.
          const ang = Math.random() * TAU;
          const d = i === 0 ? 0 : between(c.spread, ph);
          const img = this.add.image(sx, sy, 'bucket_pail').setDepth(AIR_DEPTH).setScale(1.7);
          this.addShiftTelegraph({
            kind: 'circle', x: this.player.x + Math.cos(ang) * d, y: this.player.y + 14 + Math.sin(ang) * d,
            radius: c.radius, warn: warn + i * 0.15, color: 0x3b82f6, owner: null,
            damage: dmg(c.damageMult), source: src,
            bucket: { sx, sy, img, scale: c.puddleScale, life: c.puddleLife }
          });
        }
        if (eData.puppet) this.puppetPop(eData);
        AudioSys.sawShoot();
        return end();
      }
      case 'vitamin': {
        const c = cfg.vitamin;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, '🍊 ¡VITAMINA!', '#fb923c');
        }
        this.drawChargeRing(boss, a.t / c.charge, 0xf97316, sc);
        if (a.t < c.charge) return;
        this.healShiftBoss(boss, eData, c);
        return end();
      }
      case 'shock': {
        const c = cfg.shock;
        const charge = pick(c.charge, ph);
        if (a.step === 0) {
          a.step = 1;
          AudioSys.tamperZap();
          this.bossSay(boss, '📱 «Cargar móvil, ¿sí?»', '#facc15');
          // Área de la descarga: círculo amarillo alrededor de él que se va llenando.
          a.tele = { kind: 'circle', x: boss.x, y: boss.y + 12, radius: c.range, warn: charge, color: SHOCK_COLOR, owner: boss, damage: 0, visualOnly: true };
          this.addShiftTelegraph(a.tele);
        }
        this.drawSparks(boss.x, boss.y, 26 * sc, a.t / charge);
        if (a.t < charge) return;
        const px = this.player.x;
        const py = this.player.y;
        // Rayos por todo el círculo (se ve el área que ha electrificado)
        for (let i = 0; i < 7; i++) {
          const ang = a.aim + (i / 7) * TAU + (Math.random() - 0.5) * 0.4;
          const d = c.range * (0.65 + Math.random() * 0.35);
          this._sb.bolts.push({ x0: boss.x, y0: boss.y, x1: boss.x + Math.cos(ang) * d, y1: boss.y + 12 + Math.sin(ang) * d, t: 0, dur: 0.3 });
        }
        if (this.isPlayerInTelegraph(a.tele)) {
          this._sb.bolts.push({ x0: boss.x + 14 * sc, y0: boss.y - 10 * sc, x1: px, y1: py, t: 0, dur: 0.4 });
          const wet = Boolean(this.playerIsWet);
          const hit = this.damagePlayer(dmg(c.damageMult) * (wet ? c.wetMult : 1), { source: src, color: '#facc15' });
          if (hit && wet) {
            this.startSkeletonShock(c.skeleton);
            this.addFloatingText(px, py - 40, '⚡ ¡ELECTROCUTADO! ×2', '#facc15');
          }
        }
        this.cameras.main.flash(90, 255, 240, 150, false);
        AudioSys.tamperZap();
        return end();
      }

      // --- RABITO ---------------------------------------------------------------
      case 'scrap': {
        const c = cfg.scrap;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, '🔘 ¡DALE AL BOTONCITO!!', '#fbbf24');
        }
        this.drawChargeRing(boss, a.t / c.charge, 0xf59e0b, sc);
        if (a.t < c.charge) return;
        const n = between(c.count, ph);
        const spread = pick(c.spread, ph);
        const base = toPlayer();
        for (let i = 0; i < n; i++) {
          const ang = base + (i / (n - 1) - 0.5) * spread + (Math.random() - 0.5) * 0.12;
          this.spawnEnemyProjectile(boss.x + Math.cos(ang) * 26 * sc, boss.y + Math.sin(ang) * 26 * sc, SCRAP_KEYS[i % SCRAP_KEYS.length], ang, between(c.speed, ph), dmg(c.damageMult), c.lifeMs, {
            depth: getEnemyDepth(boss, true) + 2, bodyCircle: [5, 1, 1], angularVelocity: 520
          });
        }
        if (eData.puppet) this.puppetPop(eData);
        AudioSys.sawShoot();
        return end();
      }
      case 'bombs': {
        // ¡VIVA ESPAÑA!: áreas rojas que parpadean y, a los 3 s, bombas con la bandera.
        const c = cfg.bombs;
        if (a.step === 0) {
          a.step = 1;
          const n = between(c.count, ph);
          for (let i = 0; i < n; i++) {
            const ang = Math.random() * TAU;
            const d = i === 0 ? 0 : 50 + Math.random() * c.spread;
            const x = this.player.x + Math.cos(ang) * d;
            const y = this.player.y + 12 + Math.sin(ang) * d;
            const img = this.add.image(x, y, 'flag_bomb').setScale(1.6).setVisible(false).setDepth(AIR_DEPTH - 2);
            this.addShiftTelegraph({
              kind: 'circle', x, y, radius: c.radius, warn: c.warn + i * c.stagger, color: 0xdc2626, owner: null,
              damage: dmg(c.damageMult), source: src, blink: true, bomb: { img, fall: c.fall }
            });
          }
          this.bossSay(boss, '🇪🇸 ¡VIVA ESPAÑA!', '#facc15');
          if (eData.puppet) this.puppetPop(eData);
          AudioSys.evacuationSiren();
        }
        if (a.t < 0.6) return;
        return end();
      }
      case 'bull': {
        const c = cfg.bull;
        const warn = pick(c.warn, ph);
        const len = c.speed * c.duration;
        if (a.step === 0) {
          a.step = 1;
          a.aim = toPlayer();
          // Trayectoria marcada con la bandera de España.
          this.addShiftTelegraph({ kind: 'line', x: boss.x, y: boss.y, aim: a.aim, length: len, width: cfg.bodyRadius * 2 * sc + 18, warn, color: 0xc60b1e, flag: true, owner: boss, damage: 0, visualOnly: true });
        }
        if (a.step === 1) {
          boss.setVelocity(0, 0);
          boss.setFlipX(Math.cos(a.aim) < 0);
          if (a.t < warn) return;
          a.step = 2;
          a.t = 0;
          eData.damage = dmg(c.damageMult);
          this.bossSay(boss, '🐂 ¡EH, TORO!!', '#f87171');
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
        if (a.step === 0 && a.t >= c.charge) { a.step = 1; this.bossSay(boss, '🇪🇸 ¡VIVA LA CHATARRA!', '#facc15'); }
        const fired = a.step - 1;
        if (a.step >= 1 && fired < c.pulses && a.t >= c.charge + fired * c.gap) {
          const off = fired * (Math.PI / c.count);
          for (let i = 0; i < c.count; i++) {
            const ang = off + (i / c.count) * TAU;
            this.spawnEnemyProjectile(boss.x + Math.cos(ang) * 26 * sc, boss.y + Math.sin(ang) * 26 * sc, SCRAP_KEYS[(i + fired) % SCRAP_KEYS.length], ang, c.speed, dmg(c.damageMult), 3000, {
              depth: getEnemyDepth(boss, true) + 2, bodyCircle: [5, 1, 1], angularVelocity: 480
            });
          }
          AudioSys.sawShoot();
          a.step++;
        }
        if (a.step - 1 >= c.pulses) return end();
        return;
      }

      // --- TÉCNICO OWLEN ---------------------------------------------------------
      case 'cable': {
        const c = cfg.cable;
        const warn = pick(c.warn, ph);
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, '🔌 ¡Tirando cable!', '#facc15');
          const n = between(c.count, ph);
          const spread = pick(c.spread, ph);
          const base = toPlayer();
          for (let i = 0; i < n; i++) {
            const aim = base + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0);
            this.addShiftTelegraph({ kind: 'line', x: boss.x, y: boss.y + 10, aim, length: c.length, width: c.width, warn, color: 0xfacc15, owner: boss, damage: dmg(c.damageMult), source: src, zap: true });
          }
        }
        if (a.t < warn + 0.2) return;
        return end();
      }
      case 'sensors': {
        const c = cfg.sensors;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, '📡 Instalando detectores', '#f87171');
          const n = between(c.count, ph);
          const warn = pick(c.warn, ph);
          for (let i = 0; i < n; i++) {
            const ang = Math.random() * TAU;
            const d = i === 0 ? 0 : 50 + Math.random() * c.spread;
            this.addShiftTelegraph({ kind: 'circle', x: this.player.x + Math.cos(ang) * d, y: this.player.y + 12 + Math.sin(ang) * d, radius: c.radius, warn: warn + i * c.stagger, color: 0xef4444, owner: null, damage: dmg(c.damageMult), source: src, alarm: true });
          }
          if (eData.puppet) this.puppetPop(eData);
        }
        if (a.t < 0.5) return;
        return end();
      }
      case 'megaphone': {
        const c = cfg.megaphone;
        const warn = pick(c.warn, ph);
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, '📢 ¡Prueba de megafonía!', '#fb923c');
          this.addShiftTelegraph({ kind: 'circle', x: boss.x, y: boss.y + 12, radius: c.radius, warn, color: 0xf97316, owner: boss, damage: dmg(c.damageMult), source: src, push: { speed: c.push, time: c.pushTime } });
        }
        if (a.t < warn + 0.25) return;
        return end();
      }
      case 'level3': {
        const c = cfg.level3;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, '🛠️ ¡ASISTENCIA TÉCNICA NIVEL 3!', '#facc15');
          this.cameras.main.shake(220, 0.006);
          AudioSys.hordeAlert();
          this.spawnLevel3Grid(c);
        }
        if (a.t < c.warn + 0.3) return;
        return end();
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
          this.bossSay(boss, '🔧 ¡ORDEN DE TRABAJO!', '#fca5a5');
        }
        if (a.t < 0.5) return;
        return end();
      }
      case 'summon': {
        const c = cfg.summon;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, '📣 ¡EMPRESA MANTENEDORA!', '#f87171');
          this.cameras.main.shake(180, 0.006);
          AudioSys.hordeAlert();
        }
        this.drawChargeRing(boss, a.t / c.charge, 0xf97316, sc);
        if (a.t < c.charge) return;
        const n = between(c.count, ph);
        const off = Math.random() * TAU;
        for (let i = 0; i < n; i++) {
          const ang = off + (i / n) * TAU;
          const d = between(c.radius, ph);
          this.spawnEnemy(false, false, boss.x + Math.cos(ang) * d, boss.y + Math.sin(ang) * d, 1, { forceType: c.type, noGolden: true });
        }
        if (eData.puppet) this.puppetPop(eData);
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
  //      owner (si muere antes, se cancela), damage, source, puddle, tool, swing, thrust, visualOnly,
//      blink (parpadea), bomb ({ img, fall }: bomba de Rabito que cae y explota) }
  addShiftTelegraph(t) {
    this.ensureShiftBossFx();
    t.t = 0;
    t.flash = 0;
    this._sb.tele.push(t);
  },

  // ¿El jugador (sus pies) está dentro de la zona?
  isPlayerInTelegraph(t) {
    return this.isPointInTelegraph(t, this.player.x, this.player.y + 12, 10);
  },

  // ¿El punto (px, py), con radio pr, toca la zona del aviso?
  isPointInTelegraph(t, px, py, pr) {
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
    // Técnico Owlen
    if (t.zap) {
      this._sb.bolts.push({ x0: t.x, y0: t.y, x1: t.x + Math.cos(t.aim) * t.length, y1: t.y + Math.sin(t.aim) * t.length, t: 0, dur: 0.3 });
      AudioSys.tamperZap();
    }
    if (t.alarm) {
      this._sb.rings.push({ x: t.x, y: t.y, r0: t.radius * 0.4, r1: t.radius * 1.25, t: 0, dur: 0.3, color: 0xef4444 });
      AudioSys.voceoPulse();
    }
    if (t.push) {
      this._sb.rings.push({ x: t.x, y: t.y, r0: 20, r1: t.radius * 1.15, t: 0, dur: 0.35, color: 0xf97316 });
      AudioSys.voceoPulse();
      if (this.isPlayerInTelegraph(t)) {
        const dx = this.player.x - t.x;
        const dy = this.player.y + 12 - t.y;
        const len = Math.hypot(dx, dy) || 1;
        const st = this.player.getData('stats');
        if (st) st.knockback = { vx: (dx / len) * t.push.speed, vy: (dy / len) * t.push.speed, t: t.push.time };
      }
    }
    if (t.paralyze) {
      if (this.isPlayerInTelegraph(t)) this.paralyzePlayer(t.paralyze);
      return;
    }
    if (t.bucket) {
      // Cubo de agua: cae, salpica, deja un charco grande y hace daño si estás dentro.
      if (t.bucket.img) { t.bucket.img.destroy(); t.bucket.img = null; }
      this.spawnPuddle(t.x, t.y, { scale: t.bucket.scale, life: t.bucket.life });
      this.cameras.main.shake(90, 0.005);
      AudioSys.voceoPulse();
      if (t.damage > 0 && this.isPlayerInTelegraph(t)) this.damagePlayer(t.damage, { source: t.source, color: '#93c5fd' });
      return;
    }
    if (t.puddle) {
      this.spawnPuddle(t.x, t.y, { scale: 1.9, life: 7 });
      return;
    }
    if (t.bomb) {
      // Bomba de Rabito: explota al tocar el suelo (el daño, abajo, como los demás avisos).
      if (t.bomb.img) { t.bomb.img.destroy(); t.bomb.img = null; }
      this._sb.rings.push({ x: t.x, y: t.y, r0: 8, r1: t.radius * 1.3, t: 0, dur: 0.35, color: 0xffc400 });
      this._sb.rings.push({ x: t.x, y: t.y, r0: 4, r1: t.radius * 0.9, t: 0, dur: 0.28, color: 0xc60b1e });
      this.cameras.main.shake(110, 0.007);
      AudioSys.bombExplosion();
    }
    const sc = t.owner?.getData('enemy')?.scale || 1;
    // Si lleva la barrera en la mano (heldBarrier), el golpe sale de su mano y con su grosor.
    const od = t.owner?.getData('enemy');
    const hand = od?.handX != null ? { x: od.handX, y: od.handY, thick: SHIFT_BOSSES[od.shiftBoss]?.sprite?.heldBarrier?.thickness, owner: od } : null;
    const ox = hand ? hand.x : (t.swing ? (t.owner?.x ?? t.x) : t.x);
    const oy = hand ? hand.y : (t.swing ? (t.owner?.y ?? t.y) : t.y);
    if (t.swing) this._sb.swings.push({ sc, hand, x: ox, y: oy, kind: 'swing', from: t.aim - t.arc / 2, to: t.aim + t.arc / 2, len: t.radius, t: 0, dur: 0.18 });
    if (t.thrust) this._sb.swings.push({ sc, hand, x: ox, y: oy, kind: 'thrust', from: t.aim, to: t.aim, len: t.length, t: 0, dur: 0.22 });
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
    this._sbOver.clear();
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
      // Cubo en el aire: parábola desde el jefe hasta el centro del aviso, girando.
      if (t.bucket?.img) {
        const k = Math.min(1, t.t / t.warn);
        t.bucket.img
          .setPosition(t.bucket.sx + (t.x - t.bucket.sx) * k, t.bucket.sy + (t.y - 10 - t.bucket.sy) * k - Math.sin(k * Math.PI) * 120)
          .setRotation(k * TAU * 1.5);
      }
      // Bomba de Rabito: cae en vertical desde arriba durante los últimos `fall` segundos.
      if (t.bomb?.img) {
        const left = t.warn - t.t;
        if (left <= t.bomb.fall) {
          const k = 1 - Math.max(0, left) / t.bomb.fall;
          t.bomb.img.setVisible(true).setPosition(t.x, t.y - 14 - (1 - k * k) * 320);
        }
      }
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

    // Rayos
    for (let i = sb.bolts.length - 1; i >= 0; i--) {
      const b = sb.bolts[i];
      b.t += dt;
      if (b.t >= b.dur) { sb.bolts.splice(i, 1); continue; }
      this.drawBolt(gA, b.x0, b.y0, b.x1, b.y1, 1 - b.t / b.dur);
    }

    // Barrera: barrido o estocada (una a la vez). Si sale de la mano del jefe (s.hand), mientras
    // dura se esconde la que lleva en la mano y al acabar vuelve a ella sin desvanecerse.
    let armShown = false;
    for (let i = sb.swings.length - 1; i >= 0; i--) {
      const s = sb.swings[i];
      s.t += dt;
      const tail = s.hand ? 0.06 : 0.12;
      if (s.t >= s.dur + tail) {
        if (s.hand) s.hand.owner.swinging = false;
        sb.swings.splice(i, 1);
        continue;
      }
      if (armShown) continue;
      armShown = true;
      if (s.hand) s.hand.owner.swinging = true;
      const k = Math.min(1, s.t / s.dur);
      const ease = 1 - (1 - k) * (1 - k);
      const ang = s.from + (s.to - s.from) * ease;
      const len = s.kind === 'thrust' ? s.len * (0.35 + 0.65 * ease) : s.len;
      const ax = s.x;
      const ay = s.hand ? s.y : s.y - 6 * s.sc;
      this._sbArm.setVisible(true).setPosition(ax, ay).setRotation(ang).setScale(len / this._sbArm.width, s.hand?.thick ?? 1.4 * s.sc)
        .setAlpha(!s.hand && s.t > s.dur ? 1 - (s.t - s.dur) / 0.12 : 1);
      if (s.kind === 'swing') {
        // Estela del barrido
        gA.lineStyle(10, 0xfecaca, 0.25 * (1 - k));
        gA.beginPath();
        gA.arc(ax, ay, len * 0.85, s.from, ang, false);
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

    // Ondas que se expanden (alarma de detector, megafonía)
    for (let i = sb.rings.length - 1; i >= 0; i--) {
      const r = sb.rings[i];
      r.t += dt;
      if (r.t >= r.dur) { sb.rings.splice(i, 1); continue; }
      const k = r.t / r.dur;
      gA.lineStyle(5 * (1 - k) + 1, r.color, 0.9 * (1 - k));
      gA.strokeCircle(r.x, r.y, r.r0 + (r.r1 - r.r0) * k);
      gA.lineStyle(2, 0xffffff, 0.7 * (1 - k));
      gA.strokeCircle(r.x, r.y, (r.r0 + (r.r1 - r.r0) * k) * 0.8);
    }

    // Jugador paralizado: chispas amarillas a su alrededor
    const pst = this.player?.getData('stats');
    if (pst && pst.paralyzeTimer > 0) this.drawSparks(this.player.x, this.player.y, 24, 1);

    this.updateShiftBossPuppets(dt, now);
    this.updateSkeletonShock(dt, now);
  },

  // ¡VITAMINA!: se cura c.healPct de la vida máxima, con mandarinas saltando y sonido curativo.
  healShiftBoss(boss, eData, c) {
    const heal = Math.round(eData.maxHp * c.healPct);
    eData.hp = Math.min(eData.maxHp, eData.hp + heal);
    if (eData.puppet) this.puppetPop(eData, 0.25);
    AudioSys.bossHeal();
    this._sb.rings.push({ x: boss.x, y: boss.y, r0: 18, r1: 90, t: 0, dur: 0.45, color: 0x4ade80 });
    this.addFloatingText(boss.x, boss.y - boss.displayHeight / 2 - 16, `+${heal} 💚`, '#4ade80');
    // Mandarinas: saltan hacia arriba en abanico, caen girando y se desvanecen.
    for (let i = 0; i < c.particles; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const d = 40 + Math.random() * 70;
      const img = this.add.image(boss.x, boss.y - 10, 'mandarin').setDepth(AIR_DEPTH).setScale(1.4 + Math.random() * 0.6);
      const tx = boss.x + Math.cos(ang) * d;
      const peak = boss.y - 10 + Math.sin(ang) * d;
      this.tweens.add({ targets: img, x: tx, duration: 700, ease: 'Sine.easeOut' });
      this.tweens.add({ targets: img, y: peak, duration: 320, ease: 'Quad.easeOut', onComplete: () => {
        this.tweens.add({ targets: img, y: peak + 50 + Math.random() * 30, alpha: 0, duration: 420, ease: 'Quad.easeIn', onComplete: () => img.destroy() });
      } });
      this.tweens.add({ targets: img, angle: (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 360), duration: 740 });
    }
  },

  // Asistencia técnica Nivel 3: rejilla de círculos amarillos alrededor del jugador. El que tiene
  // debajo siempre está; de los de alrededor quita algunos al azar (gapChance) y deja siempre 2
  // huecos a un paso, para que se pueda escapar.
  spawnLevel3Grid(c) {
    const px = this.player.x;
    const py = this.player.y + 12;
    const ox = (Math.random() - 0.5) * c.spacing * 0.5;
    const oy = (Math.random() - 0.5) * c.spacing * 0.5;
    const cells = [];
    for (let i = 0; i < c.cols; i++) {
      for (let j = 0; j < c.rows; j++) {
        const x = px + ox + (i - (c.cols - 1) / 2) * c.spacing;
        const y = py + oy + (j - (c.rows - 1) / 2) * c.spacing * 0.8;
        cells.push({ x, y, d: Math.hypot(x - px, y - py), gap: Math.random() < c.gapChance });
      }
    }
    cells.sort((a, b) => a.d - b.d);
    cells[0].gap = false;
    const near = Phaser.Utils.Array.Shuffle(cells.filter(cell => cell.d > c.radius && cell.d < c.spacing * 1.6));
    near.slice(0, 2).forEach(cell => { cell.gap = true; });
    cells.forEach(cell => {
      if (cell.gap) return;
      this.addShiftTelegraph({ kind: 'circle', x: cell.x, y: cell.y, radius: c.radius, warn: c.warn, color: 0xfacc15, owner: null, damage: 0, paralyze: c.paralyze });
    });
  },

  // El jugador se queda paralizado `secs` segundos (ver updatePlayer y updatePlayerWeapons).
  paralyzePlayer(secs) {
    const st = this.player.getData('stats');
    if (!st || this._debugGod) return;
    if (!(st.paralyzeTimer > 0)) {
      this.addFloatingText(this.player.x, this.player.y - 36, '⚡ ¡PARALIZADO!', '#facc15');
      this.cameras.main.shake(160, 0.008);
      AudioSys.tamperZap();
    }
    st.paralyzeTimer = Math.max(st.paralyzeTimer || 0, secs);
  },

  drawTelegraph(g, t, fill, flashAlpha) {
    const col = t.color;
    // blink: parpadea (cada vez más deprisa) hasta que golpea.
    const blink = t.blink && flashAlpha <= 0 ? 0.45 + 0.55 * Math.abs(Math.sin((this.time.now / 1000) * (6 + 10 * fill))) : 1;
    const a = flashAlpha > 0 ? flashAlpha : (0.12 + 0.16 * fill) * blink;
    // El contorno va en la capa de encima (se ve aunque haya enemigos encima del aviso).
    this.strokeTelegraphOver(t, fill, flashAlpha);
    if (t.kind === 'circle') {
      g.fillStyle(col, a);
      g.fillCircle(t.x, t.y, t.radius * (flashAlpha > 0 ? 1 : 0.25 + 0.75 * fill));
    } else if (t.kind === 'sector') {
      const r = flashAlpha > 0 ? t.radius : t.radius * (0.2 + 0.8 * fill);
      g.fillStyle(col, a);
      g.slice(t.x, t.y, r, t.aim - t.arc / 2, t.aim + t.arc / 2, false);
      g.fillPath();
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
      if (t.flag) {
        // Bandera de España: tres franjas a lo largo de la trayectoria (más opaca que los otros avisos).
        const fa = flashAlpha > 0 ? flashAlpha : 0.3 + 0.35 * fill;
        const band = (w0, w1, len) => [
          { x: t.x - sa * t.width * w0, y: t.y + ca * t.width * w0 },
          { x: t.x + ca * len - sa * t.width * w0, y: t.y + sa * len + ca * t.width * w0 },
          { x: t.x + ca * len - sa * t.width * w1, y: t.y + sa * len + ca * t.width * w1 },
          { x: t.x - sa * t.width * w1, y: t.y + ca * t.width * w1 }
        ];
        FLAG_BANDS.forEach(([w0, w1, c]) => {
          g.fillStyle(c, 0.16);
          g.fillPoints(band(w0, w1, t.length), true);
          g.fillStyle(c, fa);
          g.fillPoints(band(w0, w1, L), true);
        });
        return;
      }
      g.fillStyle(col, a);
      g.fillPoints(pts(L), true);
    }
  },

  // Contorno del aviso en la capa de encima: grueso y, en el último 30 % (cuando va a golpear),
  // parpadea entre blanco y su color.
  strokeTelegraphOver(t, fill, flashAlpha) {
    const g = this._sbOver;
    if (!g) return;
    let col = t.color;
    let alpha = 0.9;
    let width = 3;
    if (flashAlpha > 0) {
      alpha = Math.min(1, flashAlpha * 1.6);
    } else if (fill > 0.7) {
      width = 4;
      if (Math.floor(this.time.now / 70) % 2 === 0) col = 0xffffff;
    }
    // Sombra oscura debajo para que destaque sobre cualquier suelo
    const draw = (w, c, al) => {
      g.lineStyle(w, c, al);
      if (t.kind === 'circle') {
        g.strokeCircle(t.x, t.y, t.radius);
      } else if (t.kind === 'sector') {
        g.slice(t.x, t.y, t.radius, t.aim - t.arc / 2, t.aim + t.arc / 2, false);
        g.strokePath();
      } else {
        const ca = Math.cos(t.aim);
        const sa = Math.sin(t.aim);
        const nx = -sa * t.width / 2;
        const ny = ca * t.width / 2;
        g.strokePoints([
          { x: t.x + nx, y: t.y + ny }, { x: t.x + ca * t.length + nx, y: t.y + sa * t.length + ny },
          { x: t.x + ca * t.length - nx, y: t.y + sa * t.length - ny }, { x: t.x - nx, y: t.y - ny }
        ], true);
      }
    };
    draw(width + 3, 0x000000, 0.45 * alpha);
    draw(width, col, alpha);
  },


  // Marionetas de los jefes con imagen de 3 poses (Rabito): cada frame, también si está aturdido.
  // Si el jefe muere, se quita la suya; en la sala CRA se ocultan.
  updateShiftBossPuppets(dt, now) {
    const list = this._sb?.puppets;
    if (!list) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      const boss = p.boss;
      if (!boss.scene || !boss.body || !p.img.scene) {
        if (p.img.scene) p.img.destroy();
        if (p.held?.scene) p.held.destroy();
        list.splice(i, 1);
        continue;
      }
      p.img.setVisible(boss.active && !this.inCraDimension);
      if (p.held) p.held.setVisible(false);
      const eData = boss.getData('enemy');
      if (!boss.active || !eData) continue;
      const cfg = SHIFT_BOSSES[eData.shiftBoss];
      const ai = eData.ai;
      const a = ai.action;
      let look = { dx: this.player.x - boss.x, dy: this.player.y - boss.y };
      let mode = ai.moving ? 'walk' : 'idle';
      const opts = { fast: ai.phase === 2 };
      if (eData.stunTimer > 0) {
        mode = 'stunned';
      } else if (a && a.type === 'bull') {
        look = { dx: Math.cos(a.aim), dy: Math.sin(a.aim) };
        if (a.step >= 2) {
          mode = 'dash';
          opts.dashDir = Math.abs(look.dx) > 0.3 ? Math.sign(look.dx) : 0;
        } else {
          mode = 'charge';
          opts.chargeK = a.t / Math.max(0.01, pick(cfg.bull.warn, ai.phase === 2 ? 1 : 0));
        }
      } else if (a && cfg[a.type]?.charge && a.t < cfg[a.type].charge) {
        mode = 'charge';
        opts.chargeK = a.t / cfg[a.type].charge;
      } else if (a && cfg[a.type]?.warn != null && a.t < pick(cfg[a.type].warn, ai.phase === 2 ? 1 : 0)) {
        // Barrerazos: se agacha mientras avisa.
        mode = 'charge';
        opts.chargeK = a.t / pick(cfg[a.type].warn, ai.phase === 2 ? 1 : 0);
      }
      this.updateBossPuppet(p.img, boss, eData, dt, now, look, mode, opts);
      if (p.held) this.updateHeldBarrier(p, eData, mode === 'charge' && !(a && a.type === 'summon') ? (opts.chargeK || 0) : 0);
    }
  },

  // Barrera en la mano del jefe de mantenimiento: sale de su puño (según la pose y hacia dónde
  // mira), apunta arriba y adelante, y la levanta mientras avisa de un ataque (raiseK 0-1).
  // Mientras golpea se esconde: la que se ve es la del barrido/estocada, que sale de la misma mano.
  updateHeldBarrier(p, eData, raiseK) {
    const hb = p.hb;
    const pup = p.img;
    const pose = eData.puppetState?.pose || 'front';
    const [hx, hy] = hb.hands[pose] || hb.hands.front;
    const flip = pup.flipX;
    const x = pup.x + (flip ? -hx : hx) * pup.scaleX;
    const y = pup.y - pup.displayHeight / 2 + hy * pup.scaleY;
    eData.handX = x;
    eData.handY = y;
    const k = Math.min(1, Math.max(0, raiseK));
    let ang = hb.angle + (hb.raised - hb.angle) * k + pup.rotation;
    if (flip) ang = Math.PI - ang;
    const tex = p.held.width || 236;
    p.held
      .setPosition(x, y)
      .setRotation(ang)
      .setScale(hb.length / tex, hb.thickness)
      .setDepth(pose === 'back' ? pup.depth - 0.5 : pup.depth + 0.5)
      .setVisible(pup.visible && !eData.swinging);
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
    g.lineStyle(2, 0xfde047, 0.6 + 0.4 * Math.random());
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
    // Amarillo eléctrico (antes cian, apenas se veía)
    g.lineStyle(8, SHOCK_COLOR, 0.45 * alpha);
    g.strokePoints(pts, false);
    g.lineStyle(3, 0xfffbeb, alpha);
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
