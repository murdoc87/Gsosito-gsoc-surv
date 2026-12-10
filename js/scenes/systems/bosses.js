// @ts-nocheck
// Jefes: Tolcrap; final del nivel (cofre y puerta de salida). El Operador Corrupto está en
// corruptOperator.js y el jefe final (Inspector de EULEN), en inspector.js.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=175';
import { AudioSys } from '../../audio.js?v=175';
import { getWorldEntityDepth, getEnemyDepth, getDpr, getBossHpScale } from '../../utils.js?v=175';

// Giro del Tolcrap entre sus 4 vistas (lateral derecha/izquierda, frente y espaldas).
//   duration      segundos del giro en el MISMO eje (izquierda <-> derecha, arriba <-> abajo): se
//                 "pliega" en horizontal, cambia de imagen a mitad y se despliega
//   minScale      escala horizontal en mitad de ese giro (0,15 = casi de canto)
//   axisDuration  segundos del giro de EJE (lateral <-> vertical): el camión rota de verdad hacia el
//                 nuevo rumbo (axisAngle en cada mitad, ~45° + 45°), cambia de imagen a mitad y su
//                 ancho pasa poco a poco del de una imagen al de la otra
//   axisMargin    para cambiar de eje el otro eje tiene que dominar por este factor: evita que
//                 parpadee al moverse cerca de 45°
//   hold          segundos mínimos entre un cambio de orientación y el siguiente
//   tiltSide      inclinación máxima (radianes, ~8°) del morro hacia arriba/abajo yendo de lado
//   tiltVertical  ladeo máximo (~5°) en las vistas de frente y espaldas
//   tiltLerp      rapidez con la que se acerca a la inclinación objetivo
//   spaceMargin   el giro de EJE solo empieza si la caja de la nueva vista (más este margen, px)
//                 no te toca: así no te "atropella" al pasar de vertical (estrecho) a horizontal
//                 (largo). Mientras no haya sitio sigue como está y lo vuelve a intentar cada retryHold s
//   graceAfter    durante un giro de eje y estos segundos después, tocarlo NO quita vida: te aparta
//                 con un empujón (push px/s durante pushTime s, ~75 px). Ver onPlayerHit (combat.js)
// La caja de choque NO salta al girar: pasa suavemente de la de una vista a la de la otra durante
// todo el giro (antes crecía ~120 px por lado de golpe y golpeaba a quien estaba al lado, y junto a
// un obstáculo el empuje lo teletransportaba). Aun así crece más rápido de lo que corres (~69 → ~307
// px de ancho en 0,5 s), de ahí spaceMargin y graceAfter.
const TOLCRAP_TURN = {
  duration: 0.24, minScale: 0.15,
  axisDuration: 0.5, axisAngle: Math.PI / 4,
  axisMargin: 1.3, hold: 0.3, tiltSide: 0.14, tiltVertical: 0.09, tiltLerp: 6,
  spaceMargin: 12, retryHold: 0.15, graceAfter: 0.4, push: 420, pushTime: 0.18
};
export const TOLCRAP_PUSH = { speed: TOLCRAP_TURN.push, time: TOLCRAP_TURN.pushTime };
// Caja de choque de cada vista, en proporción a su imagen (ancho, alto).
const TOLCRAP_BOX = { side: [0.82, 0.65], vertical: [0.55, 0.72] };
// Rumbo de cada vista (radianes; y hacia abajo): da el sentido del giro de eje.
const FACING_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
const isVerticalFacing = (f) => f === 'up' || f === 'down';
const smoothstep = (k) => k * k * (3 - 2 * k);

