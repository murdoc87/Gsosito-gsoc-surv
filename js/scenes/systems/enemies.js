// @ts-nocheck
// Aparición de enemigos, proyectiles enemigos y hordas.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { AudioSys } from '../../audio.js?v=224';
import { pickEnemySpawnConfig, getCurrentWave, ENEMY_IMAGE_SPRITES, ELITE } from '../../data/enemies.js?v=224';
import { HORDES } from '../../data/hordes.js?v=224';
import Phaser from '../../phaser.js?v=224';
import { getEnemyDepth, applyEnemyFacing, setDepthIfChanged, WORLD_BASE_DEPTH } from '../../utils.js?v=224';
import { GOLDEN_HP, GOLDEN_ATTACKS, GOLDEN_TIMING } from '../../data/goldenEnemies.js?v=224';
import { getShiftToughness } from '../../data/shifts/index.js?v=224';

// Enemigos dorados: de vez en cuando un enemigo normal sale dorado, más duro y con un ataque según
// su familia (embestida, lluvia de chapas, pisotón o esporas: systems/goldenEnemies.js).
// Son los jefecillos de Vampire Survivors (15/12/2026): uno cada ~7 % del turno, con vida × tu nivel y
// siempre con cofre. Cuándo salen y su vida: data/goldenEnemies.js (GOLDEN_TIMING y GOLDEN_HP).
// (Hasta el 15/12/2026: el primero hacia el 4:00-5:00 y luego uno cada 150-180 s.)
const GOLDEN_MAX_SPEED = 95;           // el extra del dorado no le hace más rápido que el jugador (100)
const GOLDEN_TINT = 0xffd54a;
const GOLDEN_SHINE_TINT = 0xfff7cc;    // destello breve
// Más duros que su versión normal: +40 % de daño (antes +25 %), algo más rápidos (+12 %), más
// grandes y x6 de XP (antes x4). Sus ataques, por familias: systems/goldenEnemies.js.
// (La vida va aparte: data/goldenEnemies.js → GOLDEN_HP, × tu nivel.)
const GOLDEN_MULT = { damage: 1.4, speed: 1.12, xp: 6, scale: 1.8 };

// Presión fuera de las hordas: cuántos enemigos caben a la vez y cuántos salen en cada oleada
// según el tiempo de turno (las hordas tienen sus propios valores, abajo).
//   maxActive = maxActiveBase + segundos × maxActivePerSec (como mucho maxActiveCap)
//   oleada    = 1 + 1 cada burstEverySec segundos (como mucho maxBurst)
// Autoapuntado (pickAimTargets): probabilidad de que cada disparo autoapuntado vaya a un jefe o a un
// enemigo dorado que esté a tiro, en lugar de al enemigo más cercano. La usan el Láser, la ráfaga
// del Rayo Omega, el Tamper y los disparos del Enjambre de drones.
export const AUTO_AIM = { priorityChance: 0.5, tamperRange: 520 };

// Enemigos atascados contra un obstáculo (checkEnemyStuck): cada `every` s, si ha avanzado menos
// de `minProgress` de lo esperado, está a más de `minPlayerDist` del jugador y toca un obstáculo,
// rodea durante `detour` s (de lado y `back` hacia atrás).
const STUCK = { every: 0.5, minProgress: 0.25, minPlayerDist: 90, detour: 0.6, back: 0.35 };

// Aparición continua (updateEnemySpawning): como mucho SPAWN_CAP enemigos vivos a la vez, y por debajo
// del mínimo de la oleada salen SPAWN_FILL_PER_FRAME por frame.
const SPAWN_CAP = 180;
const SPAWN_FILL_PER_FRAME = 2;
// Rezagados (relocateStragglers), como en Vampire Survivors: el enemigo que se queda a más de
// RELOCATE_DIST_MULT × la distancia de aparición se recoloca fuera de la pantalla, casi siempre por
// delante. Antes, caminando siempre hacia el mismo lado, la cola de rezagados llenaba el tope de
// vivos y dejaban de salir enemigos (10/12/2026). Se revisa cada RELOCATE_EVERY s, como mucho
// RELOCATE_MAX por vez.
const RELOCATE_DIST_MULT = 1.8;
const RELOCATE_EVERY = 0.5;
const RELOCATE_MAX = 15;
// Mientras dura una horda (tier de data/hordes.js): `every` × everyMult (más seguido), `min` ×
// minMult (más enemigos a la vez) y vida × hpMult. El tier 3 (horda mortal) sale además en rojo, más
// rápido y con más daño (elite).
// (Antes: intervalo ×0,55 / ×0,36 en las hordas 1 y 2, y tras cada horda la presión subía para
// siempre ×1,3-×1,75; ahora la subida la llevan las oleadas, poco a poco.)
const HORDE_SPAWN = {
  0: { everyMult: 1, minMult: 1, hpMult: 1, elite: null },
  1: { everyMult: 0.7, minMult: 1.3, hpMult: 1, elite: null },
  2: { everyMult: 0.55, minMult: 1.3, hpMult: 1.15, elite: null },
  3: { everyMult: 0.25, minMult: 2, hpMult: 1.7, elite: { speedMult: 1.38, dmgMult: 1.4, tint: 0xfca5a5 } }
};

