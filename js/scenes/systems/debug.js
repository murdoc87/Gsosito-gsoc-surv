// @ts-nocheck
// Panel de diagnóstico de rendimiento. Solo aparece si la URL lleva ?debug=1
// (por ejemplo: https://tu-sitio/index.html?debug=1). No afecta al juego normal.
// Pruebas (solo con ?debug=1): la tecla M abre/cierra un MENÚ DE PRUEBAS con todo lo que se puede
// hacer aparecer (jefes, hordas, eventos, enemigos, mejoras...). Algunas tienen además tecla directa:
// G = enemigo dorado · O = portal a la sala CRA · I = jefe final del turno · U / Y = 1er / 2º
// mini-jefe del turno · E = ¡EVACUACIÓN! · K = pop-up GILI-VISION · V = armas al máximo + pasivas de
// sus evoluciones (luego G para el cofre). La lista está en DEBUG_ACTIONS: añade ahí las nuevas.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.

import { WEAPONS, isWeaponOwned, isWeaponMaxed } from '../../weapons/index.js?v=219';
import { UPGRADES, isUpgradeAvailable, applyUpgradePick, isPassiveOwned } from '../../data/upgrades.js?v=219';
import { isEvolved } from '../../data/evolutions.js?v=219';
import { ENEMY_TYPES } from '../../data/enemies.js?v=219';
import { TOLCRAP_VARIANTS } from './bosses.js?v=219';
import { SHIFT_BOSSES } from '../../data/shiftBosses.js?v=219';
import { HORDES } from '../../data/hordes.js?v=219';
import { getShiftToughness } from '../../data/shifts/index.js?v=219';

// Lo normal: solo jugando, fuera de la sala CRA y con el nivel sin terminar.
const inRun = (s) => s.gameState === 'PLAYING' && !s.inCraDimension && !s.levelCleared;
const near = (s, dx = 240, dy = -30) => [s.player.x + dx, s.player.y + dy];

// Nombres para el menú de los enemigos normales.
const ENEMY_NAMES = {
  cat: 'Gatos', mutantRat: 'Ratas', rat2: 'Ratas de la nave', rat1: 'Ratas grises', crow: 'Cuervos', eagle: 'Águilas', thief: 'Ladrones', thiefNight: 'Ladrones (noche)',
  logistics: 'Logística', poop: 'Caquitas', forklift: 'Carretillas', foreman: 'Capataces', execSuit: 'Trajeados', cleaner: 'Limpieza',
  fox: 'Zorros', boar: 'Jabalíes', deer: 'Ciervos', vulture: 'Buitres', shroom: 'Setas', shroomBlue: 'Setillas azules', tractor: 'Tractores', snake: 'Serpientes',
  catStreet: 'Gatos callejeros', ratGray: 'Ratas grises gordas', bat: 'Murciélagos', jeep: 'Jeeps', barrier: 'Barreras de obra'
};

const HORDE_NAMES = { first: '1ª horda', second: '2ª horda', third: '3ª horda', fourth: '4ª horda (noche)', deadly: 'horda mortal' };

