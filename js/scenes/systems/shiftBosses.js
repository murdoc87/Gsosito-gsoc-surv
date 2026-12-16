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
import Phaser from '../../phaser.js?v=224';
import { AudioSys } from '../../audio.js?v=224';
import { SHIFT_BOSSES } from '../../data/shiftBosses.js?v=224';
import { STAR_KEYS } from '../../nightTextures.js?v=224';
import { getShiftToughness } from '../../data/shifts/index.js?v=224';
import { getWorldEntityDepth, getEnemyDepth, WORLD_BASE_DEPTH, WORLD_Y_SPAN, getBossHpScale } from '../../utils.js?v=224';

const GROUND_DEPTH = WORLD_BASE_DEPTH - 6;       // avisos: bajo los personajes
const AIR_DEPTH = getWorldEntityDepth(0, 10500); // rayos, barrera: sobre los personajes
// Contornos de los avisos: por encima de TODO el mundo (enemigos incluidos), bajo el HUD.
const OVER_DEPTH = getWorldEntityDepth(WORLD_Y_SPAN, 20000);
const SHOCK_COLOR = 0xfacc15; // descarga del Técnico de limpieza
const TAU = Math.PI * 2;
// Tinte de la fase 2 (rojo suave). mixTint: lo combina con el tinte propio del jefe (multiplica).
const PHASE2_TINT = 0xffc4c4;
const mixTint = (a, b) => {
  if (a == null) return b;
  const m = (sh) => Math.round((((a >> sh) & 255) * ((b >> sh) & 255)) / 255);
  return (m(16) << 16) | (m(8) << 8) | m(0);
};
const SCRAP_KEYS = ['scrap_nut', 'scrap_bolt', 'scrap_gear', 'scrap_plate', 'scrap_hubcap'];
// Ataques de embestida: el jefe se mueve durante el ataque (no se le para al empezar).
const CHARGES = new Set(['bull', 'lunge', 'gore', 'rampage']);
// Colores del Bote de pintura (El Ciervan Gogh).
const FILL_COLORS = [0x3b82f6, 0xfacc15, 0xef4444, 0x22c55e, 0xec4899];
// Salida por la puerta roja (jefe final de la noche): segundos que tarda y px que baja.
const ENTRANCE_TIME = 1.2;
const ENTRANCE_DIST = 70;
// Meadita de El Anaconda: segundos que tarda el chorro en cortarse (se recoge desde el jefe).
const STREAM_CUT = 0.15;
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

// Mancha irregular (Bote de pintura): contorno de radio r que ondula según la semilla.
function blobPoints(x, y, r, seed) {
  const pts = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    const k = 1 + 0.14 * Math.sin(3 * a + seed) + 0.08 * Math.sin(5 * a + seed * 2.3);
    pts.push({ x: x + Math.cos(a) * r * k, y: y + Math.sin(a) * r * k * 0.85 });
  }
  return pts;
}

