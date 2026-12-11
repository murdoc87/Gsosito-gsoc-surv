// @ts-nocheck
// "Marioneta" de los jefes con 3 poses estáticas (frente, lado, espaldas): Operador Corrupto e Inspector.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// El sprite con física del jefe se queda invisible (es el que choca, recibe daño y se mueve) y lo que
// se ve es una imagen sin física que lo sigue. Así se puede estirar, aplastar e inclinar el dibujo
// sin mover su caja de colisión. Tres poses no dan para andar, así que el movimiento se hace por
// código: respirar, agacharse al cargar, estirón al disparar, inclinarse al correr, temblar...
// Las poses las recorta registerThreePoseFrames() (SurvivorScene.js).
import Phaser from '../../phaser.js?v=189';

const POSE_AXIS_MARGIN = 1.2; // margen para no alternar poses en diagonal

export const PuppetMethods = {
  // Prepara al jefe para usar marioneta: escala, círculo de colisión y la imagen visible.
  // Devuelve la marioneta. Los datos de animación se guardan en eData.puppetState.
  setupBossPuppet(boss, eData, texKey, hasPoses, opts = {}) {
    const fw = boss.frame.width;
    const fh = boss.frame.height;
    const baseScale = opts.scale || (hasPoses ? Math.max(1, Math.round((opts.targetHeight || 82) / fh)) : 1);
    boss.setScale(baseScale);
    if (opts.bodyCircle) {
      boss.body.setCircle(...opts.bodyCircle);
    } else {
      // Círculo en la mitad baja del cuerpo (torso y piernas), centrado.
      const r = Math.round(fw * 0.38);
      boss.body.setCircle(r, Math.round(fw / 2 - r), Math.round(fh * 0.68 - r));
    }
    boss.setVisible(false);
    const walkKey = hasPoses && this.textures.exists(`${texKey}_walk`) ? `${texKey}_walk` : null;
    eData.puppetState = {
      texKey,
      walkKey,       // pasos de andar generados (registerThreePoseFrames con walk: true)
      hasPoses,
      baseScale,
      sideFacesLeft: Boolean(opts.sideFacesLeft),
      pose: 'front',
      pop: 0,
      land: 0
    };
    return this.add.image(boss.x, boss.y + boss.displayHeight / 2, texKey, hasPoses ? 'front' : undefined)
      .setOrigin(0.5, 1)
      .setScale(baseScale)
      .setDepth(boss.depth);
  },

  pickPuppetPose(ps, dx, dy) {
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (ax < 0.5 && ay < 0.5) return ps.pose;
    const goSide = ps.pose === 'side' ? !(ay > ax * POSE_AXIS_MARGIN) : ax > ay * POSE_AXIS_MARGIN;
    if (goSide) return 'side';
    return dy < 0 ? 'back' : 'front';
  },

  // Estirón (al disparar) y aplastamiento (al aterrizar): se piden desde la IA de cada jefe.
  puppetPop(eData, seconds = 0.14) { if (eData.puppetState) eData.puppetState.pop = seconds; },
  puppetLand(eData, seconds = 0.22) { if (eData.puppetState) eData.puppetState.land = seconds; },

  // Coloca y anima la marioneta. `look`: { dx, dy } hacia dónde mira. `mode`:
  //   'idle' (respira) · 'walk' (bota al andar) · 'charge' (se agacha y tiembla; chargeK 0-1) ·
  //   'dash' (inclinado y botando; dashDir -1/0/1) · 'shake' (tiembla fuerte) · 'stunned' (mareado).
  // `fast`: respiración más rápida (enfadado).
  updateBossPuppet(puppet, boss, eData, dt, T, look, mode = 'idle', opts = {}) {
    const ps = eData.puppetState;
    if (!puppet || !puppet.scene || !ps) return;
    ps.pop = Math.max(0, ps.pop - dt);
    ps.land = Math.max(0, ps.land - dt);

    let pose = 'front';
    let flip = false;
    if (ps.hasPoses) {
      pose = mode === 'stunned' ? 'front' : this.pickPuppetPose(ps, look.dx, look.dy);
      if (pose === 'side') flip = ps.sideFacesLeft ? look.dx > 0 : look.dx < 0;
    } else {
      flip = eData.facingLeftByDefault ? look.dx > 0 : look.dx < 0;
    }
    ps.pose = pose;

    let sx = 1;
    let sy = 1;
    let rot = 0;
    let ox = 0;
    let oy = 0;
    let walkFrame = null;
    if (mode === 'stunned') {
      rot = Math.sin(T * 3.2) * 0.14;
      sy = 0.96;
      sx = 1.02;
    } else if (mode === 'shake') {
      ox = Phaser.Math.Between(-2, 2);
      oy = Phaser.Math.Between(-1, 0);
      sy = 1 + Math.sin(T * 40) * 0.035;
      sx = 1 - Math.sin(T * 40) * 0.02;
    } else if (mode === 'charge') {
      const k = Math.min(1, opts.chargeK || 0);
      sy = 1 - 0.07 * k;
      sx = 1 + 0.05 * k;
      ox = (Math.random() < 0.5 ? -1 : 1) * Math.round(k);
    } else if (mode === 'dash') {
      rot = (opts.dashDir || 0) * 0.18;
      sx = 1.08;
      sy = 0.94;
      oy = -Math.abs(Math.sin(T * 24)) * 4;
    } else if (mode === 'walk') {
      // Andar: ciclo de 4 tiempos (paso izquierdo, apoyo, paso derecho, apoyo). Con pasos
      // generados se cambia de dibujo; el cuerpo sube un poco en cada paso y se balancea.
      const cycle = (T * (opts.fast ? 2.4 : 1.8)) % 1;
      const beat = Math.floor(cycle * 4);
      const stepping = beat === 0 || beat === 2;
      oy = stepping ? -2 : 0;
      rot = (beat === 0 ? -1 : beat === 2 ? 1 : 0) * 0.035;
      if (ps.walkKey && stepping) walkFrame = `${pose}_w${beat === 0 ? 1 : 2}`;
    } else {
      const speed = opts.fast ? 4.4 : 2.8;
      const b = Math.sin(T * speed);
      sy = 1 + 0.025 * b;
      sx = 1 - 0.012 * b;
      rot = Math.sin(T * speed * 0.5) * 0.03;
    }
    if (ps.pop > 0) {
      const k = ps.pop / 0.14;
      sy *= 1 + 0.08 * k;
      sx *= 1 - 0.04 * k;
    }
    if (ps.land > 0) {
      const k = ps.land / 0.22;
      sy *= 1 - 0.12 * k;
      sx *= 1 + 0.1 * k;
    }
    if (eData.hitFlashTimer > 0) ox += Phaser.Math.Between(-2, 2);
    // Gestos extra de cada jefe (se suman a los del modo): opts.ox / oy (px), rot (rad), sx / sy (×).
    // P. ej. el Operador Corrupto: flotar, retroceso al disparar, coger impulso, glitch.
    ox += opts.ox || 0;
    oy += opts.oy || 0;
    rot += opts.rot || 0;
    sx *= opts.sx || 1;
    sy *= opts.sy || 1;

    // El sprite con física lleva la misma pose (la copian estelas y siluetas).
    if (ps.hasPoses && boss.frame.name !== pose) boss.setFrame(pose);
    if (boss.flipX !== flip) boss.setFlipX(flip);
    // La marioneta muestra la pose (o su paso de andar); el sprite con física, siempre la pose.
    const wantKey = walkFrame ? ps.walkKey : (ps.texKey || puppet.texture.key);
    const wantFrame = walkFrame || (ps.hasPoses ? pose : puppet.frame.name);
    if (puppet.texture.key !== wantKey || puppet.frame.name !== wantFrame) puppet.setTexture(wantKey, wantFrame);
    puppet
      .setFlipX(flip)
      .setPosition(Math.round(boss.x + ox), Math.round(boss.y + boss.displayHeight / 2 + oy))
      .setScale(ps.baseScale * sx, ps.baseScale * sy)
      .setRotation(rot)
      .setAlpha(boss.alpha);
    if (puppet.depth !== boss.depth) puppet.setDepth(boss.depth);

    // Mismo tinte que el sprite con física (parpadeo blanco al recibir daño, tinte de fase 2).
    if (boss.isTinted) {
      puppet.setTint(boss.tintTopLeft);
      if (typeof puppet.setTintMode === 'function' && boss.tintMode !== undefined && puppet.tintMode !== boss.tintMode) {
        puppet.setTintMode(boss.tintMode);
      }
    } else if (puppet.isTinted) {
      puppet.clearTint();
    }
  }
};