// Variantes del Tolcrap (mini-jefe). Para crear otra, añade una entrada y lánzala con
// spawnTolcrap('id') (o spawnEnemy(true, false, x, y, 1, { tolcrapVariant: 'id' })).
//   hpMult      vida respecto a la base (2150 × dificultad del momento)
//   scale       tamaño del sprite · tint: color (null = el normal)
//   sawInterval segundos entre ataques de sierras pequeñas
//   sawPattern  'cone': abanico de 3 sierras hacia el jugador · 'ring': pulso de ringCount sierras en
//               todas las direcciones (cada pulso gira medio hueco, para que no salgan siempre igual)
//   giantSaw    [mín, máx] segundos entre ataques de sierras gigantes
//   giantCount  sierras gigantes por ataque · giantAim: 'player' (hacia ti, con algo de error) o
//               'random' (direcciones al azar) · giantScale: tamaño de la sierra gigante
//   phase2      opcional: variante cuyos ataques, tinte y tamaño toma al bajar del 50 % de vida
//               ("2º pesaje"; ver updateTolcrapPhase)
export const TOLCRAP_VARIANTS = {
  // Turno de día (5:00): un solo Tolcrap. Con más del 50 % de vida es el 1º pesaje; por debajo pasa
  // al 2º pesaje (los ataques, el tinte rojizo y el tamaño de 'heavy'). Antes eran dos combates
  // (5:00 con vida 0.6 y 8:30 con 1.15); ahora uno solo con vida 0.55.
  normal: {
    name: 'MINI BOSS · TOLCRAP 1º PESAJE', announce: '⚠️ TOLCRAP HA APARECIDO!',
    // Vida 0.55 (antes 1.0 y luego 0.75): casi nadie lo tumbaba, y su cofre es el primero que puede
    // traer una evolución (simulaciones 4/12/2026).
    hpMult: 0.55, damage: 32, speed: 45, xp: 260, scale: 1, tint: null, phase2: 'heavy',
    sawInterval: 3.2, sawPattern: 'cone', giantSaw: [3.0, 5.2], giantCount: 1, giantAim: 'player', giantScale: 2.15
  },
  // 2º pesaje (la fase 2 del Tolcrap del día; también se puede lanzar solo desde el menú de pruebas).
  heavy: {
    name: 'MINI BOSS · TOLCRAP 2º PESAJE', announce: '⚠️ ¡TOLCRAP HA REGRESADO!',
    // Distinto del 1º: pulsos de sierras en todas direcciones y 2 sierras gigantes (más grandes) al
    // azar, en lugar del abanico y la gigante apuntada.
    hpMult: 1.15, damage: 38, speed: 45, xp: 200, scale: 1.15, tint: 0xf87171,
    sawInterval: 2.4, sawPattern: 'ring', ringCount: 12, giantSaw: [2.2, 3.6], giantCount: 2, giantAim: 'random', giantScale: 2.6
  }
};