export const ShiftBossMethods = {
  // ---------------------------------------------------------------------------
  // APARICIÓN Y LIMPIEZA
  // ---------------------------------------------------------------------------
  // opts.entrance: sale andando por una puerta (baja ENTRANCE_DIST px; mientras, ni ataca ni recibe daño).
  spawnShiftBoss(id, x = null, y = null, opts = {}) {
    const cfg = SHIFT_BOSSES[id];
    if (!cfg) { console.warn('[jefes] no existe el jefe', id); return null; }
    const pos = (typeof x === 'number' && typeof y === 'number') ? { x, y } : this.computeCutOffSpawnPosition(0, 1);
    // Vida según el nivel del jugador al aparecer (utils.js → getBossHpScale).
    const diff = getBossHpScale(this.player?.getData('stats')?.level);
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
    const maxHp = Math.round(cfg.baseHp * (cfg.hpMult || 1) * Math.max(1, diff) * this.getShopMult('hp')); // × tienda (pressure.js)
    // Dureza del turno: a los jefes solo se les sube el daño.
    const bossDamage = Math.round(cfg.damage * getShiftToughness(this.shift, this.elapsedTime, this._playerPower ?? 0).damage);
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
        scale: cfg.sprite.scale || 1,
        bodyCircle: [r, Math.round(fw / 2 - r), Math.round(fh * 0.72 - r)]
      });
      eData.puppet = img;
      // Barrera en la mano (ver updateShiftBossPuppets).
      const hb = cfg.sprite.heldBarrier;
      const held = hb ? this.add.image(boss.x, boss.y, 'boss_barrier_arm').setOrigin(0.03, 0.5) : null;
      this._sb.puppets.push({ boss, img, held, hb });
    }
    // Tinte (p. ej. el Director de UNION, morado). baseTint: vuelve tras el parpadeo de golpe; la
    // marioneta copia el tinte del sprite.
    if (cfg.tint != null) {
      boss.setTint(cfg.tint);
      boss.getData('enemy').baseTint = cfg.tint;
    }
    // Cuerpo en segmentos que siguen a la cabeza (El Anaconda): solo se dibuja, no choca.
    if (cfg.segments) {
      const sg = cfg.segments;
      const imgs = [];
      for (let i = 0; i < sg.count; i++) {
        const k = 1 - (i / sg.count) * (1 - (sg.tailScale || 0.5));
        imgs.push(this.add.image(boss.x, boss.y, sg.texture).setScale((cfg.scale || 1) * k));
      }
      this._sb.chains.push({ boss, imgs, trail: [{ x: boss.x, y: boss.y }], spacing: sg.spacing });
    }
    // Aura que late a sus pies (cfg.aura; el dúo final la cambia al empoderarse).
    if (cfg.aura != null) boss.getData('enemy').auraColor = cfg.aura;
    if (opts.entrance) boss.getData('enemy').entranceT = ENTRANCE_TIME;
    // Logro oculto "Jefe sin rasguños": se vigila desde que aparece el jefe final (en pareja, desde
    // el primero: el segundo no lo vuelve a poner a true).
    if (cfg.final && !opts.keepClean) this._finalBossClean = true;
    this.lastHitBossSprite = boss;
    AudioSys.hordeAlert();
    // Sin texto de aviso: señal parpadeante debajo del reloj (hud.js → showBossWarning).
    if (!opts.quiet) this.showBossWarning();
    return boss;
  },

  // Jefe con pareja (dúo final de la noche): sale `partnerId` y luego `id` (opts.delay s después,
  // con el reloj de la partida) y quedan enlazados (eData.duoPartner).
  spawnShiftBossDuo(id, partnerId, x, y, opts = {}) {
    this.ensureShiftBossFx();
    const first = this.spawnShiftBoss(partnerId, x, y, opts);
    // duoIndex: orden fijo de las barras de vida (la del primero, abajo).
    const link = (second) => {
      if (!first || !second) return;
      Object.assign(first.getData('enemy'), { duoPartner: second, duoIndex: 0 });
      Object.assign(second.getData('enemy'), { duoPartner: first, duoIndex: 1 });
    };
    const secondOpts = { ...opts, keepClean: true, quiet: true };
    if (opts.delay > 0) this._sb.pending.push({ t: opts.delay, id, x, y, opts: secondOpts, then: link });
    else link(this.spawnShiftBoss(id, x, y, secondOpts));
    return first;
  },

  // ¿Sigue vivo el otro jefe de la pareja?
  isDuoPartnerAlive(eData) {
    const p = eData && eData.duoPartner;
    if (p && p.active && p.getData('enemy')?.hp > 0) return true;
    // El segundo aún no ha salido de la puerta (spawnShiftBossDuo con delay).
    return Boolean(eData?.shiftBoss && this._sb?.pending.length && SHIFT_BOSSES[eData.shiftBoss]?.duo);
  },

  // Jefes que esperan para salir (spawnShiftBossDuo). Desde updateRunEvents.
  updatePendingShiftBosses(dt) {
    const list = this._sb?.pending;
    if (!list || !list.length) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.t -= dt;
      if (p.t > 0) continue;
      list.splice(i, 1);
      const boss = this.spawnShiftBoss(p.id, p.x, p.y, p.opts);
      if (p.then) p.then(boss);
    }
  },

  // Al morir uno de la pareja (combat.js): sin cofre ni victoria; suelta experiencia y el otro se
  // empodera.
  onDuoBossDefeated(x, y, eData) {
    const xpDrop = this.rollXpTierDrop(eData);
    this.spawnXpGem(x, y, xpDrop);
    this.cameras.main.shake(260, 0.01);
    this._sb.rings.push({ x, y, r0: 10, r1: 120, t: 0, dur: 0.5, color: eData.auraColor ?? 0xa855f7 });
    const partner = eData.duoPartner;
    if (partner && partner.active) this.empowerShiftBoss(partner);
  },

  // El que queda de la pareja: se cura, crece, va más rápido y cambia de ataques (cfg.duo.empowered).
  empowerShiftBoss(boss) {
    const eData = boss.getData('enemy');
    const cfg = SHIFT_BOSSES[eData?.shiftBoss];
    const emp = cfg?.duo?.empowered;
    if (!emp || eData.empowered) return;
    this.cancelShiftBossAction(boss, eData);
    eData.empowered = true;
    const ai = eData.ai;
    ai.phase = 2;          // (no vuelve a avisar de "¡SE HA CABREADO!")
    ai.index = 0;
    ai.gap = 1.0;
    ai.rareAt = this.elapsedTime + (emp.rare?.first ?? 8);
    eData.speed = pick(cfg.speed, 1) * (emp.speedMult || 1);
    eData.gapMult = emp.gapMult || 1;
    if (emp.aura != null) eData.auraColor = emp.aura;
    if (emp.unstoppable) { eData.unstoppable = true; eData.stunTimer = 0; eData.slowTimer = 0; }
    // Crece (también su círculo de colisión, que va con la escala del sprite).
    const k = emp.scale || 1;
    eData.scale = (eData.scale || 1) * k;
    if (eData.puppetState) {
      eData.puppetState.baseScale *= k;
      boss.setScale(eData.puppetState.baseScale);
    } else {
      boss.setScale(boss.scaleX * k);
    }
    // Se cura
    const heal = Math.round(eData.maxHp * (emp.heal || 0));
    eData.hp = Math.min(eData.maxHp, eData.hp + heal);
    if (heal > 0) this.addFloatingText(boss.x, boss.y - boss.displayHeight / 2 - 16, `+${heal} 💚`, '#4ade80');
    const [r, g, b] = emp.flash || [168, 85, 247];
    this.cameras.main.flash(260, r, g, b, false);
    this.cameras.main.shake(300, 0.01);
    this._sb.rings.push({ x: boss.x, y: boss.y, r0: 20, r1: 160, t: 0, dur: 0.6, color: eData.auraColor ?? 0xa855f7 });
    if (eData.puppet) this.puppetPop(eData, 0.3);
    AudioSys.hordeAlert();
    this.bossSay(boss, emp.announce, '#f87171');
    this.lastHitBossSprite = boss;
  },

  ensureShiftBossFx() {
    if (this._sb) return;
    this._sb = { tele: [], bolts: [], drops: [], swings: [], tools: [], puppets: [], rings: [], chains: [], streams: [], jets: [], stains: [], clones: [], pending: [], roots: [], skel: null };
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
    sb.chains.forEach(ch => ch.imgs.forEach(im => im.destroy()));
    sb.chains.length = 0;
    sb.tele.length = 0; sb.bolts.length = 0; sb.drops.length = 0; sb.rings.length = 0;
    sb.streams.length = 0; sb.jets.length = 0;
    sb.stains.length = 0; sb.pending.length = 0;
    if (sb.roots) sb.roots.length = 0;
    sb.clones.forEach(c => c.img && c.img.destroy());
    sb.clones.length = 0;
    this.clearChargeGhosts();
    this._peeSlowMult = 1;
    this._peeSlowT = 0;
    this._layoffSlowMult = 1;
    this._layoffSlowT = 0;
    sb.swings.forEach(w => { if (w.hand) w.hand.owner.swinging = false; });
    sb.swings.length = 0; sb.tools.length = 0;
    this.endSkeletonShock();
    this._sbGround.clear();
    this._sbAir.clear();
    this._sbOver.clear();
    this._sbArm.setVisible(false);
  },

  // Despido masivo (Director de UNION): una carta te deja a `mult` de tu velocidad `time` s (otra
  // carta lo renueva). Lo llama onEnemyProjectileHit (combat.js) con el `slow` del proyectil.
  applyLayoffSlow(slow) {
    const fresh = !(this._layoffSlowT > 0);
    this._layoffSlowMult = slow.mult;
    this._layoffSlowT = slow.time;
    this._layoffSlowDur = slow.time;
    if (fresh) this.addFloatingText(this.player.x, this.player.y - 46, slow.text || '📄 ¡DESPEDIDO!', '#cbd5e1');
  },

  // Si lo aturden, cancela el ataque en curso (las zonas ya marcadas siguen).
  cancelShiftBossAction(boss, eData) {
    const ai = eData.ai;
    if (!ai || !ai.action) return;
    if (CHARGES.has(ai.action.type)) eData.damage = eData.baseDamage;
    // La Meadita se corta si lo aturden.
    if (this._sb) this._sb.streams = this._sb.streams.filter(s => s.boss !== boss);
    // La descarga cancelada no deja su círculo de aviso.
    if (ai.action.tele && this._sb) {
      const i = this._sb.tele.indexOf(ai.action.tele);
      if (i >= 0) this._sb.tele.splice(i, 1);
    }
    // La Seta Madre enterrada: sale donde está.
    if (eData.burrowT > 0) this.unburrowShiftBoss(boss, eData);
    ai.action = null;
    ai.gap = 0.8;
  },

  // La Seta Madre vuelve a salir (con su cuerpo en x, y si se da): visible, con cuerpo y se le
  // puede dañar. Con dibujo (marioneta) el sprite sigue invisible: se ve la marioneta, que copia su alpha.
  unburrowShiftBoss(boss, eData, x = null, y = null) {
    this.tweens.killTweensOf(boss);
    boss.setAlpha(1).setVisible(!eData.puppet);
    if (boss.body) {
      boss.body.enable = true;
      // El cuerpo (círculo de colisión) no está en el centro del sprite: se coloca el cuerpo en x, y.
      const off = boss.body.center.y - boss.y;
      if (x != null) boss.body.reset(x, y - off);
    }
    // Sale de debajo de la tierra (no si se le aturde enterrada): brota (updateShiftBossPuppets).
    if (x != null) eData.emergeT = SHIFT_BOSSES[eData.shiftBoss]?.burrow?.emerge || 0.3;
    eData.burrowT = 0;
  },

  // ---------------------------------------------------------------------------
  // IA (cada frame, desde updateEnemies)
  // ---------------------------------------------------------------------------
  updateShiftBossAI(boss, eData, dt) {
    const cfg = SHIFT_BOSSES[eData.shiftBoss];
    const ai = eData.ai;
    // Saliendo por la puerta: baja andando, sin atacar.
    if (eData.entranceT > 0) {
      eData.entranceT = Math.max(0, eData.entranceT - dt);
      boss.setVelocity(0, ENTRANCE_DIST / ENTRANCE_TIME);
      ai.moving = true;
      if (!eData.puppet) boss.setTexture(cfg.texture);
      return;
    }
    // Empoderado (dúo final, al caer su pareja): sus propios ataques y su ataque raro.
    const emp = eData.empowered ? cfg.duo?.empowered : null;
    const rare = emp ? emp.rare : cfg.rare;
    if (ai.phase === 1 && eData.hp <= eData.maxHp * 0.5) {
      ai.phase = 2;
      eData.speed = pick(cfg.speed, 1);
      this.cameras.main.flash(220, 255, 80, 80, false);
      // Fase 2: ligero tinte rojo (sin texto; la barra de vida ya lo indica). La marioneta lo copia.
      eData.baseTint = mixTint(cfg.tint, PHASE2_TINT);
      if (!(eData.hitFlashTimer > 0)) this.restoreEnemyTint(boss);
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
      const keep = emp && emp.keepDistance != null ? emp.keepDistance : (cfg.keepDistance || 0);
      // Sin ataduras (esbirro libre): cuanta menos vida, más rápido (emp.rageSpeed: hasta +x).
      const spd = eData.speed * (emp?.rageSpeed ? 1 + emp.rageSpeed * (1 - eData.hp / eData.maxHp) : 1);
      if (keep && dist < keep - 30) {
        vx = this.steerEnemyTowards(boss, spd * 0.7, boss.x - dx, boss.y - dy);
      } else if (!keep || dist > keep + 30) {
        vx = this.steerEnemyTowards(boss, spd, px, py);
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
        const list = emp ? emp.rotation : cfg.rotation?.[ph];
        // Siguiente ataque: por frecuencia (cfg.weights, sorteo con pesos) o en orden (rotation).
        const nextAttack = () => {
          const w = !emp && cfg.weights?.[ph];
          if (!w) return list[ai.index++ % list.length];
          let r = Math.random() * Object.values(w).reduce((s, v) => s + v, 0);
          for (const k in w) { r -= w[k]; if (r <= 0) return k; }
          return Object.keys(w)[0];
        };
        let type;
        // Ataque raro (cfg.rare) cuando le toca; si no, el siguiente de la rotación.
        const rareDue = rare && this.elapsedTime >= (ai.rareAt ??= this.elapsedTime + rare.first);
        // minMissing: si aún no le falta tanta vida, lo deja para dentro de unos segundos.
        if (rareDue && rare.minMissing && eData.hp > eData.maxHp * (1 - rare.minMissing)) {
          ai.rareAt = this.elapsedTime + 4;
          type = nextAttack();
        } else if (rareDue) {
          type = rare.type;
          const [mn, mx] = pick(rare.every, ph);
          ai.rareAt = this.elapsedTime + Phaser.Math.FloatBetween(mn, mx);
        } else {
          type = nextAttack();
        }
        ai.action = { type, t: 0, step: 0, aim: Math.atan2(dy, dx) };
        boss.setVelocity(0, 0);
        // Frase antes del ataque (si sus ataques no dicen nada; si no, las dice mientras camina).
        if (type !== 'summon' && !cfg.quips?.walking) this.shiftBossQuip(boss, eData, cfg);
      }
    }

    // Puede haber muerto durante su propio ataque (p. ej. al rebotarle un golpe): ya no tiene cuerpo.
    if (!boss.active || !boss.body) return;
    // Balanceo al andar (los gráficos provisionales no tienen animación). Con marioneta, la anima
    // updateShiftBossPuppets().
    const moving = Math.abs(boss.body.velocity.x) + Math.abs(boss.body.velocity.y) > 5;
    ai.moving = moving;
    if (eData.puppet) {
      if (cfg.waterTrail) this.dropWaterTrail(boss, eData, cfg.sprite.footY ?? cfg.footY * eData.scale, this.shiftTrailOpts(cfg));
      if (cfg.sporeTrail && moving && !(eData.burrowT > 0)) this.dropSpores(boss, eData, dt);
      return;
    }
    ai.walkT += dt * (moving ? 9 : 2);
    boss.setRotation(Math.sin(ai.walkT) * (moving ? 0.06 : 0.015));
    if (!ai.action || !CHARGES.has(ai.action.type)) boss.setFlipX(dx < 0);
    // Pasos con dos dibujos (cfg.walkFrames, p. ej. El Ciervan Gogh).
    if (cfg.walkFrames && moving) boss.setTexture(cfg.walkFrames[Math.floor(ai.walkT / Math.PI) % cfg.walkFrames.length]);

    // El técnico de limpieza también va fregando.
    if (cfg.waterTrail) this.dropWaterTrail(boss, eData, cfg.footY * eData.scale, this.shiftTrailOpts(cfg));
    // La Seta Madre va soltando esporas al andar (systems/spores.js).
    if (cfg.sporeTrail && moving && !(eData.burrowT > 0)) this.dropSpores(boss, eData, dt);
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
    const emp = eData.empowered ? cfg.duo?.empowered : null;
    const end = () => {
      // Ya no obedece (emp.chain): tras `after`, sigue con `then` sin descansar.
      if (emp?.chain && a.type === emp.chain.after) {
        ai.action = { type: emp.chain.then, t: 0, step: 0, aim: a.aim };
        return;
      }
      ai.action = null;
      ai.gap = pick(cfg.attackGap, ph) * (eData.gapMult || 1);
    };
    const toPlayer = () => Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    const dmg = (mult) => Math.max(1, Math.round(eData.baseDamage * mult));
    // Sombra del esbirro (emp.linger): estos ataques dejan charcos que hacen daño.
    const lg = emp?.linger && emp.linger.attacks.includes(a.type) ? emp.linger : null;
    const linger = lg ? { time: lg.time, color: lg.color, damage: dmg(lg.damageMult), tick: lg.tick || 0.5 } : null;
    const src = cfg.report;
    const sc = eData.scale || 1;                  // tamaño del jefe (los ataques salen de su cuerpo)
    const top = boss.displayHeight / 2 + 8;       // altura de los textos sobre su cabeza
    if (!CHARGES.has(a.type)) boss.setVelocity(0, 0);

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
        // Variante "chispazos" (50 %): círculos pequeños que parpadean alrededor del jugador y
        // descargan al llenarse (resolveShiftTelegraph, t.shockSpot).
        if (a.step === 0 && c.spots && Math.random() < 0.5) {
          a.step = 9;
          AudioSys.tamperZap();
          this.bossSay(boss, '📱 «Cargar móvil, ¿sí?»', '#facc15');
          const sp = c.spots;
          const n = between(sp.count, ph);
          const warn = pick(sp.warn, ph);
          for (let i = 0; i < n; i++) {
            const ang = Math.random() * TAU;
            const d = i === 0 ? 0 : 45 + Math.random() * sp.spread;
            this.addShiftTelegraph({ kind: 'circle', x: this.player.x + Math.cos(ang) * d, y: this.player.y + 12 + Math.sin(ang) * d, radius: sp.radius, warn: warn + i * sp.stagger, color: SHOCK_COLOR, owner: boss, damage: dmg(c.damageMult), source: src, blink: true, shockSpot: { wetMult: c.wetMult, skeleton: c.skeleton } });
          }
        }
        if (a.step === 9) {
          this.drawSparks(boss.x, boss.y, 26 * sc, Math.min(1, a.t));
          if (a.t < 0.6) return;
          return end();
        }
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
            this.addFloatingText(px, py - 40, `⚡ ¡ELECTROCUTADO! ×${String(c.wetMult).replace('.', ',')}`, '#facc15');
          }
        }
        this.cameras.main.flash(90, 255, 240, 150, false);
        AudioSys.tamperZap();
        return end();
      }

      // --- RABITO ---------------------------------------------------------------
      // spit (El Anaconda): el mismo abanico, con sus propios proyectiles (keys) y frase (say).
      case 'scrap':
      case 'spit': {
        const c = cfg[a.type];
        const keys = c.keys || SCRAP_KEYS;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, c.say, '#fbbf24');
        }
        this.drawChargeRing(boss, a.t / c.charge, 0xf59e0b, sc);
        if (a.t < c.charge) return;
        const n = between(c.count, ph);
        const spread = pick(c.spread, ph);
        const base = toPlayer();
        for (let i = 0; i < n; i++) {
          const ang = base + (i / (n - 1) - 0.5) * spread + (Math.random() - 0.5) * 0.12;
          this.spawnEnemyProjectile(boss.x + Math.cos(ang) * 26 * sc, boss.y + Math.sin(ang) * 26 * sc, keys[i % keys.length], ang, between(c.speed, ph), dmg(c.damageMult), c.lifeMs, {
            depth: getEnemyDepth(boss, true) + 2, bodyCircle: [5, 1, 1], angularVelocity: 520
          });
        }
        if (eData.puppet) this.puppetPop(eData);
        AudioSys.sawShoot();
        return end();
      }
      // desk (esbirro de UNION): lo mismo con la mesa del Director (c.tex) y sus colores.
      // cashrain (Director de UNION, ¡Bonus para nadie!): el fajo de billetes.
      case 'bombs':
      case 'desk':
      case 'cashrain':
      case 'pencils': {
        // ¡VIVA ESPAÑA!: áreas rojas que parpadean y, a los 3 s, bombas con la bandera.
        const c = cfg[a.type];
        if (a.step === 0) {
          a.step = 1;
          const n = between(c.count, ph);
          for (let i = 0; i < n; i++) {
            const ang = Math.random() * TAU;
            const d = i === 0 ? 0 : 50 + Math.random() * c.spread;
            const x = this.player.x + Math.cos(ang) * d;
            const y = this.player.y + 12 + Math.sin(ang) * d;
            const img = this.add.image(x, y, c.tex || 'flag_bomb').setScale(c.texScale ?? (c.tex ? 2.4 : 1.6)).setVisible(false).setDepth(AIR_DEPTH - 2);
            this.addShiftTelegraph({
              kind: 'circle', x, y, radius: c.radius, warn: c.warn + i * c.stagger, color: c.color ?? 0xdc2626, owner: null, stripes: c.stripes,
              damage: dmg(c.damageMult), source: src, blink: true, bomb: { img, fall: c.fall, rings: c.rings, burst: c.burst, soft: c.soft }, linger
            });
          }
          this.bossSay(boss, c.say, '#facc15');
          if (eData.puppet) this.puppetPop(eData);
          if (c.soft) AudioSys.paperThrow(); else AudioSys.evacuationSiren();
        }
        if (a.t < 0.6) return;
        return end();
      }
      // lunge (El Anaconda) y gore (El Ciervan Gogh): la misma embestida, con su color (sin la
      // bandera: flag: false) y su frase (say).
      case 'bull':
      case 'lunge':
      case 'gore': {
        const c = cfg[a.type];
        const warn = a.warn ?? pick(c.warn, ph); // a.warn: embestida ordenada (¡A por él!)
        const len = c.speed * c.duration;
        if (a.step === 0) {
          a.step = 1;
          a.aim = toPlayer();
          // Trayectoria marcada (la de Rabito, con la bandera de España).
          this.addShiftTelegraph({ kind: 'line', x: boss.x, y: boss.y, aim: a.aim, length: len, width: cfg.bodyRadius * 2 * sc + 18, warn, color: c.color ?? 0xc60b1e, flag: c.flag !== false, owner: boss, damage: 0, visualOnly: true, ghostOf: boss });
        }
        if (a.step === 1) {
          boss.setVelocity(0, 0);
          boss.setFlipX(Math.cos(a.aim) < 0);
          if (a.t < warn) return;
          a.step = 2;
          a.t = 0;
          eData.damage = dmg(c.damageMult);
          this.bossSay(boss, c.say, '#f87171');
          AudioSys.corruptDash();
        }
        boss.setVelocity(Math.cos(a.aim) * c.speed, Math.sin(a.aim) * c.speed);
        if (a.t < c.duration) return;
        boss.setVelocity(0, 0);
        eData.damage = eData.baseDamage;
        return end();
      }
      // layoff (Director de UNION, Despido masivo): los mismos anillos con cartas de despido.
      case 'ole':
      case 'layoff': {
        const c = cfg[a.type];
        const keys = c.keys || SCRAP_KEYS;
        const pulses = (emp && emp.layoffPulses) || c.pulses; // más anillos al quedarse solo
        this.drawChargeRing(boss, a.t / c.charge, c.color ?? 0xdc2626, sc);
        if (a.step === 0 && a.t >= c.charge) { a.step = 1; this.bossSay(boss, c.say, '#facc15'); }
        const fired = a.step - 1;
        if (a.step >= 1 && fired < pulses && a.t >= c.charge + fired * c.gap) {
          const off = fired * (Math.PI / c.count);
          for (let i = 0; i < c.count; i++) {
            const ang = off + (i / c.count) * TAU;
            this.spawnEnemyProjectile(boss.x + Math.cos(ang) * 26 * sc, boss.y + Math.sin(ang) * 26 * sc, keys[(i + fired) % keys.length], ang, c.speed, dmg(c.damageMult), 3000, {
              depth: getEnemyDepth(boss, true) + 2, bodyCircle: [5, 1, 1], angularVelocity: c.spin ?? 480, slow: c.slow
            });
          }
          AudioSys.sawShoot();
          a.step++;
        }
        if (a.step - 1 >= pulses) return end();
        return;
      }

      // --- TÉCNICO OWLEN ---------------------------------------------------------
      // glare (esbirro de UNION, Destello): rayo recto de las gafas (beam: su color, sin chispas).
      case 'cable':
      case 'glare': {
        const c = cfg[a.type];
        const warn = pick(c.warn, ph);
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, c.say || '🔌 ¡Tirando cable!', c.sayColor || '#facc15');
          if (c.beam != null && eData.puppet) this.puppetPop(eData);
          const n = (a.type === 'glare' && emp?.glareCount) || between(c.count, ph); // glareCount: abanico al quedarse solo
          const spread = pick(c.spread, ph);
          // Sale de las gafas (beam) o de sus pies, y apunta a tus pies desde ahí (antes, paralelo a la
          // línea entre centros: el destello pasaba por encima de ti).
          const oy = boss.y + (c.beam != null ? -18 * sc : 10);
          const base = Math.atan2(this.player.y + 12 - oy, this.player.x - boss.x);
          for (let i = 0; i < n; i++) {
            const aim = base + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0);
            this.addShiftTelegraph({ kind: 'line', x: boss.x, y: oy, aim, length: c.length, width: c.width, warn, color: c.color ?? 0xfacc15, owner: boss, damage: dmg(c.damageMult), source: src, zap: c.beam == null, beam: c.beam, dazzle: c.dazzle });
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
      // stomp (El Ciervan Gogh): la misma onda que empuja, con su frase y color.
      case 'megaphone':
      case 'stomp': {
        const c = cfg[a.type];
        const warn = pick(c.warn, ph);
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, c.say || '📢 ¡Prueba de megafonía!', '#fb923c');
          this.addShiftTelegraph({ kind: 'circle', x: boss.x, y: boss.y + 12, radius: c.radius, warn, color: c.color ?? 0xf97316, owner: boss, damage: dmg(c.damageMult), source: src, push: { speed: c.push, time: c.pushTime } });
        }
        if (a.t < warn + 0.25) return;
        return end();
      }
      case 'level3': {
        const c = cfg.level3;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, c.say || '🛠️ ¡ASISTENCIA TÉCNICA NIVEL 3!', c.sayColor || '#facc15');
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
          this.bossSay(boss, c.say, '#fca5a5');
        }
        if (a.t < 0.5) return;
        return end();
      }
      case 'summon':
      case 'brood': {
        // brood: ¡Mis niñas! (La Seta Madre), el mismo ataque con su propia config.
        const c = cfg[a.type] || cfg.summon;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, c.say, '#f87171');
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
      // Barridos en espiral: marca un círculo completo por delante (hacia ti), avanza hasta ahí
      // mientras avisa y gira la barrera una vuelta entera. Dos seguidos.
      case 'octa': {
        const c = cfg.octa;
        if (a.step < c.slashes && a.t >= a.step * c.interval) {
          const ang = toPlayer();
          const tx = boss.x + Math.cos(ang) * c.advance;
          const ty = boss.y + Math.sin(ang) * c.advance;
          a.moveT = c.warn * 0.8;
          a.vx = (Math.cos(ang) * c.advance) / a.moveT;
          a.vy = (Math.sin(ang) * c.advance) / a.moveT;
          this.addShiftTelegraph({ kind: 'sector', x: tx, y: ty, aim: ang, radius: c.radius, arc: TAU, warn: c.warn, color: 0xdc2626, owner: boss, damage: dmg(c.damageMult), source: src, swing: true });
          a.step++;
        }
        if (a.moveT > 0) {
          a.moveT -= dt;
          boss.setVelocity(a.vx, a.vy);
        } else {
          boss.setVelocity(0, 0);
        }
        if (a.t < (c.slashes - 1) * c.interval + c.warn + 0.25) return;
        boss.setVelocity(0, 0);
        return end();
      }
      // --- LA SETA MADRE ---------------------------------------------------------
      // ¡Respira hondo!: círculos verdes alrededor de ti que envenenan y dejan nubes de esporas.
      case 'spores': {
        const c = cfg.spores;
        if (a.step === 0) {
          a.step = 1;
          const n = between(c.count, ph);
          const warn = pick(c.warn, ph);
          for (let i = 0; i < n; i++) {
            const ang = Math.random() * TAU;
            const d = i === 0 ? 0 : 50 + Math.random() * c.spread;
            this.addShiftTelegraph({ kind: 'circle', x: this.player.x + Math.cos(ang) * d, y: this.player.y + 12 + Math.sin(ang) * d, radius: c.radius, warn: warn + i * c.stagger, color: 0xa855f7, owner: boss, damage: dmg(c.damageMult), source: src, spore: { clouds: c.clouds, size: c.cloudScale } });
          }
          this.bossSay(boss, c.say, '#a3e635');
        }
        if (a.t < 0.6) return;
        return end();
      }
      // ¡Raíces!: franjas desde ella hacia ti; al golpear brotan raíces que te enraízan.
      case 'roots': {
        const c = cfg.roots;
        if (a.step === 0) {
          a.step = 1;
          const n = between(c.count, ph);
          const base = toPlayer();
          const fy = boss.y + (cfg.footY || 0) * sc * 0.5;
          for (let i = 0; i < n; i++) {
            const off = (i - (n - 1) / 2) * c.fan;
            this.addShiftTelegraph({ kind: 'line', x: boss.x, y: fy, aim: base + off, length: c.length, width: c.width, warn: pick(c.warn, ph), color: 0xb45309, owner: boss, damage: dmg(c.damageMult), source: src, roots: c.root });
          }
          this.bossSay(boss, c.say, '#d97706');
        }
        if (a.t < pick(c.warn, ph) + 0.25) return;
        return end();
      }
      // ¡Se entierra!: se hunde, un círculo te sigue, se queda fijo y sale de golpe ahí.
      case 'burrow': {
        const c = cfg.burrow;
        const W = c.windup || 0;
        const feetY = eData.puppet ? eData.puppet.y : boss.y + boss.displayHeight / 2;
        // Aviso: tiembla y gira sobre su pie (marioneta, ver updateShiftBossPuppets), grieta y tierra.
        if (a.step === 0) {
          a.step = 1;
          a.dirtT = 0;
          this.bossSay(boss, c.say, '#d97706');
          this._sb.rings.push({ x: boss.x, y: feetY - 6, r0: 8, r1: 70, t: 0, dur: W + c.sink, color: 0x78350f });
        }
        if (a.step === 1) {
          a.dirtT -= dt;
          if (a.dirtT <= 0 && !this.inCraDimension) { a.dirtT = 0.1; this.burstDirt(boss.x + (Math.random() - 0.5) * 50, feetY - 4, 4); }
          if (a.t < W) return;
          // Se hunde: ya no se le puede dañar.
          a.step = 2;
          eData.burrowT = 1;
          if (!this.inCraDimension) this.burstDirt(boss.x, feetY - 4, 14);
          this.cameras.main.shake(120, 0.005);
          this.tweens.add({ targets: boss, alpha: 0, delay: c.sink * 600, duration: c.sink * 400 });
        }
        if (a.step === 2 && a.t >= W + c.sink) {
          a.step = 3;
          a.dirtT = 0;
          boss.setVisible(false);
          if (boss.body) boss.body.enable = false;
          const t = { kind: 'circle', x: this.player.x, y: this.player.y + 12, radius: c.radius, warn: c.follow + c.warn, color: 0x92400e, owner: boss, damage: dmg(c.damageMult), source: src, push: c.push, burrow: { boss, eData, clouds: c.clouds } };
          this.addShiftTelegraph(t);
          a.tele = t;
        }
        // El círculo te sigue mientras dura `follow`; luego se queda fijo. Tierra removiéndose encima.
        if (a.step === 3 && a.tele) {
          if (a.t < W + c.sink + c.follow) {
            a.tele.x = this.player.x;
            a.tele.y = this.player.y + 12;
          }
          a.dirtT -= dt;
          if (a.dirtT <= 0 && !this.inCraDimension) {
            a.dirtT = c.moundEvery || 0.12;
            this.burstDirt(a.tele.x + (Math.random() - 0.5) * c.radius * 0.6, a.tele.y + (Math.random() - 0.5) * c.radius * 0.3, 2);
          }
        }
        if (a.t < W + c.sink + c.follow + c.warn + 0.3) return;
        if (eData.burrowT > 0) this.unburrowShiftBoss(boss, eData);
        return end();
      }

      // --- EL ANACONDA ------------------------------------------------------------
      // Meadita: chorro corto hacia ti. Lo hace crecer, girar, golpear y dibuja updateShiftBossFx
      // (sb.streams); aquí solo se queda quieto mientras dura.
      case 'pee': {
        // Meadita: primero el aviso (franja amarilla hacia ti, que se queda fija a mitad del aviso) y
        // luego el chorro por esa línea, girando muy poco (c.turn).
        const c = cfg.pee;
        const hold = pick(c.hold, ph);
        const warn = c.warn ? pick(c.warn, ph) : 0;
        if (a.step === 0) {
          a.step = 1;
          a.aim = toPlayer();
          this.bossSay(boss, c.say || '💦 ¡Joder, me meo!', '#facc15');
          if (warn > 0) {
            const o = this.shiftStreamOrigin(boss, a.aim, sc);
            a.tele = { kind: 'line', x: o.x, y: o.y, aim: a.aim, length: c.length, width: c.width + 10, warn, color: 0xfacc15, owner: boss, damage: 0, visualOnly: true, drip: true, blob: Math.random() * 10 };
            this.addShiftTelegraph(a.tele);
          }
        }
        if (a.step === 1) {
          // Primera mitad del aviso: la franja te sigue; después se queda quieta.
          if (a.t < warn * 0.5) {
            a.aim = toPlayer();
            if (a.tele) {
              const o = this.shiftStreamOrigin(boss, a.aim, sc);
              Object.assign(a.tele, { x: o.x, y: o.y, aim: a.aim });
            }
          }
          if (a.t < warn) return;
          a.step = 2;
          a.t = 0;
          this._sb.streams.push({
            boss, sc, aim: a.aim, t: 0, grow: c.grow, hold, len: c.length, width: c.width,
            tick: c.tick, tickT: 0, damage: dmg(c.damageMult), source: src,
            slowMult: c.slowMult, slowLinger: c.slowLinger, turn: c.turn
          });
          AudioSys.pciFlame();
        }
        if (a.t < c.grow + hold + STREAM_CUT) return;
        return end();
      }
      // Chorrazo: abanico (cono) amarillo hacia ti que se carga; al llenarse, un abanico de chorros
      // (resolveShiftTelegraph, t.jet) hace daño y te empuja lejos de él.
      case 'jet': {
        const c = cfg.jet;
        const warn = pick(c.warn, ph);
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, c.say || '💦 ¡Toma esto!', '#facc15');
          const o = this.shiftStreamOrigin(boss, toPlayer(), sc);
          this.addShiftTelegraph({ kind: 'sector', x: o.x, y: o.y, aim: o.aim, radius: c.radius, arc: c.arcDeg * Math.PI / 180, warn, color: 0xfacc15, owner: boss, damage: dmg(c.damageMult), source: src, jet: { speed: c.push, time: c.pushTime } });
        }
        if (a.t < warn + 0.3) return;
        return end();
      }
      // ¡Serpientes a mí!: cruzan la pantalla en horizontal. Usan el movimiento de la estampida de
      // ¡EVACUACIÓN! (isStampede: recto por su carril, atraviesan obstáculos y se retiran al salir).
      case 'snakes': {
        const c = cfg.snakes;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, c.say || '🐍 ¡Serpientes a mí!', '#a3e635');
          this.cameras.main.shake(180, 0.006);
          AudioSys.hordeAlert();
        }
        this.drawChargeRing(boss, a.t / c.charge, 0x65a30d, sc);
        if (a.t < c.charge) return;
        this.spawnAnacondaSnakes(c, ph);
        if (eData.puppet) this.puppetPop(eData);
        return end();
      }

      // --- EL CIERVAN GOGH ---------------------------------------------------------
      // "La noche estrellada": se carga y suelta estrellas de colores en espiral durante `duration` s.
      case 'starry': {
        const c = cfg.starry;
        if (a.step === 0) {
          a.step = 1;
          a.shot = 0;
          a.spin = Math.random() * TAU;
          this.bossSay(boss, c.say || '🌌 ¡LA NOCHE ESTRELLADA!', '#93c5fd');
        }
        this.drawChargeRing(boss, a.t / c.charge, 0x60a5fa, sc);
        if (a.t < c.charge) return;
        const shots = Math.floor((a.t - c.charge) / c.every);
        const arms = pick(c.arms, ph);
        while (a.shot <= shots && a.shot * c.every < c.duration) {
          const base = a.spin + a.shot * c.turn;
          for (let i = 0; i < arms; i++) {
            const ang = base + (i / arms) * TAU;
            this.spawnEnemyProjectile(boss.x + Math.cos(ang) * 24 * sc, boss.y + Math.sin(ang) * 24 * sc, STAR_KEYS[(a.shot + i) % STAR_KEYS.length], ang, c.speed, dmg(c.damageMult), c.lifeMs, {
              depth: getEnemyDepth(boss, true) + 2, bodyCircle: [6, 3, 3], angularVelocity: 300
            });
          }
          a.shot++;
        }
        if (a.shot % 4 === 1) AudioSys.bossOrbShoot();
        if (a.t < c.charge + c.duration) return;
        return end();
      }
      case 'fill': {
        const c = cfg.fill;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, c.say, '#facc15');
          const n = between(c.count, ph);
          const warn = pick(c.warn, ph);
          const off = Math.floor(Math.random() * FILL_COLORS.length);
          for (let i = 0; i < n; i++) {
            const ang = Math.random() * TAU;
            const d = i === 0 ? 0 : 55 + Math.random() * c.spread;
            this.addShiftTelegraph({
              kind: 'circle', x: this.player.x + Math.cos(ang) * d, y: this.player.y + 12 + Math.sin(ang) * d,
              radius: between(c.radius, ph), warn: warn + i * c.stagger, color: FILL_COLORS[(off + i) % FILL_COLORS.length],
              owner: null, damage: dmg(c.damageMult), source: src, blob: Math.random() * TAU, paint: c.linger
            });
          }
          if (eData.puppet) this.puppetPop(eData);
        }
        if (a.t < 0.5) return;
        return end();
      }
      // Selección + Supr: rectángulo de selección a tu alrededor (borde de hormigas); al acabar el
      // aviso, "SUPR": si sigues dentro, daño fuerte.
      case 'select': {
        const c = cfg.select;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, c.say, '#7dd3fc');
          const n = between(c.count, ph);
          const warn = pick(c.warn, ph);
          for (let i = 0; i < n; i++) {
            const w = c.w * (0.85 + Math.random() * 0.3);
            const h = c.h * (0.85 + Math.random() * 0.3);
            this.addShiftTelegraph({
              kind: 'rect', x: this.player.x + (Math.random() - 0.5) * w * 0.5, y: this.player.y + 12 + (Math.random() - 0.5) * h * 0.5,
              w, h, warn: warn + i * c.stagger, color: 0x38bdf8, owner: null, damage: dmg(c.damageMult), source: src, ants: true
            });
          }
        }
        if (a.t < 0.6) return;
        return end();
      }
      // Copiar y pegar: copias suyas en boceto que marcan su línea y embisten una vez (sb.clones).
      case 'paste': {
        const c = cfg.paste;
        if (a.step === 0) {
          a.step = 1;
          this.bossSay(boss, c.say, '#e2e8f0');
          const n = between(c.count, ph);
          const off = Math.random() * TAU;
          const pup = eData.puppet;
          const tex = pup ? pup.texture.key : boss.texture.key;
          const frame = pup && eData.puppetState?.hasPoses ? 'side' : undefined;
          const texKey = pup && eData.puppetState?.hasPoses ? eData.puppetState.texKey : tex;
          const scale = pup ? eData.puppetState.baseScale : boss.scaleX;
          for (let i = 0; i < n; i++) {
            const ang = off + (i / n) * TAU;
            const x = this.player.x + Math.cos(ang) * c.dist;
            const y = this.player.y + Math.sin(ang) * c.dist;
            const aim = Math.atan2(this.player.y - y, this.player.x - x);
            // Cada copia SALE DE ÉL: se desliza desde el jefe hasta su sitio (c.travel s) y, al llegar,
            // marca su línea y avisa `warn` s antes de embestir.
            const img = this.add.image(boss.x, boss.y, texKey, frame).setScale(scale).setAlpha(0.7).setFlipX(Math.cos(aim) < 0);
            img.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
            const travel = c.travel + i * c.stagger;
            this._sb.clones.push({
              img, x, y, fx: boss.x, fy: boss.y, travel, aim, t: 0, warn: travel + c.warn, speed: c.speed, dur: c.duration,
              radius: c.radius * sc, damage: dmg(c.damageMult), source: src, hit: false,
              tele: { kind: 'line', x, y, aim, length: c.speed * c.duration, width: 40, warn: c.warn, color: 0xe2e8f0, owner: boss, damage: 0, visualOnly: true, ghostOf: boss, ghostCount: 2 }
            });
          }
          // Destello blanco en él al "copiar".
          this._sb.rings.push({ x: boss.x, y: boss.y, r0: 10, r1: 70, t: 0, dur: 0.3, color: 0xffffff });
          AudioSys.voceoPulse();
          if (eData.puppet) this.puppetPop(eData);
        }
        if (a.t < 0.7) return;
        return end();
      }

      // --- DIRECTOR DE UNION Y SU ESBIRRO (dúo final de la noche) --------------------
      // Firma aquí: círculos seguidos donde estás en cada momento (te persiguen).
      case 'signhere': {
        const c = cfg.signhere;
        if (a.step === 0) {
          a.step = 1;
          a.n = 0;
          this.bossSay(boss, c.say, '#c084fc');
        }
        const count = (emp && c.empCount) || c.count; // empCount: más círculos al quedarse solo
        while (a.n < count && a.t >= a.n * c.interval) {
          this.addShiftTelegraph({ kind: 'circle', x: this.player.x, y: this.player.y + 12, radius: c.radius, warn: c.warn, color: 0xa855f7, owner: null, damage: dmg(c.damageMult), source: src, alarm: true, linger });
          a.n++;
        }
        if (a.t < (count - 1) * c.interval + c.warn + 0.2) return;
        return end();
      }
      // ¡A por él! (Director, en pareja): te señala y su esbirro embiste hacia ti al momento, aunque
      // estuviera haciendo otra cosa. Si el esbirro ya no está, pasa al siguiente ataque.
      case 'order': {
        const c = cfg.order;
        const mate = eData.duoPartner;
        const md = mate?.active ? mate.getData('enemy') : null;
        if (a.step === 0) {
          if (!md || md.hp <= 0 || md.entranceT > 0 || md.stunTimer > 0) { ai.action = null; ai.gap = 0.3; return; }
          a.step = 1;
          this.bossSay(boss, c.say, '#c084fc');
          this.cancelShiftBossAction(mate, md);
          md.ai.action = { type: c.attack || 'lunge', t: 0, step: 0, aim: 0, warn: c.warn };
          mate.setVelocity(0, 0);
          if (eData.puppet) this.puppetPop(eData);
          boss.setFlipX(this.player.x < boss.x);
        }
        if (a.t < 0.6) return;
        return end();
      }
      // Embestidas en cadena (esbirro libre): `dashes` seguidas, cada una con su aviso corto.
      case 'rampage': {
        const c = cfg.rampage;
        const len = c.speed * c.duration;
        if (a.step === 0) {
          a.step = 1;
          a.t = 0;
          a.aim = toPlayer();
          this.addShiftTelegraph({ kind: 'line', x: boss.x, y: boss.y, aim: a.aim, length: len, width: cfg.bodyRadius * 2 * sc + 18, warn: c.warn, color: c.color, owner: boss, damage: 0, visualOnly: true, ghostOf: boss });
          if (!a.rep) this.bossSay(boss, c.say, '#f87171');
        }
        if (a.step === 1) {
          boss.setVelocity(0, 0);
          boss.setFlipX(Math.cos(a.aim) < 0);
          if (a.t < c.warn) return;
          a.step = 2;
          a.t = 0;
          eData.damage = dmg(c.damageMult);
          AudioSys.corruptDash();
        }
        boss.setVelocity(Math.cos(a.aim) * c.speed, Math.sin(a.aim) * c.speed);
        if (a.t < c.duration) return;
        boss.setVelocity(0, 0);
        eData.damage = eData.baseDamage;
        a.rep = (a.rep || 0) + 1;
        if (a.rep < c.dashes) { a.step = 0; return; }
        return end();
      }
      // Rabieta (esbirro libre): ondas alrededor de él, cada vez más grandes, que dañan y empujan.
      case 'tantrum': {
        const c = cfg.tantrum;
        if (a.step === 0) {
          a.step = 1;
          a.n = 0;
          this.bossSay(boss, c.say, '#f87171');
        }
        while (a.n < c.pulses && a.t >= a.n * c.gap) {
          this.addShiftTelegraph({ kind: 'circle', x: boss.x, y: boss.y + 12, radius: c.radius[a.n] ?? c.radius[c.radius.length - 1], warn: c.warn, color: c.color, owner: boss, damage: dmg(c.damageMult), source: src, push: { speed: c.push, time: c.pushTime } });
          a.n++;
        }
        if (a.t < (c.pulses - 1) * c.gap + c.warn + 0.25) return;
        return end();
      }
      default:
        return end();
    }
  },

  // ---------------------------------------------------------------------------
  // AVISOS DEL SUELO
  // ---------------------------------------------------------------------------
  // t: { kind: 'circle'|'sector'|'line'|'rect', x, y, radius, aim, arc, length, width, w, h, warn, color,
  //      stripes ([c1, c2]: círculo con franjas de bandera, c1-c2-c1),
  //      owner (si muere antes, se cancela), damage, source, puddle, tool, swing, thrust, visualOnly,