export const EnemyMethods = {
  computeCutOffSpawnPosition(slotIndex = 0, totalSlots = 1) {
    const dist = Math.hypot(this.scale.width / 2, this.scale.height / 2) + 55;
    const pVx = this.player?.body?.velocity?.x || 0;
    const pVy = this.player?.body?.velocity?.y || 0;
    const moving = Math.hypot(pVx, pVy) > 12;

    const headingAngle = moving
      ? Math.atan2(pVy, pVx)
      : (this.isLookingLeft ? Math.PI : 0);

    const cutOff = Math.random() < 0.65;
    const baseAngle = cutOff ? headingAngle : Math.random() * Math.PI * 2;
    const spreadArc = cutOff ? 1.15 : Math.PI * 2;
    const offset = totalSlots > 1
      ? ((slotIndex / (totalSlots - 1)) - 0.5) * spreadArc
      : (Math.random() - 0.5) * spreadArc;

    const finalAngle = baseAngle + offset;
    return {
      x: this.player.x + Math.cos(finalAngle) * dist,
      y: this.player.y + Math.sin(finalAngle) * dist
    };
  },

  spawnBlockingFormation(count = 4, isSupreme = false) {
    const steps = Math.max(2, count);
    for (let i = 0; i < steps; i++) {
      const pos = this.computeCutOffSpawnPosition(i, steps);
      this.spawnEnemy(false, false, pos.x, pos.y, isSupreme ? 1.15 : 1);
    }
  },

  // ¿El siguiente enemigo normal sale dorado? Uno cada ~7 % del turno (data/goldenEnemies.js →
  // GOLDEN_TIMING), nunca más de GOLDEN_TIMING.maxAlive vivos ni dentro de la sala CRA.
  shouldSpawnGolden() {
    if (this.forceNextGolden) {
      this.forceNextGolden = false;
      return true;
    }
    if (this.inCraDimension || this.levelCleared) return false;
    if (this.nextGoldenTime == null) {
      this.nextGoldenTime = (this.shift?.bossAt || 720) * GOLDEN_TIMING.first;
    }
    if (this.elapsedTime < this.nextGoldenTime) return false;
    if ((this.goldenAliveCount || 0) >= GOLDEN_TIMING.maxAlive) return false;
    this.nextGoldenTime = this.elapsedTime + (this.shift?.bossAt || 720) * Phaser.Math.FloatBetween(...GOLDEN_TIMING.every);
    return true;
  },

  // ¿El siguiente enemigo normal sale élite morado? (data/enemies.js → ELITE)
  shouldSpawnElite() {
    if (this.inCraDimension || this.levelCleared) return false;
    if (this.elapsedTime < (this.shift?.bossAt || 720) * ELITE.from) return false;
    if ((this.eliteAliveCount || 0) >= ELITE.maxAlive) return false;
    return Math.random() < ELITE.chance;
  },

  // Devuelve el sprite del enemigo normal creado (los jefes no devuelven nada).
  // eliteOpts: speedMult, dmgMult, tint, noGolden (nunca sale dorado, p. ej. la estampida) y
  // forceType (un tipo concreto de data/enemies.js, p. ej. los que invoca el jefe de mantenimiento).
  spawnEnemy(forceBoss = false, isSupremeColossus = false, customX = null, customY = null, hpScale = 1, eliteOpts = null) {
    const pos = (typeof customX === 'number' && typeof customY === 'number')
      ? { x: customX, y: customY }
      : this.computeCutOffSpawnPosition(0, 1);
    const ex = pos.x;
    const ey = pos.y;

    if (forceBoss) {
      this.bossSpawnCount = (this.bossSpawnCount || 0) + 1;

      if (!isSupremeColossus) {
        // Mini-jefe Tolcrap (variantes en systems/bosses.js → TOLCRAP_VARIANTS).
        this.spawnTolcrap(eliteOpts?.tolcrapVariant || 'normal', ex, ey);
        return;
      }

      // Jefe final del turno de día: el Inspector de EULEN (systems/inspector.js).
      this.spawnInspectorBoss(ex, ey);
      return;
    }

    let baseCfg = eliteOpts?.forceType
      ? pickEnemySpawnConfig([{ until: Infinity, mix: { [eliteOpts.forceType]: 1 } }], 0, 0)
      : pickEnemySpawnConfig(this.shift.waves, this.elapsedTime, Math.random());
    // Tope de un tipo a la vez (typeCap del guion, p. ej. 10 tractores de noche): si ya está lleno,
    // se sortea otra vez la mezcla del tramo sin ese tipo.
    // (Los de tipo forzado, como las serpientes de El Anaconda o los que invoca un jefe, no cuentan.)
    const cap = eliteOpts?.forceType ? null : this.shift.typeCap?.[baseCfg.typeId];
    if (typeof cap === 'number' && this.countAliveEnemyType(baseCfg.typeId) >= cap) {
      const wave = getCurrentWave(this.shift.waves, this.elapsedTime);
      const mix = { ...wave.mix };
      delete mix[baseCfg.typeId];
      if (Object.keys(mix).length > 0) baseCfg = pickEnemySpawnConfig([{ until: Infinity, mix }], 0, Math.random());
    }
    // Dureza extra del turno (p. ej. la tarde desde el 2:30: data/shifts/afternoon.js).
    const tough = getShiftToughness(this.shift, this.elapsedTime, this._playerPower ?? 0);
    // Vida fija por tipo (data/enemies.js) × hpScale de la aparición (hordas) × dureza del turno.
    // (× extra de la tienda: systems/pressure.js → getShopMult.)
    // hpPerLevel (p. ej. la barrera de obra): vida = hpPerLevel × tu nivel al aparecer, como en VS.
    const level = this.player?.getData('stats')?.level || 1;
    const baseHp = baseCfg.hpPerLevel ? baseCfg.hpPerLevel * level : baseCfg.hp;
    const cfg = { ...baseCfg, hp: baseHp * hpScale * tough.hp * this.getShopMult('hp'), damage: baseCfg.damage * tough.damage };
    // Si el enemigo tiene imagen propia (y ha cargado), se usan su hoja de sprites, escala,
    // orientación y círculo de colisión en lugar de los del gráfico generado por código.
    const img = ENEMY_IMAGE_SPRITES[cfg.key];
    const useImage = Boolean(img && this.hasValidTexture(img.sheetKey));
    if (useImage) {
      cfg.scale = img.scale * (cfg.scaleMult || 1); // variantes más grandes o más pequeñas (data/enemies.js)
      cfg.facingLeftByDefault = img.facingLeftByDefault;
      cfg.radius = img.radius;
    }

    const isGolden = !eliteOpts?.noGolden && !cfg.noGolden && this.shouldSpawnGolden();
    const speedBeforeGolden = cfg.speed * (eliteOpts?.speedMult || 1);
    if (isGolden) {
      // El dorado sustituye al tinte rojo de la 3ª horda, pero conserva su velocidad y daño extra.
      // Vida × tu nivel, como los jefecillos de VS (data/goldenEnemies.js → GOLDEN_HP), y como poco
      // minTypeMult × la de su tipo.
      const perLevel = GOLDEN_HP.perLevel[cfg.typeId] ?? GOLDEN_HP.default;
      cfg.hp = Math.max(cfg.hp * GOLDEN_HP.minTypeMult, perLevel * level * this.getShopMult('hp'));
      cfg.xp = Math.round(cfg.xp * GOLDEN_MULT.xp);
      eliteOpts = {
        speedMult: (eliteOpts?.speedMult || 1) * GOLDEN_MULT.speed,
        dmgMult: (eliteOpts?.dmgMult || 1) * GOLDEN_MULT.damage,
        tint: GOLDEN_TINT
      };
    }

    // Élite morado (data/enemies.js → ELITE): solo en las oleadas y hordas normales (sin eliteOpts), nunca
    // dorado a la vez. Mucha más vida, algo más de daño, más lento y grande, con contorno morado neón.
    const isElite = !isGolden && !eliteOpts && !cfg.noGolden && this.shouldSpawnElite();
    if (isElite) cfg.hp = Math.max(cfg.hp * ELITE.hp, ELITE.hpPerLevel * level * this.getShopMult('hp'));

    // Horas extra (data/shifts/index.js → OVERTIME.speedMult): enemigos normales más rápidos.
    const speedMult = (eliteOpts?.speedMult || 1) * (this.shift?.overtime?.speedMult || 1) * (isElite ? ELITE.speed : 1);
    const dmgMult = (eliteOpts?.dmgMult || 1) * (isElite ? ELITE.damage : 1);
    let finalSpeed = Math.round(cfg.speed * speedMult);
    // Un cuervo dorado (92 × 1,12) iba más rápido que el jugador. Solo se limita el extra del dorado:
    // los de la horda mortal siguen siendo más rápidos.
    if (isGolden) finalSpeed = Math.round(Math.max(Math.min(finalSpeed, GOLDEN_MAX_SPEED), speedBeforeGolden));
    const finalDamage = Math.round(cfg.damage * dmgMult);

    const spriteScale = (cfg.scale || 1) * (isGolden ? GOLDEN_MULT.scale : 1) * (isElite ? ELITE.scale : 1);
    const enemy = useImage
      ? this.enemies.create(ex, ey, img.sheetKey, 0)
      : this.enemies.create(ex, ey, `${cfg.key}_0`);
    enemy.setDepth(getEnemyDepth({ y: ey }, false));
    // Élite: el mismo dibujo con contorno morado (SurvivorScene.ensureEliteAnim, 2 px más por lado).
    const eliteAnim = isElite ? this.ensureEliteAnim(cfg.key) : null;
    enemy.play(eliteAnim || `${cfg.key}_walk`);
    enemy.setScale(spriteScale);
    // Tinte: el del dorado o la horda mortal (eliteOpts) o el de la variante (data/enemies.js → tint).
    const tint = eliteOpts?.tint ?? cfg.tint ?? null;
    if (tint != null) {
      enemy.setTint(tint);
    }
    if (useImage && img.bodyOffset) {
      const pad = (img.outline ? 1 : 0) + (eliteAnim ? 2 : 0); // los rebordes desplazan el dibujo
      enemy.body.setCircle(cfg.radius, img.bodyOffset[0] + pad, img.bodyOffset[1] + pad);
    } else {
      enemy.body.setCircle(cfg.radius);
    }

    enemy.setData('enemy', {
      hp: cfg.hp,
      maxHp: cfg.hp,
      speed: finalSpeed,
      damage: finalDamage,
      xp: cfg.xp,
      isBoss: false,
      type: cfg.key, // dibujo del enemigo (catOrange, mutantRat...): estadísticas de logros
      variant: cfg.typeId, // tipo de la tabla (data/enemies.js; p. ej. catStreet): topes typeCap
      facingLeftByDefault: Boolean(cfg.facingLeftByDefault),
      baseTint: tint,
      isGolden,
      isElite,
      goldenShotTimer: isGolden ? Phaser.Math.FloatBetween(...GOLDEN_ATTACKS.first) : 0, // primer ataque
      goldenAct: null,                                                                  // ataque en curso (goldenEnemies.js)
      goldenShineTimer: isGolden ? Phaser.Math.FloatBetween(0.4, 1.2) : 0,
      orbCd: 0,
      waterTrail: Boolean(cfg.waterTrail), // personal de limpieza: va dejando charcos (waterTrail.js)
      sporeTrail: Boolean(cfg.sporeTrail), // seta con patas: va dejando nubes de esporas (spores.js)
      kamikaze: cfg.kamikaze || null,      // setilla azul: revienta al llegar a ti (abajo, en updateEnemies)
      mudShot: Boolean(cfg.mudShot)        // caquita: lanza barro de vez en cuando (mud.js)
    });

    if (isGolden) {
      this.goldenAliveCount = (this.goldenAliveCount || 0) + 1;
      AudioSys.fireworkPop();
      this.addFloatingText(this.player.x, this.player.y - 38, '✨ ¡HA APARECIDO UN ENEMIGO DORADO!', '#facc15');
    }
    if (isElite) this.eliteAliveCount = (this.eliteAliveCount || 0) + 1;
    return enemy;
  },

  // Halo morado que late a los pies de los élites (data/enemies.js → ELITE.glow).
  drawEliteEnemyFx(enemy, time) {
    if (!this.goldenGlowGraphics) this.goldenGlowGraphics = this.add.graphics().setDepth(WORLD_BASE_DEPTH - 5);
    const g = this.goldenGlowGraphics;
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.008 + enemy.x * 0.02);
    const w = Math.max(26, enemy.displayWidth * 0.95);
    const h = Math.max(12, enemy.displayHeight * 0.38);
    const footY = enemy.y + enemy.displayHeight * 0.32;
    g.fillStyle(ELITE.glow, 0.14 + 0.14 * pulse);
    g.fillEllipse(enemy.x, footY, w * (1.1 + 0.15 * pulse), h * 1.25);
    g.fillStyle(0xf0abfc, 0.18 + 0.14 * pulse);
    g.fillEllipse(enemy.x, footY, w * 0.7, h * 0.75);
  },

  // Brillo de los dorados: halo pulsante en el suelo (capa por debajo de todo) y destellos encima.
  drawGoldenEnemyFx(enemy, eData, time, dt) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.006 + enemy.x * 0.01);
    if (!this.goldenGlowGraphics) {
      this.goldenGlowGraphics = this.add.graphics().setDepth(WORLD_BASE_DEPTH - 5);
    }
    const g = this.goldenGlowGraphics;
    const w = Math.max(30, enemy.displayWidth * 1.05);
    const h = Math.max(14, enemy.displayHeight * 0.42);
    const footY = enemy.y + enemy.displayHeight * 0.32;
    g.fillStyle(0xfacc15, 0.12 + 0.12 * pulse);
    g.fillEllipse(enemy.x, footY, w * (1.15 + 0.12 * pulse), h * 1.3);
    g.fillStyle(0xfde68a, 0.22 + 0.18 * pulse);
    g.fillEllipse(enemy.x, footY, w * 0.8, h * 0.85);

    // Destellos: dos estrellitas de 4 puntas que giran alrededor del enemigo.
    const s = this.enemyHpBarsGraphics;
    if (s) {
      for (let k = 0; k < 2; k++) {
        const a = time * 0.0025 + k * Math.PI;
        const r = enemy.displayWidth * 0.45 + 4;
        const sx = enemy.x + Math.cos(a) * r;
        const sy = enemy.y - enemy.displayHeight * 0.1 + Math.sin(a) * r * 0.55;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.009 + k * 1.7));
        const len = 2 + 3 * tw;
        s.fillStyle(0xfffbeb, 0.95 * tw);
        s.fillRect(Math.round(sx - 0.5), Math.round(sy - len), 1.5, len * 2);
        s.fillRect(Math.round(sx - len), Math.round(sy - 0.5), len * 2, 1.5);
      }
    }

    // Destello del sprite: cada ~1,3 s se aclara 0,12 s (si no está parpadeando por un golpe).
    if (!(eData.hitFlashTimer > 0)) {
      eData.goldenShineTimer -= dt;
      if (eData.goldenShineTimer <= 0) {
        if (eData.goldenShining) {
          eData.goldenShining = false;
          eData.goldenShineTimer = Phaser.Math.FloatBetween(1.0, 1.6);
          enemy.setTint(GOLDEN_TINT);
        } else {
          eData.goldenShining = true;
          eData.goldenShineTimer = 0.12;
          enemy.setTint(GOLDEN_SHINE_TINT);
        }
      }
    }
  },

  // Crea un proyectil enemigo que viaja en línea recta y se autodestruye tras lifeMs.
  // opts: depth, scale, tint, bodyCircle [radio, offX, offY], angularVelocity,
  //       trail (color de la estela que le dibuja la Sala CRA).
  // Sale del pool de proyectiles (ver acquireProjectile en weapons.js): todo lo que se puede
  // cambiar se vuelve a fijar aquí, porque el sprite puede venir de un disparo anterior.
  spawnEnemyProjectile(x, y, texKey, angle, speed, damage, lifeMs, opts = {}) {
    const proj = this.acquireProjectile(this.enemyProjectiles, x, y, texKey);
    proj.setDepth(opts.depth ?? 0);
    if (opts.scale != null) proj.setScale(opts.scale);
    if (opts.tint != null) proj.setTint(opts.tint);
    if (opts.bodyCircle) proj.body.setCircle(...opts.bodyCircle);
    proj.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    if (opts.angularVelocity) proj.setAngularVelocity(opts.angularVelocity);
    let d = proj.getData('enemyProj');
    if (!d) {
      d = {};
      proj.setData('enemyProj', d);
    }
    d.damage = damage;
    d.trail = opts.trail ?? null;
    d.parte = false;
    d.slow = opts.slow ?? null; // { mult, time }: te ralentiza al golpearte (Despido masivo)
    d.mud = opts.mud ?? null;   // s de mancha de barro al golpearte (caquitas: systems/mud.js)
    d.source = opts.source ?? null;   // nombre en el informe (p. ej. «Sierras de Tolcrap»); si no, «Proyectiles»
    d.sparkle = Boolean(opts.sparkle); // estrella dorada con brillo y estela (systems/goldenEnemies.js)
    d.life = lifeMs / 1000;
    return proj;
  },

  // Lanza la horda `id` de data/hordes.js (la llama la línea de tiempo del turno).
  triggerHorde(id) {
    const h = HORDES[id];
    if (!h) {
      console.warn('[turno] horda desconocida:', id);
      return;
    }
    this.hordeTier = h.tier;
    this.hordeActiveTimer = h.duration;

    AudioSys.hordeAlert();
    if (h.shake) this.cameras.main.shake(h.shake[0], h.shake[1]);
    if (h.flash) this.cameras.main.flash(h.flash[0], h.flash[1], h.flash[2], h.flash[3], false);
    this.showHordeBanner(h.banner, h.color);

    h.groups.forEach(group => {
      // Los grupos con retraso se cuentan en updateHordePendingGroups() (respeta pausas y tickets).
      if (group.delay > 0) this.hordePendingGroups.push({ timer: group.delay, group });
      else this.spawnHordeGroup(group);
    });
  },

  // Un grupo de una horda: en formación cortando el paso (ring) o en sitios al azar.
  spawnHordeGroup(group) {
    const { count, ring, hpScale = 1, elite = null } = group;
    for (let i = 0; i < count; i++) {
      const pos = ring ? this.computeCutOffSpawnPosition(i, Math.max(2, count)) : null;
      this.spawnEnemy(false, false, pos?.x ?? null, pos?.y ?? null, hpScale, elite);
    }
  },

  updateHordePendingGroups(dt) {
    const pending = this.hordePendingGroups;
    if (!pending || pending.length === 0) return;
    for (let i = pending.length - 1; i >= 0; i--) {
      pending[i].timer -= dt;
      if (pending[i].timer <= 0) {
        const { group } = pending[i];
        pending.splice(i, 1);
        this.spawnHordeGroup(group);
      }
    }
  },

  // MURO DE BARRERAS (16/12/2026; como el muro de flores de Vampire Survivors): sale UNA vez por turno, con el
  // segundo mini-jefe (data/shifts → evento miniBoss con wallRing). Un anillo de RING.count barreras alrededor del jugador, justo fuera de la pantalla, que se va cerrando despacio (su velocidad).
  // Al principio los huecos dejan escapar; cuanto más se cierra, más juntas van. Se rompe a golpes
  // (vida × tu nivel: data/enemies.js → barrier).
  spawnBarrierRing(type = 'barrier') {
    const RING = { count: 40, margin: 40 };
    const p = this.player;
    const R = Math.hypot(this.scale.width / 2, this.scale.height / 2) + RING.margin;
    const off = Math.random() * Math.PI * 2;
    for (let i = 0; i < RING.count; i++) {
      const a = off + (i / RING.count) * Math.PI * 2;
      this.spawnEnemy(false, false, p.x + Math.cos(a) * R, p.y + Math.sin(a) * R, 1, { forceType: type, noGolden: true });
    }
    this.showHordeBanner?.('🚧 ¡TE HAN VALLADO! ¡ROMPE EL CERCO! 🚧', '#f59e0b');
  },

  // Aparición continua de enemigos (como en Vampire Survivors): cada tramo de oleada del turno
  // (data/shifts/) marca `min`, cuántos enemigos tiene que haber vivos como mínimo (si hay menos,
  // salen enseguida hasta llegar), y `every`, cada cuántos segundos sale uno más. Las hordas lo
  // aceleran mientras duran (HORDE_SPAWN).
  updateEnemySpawning(dt) {
    if (this.inCraDimension || this.levelCleared) return;
    const wave = getCurrentWave(this.shift.waves, this.elapsedTime);
    const H = HORDE_SPAWN[this.hordeTier || 0] || HORDE_SPAWN[0];
    // Calma en el jefe final (finalCalm del guion, de noche): desde "la puerta roja te llama" y con el
    // jefe fuera salen menos enemigos normales, para que el duelo sea lo importante. No en la horda mortal.
    const FC = this.shift.finalCalm;
    const calm = FC && (this.doorCall || this.finalBossSpawned) && (this.hordeTier || 0) < 3 ? FC : null;
    const minAlive = Math.min(SPAWN_CAP, Math.round((wave.min ?? 20) * H.minMult * (calm?.minMult ?? 1)));
    const every = (wave.every ?? 0.6) * H.everyMult * (calm?.everyMult ?? 1);
    let active = this.enemies.countActive(true);
    if (active >= SPAWN_CAP) return;
    // Por debajo del mínimo: salen unos pocos por frame hasta llegar (fuera de la pantalla).
    if (active < minAlive) {
      const n = Math.min(SPAWN_FILL_PER_FRAME, minAlive - active);
      for (let i = 0; i < n; i++) this.spawnEnemy(false, false, null, null, H.hpMult, H.elite);
      return;
    }
    this.spawnTimer += dt;
    if (this.spawnTimer < every) return;
    this.spawnTimer = 0;
    this.spawnEnemy(false, false, null, null, H.hpMult, H.elite);
  },

  // Cuántos enemigos vivos de un tipo (eData.type) hay ahora (para typeCap).
  countAliveEnemyType(key) {
    const list = this.enemies.getChildren();
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.active) continue;
      const d = e.getData('enemy');
      if (d && (d.variant || d.type) === key && d.hp > 0) n++; // por tipo de la tabla (variante incluida)
    }
    return n;
  },

  // Rezagados: ver RELOCATE_DIST_MULT. No se mueven las estampidas ni las serpientes (van por su carril),
  // los jefes que están saliendo por la puerta o en mitad de un ataque, ni nada en la Sala CRA.
  relocateStragglers(dt) {
    if (this.inCraDimension || !this.player || this.gameState !== 'PLAYING') return;
    this._relocateT = (this._relocateT || 0) - dt;
    if (this._relocateT > 0) return;
    this._relocateT = RELOCATE_EVERY;
    const spawnDist = Math.hypot(this.scale.width / 2, this.scale.height / 2) + 55;
    const far2 = (spawnDist * RELOCATE_DIST_MULT) ** 2;
    const px = this.player.x;
    const py = this.player.y;
    const list = this.enemies.getChildren();
    let moved = 0;
    for (let i = 0; i < list.length && moved < RELOCATE_MAX; i++) {
      const e = list[i];
      if (!e.active || !e.body) continue;
      const d = e.getData('enemy');
      if (!d || d.hp <= 0 || d.isStampede || d.isCorruptOperator || d.entranceT > 0 || d.ai?.action) continue;
      const dx = e.x - px;
      const dy = e.y - py;
      if (dx * dx + dy * dy < far2) continue;
      const pos = this.computeCutOffSpawnPosition(0, 1);
      e.body.reset(pos.x, pos.y);
      d.detourT = 0;
      d.knockT = 0;
      if (d.shiftBoss) this.resetShiftBossChain?.(e);
      moved++;
    }
  },

  // Lista de enemigos activos del frame. Se reutiliza el mismo array en cada frame (sin crear
  // basura para el recolector). Ojo: un enemigo puede morir a mitad de frame, por eso los
  // bucles que la usan comprueban enemy.active.
  collectActiveEnemies() {
    const list = this._frameEnemies || (this._frameEnemies = []);
    list.length = 0;
    const children = this.enemies.getChildren();
    for (let i = 0; i < children.length; i++) {
      const e = children[i];
      if (e && e.active) list.push(e);
    }
    return list;
  },

  // Los `count` enemigos vivos más cercanos a (px, py) dentro de maxRange, ordenados por
  // distancia, y cuántos hay en rango en total. Da el mismo resultado que filtrar y ordenar
  // toda la lista (empates incluidos), pero sin ordenarla entera ni calcular raíces cuadradas.
  findNearestEnemies(enemies, count, maxRange, px, py) {
    const maxSq = maxRange * maxRange;
    const targets = [];
    const dists = [];
    let inRange = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      const d = e.getData('enemy');
      if (!d || d.hp <= 0) continue;
      const dx = e.x - px;
      const dy = e.y - py;
      const dsq = dx * dx + dy * dy;
      if (dsq > maxSq) continue;
      inRange++;
      if (count <= 0) continue;
      if (targets.length === count && dsq >= dists[count - 1]) continue;
      let pos = targets.length;
      while (pos > 0 && dists[pos - 1] > dsq) pos--;
      targets.splice(pos, 0, e);
      dists.splice(pos, 0, dsq);
      if (targets.length > count) {
        targets.pop();
        dists.pop();
      }
    }
    // Objeto rompible a tiro y en pantalla (papelera, extintor, farolillo: systems/breakables.js): va PRIMERO,
    // como en Vampire Survivors. Se rompe de un golpe, así que solo cuesta un disparo.
    if (count > 0) {
      const b = this.findNearestBreakable?.(maxRange, px, py);
      if (b) {
        targets.unshift(b);
        if (targets.length > count) targets.pop();
        inRange++;
      }
    }
    return { targets, inRange };
  },

  // AUTOAPUNTADO CON PRIORIDAD: jefes (isBoss) y enemigos dorados (isGolden) vivos a tiro de
  // (px, py), del más cercano al más lejano. El alcance cuenta el tamaño del enemigo: el centro de
  // un jefe grande puede quedar fuera aunque su cuerpo esté a tiro.
  findPriorityTargets(enemies, maxRange, px, py) {
    const list = this._aimPriority || (this._aimPriority = []);
    const dists = this._aimPriorityD || (this._aimPriorityD = []);
    list.length = 0;
    dists.length = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      const d = e.getData('enemy');
      if (!d || d.hp <= 0 || d.isStampede || !(d.isBoss || d.isGolden)) continue;
      const reach = maxRange + (e.body ? e.body.halfWidth : 0);
      const dx = e.x - px;
      const dy = e.y - py;
      const dsq = dx * dx + dy * dy;
      if (dsq > reach * reach) continue;
      let pos = list.length;
      while (pos > 0 && dists[pos - 1] > dsq) pos--;
      list.splice(pos, 0, e);
      dists.splice(pos, 0, dsq);
    }
    return list;
  },

  // Objetivos para `count` disparos autoapuntados: cada disparo, si hay un jefe o dorado a tiro, va
  // a él con probabilidad AUTO_AIM.priorityChance (rotando si hay varios); si no, al siguiente
  // enemigo más cercano, como siempre. Devuelve { targets } igual que findNearestEnemies.
  // Sin esto, con mucha multitud el jefe nunca era el más cercano y no recibía ni un disparo.
  pickAimTargets(enemies, count, maxRange, px, py) {
    const nearest = this.findNearestEnemies(enemies, count, maxRange, px, py);
    const priority = this.findPriorityTargets(enemies, maxRange, px, py);
    if (priority.length === 0 || count <= 0) return nearest;
    const targets = [];
    let n = 0;
    let p = 0;
    for (let i = 0; i < count; i++) {
      if (Math.random() < AUTO_AIM.priorityChance) targets.push(priority[p++ % priority.length]);
      else if (n < nearest.targets.length) targets.push(nearest.targets[n++]);
    }
    return { targets, inRange: nearest.inRange };
  },

  // Movimiento, ataques de jefes, aturdimiento, parpadeo de golpe y barras de vida de los enemigos.
  updateEnemies(time, dt, enemies) {
    this._embersThisFrame = 0;
    if (this.stunFxGraphics) this.stunFxGraphics.clear();
    if (this.enemyHpBarsGraphics) this.enemyHpBarsGraphics.clear();
    if (this.goldenGlowGraphics) this.goldenGlowGraphics.clear();
    let goldenAlive = 0;
    let eliteAlive = 0;

    const camView = this.cameras?.main?.worldView;
    const cullPad = 60;
    const viewMinX = camView ? camView.x - cullPad : -Infinity;
    const viewMaxX = camView ? camView.right + cullPad : Infinity;
    const viewMinY = camView ? camView.y - cullPad : -Infinity;
    const viewMaxY = camView ? camView.bottom + cullPad : Infinity;

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (!enemy.active) continue;
      const eData = enemy.getData('enemy');
      if (!eData) continue;

      // Quemadura (Señal PCI): un tic de daño cada 0,5 s mientras arde y una llamita encima.
      if (eData.burnT > 0) {
        eData.burnT -= dt;
        eData.burnTick = (eData.burnTick ?? 0.5) - dt;
        if (eData.burnTick <= 0) {
          eData.burnTick += 0.5;
          this.damageEnemy(enemy, eData.burnDmg || 1, { noCrit: true, source: 'pci' });
          if (!enemy.active) continue;
        }
        // Normales: tinte naranja que parpadea mientras arde (16/12/2026: antes solo una llamita encima, que
        // en las oleadas no se veía). Jefes, élites y dorados conservan su color.
        const plain = !eData.isBoss && !eData.isElite && !eData.isGolden;
        if (eData.burnT <= 0) {
          eData.burnT = 0; eData.burnDmg = 0;
          if (plain && !(eData.hitFlashTimer > 0)) this.restoreEnemyTint(enemy);
        } else if (plain && !(eData.hitFlashTimer > 0)) {
          enemy.setTint(Math.floor(time / 100 + i) % 2 ? 0xff7a2e : 0xffb347);
        }
        if (eData.burnT > 0 && this.stunFxGraphics && enemy.x > viewMinX && enemy.x < viewMaxX && enemy.y > viewMinY && enemy.y < viewMaxY) {
          // Tres lenguas de fuego alrededor del cuerpo, del tamaño del enemigo.
          const g = this.stunFxGraphics;
          const w = Math.max(10, enemy.displayWidth * 0.5);
          const top = enemy.y - enemy.displayHeight / 2;
          const mid = enemy.y - enemy.displayHeight * 0.1;
          const fl = (k) => Math.sin(time / 55 + i * 1.7 + k) * 2;
          const tongue = (x, y, h, k) => {
            g.fillStyle(0xea580c, 0.85);
            g.fillTriangle(x - 4, y, x + 4, y, x + fl(k), y - h);
            g.fillStyle(0xfde047, 0.9);
            g.fillTriangle(x - 2, y, x + 2, y, x + fl(k) * 0.6, y - h * 0.55);
          };
          tongue(enemy.x, top + 2, 11, 0);
          tongue(enemy.x - w * 0.55, mid, 8, 2);
          tongue(enemy.x + w * 0.55, mid, 8, 4);
          // Pavesas: un píxel naranja que sube (pocas por fotograma, para que la multitud no pese).
          eData.emberT = (eData.emberT ?? Math.random() * 0.25) - dt;
          if (eData.emberT <= 0 && (this._embersThisFrame || 0) < 20) {
            eData.emberT = 0.25;
            this._embersThisFrame = (this._embersThisFrame || 0) + 1;
            this.burstPixels?.(enemy.x, top + 4, [0xf97316, 0xfde047], { speed: [10, 30], up: 50, life: [0.4, 0.7], size: [1, 2] }, 1);
          }
        }
      }

      // Fin del parpadeo blanco de golpe (antes era un temporizador nuevo por cada golpe).
      if (eData.hitFlashTimer > 0) {
        eData.hitFlashTimer -= dt;
        if (eData.hitFlashTimer <= 0) {
          eData.hitFlashTimer = 0;
          this.restoreEnemyTint(enemy);
        }
      }

      // Ralentización de Voceo.
      let moveSpeed = eData.speed;
      if (eData.slowTimer > 0) {
        eData.slowTimer -= dt;
        moveSpeed *= eData.slowMult || 0.6;
      }

      // Sin ataduras (esbirro de UNION libre): no se le puede aturdir.
      if (eData.unstoppable) eData.stunTimer = 0;
      // Desconectado por el Apagón General (+daño recibido, combat.js): se le acaba con el tiempo.
      if (eData.vulnT > 0) eData.vulnT -= dt;

      if (eData.stunTimer && eData.stunTimer > 0) {
        eData.stunTimer = Math.max(0, eData.stunTimer - dt);
        enemy.setVelocity(0, 0);
        // Aturdir al Operador cancela el ataque que esté preparando (sus runas siguen: updateCorruptRoom).
        if (eData.isCorruptOperator) this.onCorruptOperatorStunned(enemy, eData);
        // El Tolcrap no se queda "plegado" a mitad de giro mientras está aturdido.
        if (eData.isTolcrap) this.finishTolcrapTurn(enemy, eData);
        // Los jefes de la tarde pierden el ataque que estaban preparando.
        if (eData.shiftBoss) this.cancelShiftBossAction(enemy, eData);
        // Los dorados también (systems/goldenEnemies.js).
        if (eData.goldenAct) this.cancelGoldenAttack(enemy, eData);
        this.drawStunIcon(enemy, eData, time);
      } else if (eData.isInspector) {
        // Se mueve y ataca él solo: ver systems/inspector.js.
        this.updateInspectorAI(enemy, eData, dt);
        if (!enemy.active) continue;
      } else if (eData.isCorruptOperator) {
        // Se mueve solo cuando presiona (teletransporte y embestida): ver corruptOperator.js.
        this.updateCorruptOperatorAI(enemy, eData, dt);
        if (!enemy.active || !this.inCraDimension) continue;
        if (this.dimensionRoomBounds) {
          const b = this.dimensionRoomBounds;
          enemy.x = Phaser.Math.Clamp(enemy.x, b.minX + 12, b.maxX - 12);
          enemy.y = Phaser.Math.Clamp(enemy.y, b.minY + 12, b.maxY - 12);
        }
      } else if (eData.shiftBoss) {
        // Jefes del turno de tarde: ver systems/shiftBosses.js.
        this.updateShiftBossAI(enemy, eData, dt);
        if (!enemy.active) continue;
      } else if (eData.isStampede) {
        // ¡EVACUACIÓN!: en línea recta por su carril (ver systems/mapEvents.js).
        if (!this.updateStampedeEnemy(enemy, eData, moveSpeed)) continue;
        applyEnemyFacing(enemy, eData.stampede.dirX, eData.facingLeftByDefault);
      } else if (eData.knockT > 0) {
        // Retroceso de la Defensa (weapons/baton.js): sale despedido un instante, sin perseguir.
        eData.knockT -= dt;
        enemy.setVelocity(eData.knockVx || 0, eData.knockVy || 0);
      } else if (eData.goldenAct) {
        // Dorado atacando: quieto mientras avisa o embistiendo (systems/goldenEnemies.js).
        this.moveGoldenEnemy(enemy, eData);
        if (eData.goldenAct?.type === 'dash') applyEnemyFacing(enemy, Math.cos(eData.goldenAct.aim), eData.facingLeftByDefault);
      } else if (eData.detourT > 0) {
        // Rodeo de un obstáculo en el que se había quedado atascado (checkEnemyStuck).
        eData.detourT -= dt;
        enemy.setVelocity(eData.detourVx * moveSpeed, eData.detourVy * moveSpeed);
        applyEnemyFacing(enemy, eData.detourVx, eData.facingLeftByDefault);
      } else {
        const vx = this.steerEnemyTowards(enemy, moveSpeed, this.player.x, this.player.y);
        if (!eData.isBoss) this.checkEnemyStuck(enemy, eData, moveSpeed, dt);

        if (eData.isTolcrap) {
          this.updateTolcrapPhase(enemy, eData);
          this.applyTolcrapDirectionSprite(enemy, eData, vx, enemy.body.velocity.y, dt);
          // Sierras (anillos sueltos o en ráfaga) y sierras gigantes: systems/bosses.js.
          this.updateTolcrapAttacks(enemy, eData, dt);
        } else {
          applyEnemyFacing(enemy, vx, eData.facingLeftByDefault);
          if (eData.waterTrail) this.dropWaterTrail(enemy, eData);
          if (eData.sporeTrail) this.dropSpores(enemy, eData, dt);
        }
      }

      // Setilla azul (kamikaze): al llegar a ti revienta, te hace su daño y deja su nube violeta.
      if (eData.kamikaze && enemy.active && !(eData.stunTimer > 0)) {
        const kdx = this.player.x - enemy.x;
        const kdy = this.player.y - enemy.y;
        if (kdx * kdx + kdy * kdy <= eData.kamikaze.r * eData.kamikaze.r) {
          this.damagePlayer(eData.damage, { source: 'Setillas azules', color: '#a855f7', from: { x: enemy.x, y: enemy.y } });
          this.popKamikaze(enemy, eData);
          continue;
        }
      }

      if (!enemy.active) continue;
      const enemyDepth = getEnemyDepth(enemy, Boolean(eData.isBoss));
      setDepthIfChanged(enemy, enemyDepth);

      const onScreen = enemy.x >= viewMinX && enemy.x <= viewMaxX && enemy.y >= viewMinY && enemy.y <= viewMaxY;

      if (eData.isElite && eData.hp > 0) {
        eliteAlive++;
        if (onScreen) this.drawEliteEnemyFx(enemy, time || 0);
      }
      if (eData.isGolden && eData.hp > 0) {
        goldenAlive++;
        if (onScreen) this.drawGoldenEnemyFx(enemy, eData, time || 0, dt);
        // Su ataque (por familias) si está en pantalla, cerca del jugador y no aturdido.
        if (!(eData.stunTimer > 0)) this.updateGoldenAttack(enemy, eData, dt, onScreen, enemyDepth);
      }

      // Los dorados llevan siempre la barra (dorada); el resto solo cuando están heridos.
      if (this.enemyHpBarsGraphics && eData.hp > 0 && (eData.isBoss || eData.isGolden || eData.hp < eData.maxHp) && onScreen) {
        const bw = eData.isBoss ? 52 : (eData.isGolden ? 36 : 26);
        const bh = eData.isBoss ? 6 : (eData.isGolden ? 5 : 4);
        // Por encima del sprite: los enemigos grandes (p. ej. la carretilla, 80 px de alto) la llevan más arriba.
        const yOffset = eData.isBoss ? Math.max(36, Math.round(enemy.displayHeight * 0.5) + 6) : Math.max(22, Math.round(enemy.displayHeight * 0.5) + 4);
        const bx = Math.round(enemy.x - bw / 2);
        const by = Math.round(enemy.y - yOffset);
        const pct = Math.max(0, Math.min(1, eData.hp / eData.maxHp));
        if (eData.isElite) {
          this.enemyHpBarsGraphics.fillStyle(0xd946ef, 0.9); // marco morado de los élites
          this.enemyHpBarsGraphics.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
        }
        if (eData.isGolden) {
          this.enemyHpBarsGraphics.fillStyle(0xfef08a, 0.9);
          this.enemyHpBarsGraphics.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
        }
        this.enemyHpBarsGraphics.fillStyle(0x000000, 0.75);
        this.enemyHpBarsGraphics.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        this.enemyHpBarsGraphics.fillStyle(eData.isBoss ? 0xa855f7 : (eData.isGolden ? 0xeab308 : 0xef4444), 1);
        this.enemyHpBarsGraphics.fillRect(bx, by, Math.round(bw * pct), bh);
      }

      // Caquitas: bola de barro de vez en cuando (systems/mud.js).
      if (eData.mudShot && !(eData.stunTimer > 0) && eData.hp > 0) this.updateMudShot(enemy, eData, dt, onScreen, enemyDepth);

      if (eData.isBoss && !eData.isTolcrap && !eData.isSupremeBoss && !eData.isCorruptOperator && !eData.shiftBoss) {
        eData.orbCd -= dt;
        if (eData.orbCd <= 0) {
          eData.orbCd = 2.4;
          const orbAngle = Phaser.Math.Angle.Between(enemy.x, enemy.y, this.player.x, this.player.y);
          this.spawnEnemyProjectile(enemy.x, enemy.y, 'bolt', orbAngle, 165, Math.max(12, Math.round((eData.damage || 30) * 0.55)), 3500, {
            depth: enemyDepth + 2,
            tint: 0xe879f9,
            scale: 1.15
          });
        }
      }
    }
    this.goldenAliveCount = goldenAlive;
    this.eliteAliveCount = eliteAlive;
  },

  // Red de seguridad para los atascos: los enemigos van en línea recta hacia el jugador, así que
  // tras un obstáculo con forma de bolsillo pueden quedarse quietos. Cada STUCK.every s se mira
  // cuánto ha avanzado; si casi nada, está lejos del jugador y tocando un obstáculo, rodea durante
  // STUCK.detour s: de lado (alternando el lado si se vuelve a atascar) y un poco hacia atrás.
  checkEnemyStuck(enemy, eData, speed, dt) {
    eData.stuckClock = (eData.stuckClock || 0) + dt;
    if (eData.stuckClock < STUCK.every) return;
    eData.stuckClock = 0;
    const px = eData.stuckX;
    const py = eData.stuckY;
    eData.stuckX = enemy.x;
    eData.stuckY = enemy.y;
    if (px == null) return; // primera vez: aún no hay con qué comparar
    const moved = Math.hypot(enemy.x - px, enemy.y - py);
    if (moved >= speed * STUCK.every * STUCK.minProgress) return;
    const dx = this.player.x - enemy.x;
    const dy = this.player.y - enemy.y;
    const dist = Math.hypot(dx, dy);
    if (dist < STUCK.minPlayerDist) return;
    const r = (enemy.body ? Math.max(enemy.body.halfWidth, enemy.body.halfHeight) : 12) + 4;
    if (!this.isTouchingProp(enemy.x, enemy.y, r)) return;
    eData.detourSide = eData.detourSide ? -eData.detourSide : (Math.random() < 0.5 ? 1 : -1);
    const ux = dx / dist, uy = dy / dist;
    let vx = -uy * eData.detourSide - ux * STUCK.back;
    let vy = ux * eData.detourSide - uy * STUCK.back;
    const len = Math.hypot(vx, vy) || 1;
    eData.detourVx = vx / len;
    eData.detourVy = vy / len;
    eData.detourT = STUCK.detour;
  },

  // Mueve el enemigo hacia (tx, ty) a `speed`. Igual que cos/sin del ángulo, pero sin trigonometría.
  // Devuelve la velocidad horizontal (para orientar el sprite).
  steerEnemyTowards(enemy, speed, tx, ty) {
    const dx = tx - enemy.x;
    const dy = ty - enemy.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    // Con distancia 0, atan2(0, 0) = 0: el original movía hacia la derecha. Se conserva.
    const vx = len > 0 ? (dx / len) * speed : speed;
    const vy = len > 0 ? (dy / len) * speed : 0;
    enemy.setVelocity(vx, vy);
    return vx;
  },

  drawStunIcon(enemy, eData, time) {
    if (!this.stunFxGraphics) return;
    const g = this.stunFxGraphics;
    const pulse = 0.72 + 0.28 * Math.sin((time || 0) * 0.014);
    const bob = Math.sin((time || 0) * 0.008) * 2;
    const iconY = Math.round(enemy.y - (eData.isBoss ? 54 : 34) + bob);
    const iconX = Math.round(enemy.x);

    g.fillStyle(0x090d14, 0.9 * pulse);
    g.fillRoundedRect(iconX - 13, iconY - 11, 26, 20, 4);
    g.lineStyle(1.5, 0x38bdf8, 0.95 * pulse);
    g.strokeRoundedRect(iconX - 13, iconY - 11, 26, 20, 4);

    g.fillStyle(0x94a3b8, 0.9 * pulse);
    g.fillRect(iconX - 8, iconY + 2, 3, 4);
    g.fillRect(iconX - 3, iconY - 1, 3, 7);
    g.fillStyle(0x475569, 0.8 * pulse);
    g.fillRect(iconX + 2, iconY - 4, 3, 10);
    g.fillRect(iconX + 7, iconY - 7, 3, 13);

    g.lineStyle(2.4, 0xef4444, pulse);
    g.beginPath();
    g.moveTo(iconX - 10, iconY + 7);
    g.lineTo(iconX + 10, iconY - 9);
    g.strokePath();

    g.fillStyle(0xfacc15, pulse);
    g.fillCircle(iconX - 8, iconY - 6, 2);
  }
};