export const BossMethods = {
  // Crea un Tolcrap de la variante indicada (TOLCRAP_VARIANTS) en (x, y).
  spawnTolcrap(variantId = 'normal', x, y) {
    const v = TOLCRAP_VARIANTS[variantId] || TOLCRAP_VARIANTS.normal;
    // Vida según el nivel del jugador al aparecer (utils.js → getBossHpScale).
    const diff = getBossHpScale(this.player?.getData('stats')?.level);
    const boss = this.enemies.create(x, y, this.getTolcrapBaseTexture()).setDepth(getEnemyDepth({ y }, true));
    boss.setScale(v.scale);
    if (v.tint != null) boss.setTint(v.tint);
    this.syncTolcrapHitbox(boss, 'right');
    const maxHp = Math.round(2150 * Math.max(1, diff) * v.hpMult);

    boss.setData('enemy', {
      name: v.name,
      hp: maxHp,
      maxHp,
      speed: v.speed,
      damage: v.damage,
      xp: v.xp,
      isBoss: true,
      isMiniBoss: true,
      isTolcrap: true,
      tolcrapVariant: variantId,
      baseTint: v.tint,   // el parpadeo de golpe vuelve a este color
      baseScale: v.scale, // el giro animado respeta este tamaño
      facing: 'right',    // orientación y giro animado: ver applyTolcrapDirectionSprite
      facingHold: 0,
      turn: null,
      facingLeftByDefault: false,
      sawTimer: 1.4,
      sawInterval: v.sawInterval,
      sawPattern: v.sawPattern || 'cone',
      ringCount: v.ringCount || 12,
      ringOffset: 0,
      giantSawTimer: 2.3,
      giantSaw: v.giantSaw,
      giantCount: v.giantCount || 1,
      giantAim: v.giantAim || 'player',
      giantScale: v.giantScale || 2.15,
      orbCd: 0,
      phase2Variant: v.phase2 || null, // ver updateTolcrapPhase
      spawnedAt: this.elapsedTime // para el logro "Desguace exprés"
    });

    this.lastHitBossSprite = boss;
    AudioSys.hordeAlert();
    this.addFloatingText(this.player.x, this.player.y - 38, v.announce, '#facc15');
    return boss;
  },

  // Al bajar del 50 % de vida, el Tolcrap pasa a su 2º pesaje (TOLCRAP_VARIANTS[phase2]): nombre,
  // daño, tinte rojizo, tamaño y ataques de esa variante. Se llama cada frame desde updateEnemies.
  updateTolcrapPhase(boss, eData) {
    if (!eData.phase2Variant || eData.hp > eData.maxHp * 0.5) return;
    const v = TOLCRAP_VARIANTS[eData.phase2Variant];
    eData.phase2Variant = null;
    if (!v) return;
    Object.assign(eData, {
      name: v.name,
      damage: v.damage,
      tolcrapVariant: 'heavy',
      baseTint: v.tint,
      baseScale: v.scale,
      sawInterval: v.sawInterval,
      sawPattern: v.sawPattern || 'cone',
      ringCount: v.ringCount || 12,
      giantSaw: v.giantSaw,
      giantCount: v.giantCount || 1,
      giantAim: v.giantAim || 'player',
      giantScale: v.giantScale || 2.15,
      sawTimer: 0.6,
      giantSawTimer: 1.2,
      box: null // la caja de choque se recalcula con el nuevo tamaño
    });
    if (v.tint != null) boss.setTint(v.tint);
    this.cameras.main.flash(220, 255, 90, 90, false);
    this.cameras.main.shake(200, 0.008);
    AudioSys.hordeAlert();
    this.bossSay(boss, '⚖️ ¡SEGUNDO PESAJE!', '#f87171');
  },

  getTolcrapBaseTexture() {
    if (this.hasValidTexture('tolcrap_side')) return 'tolcrap_side';
    if (this.hasValidTexture('tolcrap_custom')) return 'tolcrap_custom';
    return 'tolcrap_boss';
  },

  // Imagen y volteo de una orientación ('right', 'left', 'up', 'down').
  getTolcrapFacingKey(facing) {
    const rightKey = this.hasValidTexture('tolcrap_side') ? 'tolcrap_side' : this.getTolcrapBaseTexture();
    if (isVerticalFacing(facing)) {
      const vKey = facing === 'up' ? 'tolcrap_up' : 'tolcrap_down';
      return { key: this.hasValidTexture(vKey) ? vKey : rightKey, flip: false };
    }
    if (facing === 'left') {
      const hasLeft = this.hasValidTexture('tolcrap_custom');
      return { key: hasLeft ? 'tolcrap_custom' : rightKey, flip: !hasLeft };
    }
    return { key: rightKey, flip: false };
  },

  // Tamaño de la imagen de una orientación (sin escalar).
  getTolcrapFrameSize(facing) {
    const { key } = this.getTolcrapFacingKey(facing);
    const frame = this.textures.getFrame(key);
    return { w: frame?.width || 112, h: frame?.height || 64 };
  },

  // Caja de choque de una orientación, en píxeles del mundo (ya con el tamaño de la variante).
  getTolcrapBoxSize(facing, baseScale = 1) {
    const { w, h } = this.getTolcrapFrameSize(facing);
    const [pw, ph] = isVerticalFacing(facing) ? TOLCRAP_BOX.vertical : TOLCRAP_BOX.side;
    return { w: Math.max(24, w * pw) * baseScale, h: Math.max(24, h * ph) * baseScale };
  },

  // Pone la caja de choque con un tamaño en píxeles del mundo, centrada en el sprite, sea cual sea
  // la escala del sprite en ese momento (el giro la cambia, la caja no debe seguirla).
  setTolcrapBodyBox(boss, worldW, worldH) {
    if (!boss || !boss.body) return;
    const sx = Math.abs(boss.scaleX) || 1;
    const sy = Math.abs(boss.scaleY) || 1;
    const bw = worldW / sx;
    const bh = worldH / sy;
    boss.body.setSize(bw, bh, false);
    boss.body.setOffset((boss.width - bw) / 2, (boss.height - bh) / 2 + 4);
    // setSize usa la escala que el cuerpo leyó en el último paso de física: si el sprite acaba de
    // cambiar de escala o de imagen, se recalcula ya (si no, la caja sería errónea un fotograma).
    if (typeof boss.body.updateBounds === 'function') boss.body.updateBounds();
  },

  // Caja final de una orientación (al aparecer y al terminar un giro de golpe).
  syncTolcrapHitbox(boss, facing = 'right') {
    if (!boss || !boss.body) return;
    const eData = boss.getData('enemy');
    const box = this.getTolcrapBoxSize(facing, eData?.baseScale || Math.abs(boss.scaleY) || 1);
    if (eData) eData.box = box;
    this.setTolcrapBodyBox(boss, box.w, box.h);
  },

  // Textura y volteo de una orientación. La caja la pone applyTolcrapDirectionSprite.
  setTolcrapFacing(boss, facing) {
    const { key, flip } = this.getTolcrapFacingKey(facing);
    if (boss.texture.key !== key) boss.setTexture(key);
    boss.setFlipX(flip);
  },

  // Empieza un giro desde la orientación actual hacia `to` (ver TOLCRAP_TURN).
  startTolcrapTurn(eData, to) {
    const T = TOLCRAP_TURN;
    const from = eData.facing;
    const axis = isVerticalFacing(from) !== isVerticalFacing(to);
    let d = FACING_ANGLE[to] - FACING_ANGLE[from];
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const base = eData.baseScale || 1;
    const fromSize = this.getTolcrapFrameSize(from);
    const toSize = this.getTolcrapFrameSize(to);
    // En el giro de eje, a mitad las dos imágenes se ven igual de anchas (así no "salta" el ancho).
    const midW = Math.sqrt(fromSize.w * toSize.w);
    // Giro de eje: un rato sin daño por contacto (te aparta en vez de golpearte).
    if (axis) eData.turnGrace = T.axisDuration + T.graceAfter;
    eData.turn = {
      t: 0, from, to, axis, swapped: false, queued: null,
      duration: axis ? T.axisDuration : T.duration,
      sign: d < 0 ? -1 : 1,
      midScaleFrom: midW / fromSize.w,
      midScaleTo: midW / toSize.w,
      boxFrom: eData.box ? { ...eData.box } : this.getTolcrapBoxSize(from, base),
      boxTo: this.getTolcrapBoxSize(to, base)
    };
  },

  // ¿La caja de la vista `facing`, en su posición actual y con spaceMargin, toca los pies del jugador?
  tolcrapTurnWouldHitPlayer(boss, eData, facing) {
    if (!this.player) return false;
    const box = this.getTolcrapBoxSize(facing, eData.baseScale || 1);
    const m = TOLCRAP_TURN.spaceMargin;
    const hw = box.w / 2 + m;
    const hh = box.h / 2 + m;
    const cx = boss.x;
    const cy = boss.y + 4 * (eData.baseScale || 1);
    const px = this.player.x;
    const py = this.player.y + 12; // círculo de los pies (setCircle(12, 10, 24))
    const nx = Math.max(cx - hw, Math.min(px, cx + hw));
    const ny = Math.max(cy - hh, Math.min(py, cy + hh));
    return (px - nx) ** 2 + (py - ny) ** 2 <= 12 * 12;
  },

  // Orientación del Tolcrap según su velocidad, con giro animado e inclinación hacia la diagonal
  // (ver TOLCRAP_TURN). Se llama cada frame mientras se mueve.
  applyTolcrapDirectionSprite(boss, eData, vx, vy, dt) {
    const T = TOLCRAP_TURN;
    if (!eData.facing) eData.facing = 'right';
    eData.facingHold = Math.max(0, (eData.facingHold || 0) - dt);
    if (eData.turnGrace > 0) eData.turnGrace = Math.max(0, eData.turnGrace - dt);
    // Cambio de eje sin sitio (la nueva forma te tocaría): de momento, no.
    const blockedAxis = (from, to) => isVerticalFacing(from) !== isVerticalFacing(to) && this.tolcrapTurnWouldHitPlayer(boss, eData, to);
    const base = eData.baseScale || 1;

    // Orientación deseada: el eje solo cambia si el otro domina con margen.
    const ax = Math.abs(vx);
    const ay = Math.abs(vy);
    const current = eData.turn ? (eData.turn.queued || eData.turn.to) : eData.facing;
    let wanted = current;
    if (ax > 0.01 || ay > 0.01) {
      const vertical = isVerticalFacing(current) ? !(ax > ay * T.axisMargin) : ay > ax * T.axisMargin;
      wanted = vertical ? (vy < 0 ? 'up' : 'down') : (vx < 0 ? 'left' : 'right');
    }
    if (wanted !== current && eData.facingHold <= 0) {
      if (!eData.turn && blockedAxis(eData.facing, wanted)) {
        eData.facingHold = T.retryHold; // lo vuelve a intentar enseguida
      } else {
        // Si ya está girando, el giro termina y después encadena otro hacia el nuevo destino.
        if (eData.turn) eData.turn.queued = wanted === eData.turn.to ? null : wanted;
        else this.startTolcrapTurn(eData, wanted);
        eData.facingHold = T.hold;
      }
    }

    let scaleX = 1;
    let turnRotation = null;
    let box = null;
    const tr = eData.turn;
    if (tr) {
      tr.t += dt;
      const p = Math.min(1, tr.t / tr.duration);
      if (p >= 0.5 && !tr.swapped) {
        tr.swapped = true;
        eData.facing = tr.to;
        this.setTolcrapFacing(boss, tr.to);
      }
      const k = p < 0.5 ? p / 0.5 : (1 - p) / 0.5; // 0 → 1 (mitad) → 0
      const ease = Math.sin(k * Math.PI / 2);
      if (tr.axis) {
        // Giro de eje: rota hacia el nuevo rumbo (+45°), cambia de imagen y termina de rotar
        // (-45° → 0°), siempre en el mismo sentido. El ancho pasa suave de una imagen a la otra.
        const mid = tr.swapped ? tr.midScaleTo : tr.midScaleFrom;
        scaleX = 1 + (mid - 1) * ease;
        turnRotation = (tr.swapped ? -tr.sign : tr.sign) * T.axisAngle * ease;
      } else {
        scaleX = 1 - (1 - T.minScale) * ease;
      }
      // La caja pasa de la de origen a la de destino durante TODO el giro.
      const kb = smoothstep(p);
      box = { w: tr.boxFrom.w + (tr.boxTo.w - tr.boxFrom.w) * kb, h: tr.boxFrom.h + (tr.boxTo.h - tr.boxFrom.h) * kb };
      if (p >= 1) {
        eData.turn = null;
        box = tr.boxTo;
        if (tr.queued && tr.queued !== eData.facing && !blockedAxis(eData.facing, tr.queued)) this.startTolcrapTurn(eData, tr.queued);
      }
    }
    if (boss.scaleX !== scaleX * base || boss.scaleY !== base) boss.setScale(scaleX * base, base);
    if (!box) box = eData.box || this.getTolcrapBoxSize(eData.facing, base);
    eData.box = box;
    this.setTolcrapBodyBox(boss, box.w, box.h);

    if (turnRotation !== null) {
      boss.rotation = turnRotation;
      return;
    }
    // Inclinación: de lado, el morro sube o baja según la velocidad vertical; de frente o de
    // espaldas, se ladea según la horizontal. Se acerca poco a poco al objetivo.
    const speed = Math.hypot(vx, vy) || 1;
    const f = eData.facing;
    let tilt = 0;
    if (f === 'right') tilt = (vy / speed) * T.tiltSide;
    else if (f === 'left') tilt = -(vy / speed) * T.tiltSide;
    else tilt = (vx / speed) * T.tiltVertical;
    boss.rotation += (tilt - boss.rotation) * Math.min(1, dt * T.tiltLerp);
  },

  // Termina al momento un giro a medias (p. ej. si lo aturden), para que no se quede "plegado"
  // ni torcido. La caja pasa a la de la orientación final.
  finishTolcrapTurn(boss, eData) {
    if (!eData.turn) return;
    if (eData.turn.axis) eData.turnGrace = Math.max(eData.turnGrace || 0, TOLCRAP_TURN.graceAfter);
    eData.facing = eData.turn.to;
    eData.turn = null;
    this.setTolcrapFacing(boss, eData.facing);
    const base = eData.baseScale || 1;
    boss.setScale(base, base);
    boss.rotation = 0;
    this.syncTolcrapHitbox(boss, eData.facing);
  },

  fireTolcrapSaw(boss) {
    if (!boss || !boss.active || !this.player || !this.player.active) return;
    const eData = boss.getData('enemy');
    const sawDmg = Math.max(12, Math.round((eData?.damage || 30) * 0.65));
    const speed = 245;
    // 'cone': abanico de 3 hacia el jugador · 'ring': pulso en todas las direcciones.
    const ring = eData?.sawPattern === 'ring';
    const count = ring ? Math.max(4, eData.ringCount || 12) : 3;
    const spread = ring ? (Math.PI * 2) / count : 0.22;
    let baseAngle;
    if (ring) {
      baseAngle = eData.ringOffset || 0;
      eData.ringOffset = baseAngle + spread / 2; // el siguiente pulso sale por los huecos de este
    } else {
      baseAngle = Phaser.Math.Angle.Between(boss.x, boss.y, this.player.x, this.player.y);
    }

    for (let i = 0; i < count; i++) {
      const angle = ring ? baseAngle + i * spread : baseAngle + (i - (count - 1) / 2) * spread;
      const spawnX = boss.x + Math.cos(angle) * 24;
      const spawnY = boss.y + Math.sin(angle) * 24;

      this.spawnEnemyProjectile(spawnX, spawnY, 'tolcrap_saw', angle, speed, sawDmg, 3400, {
        depth: getEnemyDepth(boss, true) + 2,
        bodyCircle: [9, 2, 2],
        angularVelocity: 580
      });
    }

    AudioSys.sawShoot();
  },

  fireTolcrapGiantSaw(boss) {
    if (!boss || !boss.active || !this.player || !this.player.active) return;
    const eData = boss.getData('enemy');
    const giantDmg = Math.max(20, Math.round((eData?.damage || 32) * 1.05));
    const count = Math.max(1, eData?.giantCount || 1);
    const scale = eData?.giantScale || 2.15;
    const toPlayer = Phaser.Math.Angle.Between(boss.x, boss.y, this.player.x, this.player.y);
    // Al azar: la segunda sale como mínimo a 60° de la primera (para que no vayan juntas).
    const first = Math.random() * Math.PI * 2;

    for (let i = 0; i < count; i++) {
      const angle = eData?.giantAim === 'random'
        ? first + i * (Math.PI / 3 + Math.random() * (Math.PI * 4 / 3))
        : toPlayer + (Math.random() - 0.5) * 0.75;
      const speed = Phaser.Math.Between(185, 225);
      const spawnX = boss.x + Math.cos(angle) * 28;
      const spawnY = boss.y + Math.sin(angle) * 28;
      this.spawnEnemyProjectile(spawnX, spawnY, 'tolcrap_saw', angle, speed, giantDmg, 4200, {
        depth: getEnemyDepth(boss, true) + 3,
        scale,
        tint: 0xfca5a5,
        bodyCircle: [10, 1, 1],
        angularVelocity: 420
      });
    }

    AudioSys.sawShoot();
  },

  // text: aviso de victoria (cada jefe final puede tener el suyo).
  onSupremeBossDefeated(bossX, bossY, text = null) {
    if (this.levelCleared) return;
    this.levelCleared = true;
    this.hordeActiveTimer = 0;
    this.hordeTier = 0;

    this.enemies.getChildren().forEach(e => {
      if (!e || !e.active) return;
      this.addFloatingText(e.x, e.y - 10, '💥', '#facc15');
    });
    this.enemies.clear(true, true);
    this.enemyProjectiles.clear(true, true);
    this.lastHitBossSprite = null;

    this.victoryFireworksActive = true;
    this.victoryFireworksTimer = 18;
    for (let i = 0; i < 4; i++) {
      this.time.delayedCall(i * 220, () => {
        if (this.gameState === 'PLAYING' || this.gameState === 'VICTORY') {
          this.spawnFireworkBurst();
        }
      });
    }

    const chestX = bossX - 28;
    const chestY = bossY + 12;
    this.spawnBossLootChest(chestX, chestY, Phaser.Math.Between(45, 65));

    // Puerta junto al cofre, pero nunca dentro de un obstáculo.
    let doorX = bossX + 44;
    let doorY = bossY - 6;
    if (this.isSpotBlockedByProps(doorX, doorY, 36)) ({ x: doorX, y: doorY } = this.findFreeSpot(bossX, bossY, 40, 140, 36));
    this.exitDoorPos = { x: doorX, y: doorY };
    // Puerta: img/World/dim_door.png (animada) o, si no carga, la generada en textures.js.
    const hasDoorImg = this.hasValidTexture('dim_door_img') && this.anims.exists('dim_door_spin');
    this.exitDoorSprite = this.add.sprite(doorX, doorY, hasDoorImg ? 'dim_door_img' : 'exit_door', hasDoorImg ? 0 : undefined)
      .setDepth(getWorldEntityDepth(doorY, 6))
      .setScale(hasDoorImg ? 1.1 : 1.18);
    if (hasDoorImg) this.exitDoorSprite.play('dim_door_spin');

    this.tweens.add({
      targets: this.exitDoorSprite,
      scale: hasDoorImg ? { from: 1.05, to: 1.15 } : { from: 1.12, to: 1.26 },
      duration: 580,
      yoyo: true,
      repeat: -1
    });

    const dpr = getDpr();
    this.exitDoorLabel = this.add.text(doorX, doorY - 46, '🚪 SALIDA DEL NIVEL', {
      fontFamily: '"Chakra Petch", monospace',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#fef08a',
      backgroundColor: 'rgba(9, 13, 20, 0.88)',
      padding: { x: 7, y: 3 },
      stroke: '#ca8a04',
      strokeThickness: 2,
      resolution: dpr
    }).setOrigin(0.5).setDepth(getWorldEntityDepth(doorY, 20));

    this.tweens.add({
      targets: this.exitDoorLabel,
      y: doorY - 52,
      duration: 650,
      yoyo: true,
      repeat: -1
    });

    AudioSys.portalOpen();
    this.cameras.main.flash(320, 250, 204, 21, false);
    this.addFloatingText(this.player.x, this.player.y - 44, text || '🏆 ¡INSPECCIÓN SUPERADA! RECOGE EL COFRE Y CRUZA LA PUERTA', '#facc15');
    if (this.clearShiftBossEffects) this.clearShiftBossEffects();
  },

  clearExitDoorVisuals() {
    if (this.exitDoorSprite) {
      this.tweens.killTweensOf(this.exitDoorSprite);
      this.exitDoorSprite.destroy();
      this.exitDoorSprite = null;
    }
    if (this.exitDoorLabel) {
      this.tweens.killTweensOf(this.exitDoorLabel);
      this.exitDoorLabel.destroy();
      this.exitDoorLabel = null;
    }
    this.exitDoorPos = null;
  }
};