//      blink (parpadea), bomb ({ img, fall }: bomba de Rabito que cae y explota),
//      roots (raíces de La Seta Madre, sin rectángulo),
//      El Ciervan Gogh: blob (mancha irregular; semilla) + paint (s que queda
//      la pintura), ants (rectángulo de selección con borde de hormigas: "SUPR") }
  addShiftTelegraph(t) {
    this.ensureShiftBossFx();
    t.t = 0;
    t.flash = 0;
    this._sb.tele.push(t);
    // Embestidas (ghostOf: el jefe): en vez de un rectángulo, siluetas del jefe a lo largo del
    // recorrido (spawnChargeGhosts). Bandera de Rabito: siluetas rojas y amarillas; lápiz: gris.
    if (t.ghostOf && t.kind === 'line') {
      const sb = this._sb;
      const colors = t.flag ? [0xc60b1e, 0xffc400] : [t.color];
      this.spawnChargeGhosts(this.chargeGhostLook(t.ghostOf, t.ghostOf.getData('enemy'), t.aim), t.x, t.y, t.aim, t.length, colors, {
        count: t.ghostCount || 3,
        progress: () => (sb.tele.includes(t) ? (t.flash > 0 ? 1 : Math.min(1, t.t / t.warn)) : null)
      });
    }
  },

  // Cómo se ve el jefe al embestir en dirección `aim`: textura, pose, volteo y escala. Con marioneta
  // de 3 poses, la pose de lado (o de frente / de espaldas si va en vertical).
  chargeGhostLook(boss, eData, aim) {
    const ca = Math.cos(aim);
    const sa = Math.sin(aim);
    const ps = eData?.puppetState;
    if (ps && ps.hasPoses) {
      const side = Math.abs(ca) > Math.abs(sa) * 0.6;
      const frame = side ? 'side' : (sa < 0 ? 'back' : 'front');
      const flip = side ? (ps.sideFacesLeft ? ca > 0 : ca < 0) : false;
      return { key: ps.texKey, frame, flip, scale: ps.baseScale, depth: boss.depth - 1 };
    }
    const flip = eData?.facingLeftByDefault ? ca > 0 : ca < 0;
    return { key: boss.texture.key, frame: boss.frame.name, flip, scale: boss.scaleX, depth: boss.depth - 1 };
  },

  // Siluetas de aviso de una embestida: `count` copias del jefe rellenas de color a lo largo del
  // recorrido (la última, donde acaba). opts.progress(): 0-1 mientras avisa, null cuando termina
  // (entonces se borran). Las anima updateChargeGhosts.
  spawnChargeGhosts(look, x, y, aim, length, colors, opts = {}) {
    const n = Math.max(1, opts.count || 3);
    const ca = Math.cos(aim);
    const sa = Math.sin(aim);
    const imgs = [];
    for (let i = 1; i <= n; i++) {
      const d = (length * i) / n;
      const img = this.add.image(x + ca * d, y + sa * d, look.key, look.frame)
        .setScale(look.scale).setFlipX(look.flip).setDepth(look.depth).setAlpha(0);
      img.setTint(colors[(i - 1) % colors.length]);
      if (typeof img.setTintMode === 'function' && Phaser.TintModes && Phaser.TintModes.FILL !== undefined) {
        img.setTintMode(Phaser.TintModes.FILL);
      }
      imgs.push(img);
    }
    if (!Array.isArray(this._chargeGhosts)) this._chargeGhosts = [];
    this._chargeGhosts.push({ imgs, colors, progress: opts.progress || (() => null) });
  },

  // Cada frame: las siluetas se van marcando más según se acerca la embestida; la última parpadea
  // en blanco al final. Se llama desde updateShiftBossFx y updateCorruptRoom (no depende de dt).
  updateChargeGhosts() {
    const list = this._chargeGhosts;
    if (!list || !list.length) return;
    const blinkOn = Math.floor(this.time.now / 70) % 2 === 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const g = list[i];
      const p = g.progress();
      if (p == null) {
        g.imgs.forEach(im => im.destroy());
        list.splice(i, 1);
        continue;
      }
      const n = g.imgs.length;
      g.imgs.forEach((im, k) => {
        if (!im.scene) return;
        const last = k === n - 1;
        const w = n > 1 ? 0.45 + 0.55 * (k / (n - 1)) : 1;
        im.setAlpha(Math.min(0.85, (0.14 + 0.5 * p) * w * (last ? 1.2 : 1)));
        const col = last && p > 0.7 && blinkOn ? 0xffffff : g.colors[k % g.colors.length];
        if (im.tintTopLeft !== col) im.setTint(col);
      });
    }
  },

  // El Anaconda recolocado (relocateStragglers): su cuerpo empieza de nuevo donde está la cabeza.
  resetShiftBossChain(boss) {
    const ch = this._sb?.chains?.find(c => c.boss === boss);
    if (!ch) return;
    ch.trail = [{ x: boss.x, y: boss.y }];
    ch.imgs.forEach(im => im.setPosition(boss.x, boss.y + 6));
  },

  clearChargeGhosts() {
    (this._chargeGhosts || []).forEach(g => g.imgs.forEach(im => im.destroy()));
    this._chargeGhosts = [];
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
    if (t.kind === 'rect') return Math.abs(dx) <= t.w / 2 + pr && Math.abs(dy) <= t.h / 2 + pr;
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
    // La Seta Madre, ¡Respira hondo!: anillo verde, nubes de esporas y veneno (el daño, abajo).
    if (t.spore) {
      this._sb.rings.push({ x: t.x, y: t.y, r0: 10, r1: t.radius * 1.2, t: 0, dur: 0.35, color: 0xa855f7 });
      for (let i = 0; i < t.spore.clouds; i++) {
        const ang = (i / t.spore.clouds) * TAU + Math.random() * 0.6;
        const d = i === 0 ? 0 : t.radius * (0.35 + Math.random() * 0.35);
        this.spawnSporeCloud(t.x + Math.cos(ang) * d, t.y + Math.sin(ang) * d * 0.8, t.spore.size, 'blue');
      }
      AudioSys.voceoPulse();
      // Violetas (16/12/2026): frenan, no envenenan (el veneno es de las setas verdes).
      if (this.isPlayerInTelegraph(t)) this.slowPlayerViolet(2);
    }
    // La Seta Madre, ¡Raíces!: brotan a lo largo de la franja; si te pillan, daño y te enraízan.
    if (t.roots != null) {
      (this._sb.roots || (this._sb.roots = [])).push({ x: t.x, y: t.y, aim: t.aim, length: t.length, width: t.width, t: 0, dur: 0.8, seed: Math.random() * 10 });
      AudioSys.batonHit();
      this.cameras.main.shake(90, 0.004);
      if (this.isPlayerInTelegraph(t)) {
        const hit = this.damagePlayer(t.damage, { source: t.source, color: '#d97706' });
        if (hit) this.paralyzePlayer(t.roots, '🌱 ¡ENRAIZADO!', '#d97706');
      }
      return;
    }
    // La Seta Madre sale de debajo: reaparece en el centro, anillo de esporas (empujón y daño, abajo).
    if (t.burrow) {
      const { boss, eData, clouds } = t.burrow;
      if (boss.active) this.unburrowShiftBoss(boss, eData, t.x, t.y);
      this.cameras.main.shake(160, 0.008);
      for (let i = 0; i < clouds; i++) {
        const ang = (i / clouds) * TAU;
        this.spawnSporeCloud(t.x + Math.cos(ang) * t.radius * 0.9, t.y + Math.sin(ang) * t.radius * 0.7, 1.3, 'blue');
      }
      this._sb.rings.push({ x: t.x, y: t.y, r0: 10, r1: t.radius * 1.4, t: 0, dur: 0.4, color: 0x92400e });
      if (!this.inCraDimension) this.burstDirt(t.x, t.y, 26);
    }
    // Técnico Owlen
    if (t.zap) {
      this._sb.bolts.push({ x0: t.x, y0: t.y, x1: t.x + Math.cos(t.aim) * t.length, y1: t.y + Math.sin(t.aim) * t.length, t: 0, dur: 0.3 });
      AudioSys.tamperZap();
    }
    if (t.beam != null) {
      // Destello (esbirro): rayo recto de su color.
      this._sb.bolts.push({ x0: t.x, y0: t.y, x1: t.x + Math.cos(t.aim) * t.length, y1: t.y + Math.sin(t.aim) * t.length, t: 0, dur: 0.35, beam: t.beam, width: t.width });
      AudioSys.corruptDash();
    }
    if (t.linger) {
      // Sombra del esbirro: el golpe deja un charco de sombra que hace daño si lo pisas.
      const l = t.linger;
      this._sb.stains.push({ x: t.x, y: t.y, r: t.radius * 0.9, seed: Math.random() * 10, color: l.color, t: 0, dur: l.time, damage: l.damage, tick: l.tick, tickT: 0, source: t.source });
    }
    if (t.alarm) {
      this._sb.rings.push({ x: t.x, y: t.y, r0: t.radius * 0.4, r1: t.radius * 1.25, t: 0, dur: 0.3, color: 0xef4444 });
      AudioSys.voceoPulse();
    }
    if (t.push) {
      this._sb.rings.push({ x: t.x, y: t.y, r0: 20, r1: t.radius * 1.15, t: 0, dur: 0.35, color: t.color ?? 0xf97316 });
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
    if (t.shockSpot) {
      // Técnico de limpieza, "chispazos": rayo desde arriba; con los pies mojados, daño ×wetMult y esqueleto.
      this._sb.bolts.push({ x0: t.x + (Math.random() - 0.5) * 30, y0: t.y - 150, x1: t.x, y1: t.y, t: 0, dur: 0.3 });
      AudioSys.tamperZap();
      if (this.isPlayerInTelegraph(t)) {
        const wet = Boolean(this.playerIsWet);
        const hit = this.damagePlayer(t.damage * (wet ? t.shockSpot.wetMult : 1), { source: t.source, color: '#facc15' });
        if (hit && wet) {
          this.startSkeletonShock(t.shockSpot.skeleton);
          this.addFloatingText(this.player.x, this.player.y - 40, `⚡ ¡ELECTROCUTADO! ×${String(t.shockSpot.wetMult).replace('.', ',')}`, '#facc15');
        }
      }
      return;
    }
    if (t.jet) {
      // El Anaconda, Chorrazo: abanico de chorros por el cono; si estás dentro, daño y te empuja
      // lejos de él.
      this._sb.jets.push({ x0: t.x, y0: t.y, aim: t.aim, arc: t.arc, length: t.radius, t: 0, dur: 0.45 });
      AudioSys.pciFlame();
      if (this.isPlayerInTelegraph(t)) {
        this.damagePlayer(t.damage, { source: t.source, color: '#facc15' });
        const st = this.player.getData('stats');
        const pa = Math.atan2(this.player.y + 12 - t.y, this.player.x - t.x);
        if (st) st.knockback = { vx: Math.cos(pa) * t.jet.speed, vy: Math.sin(pa) * t.jet.speed, t: t.jet.time };
        this.cameras.main.shake(110, 0.006);
      }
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
    if (t.paint) {
      // Bote de pintura: la mancha se queda pintada un momento (solo se ve).
      this._sb.stains.push({ x: t.x, y: t.y, r: t.radius, seed: t.blob, color: t.color, t: 0, dur: t.paint });
      AudioSys.voceoPulse();
    }
    if (t.ants) {
      // Selección + Supr: el interior parpadea en blanco.
      t.color = 0xffffff;
      this.addFloatingText(t.x, t.y - t.h / 2 - 6, '⌫ ¡SUPR!', '#7dd3fc');
      AudioSys.batonHit();
      this.cameras.main.shake(90, 0.005);
    }
    if (t.bomb) {
      // Bomba de Rabito: explota al tocar el suelo (el daño, abajo, como los demás avisos).
      if (t.bomb.img) { t.bomb.img.destroy(); t.bomb.img = null; }
      const [c1, c2] = t.bomb.rings || [0xffc400, 0xc60b1e];
      this._sb.rings.push({ x: t.x, y: t.y, r0: 8, r1: t.radius * 1.3, t: 0, dur: 0.35, color: c1 });
      this._sb.rings.push({ x: t.x, y: t.y, r0: 4, r1: t.radius * 0.9, t: 0, dur: 0.28, color: c2 });
      // soft (lápices): golpe seco, sin explosión ni temblor.
      if (t.bomb.soft) {
        AudioSys.batonHit();
      } else {
        this.cameras.main.shake(110, 0.007);
        AudioSys.bombExplosion();
      }
      // ¡Bonus para nadie!: el fajo revienta en billetes que salen volando (solo se ven).
      if (t.bomb.burst && !this.inCraDimension) {
        for (let i = 0; i < t.bomb.burst; i++) {
          const ang = Math.random() * TAU;
          const d = t.radius * (0.6 + Math.random() * 0.7);
          const bill = this.add.image(t.x, t.y - 4, 'cash_bill').setScale(1.6).setDepth(AIR_DEPTH - 2).setRotation(Math.random() * TAU);
          this.tweens.add({ targets: bill, x: t.x + Math.cos(ang) * d, y: t.y + Math.sin(ang) * d * 0.7 - 10, rotation: bill.rotation + (Math.random() - 0.5) * 6, alpha: 0, duration: 650 + Math.random() * 300, ease: 'Cubic.easeOut', onComplete: () => bill.destroy() });
        }
      }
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
      const hit = this.damagePlayer(t.damage, { source: t.source });
      // Destello del esbirro (dazzle): si te da, te deslumbra (paralizado un momento).
      if (hit && t.dazzle) {
        this.paralyzePlayer(t.dazzle, '😵 ¡DESLUMBRADO!', '#67e8f9');
        this.cameras.main.flash(160, 255, 255, 255, false);
      }
    }
  },

  // ---------------------------------------------------------------------------
  // EFECTOS (cada frame, desde update)
  // ---------------------------------------------------------------------------
  updateShiftBossFx(dt) {
    this.updateChargeGhosts();
    const sb = this._sb;
    if (!sb) return;
    const gG = this._sbGround;
    const gA = this._sbAir;
    gG.clear();
    gA.clear();
    this._sbOver.clear();
    const now = this.time.now / 1000;

    // Cuerpos en segmentos (El Anaconda): cada segmento va por el rastro que deja la cabeza.
    for (let i = sb.chains.length - 1; i >= 0; i--) {
      const ch = sb.chains[i];
      // Solo se quita el cuerpo si el jefe ha muerto (destruido). En la Sala CRA el jefe está guardado
      // con setActive(false): el cuerpo se oculta y vuelve con él (antes se perdía para siempre).
      if (!ch.boss.scene) {
        ch.imgs.forEach(im => im.destroy());
        sb.chains.splice(i, 1);
        continue;
      }
      const shown = ch.boss.active && !this.inCraDimension;
      ch.imgs.forEach(im => { if (im.visible !== shown) im.setVisible(shown); });
      if (!shown) continue;
      const head = ch.trail[0];
      if (Math.hypot(ch.boss.x - head.x, ch.boss.y - head.y) >= 3) {
        ch.trail.unshift({ x: ch.boss.x, y: ch.boss.y });
        const maxLen = Math.ceil((ch.imgs.length + 1) * ch.spacing / 3) + 4;
        if (ch.trail.length > maxLen) ch.trail.length = maxLen;
      }
      const bodyDepth = getEnemyDepth(ch.boss, true) - 1;
      ch.imgs.forEach((im, k) => {
        const p = ch.trail[Math.min(ch.trail.length - 1, Math.round(((k + 1) * ch.spacing) / 3))];
        // Ondulación lateral suave, como si reptara.
        const wob = Math.sin(now * 6 - k * 0.7) * 3;
        im.setPosition(p.x + wob, p.y + 6).setDepth(bodyDepth - k * 0.01);
      });
    }

    // Avisos: se rellenan poco a poco y, al llenarse, golpean.
    for (let i = sb.tele.length - 1; i >= 0; i--) {
      const t = sb.tele[i];
      // Un golpe de este mismo bucle puede haber acabado con el jefe final y vaciado la lista
      // (clearShiftBossEffects), p. ej. con el contraataque del parry del Sexto Sentido.
      if (!t) continue;
      if (t.flash > 0) {
        t.flash -= dt;
        if (t.flash <= 0) { sb.tele.splice(i, 1); continue; }
        this.drawTelegraph(gG, t, 1, 0.55 * (t.flash / 0.2));
        continue;
      }
      if (t.owner && !t.owner.active) {
        // Su dueño ha muerto (o está guardado en la Sala CRA): fuera el aviso Y lo que llevaba en el
        // aire (antes las monedas de la lluvia del dorado se quedaban flotando hasta el fin del turno).
        if (t.bucket?.img) t.bucket.img.destroy();
        if (t.bomb?.img) t.bomb.img.destroy();
        sb.tele.splice(i, 1);
        continue;
      }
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
      if (b.beam != null) {
        const k = 1 - b.t / b.dur;
        gA.lineStyle((b.width || 20) * (0.6 + 0.4 * k), b.beam, 0.5 * k);
        gA.lineBetween(b.x0, b.y0, b.x1, b.y1);
        gA.lineStyle(4, 0xffffff, k);
        gA.lineBetween(b.x0, b.y0, b.x1, b.y1);
      } else {
        this.drawBolt(gA, b.x0, b.y0, b.x1, b.y1, 1 - b.t / b.dur);
      }
    }

    this.updateShiftStreams(dt, gA);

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

    // Raíces de La Seta Madre: púas marrones que brotan a lo largo de la franja y se secan.
    const roots = sb.roots || [];
    for (let i = roots.length - 1; i >= 0; i--) {
      const r = roots[i];
      r.t += dt;
      if (r.t >= r.dur) { roots.splice(i, 1); continue; }
      const grow = Math.min(1, r.t / 0.12);
      const fade = r.t < r.dur - 0.3 ? 1 : (r.dur - r.t) / 0.3;
      const ca = Math.cos(r.aim);
      const sa = Math.sin(r.aim);
      let k = 0;
      for (let d = 16; d < r.length; d += 20, k++) {
        const side = Math.sin(r.seed + k * 2.1) * r.width * 0.3;
        const bx = r.x + ca * d - sa * side;
        const by = r.y + sa * d + ca * side;
        const h = (14 + 10 * Math.abs(Math.sin(r.seed * 3 + k))) * grow;
        gA.fillStyle(0x78350f, 0.95 * fade);
        gA.fillTriangle(bx - 5, by, bx + 5, by, bx + Math.sin(k) * 3, by - h);
        gA.fillStyle(0xb45309, 0.9 * fade);
        gA.fillTriangle(bx - 2, by, bx + 3, by, bx + Math.sin(k) * 3, by - h * 0.85);
        gG.fillStyle(0x451a03, 0.35 * fade);
        gG.fillEllipse(bx, by + 1, 14, 5);
      }
    }

    // Pintura del Bote de pintura: se queda en el suelo y se desvanece.
    for (let i = sb.stains.length - 1; i >= 0; i--) {
      const st = sb.stains[i];
      st.t += dt;
      if (st.t >= st.dur) { sb.stains.splice(i, 1); continue; }
      gG.fillStyle(st.color, (st.damage ? 0.6 : 0.45) * (1 - st.t / st.dur));
      gG.fillPoints(blobPoints(st.x, st.y, st.r, st.seed), true);
      if (st.damage && !this.inCraDimension) {
        // Charco de sombra: borde que late y daño cada `tick` s mientras lo pisas.
        gG.lineStyle(2, 0xe9d5ff, 0.5 * (1 - st.t / st.dur) * (0.6 + 0.4 * Math.sin(now * 8)));
        gG.strokePoints(blobPoints(st.x, st.y, st.r, st.seed), true);
        st.tickT -= dt;
        const ddx = this.player.x - st.x;
        const ddy = (this.player.y + 12 - st.y) / 0.85;
        if (st.tickT <= 0 && ddx * ddx + ddy * ddy < st.r * st.r) {
          st.tickT = st.tick;
          this.damagePlayer(st.damage, { source: st.source, color: '#c084fc' });
        }
      }
    }

    // Despido masivo: las cartas te dejan muy lento un rato (applyLayoffSlow).
    if (this._layoffSlowT > 0) {
      this._layoffSlowT = Math.max(0, this._layoffSlowT - dt);
      if (this._layoffSlowT <= 0) this._layoffSlowMult = 1;
      else if (this.player?.active) {
        const p = this.player;
        gA.lineStyle(3, 0x94a3b8, 0.8);
        gA.beginPath();
        gA.arc(p.x, p.y - 34, 9, -Math.PI / 2, -Math.PI / 2 + TAU * (this._layoffSlowT / (this._layoffSlowDur || 1)), false);
        gA.strokePath();
        gG.fillStyle(0x64748b, 0.25);
        gG.fillEllipse(p.x, p.y + 14, 40, 14);
      }
    }

    this.updateShiftClones(dt);
    this.drawShiftBossAuras(gG, gA, now);

    // Jugador paralizado: chispas amarillas a su alrededor
    const pst = this.player?.getData('stats');
    if (pst && pst.paralyzeTimer > 0) this.drawSparks(this.player.x, this.player.y, 24, 1);

    this.updateShiftBossPuppets(dt, now);
    this.updateSkeletonShock(dt, now);
  },

  // Copiar y pegar (El Ciervan Gogh): copias en boceto. Aparecen, esperan su aviso y embisten una vez;
  // si te tocan, daño (una vez cada una). No son enemigos: no se les puede pegar.
  updateShiftClones(dt) {
    const list = this._sb.clones;
    const hidden = Boolean(this.inCraDimension);
    for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i];
      c.t += dt;
      // Saliendo del jefe: se desliza hasta su sitio dejando copias tenues; al llegar, su aviso.
      if (c.travel && c.t < c.travel) {
        const k = 1 - Math.pow(1 - c.t / c.travel, 3);
        const px = c.fx + (c.x - c.fx) * k;
        const py = c.fy + (c.y - c.fy) * k;
        c.img.setPosition(px, py).setAlpha(0.75).setVisible(!hidden).setDepth(getEnemyDepth({ y: py }, true));
        if (!hidden && Math.random() < 0.5) {
          const ghost = this.add.image(px, py, c.img.texture.key, c.img.frame.name).setScale(c.img.scaleX).setFlipX(c.img.flipX).setAlpha(0.3).setDepth(c.img.depth - 0.1);
          ghost.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
          this.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => ghost.destroy() });
        }
        continue;
      }
      if (c.tele) {
        this.addShiftTelegraph(c.tele);
        c.tele = null;
      }
      const run = c.t - c.warn;
      if (run > c.dur + 0.3) { c.img.destroy(); list.splice(i, 1); continue; }
      if (run > 0 && run <= c.dur) {
        c.x += Math.cos(c.aim) * c.speed * dt;
        c.y += Math.sin(c.aim) * c.speed * dt;
        if (!hidden && !c.hit && Math.hypot(this.player.x - c.x, this.player.y - c.y) < c.radius + 14) {
          c.hit = true;
          this.damagePlayer(c.damage, { source: c.source });
        }
      }
      const alpha = run <= c.dur ? 0.6 : 0.6 * (1 - (run - c.dur) / 0.3);
      // Temblor de boceto
      const wob = Math.sin(c.t * 40) * 1.2;
      c.img.setPosition(c.x + wob, c.y).setAlpha(alpha).setVisible(!hidden).setDepth(getEnemyDepth({ y: c.y }, true));
    }
  },

  // Aura de los jefes con eData.auraColor (dúo final): óvalo que late a los pies y chispas que suben.
  drawShiftBossAuras(gG, gA, now) {
    if (this.inCraDimension) return;
    const list = this._sb.puppets;
    for (let i = 0; i < list.length; i++) {
      const { boss, img } = list[i];
      if (!boss.active || !img) continue;
      const eData = boss.getData('enemy');
      const col = eData?.auraColor;
      if (col == null) continue;
      const k = 0.5 + 0.5 * Math.sin(now * 6 + i);
      const fx = img.x;
      const fy = img.y - 4;
      const w = img.displayWidth * 0.55;
      gG.fillStyle(col, 0.16 + 0.12 * k);
      gG.fillEllipse(fx, fy, w + 10 * k, (w + 10 * k) * 0.36);
      gG.fillStyle(col, 0.22 + 0.12 * k);
      gG.fillEllipse(fx, fy, w * 0.6, w * 0.2);
      const h = img.displayHeight;
      for (let n = 0; n < 7; n++) {
        const u = (now * 0.7 + n / 7) % 1;
        const x = fx + Math.sin(n * 2.4 + now * 1.5) * w * 0.4;
        gA.fillStyle(col, 0.75 * (1 - u));
        gA.fillCircle(x, fy - u * h * 0.9, 2.2 * (1 - u * 0.5));
      }
    }
  },

  // Terrones de tierra que saltan en abanico desde (x, y) y caen (La Seta Madre al salir de debajo).
  burstDirt(x, y, count) {
    const cols = [0x78350f, 0x92400e, 0x451a03, 0xa16207];
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
      const d = 30 + Math.random() * 70;
      const size = 3 + Math.floor(Math.random() * 4);
      const clod = this.add.rectangle(x, y - 6, size, size, cols[i % cols.length]).setDepth(AIR_DEPTH - 2).setRotation(Math.random() * TAU);
      const tx = x + Math.cos(ang) * d;
      const peak = y - 6 + Math.sin(ang) * d - 20;
      this.tweens.add({ targets: clod, x: tx, duration: 620, ease: 'Sine.easeOut' });
      this.tweens.add({ targets: clod, y: peak, duration: 260, ease: 'Quad.easeOut', onComplete: () => {
        this.tweens.add({ targets: clod, y: peak + 40 + Math.random() * 30, alpha: 0, duration: 360, ease: 'Quad.easeIn', onComplete: () => clod.destroy() });
      } });
      this.tweens.add({ targets: clod, angle: (Math.random() < 0.5 ? -1 : 1) * 360, duration: 620 });
    }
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
      this.addShiftTelegraph({ kind: 'circle', x: cell.x, y: cell.y, radius: c.radius, warn: c.warn, color: c.color ?? 0xfacc15, owner: null, damage: 0, paralyze: c.paralyze });
    });
  },

  // El jugador se queda paralizado `secs` segundos (ver updatePlayer y updatePlayerWeapons).
  // label / color: otro texto (p. ej. '🌱 ¡ENRAIZADO!' de La Seta Madre).
  paralyzePlayer(secs, label = '⚡ ¡PARALIZADO!', color = '#facc15') {
    const st = this.player.getData('stats');
    if (!st || this._debugGod) return;
    if (!(st.paralyzeTimer > 0)) {
      this.addFloatingText(this.player.x, this.player.y - 36, label, color);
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
    if (t.kind === 'circle' && t.blob != null) {
      // Bote de pintura: mancha irregular que se rellena de dentro afuera (más opaca que los demás).
      const r = t.radius * (flashAlpha > 0 ? 1 : 0.2 + 0.8 * fill);
      g.fillStyle(col, 0.1);
      g.fillPoints(blobPoints(t.x, t.y, t.radius, t.blob), true);
      g.fillStyle(col, flashAlpha > 0 ? Math.min(1, flashAlpha * 1.5) : 0.25 + 0.35 * fill);
      g.fillPoints(blobPoints(t.x, t.y, r, t.blob), true);
    } else if (t.kind === 'circle' && t.stripes) {
      // Con los colores de una bandera (Rabito, ¡¡ES-PA-ÑA!!): franjas horizontales (la del medio
      // el doble de ancha), recortadas al círculo fila a fila (2 px), que se van rellenando.
      const r = t.radius * (flashAlpha > 0 ? 1 : 0.25 + 0.75 * fill);
      const [c1, c2] = t.stripes;
      const alpha = flashAlpha > 0 ? flashAlpha : (0.22 + 0.3 * fill) * blink;
      for (let y = -r; y < r; y += 2) {
        const half = Math.sqrt(Math.max(0, r * r - (y + 1) * (y + 1)));
        g.fillStyle(Math.abs(y + 1) < r / 2 ? c2 : c1, alpha);
        g.fillRect(t.x - half, t.y + y, half * 2, 2);
      }
    } else if (t.kind === 'circle') {
      g.fillStyle(col, a);
      g.fillCircle(t.x, t.y, t.radius * (flashAlpha > 0 ? 1 : 0.25 + 0.75 * fill));
    } else if (t.kind === 'rect') {
      // Selección: se va oscureciendo; al golpear, parpadeo blanco.
      g.fillStyle(col, flashAlpha > 0 ? flashAlpha : 0.06 + 0.16 * fill);
      g.fillRect(t.x - t.w / 2, t.y - t.h / 2, t.w, t.h);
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
      if (t.roots) {
        // ¡Raíces! (La Seta Madre): 3 hebras marrones en zigzag que crecen desde ella hasta la punta,
        // con ramitas a los lados y un brote al frente; puntitos de tierra marcan el largo total.
        const flash = flashAlpha > 0;
        const len = flash ? t.length : t.length * (0.1 + 0.9 * fill);
        const seed = (t.seed ??= Math.random() * 100);
        const white = flash && Math.floor(this.time.now / 60) % 2 === 0;
        g.fillStyle(0x78350f, flash ? flashAlpha * 0.6 : 0.3 + 0.2 * fill);
        for (let d = 10; d <= t.length; d += 18) {
          g.fillCircle(t.x + ca * d + Math.sin(seed + d) * 6, t.y + sa * d + Math.cos(seed + d) * 6, 1.6);
        }
        for (let s = 0; s < 3; s++) {
          const off = (s - 1) * t.width * 0.3;
          const strand = [];
          for (let d = 0; d <= len; d += 10) {
            const w = off + Math.sin(seed + s * 1.9 + d * 0.11) * t.width * 0.16 * Math.min(1, d / 30);
            strand.push({ x: t.x + ca * d - sa * w, y: t.y + sa * d + ca * w });
          }
          if (strand.length < 2) continue;
          g.lineStyle(s === 1 ? 6 : 4, 0x1c0a00, flash ? flashAlpha : 0.55);
          g.strokePoints(strand, false);
          g.lineStyle(s === 1 ? 3.5 : 2, white ? 0xffffff : (s === 1 ? 0xa16207 : 0x92400e), flash ? flashAlpha : 0.75 + 0.25 * fill);
          g.strokePoints(strand, false);
        }
        // Ramitas
        g.lineStyle(2, 0x92400e, flash ? flashAlpha : 0.7);
        for (let d = 28, k = 0; d < len - 8; d += 30, k++) {
          const side = k % 2 ? 1 : -1;
          const bx = t.x + ca * d;
          const by = t.y + sa * d;
          const ang = t.aim + side * (0.8 + 0.3 * Math.sin(seed + k));
          const l = t.width * 0.45 + (k % 3) * 3;
          g.lineBetween(bx, by, bx + Math.cos(ang) * l, by + Math.sin(ang) * l);
        }
        // Brote al frente
        if (!flash) {
          const ex = t.x + ca * len;
          const ey = t.y + sa * len;
          g.fillStyle(0x65a30d, 0.9);
          g.fillCircle(ex, ey, 4);
          g.fillStyle(0xbef264, 0.9);
          g.fillCircle(ex + ca * 2, ey + sa * 2 - 2, 2);
        }
        return;
      }
      if (t.drip) {
        // Meadita: rastro de gotas que se encienden desde el jefe hacia la punta, una línea ondulada
        // por donde saldrá el chorro y un charco que crece al final (sin rectángulo).
        const now = this.time.now / 1000;
        const flash = flashAlpha > 0;
        const lit = flash ? t.length : t.length * fill;
        // Línea ondulada (como el chorro de verdad: drawPeeStream)
        const wave = [];
        for (let d = 0; d <= t.length; d += 8) {
          const w = Math.sin(d * 0.06 - now * 10) * 3 * Math.min(1, d / 40);
          wave.push({ x: t.x + ca * d - sa * w, y: t.y + sa * d + ca * w });
        }
        g.lineStyle(2, 0xfde047, flash ? flashAlpha : 0.25 + 0.3 * fill);
        g.strokePoints(wave, false);
        // Gotas: lágrima con la punta hacia el jefe
        for (let d = 14, k = 0; d < t.length - 10; d += 16, k++) {
          const on = d <= lit;
          const pulse = on ? 0.75 + 0.25 * Math.sin(now * 9 - k * 0.8) : 0.25;
          const r = (on ? 4.2 : 3) * (flash ? 1.2 : 1);
          const cx = t.x + ca * d;
          const cy = t.y + sa * d;
          g.fillStyle(flash && Math.floor(this.time.now / 70) % 2 === 0 ? 0xffffff : 0xfacc15, flash ? flashAlpha : pulse);
          g.fillCircle(cx, cy, r);
          g.fillTriangle(cx - ca * r * 2.2, cy - sa * r * 2.2, cx - sa * r * 0.9, cy + ca * r * 0.9, cx + sa * r * 0.9, cy - ca * r * 0.9);
          if (on) { g.fillStyle(0xffffff, 0.7 * pulse); g.fillCircle(cx + ca * 1.2 - sa * 1.2, cy + sa * 1.2 + ca * 1.2, r * 0.35); }
        }
        // Charco al final
        const ex = t.x + ca * t.length;
        const ey = t.y + sa * t.length;
        const pr = (t.width * 0.9) * (flash ? 1.15 : 0.35 + 0.65 * fill);
        const blink = !flash && fill > 0.7 && Math.floor(this.time.now / 70) % 2 === 0;
        g.fillStyle(0xfacc15, flash ? flashAlpha : 0.25 + 0.35 * fill);
        g.fillPoints(blobPoints(ex, ey, pr, t.blob || 1), true);
        g.lineStyle(2, blink ? 0xffffff : 0xfef08a, flash ? flashAlpha : 0.6 + 0.4 * fill);
        g.strokePoints(blobPoints(ex, ey, pr, t.blob || 1), true);
        return;
      }
      if (t.ghostOf) {
        // Embestida: las siluetas marcan el recorrido; aquí solo una línea de puntos por el centro.
        const step = 14;
        const cols = t.flag ? [0xc60b1e, 0xffc400] : [col];
        for (let d = 0, k = 0; d <= L; d += step, k++) {
          g.fillStyle(cols[k % cols.length], flashAlpha > 0 ? flashAlpha : 0.45 + 0.4 * fill);
          g.fillCircle(t.x + ca * d, t.y + sa * d, 3);
        }
        return;
      }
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
    if ((t.ghostOf || t.drip || t.roots) && t.kind === 'line') return; // embestida (siluetas), Meadita (gotas) y raíces: sin rectángulo
    let col = t.color;
    let alpha = 0.9;
    let width = 3;
    if (flashAlpha > 0) {
      alpha = Math.min(1, flashAlpha * 1.6);
    } else if (fill > 0.7) {
      width = 4;
      if (Math.floor(this.time.now / 70) % 2 === 0) col = 0xffffff;
    }
    if (t.ants) {
      // Rectángulo de selección: borde negro y "hormigas" (rayas blancas que avanzan). Al ir a
      // golpear, las rayas parpadean en rojo.
      const x0 = t.x - t.w / 2;
      const y0 = t.y - t.h / 2;
      g.lineStyle(width + 1, 0x000000, 0.8 * alpha);
      g.strokeRect(x0, y0, t.w, t.h);
      const P = 2 * (t.w + t.h);
      const at = (u) => {
        u = ((u % P) + P) % P;
        if (u < t.w) return [x0 + u, y0];
        u -= t.w;
        if (u < t.h) return [x0 + t.w, y0 + u];
        u -= t.h;
        if (u < t.w) return [x0 + t.w - u, y0 + t.h];
        return [x0, y0 + t.h - (u - t.w)];
      };
      const off = (this.time.now / 1000 * 40) % 16;
      g.lineStyle(width - 1, col === t.color ? 0xffffff : 0xef4444, alpha);
      for (let u = off; u < P + off; u += 16) {
        const p0 = at(u);
        const p1 = at(u + 4);
        const p2 = at(u + 8);
        g.strokePoints([{ x: p0[0], y: p0[1] }, { x: p1[0], y: p1[1] }, { x: p2[0], y: p2[1] }], false);
      }
      return;
    }
    // Sombra oscura debajo para que destaque sobre cualquier suelo
    const draw = (w, c, al) => {
      g.lineStyle(w, c, al);
      if (t.kind === 'circle' && t.blob != null) {
        g.strokePoints(blobPoints(t.x, t.y, t.radius, t.blob), true);
      } else if (t.kind === 'circle') {
        g.strokeCircle(t.x, t.y, t.radius);
      } else if (t.kind === 'rect') {
        g.strokeRect(t.x - t.w / 2, t.y - t.h / 2, t.w, t.h);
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
      } else if (a && a.type === 'burrow' && cfg.burrow) {
        // La Seta Madre se entierra: tiembla y gira sobre su pie (aviso) y luego se encoge hacia el suelo.
        const c = cfg.burrow;
        const W = c.windup || 0;
        if (a.t < W) {
          const k = a.t / Math.max(0.01, W);
          mode = 'shake';
          opts.rot = Math.sin(now * (14 + 16 * k)) * (0.08 + 0.17 * k);
          opts.sx = 1 + 0.06 * k;
          opts.sy = 1 - 0.08 * k;
        } else {
          const k = Math.min(1, (a.t - W) / Math.max(0.01, c.sink));
          mode = 'shake';
          opts.sy = Math.max(0.02, 1 - k);
          opts.sx = 1 + 0.25 * k;
        }
      } else if (a && CHARGES.has(a.type) && a.aim != null) {
        // Embestidas (Rabito, El Anaconda, El Ciervan Gogh, el esbirro): se agacha y se lanza.
        look = { dx: Math.cos(a.aim), dy: Math.sin(a.aim) };
        if (a.step >= 2) {
          mode = 'dash';
          opts.dashDir = Math.abs(look.dx) > 0.3 ? Math.sign(look.dx) : 0;
        } else {
          mode = 'charge';
          opts.chargeK = a.t / Math.max(0.01, pick(cfg[a.type].warn, ai.phase === 2 ? 1 : 0));
        }
      } else if (a && cfg[a.type]?.charge && a.t < cfg[a.type].charge) {
        mode = 'charge';
        opts.chargeK = a.t / cfg[a.type].charge;
      } else if (a && cfg[a.type]?.warn != null && a.t < pick(cfg[a.type].warn, ai.phase === 2 ? 1 : 0)) {
        // Barrerazos: se agacha mientras avisa.
        mode = 'charge';
        opts.chargeK = a.t / pick(cfg[a.type].warn, ai.phase === 2 ? 1 : 0);
      }
      // Brota del suelo al salir (La Seta Madre): de bajita a su altura, con un pequeño rebote.
      if (eData.emergeT > 0) {
        const E = cfg.burrow?.emerge || 0.3;
        eData.emergeT = Math.max(0, eData.emergeT - dt);
        const k = 1 - eData.emergeT / E;
        const back = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); // Back.easeOut
        opts.sy = (opts.sy || 1) * (0.3 + 0.7 * back);
        opts.sx = (opts.sx || 1) * (1.15 - 0.15 * k);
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

  // De dónde sale el chorro de El Anaconda (de la cintura, hacia `aim`).
  shiftStreamOrigin(boss, aim, sc = 1) {
    return { x: boss.x + Math.cos(aim) * 10 * sc, y: boss.y + 6 * sc + Math.sin(aim) * 6 * sc, aim };
  },

  // Meadita (sb.streams) y chorro del Chorrazo (sb.jets) de El Anaconda: mueve, golpea y dibuja.
  updateShiftStreams(dt, g) {
    const sb = this._sb;
    // Lentitud de la Meadita: sigue un poco después de salir del chorro.
    this._peeSlowT = Math.max(0, (this._peeSlowT || 0) - dt);
    if (!(this._peeSlowT > 0)) this._peeSlowMult = 1;
    const hidden = Boolean(this.inCraDimension);
    for (let i = sb.streams.length - 1; i >= 0; i--) {
      const s = sb.streams[i];
      s.t += dt;
      const total = s.grow + s.hold + STREAM_CUT;
      if (!s.boss.active || s.t >= total) { sb.streams.splice(i, 1); continue; }
      // Gira despacio hacia ti.
      const want = Math.atan2(this.player.y - s.boss.y, this.player.x - s.boss.x);
      const d = angleDiff(want, s.aim);
      s.aim += Math.sign(d) * Math.min(Math.abs(d), s.turn * dt);
      const o = this.shiftStreamOrigin(s.boss, s.aim, s.sc);
      // Crece (gana terreno) y, al cortarse, se recoge desde el jefe hacia la punta.
      const tip = s.len * Math.min(1, s.t / s.grow);
      const cut = s.t > s.grow + s.hold ? s.len * (s.t - s.grow - s.hold) / STREAM_CUT : 0;
      const ca = Math.cos(s.aim);
      const sa = Math.sin(s.aim);
      if (!hidden) this.drawPeeStream(g, s, o, ca, sa, cut, tip);
      // ¿Te toca? (la parte del chorro que hay ahora, con tus pies)
      const line = { kind: 'line', x: o.x + ca * cut, y: o.y + sa * cut, aim: s.aim, length: Math.max(0, tip - cut), width: s.width };
      s.tickT -= dt;
      if (!hidden && line.length > 4 && this.isPointInTelegraph(line, this.player.x, this.player.y + 6, 10)) {
        this._peeSlowT = s.slowLinger;
        this._peeSlowMult = s.slowMult;
        if (s.tickT <= 0) {
          s.tickT = s.tick;
          this.damagePlayer(s.damage, { source: s.source, color: '#facc15' });
          // Logro oculto "Huelo tu miedo": este Anaconda ya te ha salpicado.
          const bd = s.boss.getData('enemy');
          if (bd) bd.peeHit = true;
        }
      }
    }
    // Chorrazo: abanico de 7 chorros de líquido (como la Meadita) que salen de golpe y se recogen.
    for (let i = sb.jets.length - 1; i >= 0; i--) {
      const j = sb.jets[i];
      j.t += dt;
      if (j.t >= j.dur) { sb.jets.splice(i, 1); continue; }
      if (hidden) continue;
      const k = j.t / j.dur;
      const tip = j.length * Math.min(1, j.t / 0.12);
      const cut = j.length * Math.max(0, (k - 0.55) / 0.45);
      const N = 7;
      for (let n = 0; n < N; n++) {
        const ang = j.aim + (n / (N - 1) - 0.5) * j.arc;
        const fake = { t: j.t + n * 0.37, aim: ang, width: 14 };
        this.drawPeeStream(g, fake, { x: j.x0, y: j.y0 }, Math.cos(ang), Math.sin(ang), cut, tip);
      }
    }
  },

  // Dibujo de la Meadita: un hilo de líquido amarillo fosforito que hace un pequeño arco (sale de la
  // cintura y cae al suelo), ondula, lleva gotitas que viajan por él hacia la punta y salpica al caer.
  // Solo es el dibujo: lo que hace daño es la franja recta del suelo (updateShiftStreams).
  drawPeeStream(g, s, o, ca, sa, cut, tip) {
    const len = tip - cut;
    if (len <= 2) return;
    const now = s.t;
    const nx = -sa;                         // perpendicular al chorro (para la ondulación)
    const ny = ca;
    const arc = Math.min(22, len * 0.12);   // altura del arco
    // Punto del chorro a la fracción u (0 = jefe, 1 = punta), con arco hacia arriba y ondulación.
    const at = (u, extraWob = 0) => {
      const d = cut + len * u;
      const wob = Math.sin(u * 9 - now * 22) * (1.2 + 1.8 * u) + extraWob;
      return {
        x: o.x + ca * d + nx * wob,
        y: o.y + sa * d + ny * wob - Math.sin(Math.PI * u) * arc
      };
    };
    const N = Math.max(8, Math.round(len / 10));
    // Hilo: tres pasadas (halo, cuerpo y brillo), más fino hacia la punta.
    const pass = (width, color, alpha) => {
      for (let i = 0; i < N; i++) {
        const u0 = i / N;
        const u1 = (i + 1) / N;
        const p0 = at(u0);
        const p1 = at(u1);
        g.lineStyle(Math.max(1, width * (1 - u0 * 0.55)), color, alpha);
        g.lineBetween(p0.x, p0.y, p1.x, p1.y);
      }
    };
    pass(s.width * 0.75, 0xa3e635, 0.35);   // halo verdoso
    pass(s.width * 0.42, 0xeaff00, 0.95);   // amarillo fosforito
    pass(2, 0xfefce8, 0.85);                // brillo
    // Gotitas que viajan por el chorro hacia la punta (y alguna que se separa un poco).
    for (let k = 0; k < 14; k++) {
      const u = ((k / 14) + now * 1.6) % 1;
      const side = Math.sin(k * 12.9898) * (2 + 5 * u);
      const p = at(u, side);
      g.fillStyle(k % 3 ? 0xeaff00 : 0xfef08a, 0.95);
      g.fillCircle(p.x, p.y, 1.4 + (k % 3) * 0.7);
    }
    // Salpicadura al caer: gotitas que saltan alrededor de la punta y un charquito.
    const end = at(1);
    g.fillStyle(0xd9f99d, 0.35);
    g.fillEllipse(end.x, end.y + 2, 26, 9);
    g.fillStyle(0xeaff00, 0.95);
    for (let k = 0; k < 6; k++) {
      const an = s.aim + Math.PI + (Math.random() - 0.5) * 3;
      const r = 4 + Math.random() * 12;
      g.fillCircle(end.x + Math.cos(an) * r, end.y + Math.sin(an) * r * 0.5 - Math.random() * 8, 1.2 + Math.random() * 1.6);
    }
  },

  // ¡Serpientes a mí! (El Anaconda): `count` serpientes entran por un lado de la pantalla (izquierdo o
  // derecho al azar, cada una el suyo) a distintas alturas alrededor de ti y la cruzan en horizontal.
  // Se marca su trayectoria `warn` s antes de que entren; salen escalonadas (`stagger` s).
  spawnAnacondaSnakes(c, ph) {
    const view = this.cameras.main.worldView;
    const halfW = view.width / 2 + 40;
    const cx = view.centerX;
    const n = between(c.count, ph);
    for (let i = 0; i < n; i++) {
      const dirX = Math.random() < 0.5 ? 1 : -1;
      const y = this.player.y + (n > 1 ? (i / (n - 1) - 0.5) * 2 * c.spread : 0) + (Math.random() - 0.5) * 30;
      const delay = c.warn + i * c.stagger;
      // Fuera de la pantalla, tan lejos como para llegar al borde justo cuando acaba su aviso.
      const x = cx - dirX * (halfW + c.speed * delay);
      this.addShiftTelegraph({ kind: 'line', x: cx - dirX * halfW, y, aim: dirX > 0 ? 0 : Math.PI, length: halfW * 2, width: 26, warn: delay, color: 0x65a30d, owner: null, damage: 0, visualOnly: true });
      const enemy = this.spawnEnemy(false, false, x, y, 1, { forceType: 'snake', noGolden: true });
      if (!enemy) continue;
      const eData = enemy.getData('enemy');
      eData.isStampede = true;
      eData.anacondaSnake = true;
      eData.speed = c.speed;
      eData.stampede = { cx, cy: y, dirX, dirY: 0, end: halfW + 60 };
      enemy._noCrowd = true;
      enemy.body.setCircle(7, enemy.width / 2 - 7, enemy.height / 2 - 7);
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
    // Parpadeo de dibujos animados: jugador / esqueleto (rayos X), 7 veces por segundo (antes 14: no
    // daba tiempo a verlo). Mismo tamaño que el dibujo del personaje.
    const bones = Math.floor(s.t * 7) % 2 === 0;
    this._sbSkel.setVisible(bones).setPosition(this.player.x, this.player.y).setDepth(this.player.depth + 1)
      .setFlipX(this.player.flipX).setScale(this.player.displayHeight / this._sbSkel.height);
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