// ACCIONES DE PRUEBA: { group, label, key (opcional), when (opcional: si se puede ahora), run(scene) }.
// Salen en el menú de la tecla M, agrupadas; las que tienen key también funcionan con su tecla.
const DEBUG_ACTIONS = [
  // --- Jefes del turno (los de su guion) ---
  { group: 'Jefes del turno', key: 'U', label: '1er mini-jefe del turno', run: (s) => s.debugSpawnTimelineBoss('miniBoss', 0) },
  { group: 'Jefes del turno', key: 'Y', label: '2º mini-jefe del turno', run: (s) => s.debugSpawnTimelineBoss('miniBoss', 1) },
  { group: 'Jefes del turno', label: '3er mini-jefe del turno', run: (s) => s.debugSpawnTimelineBoss('miniBoss', 2) },
  {
    group: 'Jefes del turno', key: 'I', label: 'Jefe final del turno (ya no saldrá a su hora)',
    when: (s) => inRun(s) && !s.finalBossSpawned,
    run: (s) => { s.finalBossSpawned = true; s.debugSpawnTimelineBoss('finalBoss', 0); }
  },
  {
    group: 'Jefes del turno', label: 'Saltar a 5 s antes del jefe final (sin lo de en medio)',
    when: (s) => inRun(s) && !s.finalBossSpawned && !s.doorCall,
    run: (s) => {
      const i = s.shift.timeline.findIndex(e => e.type === 'finalBoss');
      if (i < 0) return;
      s.timelineIndex = i;
      s.elapsedTime = Math.max(s.elapsedTime, s.shift.timeline[i].at - 5);
    }
  },
  // --- Cualquier jefe, en cualquier turno ---
  ...Object.keys(TOLCRAP_VARIANTS).map(id => ({
    group: 'Cualquier jefe', label: TOLCRAP_VARIANTS[id].name.replace('MINI BOSS · ', ''),
    run: (s) => s.spawnTolcrap(id, ...near(s))
  })),
  ...Object.keys(SHIFT_BOSSES).map(id => ({
    group: 'Cualquier jefe', label: SHIFT_BOSSES[id].name.replace('MINI BOSS · ', ''),
    run: (s) => s.spawnShiftBoss(id, ...near(s, 260, -40))
  })),
  { group: 'Cualquier jefe', label: 'Chicote (jefe final del día)', run: (s) => s.spawnInspectorBoss(...near(s, 260, -40)) },
  {
    group: 'Cualquier jefe', key: 'O', label: 'Portal a la sala CRA (Operador Corrupto)',
    when: (s) => inRun(s) && !(s.dimensionPortalSprite && s.dimensionPortalSprite.active),
    run: (s) => {
      s.runPortalRollDone = true;
      s.runHasDimensionPortal = true;
      s.dimensionEventChecked = true;
      s.dimensionPortalSpawned = false; // permite otro aunque ya haya salido uno en esta partida
      s.spawnDimensionPortal();
    }
  },
  // --- Hordas y eventos ---
  ...Object.keys(HORDES).map(id => ({ group: 'Hordas y eventos', label: `Horda: ${HORDE_NAMES[id] || id}`, run: (s) => s.triggerHorde(id) })),
  { group: 'Hordas y eventos', key: 'E', label: '¡EVACUACIÓN!', run: (s) => s.triggerMapEvent('evacuation') },
  { group: 'Hordas y eventos', key: 'K', label: 'Pop-up GILI-VISION', run: (s) => s.triggerMapEvent('popup') },
  { group: 'Hordas y eventos', key: 'L', label: '¡CORTE DE LUZ!', run: (s) => s.triggerMapEvent('blackout') },
  { group: 'Hordas y eventos', label: '📞 Llamada de Alfonsillo', run: (s) => s.triggerMapEvent('call') },
  // --- Enemigos normales ---
  {
    group: 'Enemigos', key: 'G', label: 'Enemigo dorado (suelta cofre)',
    when: (s) => s.gameState === 'PLAYING' && !s.inCraDimension,
    run: (s) => { s.forceNextGolden = true; s.spawnEnemy(false, false, null, null, 1); }
  },
  ...Object.keys(ENEMY_TYPES).map(type => ({
    group: 'Enemigos', label: `10 × ${ENEMY_NAMES[type] || type}`,
    run: (s) => s.debugSpawnRing(type, 10)
  })),
  { group: 'Enemigos', label: 'Quitar todos los enemigos normales', when: (s) => s.gameState === 'PLAYING', run: (s) => s.debugClearEnemies() },
  // --- Jugador ---
  {
    group: 'Jugador', key: 'V', label: 'Armas al máximo + pasivas de sus evoluciones',
    when: (s) => s.gameState === 'PLAYING', run: (s) => s.debugMaxWeaponsForEvolution()
  },
  {
    group: 'Jugador', label: 'Dar ya una evolución lista',
    when: (s) => s.gameState === 'PLAYING',
    run: (s) => { if (!s.grantReadyEvolution()) s.addFloatingText(s.player.x, s.player.y - 40, 'DEBUG: ninguna evolución lista', '#a7f3d0'); }
  },
  { group: 'Jugador', label: '+1 nivel (ticket)', when: (s) => s.gameState === 'PLAYING', run: (s) => s.grantFreeLevelUps(1) },
  { group: 'Jugador', label: '+5 niveles', when: (s) => s.gameState === 'PLAYING', run: (s) => s.grantFreeLevelUps(5) },
  {
    group: 'Jugador', label: 'Curar al 100 %', when: (s) => s.gameState === 'PLAYING',
    run: (s) => { const st = s.player.getData('stats'); st.hp = st.maxHp; }
  },
  {
    group: 'Jugador', label: 'Invulnerable: sí / no', when: (s) => s.gameState === 'PLAYING',
    run: (s) => {
      s._debugGod = !s._debugGod;
      s.addFloatingText(s.player.x, s.player.y - 40, `DEBUG: invulnerable ${s._debugGod ? 'SÍ' : 'NO'}`, '#a7f3d0');
    }
  },
  // --- Tiempo ---
  { group: 'Tiempo', label: '+1 minuto de turno', run: (s) => { s.elapsedTime += 60; } },
  { group: 'Tiempo', label: '+5 minutos de turno', run: (s) => { s.elapsedTime += 300; } }
];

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
        `equipo ${Math.round((this._playerPower || 0) * 100)} % · tienda ${Math.round((this._shopPower || 0) * 100)} % · dureza ×${getShiftToughness(this.shift, this.elapsedTime, this._playerPower ?? 0).hp.toFixed(2)}`,
        `canvas ${this.sys.game.canvas.width}x${this.sys.game.canvas.height} · dpr ${window.devicePixelRatio} · ${gl ? 'WebGL' : 'Canvas'}`
      ];
      el.textContent = lines.join('\n');
      stats.logic = stats.render = stats.frames = stats.worst = stats.physSteps = 0;
    };
    this._debugTimer = setInterval(tick, 1000);

    // Teclas de prueba y menú de pruebas (tecla M): ver DEBUG_ACTIONS, al principio del archivo.
    this.setupDebugActions();
  },

  // Jefe del guion del turno: tipo 'miniBoss' (n = 0 el primero, 1 el segundo) o 'finalBoss'.
  debugSpawnTimelineBoss(type, n) {
    const ev = this.shift.timeline.filter(e => e.type === type)[n];
    if (!ev) { this.addFloatingText(this.player.x, this.player.y - 40, 'DEBUG: este turno no tiene ese jefe', '#a7f3d0'); return; }
    const [x, y] = near(this, 260, -40);
    if (type === 'finalBoss') {
      if (ev.boss && ev.boss !== 'inspector' && ev.partner) this.spawnShiftBossDuo(ev.boss, ev.partner, x, y);
      else if (ev.boss && ev.boss !== 'inspector') this.spawnShiftBoss(ev.boss, x, y);
      else this.spawnInspectorBoss(x, y);
    } else if (ev.boss && ev.boss !== 'tolcrap') {
      this.spawnShiftBoss(ev.boss, x, y);
    } else {
      this.spawnTolcrap(ev.variant || 'normal', x, y);
    }
  },

  // `count` enemigos de un tipo en corro alrededor del jugador (fuera de su alcance inmediato).
  debugSpawnRing(type, count) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const d = 200 + Math.random() * 60;
      this.spawnEnemy(false, false, this.player.x + Math.cos(a) * d, this.player.y + Math.sin(a) * d, 1, { forceType: type, noGolden: true });
    }
  },

  debugClearEnemies() {
    [...this.enemies.getChildren()].forEach(e => {
      if (!e.active) return;
      const d = e.getData('enemy');
      if (d && !d.isBoss) e.destroy();
    });
  },

  // Teclas directas de DEBUG_ACTIONS y menú de pruebas (tecla M).
  setupDebugActions() {
    const runAction = (a) => {
      const ok = a.when ? a.when(this) : inRun(this);
      if (!ok) {
        this.showToastMessage?.('DEBUG: ahora no se puede (hace falta estar jugando, fuera de la sala CRA)', 2500);
        return;
      }
      a.run(this);
    };
    DEBUG_ACTIONS.forEach(a => {
      if (a.key) this.input.keyboard?.on(`keydown-${a.key}`, () => runAction(a));
    });
    this.input.keyboard?.on('keydown-M', () => this.toggleDebugMenu());

    // Menú: panel a la derecha, agrupado. El juego sigue mientras está abierto.
    document.getElementById('debug-menu')?.remove();
    const menu = document.createElement('div');
    menu.id = 'debug-menu';
    menu.className = 'hidden';
    const groups = [...new Set(DEBUG_ACTIONS.map(a => a.group))];
    menu.innerHTML = `
      <div class="dbg-head"><span>🧪 PRUEBAS (M)</span><button type="button" data-dbg-close>✕</button></div>
      ${groups.map(gname => `
        <div class="dbg-group">${gname}</div>
        ${DEBUG_ACTIONS.map((a, i) => a.group !== gname ? '' : `
          <button type="button" class="dbg-btn" data-dbg="${i}">${a.key ? `<kbd>${a.key}</kbd>` : ''}${a.label}</button>`).join('')}
      `).join('')}`;
    // Que las teclas y toques del menú no lleguen al juego.
    ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup'].forEach(t => menu.addEventListener(t, e => e.stopPropagation()));
    menu.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target.closest('[data-dbg-close]')) { this.toggleDebugMenu(false); return; }
      const btn = e.target.closest('[data-dbg]');
      if (!btn) return;
      runAction(DEBUG_ACTIONS[Number(btn.dataset.dbg)]);
      btn.blur();
    });
    document.body.appendChild(menu);
    this._debugMenu = menu;
    this.events.once('shutdown', () => { menu.remove(); this._debugMenu = null; });
  },

  toggleDebugMenu(force) {
    const m = this._debugMenu;
    if (!m) return;
    const show = force ?? m.classList.contains('hidden');
    m.classList.toggle('hidden', !show);
  }
};
