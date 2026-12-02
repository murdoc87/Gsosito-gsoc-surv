// @ts-nocheck
// Panel de diagnóstico de rendimiento. Solo aparece si la URL lleva ?debug=1
// (por ejemplo: https://tu-sitio/index.html?debug=1). No afecta al juego normal.
// Teclas de prueba (solo con ?debug=1): G = enemigo dorado · O = abrir el portal a la sala CRA ·
// I = Inspector de EULEN (jefe final) al momento · E = evento ¡EVACUACIÓN! · K = pop-up GILI-VISION ·
// V = armas que llevas al nivel máximo + pasivas de sus evoluciones (luego G para el cofre).
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.

import { WEAPONS, isWeaponOwned, isWeaponMaxed } from '../../weapons/index.js?v=79';
import { UPGRADES, isUpgradeAvailable, applyUpgradePick, isPassiveOwned } from '../../data/upgrades.js?v=79';
import { isEvolved } from '../../data/evolutions.js?v=79';

// Versión de los archivos que se están ejecutando (el ?v=N con el que se cargó este módulo).
const LOADED_VERSION = new URL(import.meta.url).searchParams.get('v') || '?';

export const DebugMethods = {
  // Prueba de evoluciones: sube cada arma que llevas a su nivel máximo (con mejoras del ticket, como
  // si se hubieran elegido) y coge la pasiva que pide su evolución si queda hueco.
  debugMaxWeaponsForEvolution() {
    const st = this.player.getData('stats');
    WEAPONS.forEach(w => {
      if (!isWeaponOwned(w.id, st) || isEvolved(st, w.id)) return;
      for (let guard = 0; guard < 60 && !isWeaponMaxed(w.id, st); guard++) {
        const upg = UPGRADES.find(u => u.weapon === w.id && !u.activator && isUpgradeAvailable(u, st));
        if (!upg) break;
        applyUpgradePick(upg, st, this);
      }
      const passiveId = w.evolution?.passive;
      if (passiveId && !isPassiveOwned(passiveId, st)) {
        const pu = UPGRADES.find(u => u.id === passiveId);
        if (pu && isUpgradeAvailable(pu, st)) applyUpgradePick(pu, st, this);
      }
    });
    this.addFloatingText(this.player.x, this.player.y - 56, 'DEBUG: armas al máximo (G = dorado con cofre)', '#a7f3d0');
  },

  setupDebugOverlay() {
    if (!new URLSearchParams(window.location.search).has('debug')) return;
    if (this._debugOverlay) return;

    const el = document.createElement('div');
    el.id = 'debug-overlay';
    el.style.cssText = [
      'position:fixed', 'left:6px', 'bottom:6px', 'z-index:2147483646',
      'background:rgba(0,0,0,0.72)', 'color:#a7f3d0', 'font:11px/1.35 monospace',
      'padding:5px 7px', 'border-radius:6px', 'pointer-events:none', 'white-space:pre'
    ].join(';');
    document.body.appendChild(el);
    this._debugOverlay = el;

    // Mide el tiempo de lógica (step) y de dibujado (render) de cada frame.
    const stats = { logic: 0, render: 0, frames: 0, worst: 0, physSteps: 0 };
    let cur = 0;
    const sys = this.sys;
    const origStep = sys.step.bind(sys);
    const origRender = sys.render.bind(sys);
    sys.step = (t, d) => { const a = performance.now(); origStep(t, d); cur = performance.now() - a; stats.logic += cur; };
    sys.render = (r) => {
      const a = performance.now(); origRender(r);
      const rr = performance.now() - a;
      stats.render += rr; stats.frames++;
      if (cur + rr > stats.worst) stats.worst = cur + rr;
    };
    this.physics.world.on('worldstep', () => { stats.physSteps++; });

    let last = performance.now();
    const tick = () => {
      if (!this._debugOverlay) return;
      const now = performance.now();
      const secs = (now - last) / 1000;
      last = now;
      const f = Math.max(1, stats.frames);
      const gl = this.sys.renderer && this.sys.renderer.gl;
      const lines = [
        `v${LOADED_VERSION} · ${(stats.frames / secs).toFixed(0)} FPS (Phaser ${this.sys.game.loop.actualFps.toFixed(0)}) · ${this.gameState}`,
        `lógica ${(stats.logic / f).toFixed(1)} ms · dibujo ${(stats.render / f).toFixed(1)} ms · peor ${stats.worst.toFixed(0)} ms`,
        `física ${(stats.physSteps / f).toFixed(2)} pasos/frame`,
        `enemigos ${this.enemies.countActive(true)} · gemas ${this.gems.countActive(true)} · balas ${this.projectiles.countActive(true)} · balas-enem ${this.enemyProjectiles.countActive(true)}`,
        `textos ${this.floatingLabelActive ? this.floatingLabelActive.length : 0} · objetos ${this.children.list.length} · t ${Math.floor(this.elapsedTime)}s`,
        `canvas ${this.sys.game.canvas.width}x${this.sys.game.canvas.height} · dpr ${window.devicePixelRatio} · ${gl ? 'WebGL' : 'Canvas'}`
      ];
      el.textContent = lines.join('\n');
      stats.logic = stats.render = stats.frames = stats.worst = stats.physSteps = 0;
    };
    this._debugTimer = setInterval(tick, 1000);

    // Prueba: la tecla G hace aparecer un enemigo dorado.
    this.input.keyboard?.on('keydown-G', () => {
      if (this.gameState !== 'PLAYING' || this.inCraDimension) return;
      this.forceNextGolden = true;
      this.spawnEnemy(false, false, null, null, 1);
    });

    // Prueba: la tecla I hace aparecer al jefe final del turno (y ya no saldrá a su hora).
    this.input.keyboard?.on('keydown-I', () => {
      if (this.gameState !== 'PLAYING' || this.inCraDimension || this.levelCleared) return;
      if (this.finalBossSpawned) return;
      this.finalBossSpawned = true;
      const ev = this.shift.timeline.find(e => e.type === 'finalBoss');
      if (ev && ev.boss && ev.boss !== 'inspector') this.spawnShiftBoss(ev.boss, this.player.x + 260, this.player.y - 40);
      else this.spawnInspectorBoss(this.player.x + 260, this.player.y - 40);
    });

    // Prueba: las teclas U y Y hacen aparecer el 1er y el 2º mini-jefe del turno.
    [['U', 0], ['Y', 1]].forEach(([key, n]) => {
      this.input.keyboard?.on(`keydown-${key}`, () => {
        if (this.gameState !== 'PLAYING' || this.inCraDimension || this.levelCleared) return;
        const ev = this.shift.timeline.filter(e => e.type === 'miniBoss')[n];
        if (!ev) return;
        if (ev.boss && ev.boss !== 'tolcrap') this.spawnShiftBoss(ev.boss, this.player.x + 240, this.player.y - 30);
        else this.spawnTolcrap(ev.variant || 'normal', this.player.x + 240, this.player.y - 30);
      });
    });

    // Prueba: la tecla V sube las armas al máximo para probar las evoluciones.
    this.input.keyboard?.on('keydown-V', () => {
      if (this.gameState !== 'PLAYING') return;
      this.debugMaxWeaponsForEvolution();
    });

    // Prueba: la tecla E lanza el evento ¡EVACUACIÓN! al momento.
    this.input.keyboard?.on('keydown-E', () => {
      if (this.gameState !== 'PLAYING' || this.inCraDimension || this.levelCleared) return;
      this.triggerMapEvent('evacuation');
    });

    // Prueba: la tecla K abre el pop-up GILI-VISION al momento.
    this.input.keyboard?.on('keydown-K', () => {
      if (this.gameState !== 'PLAYING' || this.inCraDimension || this.levelCleared) return;
      this.triggerMapEvent('popup');
    });

    // Prueba: la tecla O abre el portal a la sala CRA al momento (sin esperar al 5 % ni al segundo 90).
    this.input.keyboard?.on('keydown-O', () => {
      if (this.gameState !== 'PLAYING' || this.inCraDimension || this.levelCleared) return;
      if (this.dimensionPortalSprite && this.dimensionPortalSprite.active) return;
      this.runPortalRollDone = true;
      this.runHasDimensionPortal = true;
      this.dimensionEventChecked = true;
      // Permite abrir otro aunque ya haya salido (y se haya cerrado) uno en esta partida.
      this.dimensionPortalSpawned = false;
      this.spawnDimensionPortal();
    });
  }
};
