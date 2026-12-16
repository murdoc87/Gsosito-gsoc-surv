// @ts-nocheck
// Ciclo de vida de la partida: empezar, pausar, terminar, volver al menú.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { AudioSys } from '../../audio.js?v=224';
import { startScreen, pauseScreen, optionsModal, confirmResetModal, gameoverScreen, removeDomElement } from '../../dom.js?v=224';
import { loadMeta, saveMeta, refreshMenuChatarraUI, getTotalPurchases, getActiveLevels } from '../../meta.js?v=224';
import { checkOrientation } from '../../orientation.js?v=224';
import { formatTime, getWorldEntityDepth } from '../../utils.js?v=224';
import { DEFAULT_LEVEL_ID, getLevelById } from '../../data/levels.js?v=224';
import { getShift } from '../../data/shifts/index.js?v=224';
import { submitScore, startRun as startCloudRun } from '../../cloud/cloud.js?v=224';
import { track, startRun, saveProgress, getSelectedCharacter } from '../../achievements.js?v=224';
import { clearPunchFists } from '../../weapons/punch.js?v=224';
import { clearPciFlames } from '../../weapons/pci.js?v=224';
import { clearTurrets } from '../../weapons/turret.js?v=224';
import { clearStaticCharge } from '../../weapons/tamper.js?v=224';
import { clearSkeletons } from '../../weapons/skeletons.js?v=224';

export const RunMethods = {
  handleOrientationPause(isPortrait) {
    if (isPortrait) {
      if (this.gameState === 'PLAYING') {
        this._pausedByPortrait = true;
        this.gameState = 'PAUSED';
        this.physics.pause();
        this.resetJoystick();
        this.updatePauseButtonVisibility();
      }
    } else if (this._pausedByPortrait) {
      this._pausedByPortrait = false;
      const isPauseMenuOpen = pauseScreen && !pauseScreen.classList.contains('hidden');
      const isOptionsOpen = optionsModal && !optionsModal.classList.contains('hidden');
      const isFusionOpen = Boolean(document.getElementById('fusion-evolution-modal'));
      if (this.gameState === 'PAUSED' && !isPauseMenuOpen && !isOptionsOpen && !isFusionOpen) {
        this.physics.resume();
        this.gameState = 'PLAYING';
        this.updatePauseButtonVisibility();
      }
    }
  },

  // physics.pause() no detiene this.time ni los tweens. Esto los sincroniza con el estado:
  // - PAUSED: se congelan temporizadores y tweens (sierras, cargas del Coloso, textos…).
  // - LEVELUP / FUSION_MODAL / REWARD_MODAL / POPUP: solo temporizadores (el ticket térmico se anima con tweens).
  syncWorldClock() {
    const timersPaused = this.gameState === 'PAUSED' || this.gameState === 'LEVELUP' || this.gameState === 'FUSION_MODAL' || this.gameState === 'REWARD_MODAL' || this.gameState === 'POPUP';
    if (this.time.paused !== timersPaused) this.time.paused = timersPaused;
    const tweensPaused = this.gameState === 'PAUSED';
    if (tweensPaused && !this.tweens.paused) this.tweens.pauseAll();
    else if (!tweensPaused && this.tweens.paused) this.tweens.resumeAll();
  },

  pauseGame() {
    if (this.gameState !== 'PLAYING') return;
    this._pausedByPortrait = false;
    this.gameState = 'PAUSED';
    this.physics.pause();
    this.resetJoystick();
    if (pauseScreen) pauseScreen.classList.remove('hidden');
    this.renderPauseInfo(); // equipo y estadísticas a los lados (systems/ui.js)
    this.updatePauseButtonVisibility();
  },

  resumeGame() {
    if (this.gameState !== 'PAUSED') return;
    this._pausedByPortrait = false;
    if (confirmResetModal) confirmResetModal.classList.add('hidden');
    if (optionsModal) optionsModal.classList.add('hidden');
    if (pauseScreen) pauseScreen.classList.add('hidden');
    this.physics.resume();
    this.gameState = 'PLAYING';
    this.updatePauseButtonVisibility();
  },

  togglePause() {
    if (this.gameState === 'PLAYING') {
      this.pauseGame();
    } else if (this.gameState === 'PAUSED') {
      this.resumeGame();
    }
  },

  // Destruye todo lo que pertenece a una partida (enemigos, gemas, proyectiles, drones,
  // portal, sala CRA, puerta, modales y fuegos artificiales) y deja el mundo exterior visible.
  clearRunEntities() {
    this.clearFloatingLabels();
    this.clearDeathFx(); // píxeles de las muertes y sangre (systems/deathFx.js)
    this.clearContactDrain(); // daño por contacto (systems/contactDrain.js)
    this.clearDeodorant(); // burbuja del Desodorante (systems/deodorant.js)
    this.clearBreakables?.(); // objetos rompibles del mapa (systems/breakables.js)
    this.hideOvertimeNotice?.();
    this._playerFlashing = false;
    if (this.player) { this.player.clearTint(); this.player.setAlpha(1); }
    this.clearRunReport();
    this.clearInspectorEffects();
    this.clearMapEventVisuals();
    this.clearPortalVisuals();
    this.clearDimensionRoomVisuals();
    this.clearExitDoorVisuals();
    removeDomElement('fusion-evolution-modal');
    removeDomElement('corrupt-reward-modal');
    removeDomElement('victory-screen-modal');
    this.clearFireworks();
    this.victoryFireworksActive = false;
    this.victoryFireworksTimer = 0;
    this._currentTicketHasFireworks = false;

    this.inCraDimension = false;
    this.dimensionReturnPos = null;
    this.dimensionSavedEnemies = [];
    this.dimensionSavedGems = [];
    this.dimensionTransitionLock = false;
    if (this.bgTile) this.bgTile.setVisible(true);
    this.setOverworldPropsActive(true);

    // Los enemigos/gemas guardados al entrar en la sala CRA siguen dentro de sus grupos,
    // así que clear() también los destruye.
    this.enemies.clear(true, true);
    this.projectiles.clear(true, true);
    this.enemyProjectiles.clear(true, true);
    this.gems.getChildren().forEach(gm => this.destroyChestBeam(gm));
    this.gems.clear(true, true);
    this.drones.forEach(d => d.destroy());
    this.drones = [];
    if (this.tamperFxGraphics) this.tamperFxGraphics.clear();
    if (this.enemyHpBarsGraphics) this.enemyHpBarsGraphics.clear();
    if (this.stunFxGraphics) this.stunFxGraphics.clear();
    if (this.voceoGraphics) this.voceoGraphics.clear();
    if (this.batonGraphics) this.batonGraphics.clear();
    if (this.batonShockGraphics) this.batonShockGraphics.clear();
    if (this.parryGfx) this.parryGfx.clear(); // anillo dorado del parry (Sexto Sentido, weapons/baton.js)
    this.removeEvoChoiceKeys(); // teclas 1-4 de "Elige tu evolución" (levelup.js)
    if (this.goldenGlowGraphics) this.goldenGlowGraphics.clear();
    if (this._gemFxGfx) this._gemFxGfx.clear(); // halos de las gemas de XP (combat.js → drawGemFx)

    this.lastHitBossSprite = null;
    this._pausedByPortrait = false;

    this.hideHordeBanner();
    this.hideBossWarning();
    this.endHitStop(); // cámara lenta del parry (Sexto Sentido)
    if (this._parryText) this._parryText.setVisible(false);
    this.clearFrenzyVisuals();
    if (this.assembleLabel) this.assembleLabel.setVisible(false); // texto ¡ASSEMBLE! (systems/assemble.js)
    this.clearStandStillVisuals();
    this.clearShiftBossEffects();
    this.clearBossSpeech();
  },

  // Valores iniciales de todos los contadores y banderas de una partida.
  resetRunState() {
    // Número de partida: los delayedCall que deben morir con su partida lo comprueban (p. ej. los
    // fuegos de victoria: si se reinicia enseguida, no salen en la partida nueva).
    this.runId = (this.runId || 0) + 1;
    this.elapsedTime = 0;
    this.score = 0;
    this.kills = 0;
    this.bossKills = 0;
    this.runChapasCollected = 0;
    this._itemDropAt = {}; // espera entre objetos del mismo tipo (combat.js → ITEM_DROPS)
    this._finalBossClean = false; // logro oculto "Jefe sin rasguños"
    this.resetRunReport();
    this.bonusChapasEarned = 0;
    this.bossSpawnCount = 0;
    this.facingAngle = Math.PI / 2; // mirando hacia abajo (como el sprite inicial)
    // Guion del turno (oleadas, línea de tiempo, eventos aleatorios, portal): js/data/shifts/.
    this.shift = getShift(this.currentLevelId, Boolean(this.currentOvertime)); // Horas extra: data/shifts/index.js
    this.timelineIndex = 0;      // siguiente evento fijo de shift.timeline
    this.finalBossSpawned = false;
    this.doorCall = null;        // "la puerta roja te está llamando" (releaseFinalBoss)
    if (this._doorGlow) this._doorGlow.clear();
    this.spawnTimer = 0;
    this.nextGoldenTime = null;
    this.goldenAliveCount = 0;
    this.eliteAliveCount = 0; // élites morados vivos (data/enemies.js → ELITE)
    this.forceNextGolden = false;
    this.lastHitBossSprite = null;
    this.pendingLevelUps = 0;
    this.levelUpHoldTimer = 0;

    this.runPortalRollDone = false;
    this.runHasDimensionPortal = false;
    this.dimensionEventChecked = false;
    this.dimensionPortalSpawned = false;
    this.portalCheckTimer = 8;
    this.resetCorruptBossState();

    this.hordePendingGroups = []; // grupos de horda con retraso (delay)
    this.hordeActiveTimer = 0;
    this.hordeTier = 0;
    this.levelCleared = false;
    this.victoryFireworksActive = false;
    this.victoryFireworksTimer = 0;
    this.resetMapEvents();
    this._callBuff = null; // premio de la llamada de Alfonsillo (systems/eventCall.js)
    this.resetFrenzy(); // barra de Frenesí del personaje elegido (systems/frenzy.js)
    this.resetStandStill(); // Puesto fijo del personaje elegido (systems/standStill.js)
    this.resetRaiseDead(); // Alzar caídos del personaje elegido (systems/raiseDead.js)
    this.resetAssemble(); // barra ¡ASSEMBLE! del personaje elegido (systems/assemble.js)
    this.resetWaterTrails(); // charcos del personal de limpieza (systems/waterTrail.js)
    this.resetSpores(); // nubes de esporas de las setas (systems/spores.js)
    this.clearMudBlind(); // mancha de barro de las caquitas (systems/mud.js)
    this.resetPressure(); // cabreo por campear y dificultad según tu equipo (systems/pressure.js)
    clearPunchFists(this); // puños del Puñito que quedaran en el aire (weapons/punch.js)
    clearPciFlames(this); // llamitas de la Señal PCI que quedaran en el suelo (weapons/pci.js)
    clearTurrets(this); // torretas del Técnico (weapons/turret.js)
    clearStaticCharge(this); // carga del Ataque estático (weapons/tamper.js)
    clearSkeletons(this); // esqueletos del Responsable de Sala y levantados (weapons/skeletons.js)
  },

  // Muestra/oculta los props del mapa exterior y activa/desactiva sus colisiones.
  setOverworldPropsActive(active) {
    this.setFloorDecalsVisible(active);
    this.solidProps.getChildren().forEach(p => {
      if (!p) return;
      p.setVisible(active);
      if (p.body) p.body.enable = active;
    });
  },

  // Detiene la partida en un estado final (GAMEOVER o VICTORY).
  freezeRun(finalState) {
    this.clearPortalVisuals();
    this.clearDimensionRoomVisuals();
    this.clearExitDoorVisuals();
    removeDomElement('fusion-evolution-modal');
    removeDomElement('corrupt-reward-modal');
    removeDomElement('victory-screen-modal');
    this.removeEvoChoiceKeys(); // teclas 1-4 de "Elige tu evolución" (levelup.js)
    // Si muere a mitad de la descarga del esqueleto (shiftBosses.js), que no se quede invisible.
    this.endSkeletonShock();
    if (this.parryGfx) this.parryGfx.clear();
    this._currentTicketHasFireworks = false;
    this.inCraDimension = false;
    this.gameState = finalState;
    this.physics.pause();
    this.resetJoystick();
    this._pausedByPortrait = false;
    this.updatePauseButtonVisibility();
  },

  // Suma la chatarra de la partida al guardado permanente y devuelve el total ganado.
  commitRunChapas() {
    // Horas extra: toda la chatarra de la partida (premio de victoria incluido) × chapasMult.
    const mult = this.shift?.overtime?.chapasMult || 1;
    const earnedChapas = Math.round(((this.runChapasCollected || 0) + (this.bonusChapasEarned || 0)) * mult);
    const meta = loadMeta();
    meta.chapas += earnedChapas;
    saveMeta(meta);
    refreshMenuChatarraUI();
    return earnedChapas;
  },

  // Empieza (o reinicia) una partida. Sin levelId se repite el turno que se estaba jugando:
  // así "Reiniciar partida" (opciones), "Jugar de nuevo" (fin de turno) y el de victoria
  // reinician el mismo nivel.
  // opts.overtime: modo Horas extra (data/shifts/index.js → OVERTIME). Sin levelId (reiniciar, jugar de nuevo)
  // se repite también el modo; al elegir turno en el menú se indica siempre.
  startGame(levelId = null, opts = {}) {
    if (levelId) this.currentOvertime = Boolean(opts.overtime);
    else if (opts.overtime != null) this.currentOvertime = Boolean(opts.overtime);
    this.currentLevelId = levelId || this.currentLevelId || DEFAULT_LEVEL_ID;
    AudioSys.init();
    // La música del menú se desvanece y entra la del turno (data/levels.js → music), si tiene.
    AudioSys.playMusic(getLevelById(this.currentLevelId).music || null);
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    }

    this.flushBossArt(); // poses de los jefes que aún no se hayan preparado (SurvivorScene.createAnimations)
    this.clearRunEntities();
    this.resetRunState();
    const runMeta = loadMeta();
    // Solo cuentan las mejoras activas (sin el interruptor en OFF ni las desactivadas una a una).
    const activeLevels = getActiveLevels(runMeta);
    startRun(activeLevels, false); // estadísticas de logros de este turno
    // Nóminas: ticket de partida del servidor (null sin sesión: la partida no cuenta) y con qué se
    // juega: personaje y si lleva alguna mejora de la expendedora activa.
    // Horas extra no va a las Nóminas (de momento la clasificación no distingue el modo y se mezclaría).
    this.cloudRunTicket = this.currentOvertime ? null : startCloudRun(this.currentLevelId);
    this.payrollRunInfo = {
      characterId: getSelectedCharacter(),
      shopOn: getTotalPurchases(activeLevels) > 0
    };
    // Mapa del turno (ciudad o nave logística: js/data/shifts/) y reparto nuevo del suelo.
    this.setMapTheme(this.shift.map);
    this.reseedFloorDecals();
    // Obstáculos nuevos en cada partida, colocados según el mapa (data/props.js o data/factory.js).
    this.generateWastelandProps();
    this.buildPropGrid();

    this.player.setPosition(0, 0);
    this.player.setVelocity(0, 0);
    this.player.setData('stats', this.getDefaultStats());
    // El arma inicial del personaje cuenta como descubierta (La Biblia por Excelencia).
    track('weapon_start', { id: this.player.getData('stats').weaponOrder?.[0] });
    this.applySelectedCharacterLook();

    startScreen.classList.add('hidden');
    this.hideAllMenuOverlays();

    this.physics.resume();
    this.gameState = 'PLAYING';
    this.updatePauseButtonVisibility();
    checkOrientation();
    // Horas extra: aviso discreto bajo el reloj (y el relojito al lado del tiempo: systems/hud.js).
    if (this.currentOvertime) this.showOvertimeNotice();
  },

  returnToMenu() {
    this.clearRunEntities();
    this.player.setPosition(0, 0);
    this.player.setVelocity(0, 0);

    saveProgress();
    refreshMenuChatarraUI();
    this.hideAllMenuOverlays();
    startScreen.classList.remove('hidden');
    this.gameState = 'MENU';
    AudioSys.playMenuMusic();
    this.updatePauseButtonVisibility();
  },

  // Nóminas: envía la puntuación del turno (solo con sesión iniciada; ver js/cloud/cloud.js).
  submitRunToPayroll(won) {
    // Cada ticket vale una sola vez.
    const runTicket = this.cloudRunTicket;
    this.cloudRunTicket = null;
    const pending = submitScore({
      runTicket,
      levelId: this.currentLevelId,
      score: this.score,
      kills: this.kills,
      timeS: this.elapsedTime,
      won,
      characterId: this.payrollRunInfo?.characterId,
      shopOn: this.payrollRunInfo?.shopOn
    });
    // Si el servidor la rechaza, se avisa (antes solo quedaba en la consola).
    Promise.resolve(pending).then(res => {
      if (res && res.error) this.showToastMessage(`⚠️ Esta partida no ha entrado en el Nominatron: ${res.error}`, 10000);
    }).catch(() => {});
  },

  endGame() {
    if (this.gameState === 'GAMEOVER') return;
    this.freezeRun('GAMEOVER');
    this.clearMapEventVisuals(); // p. ej. la tarjeta de la llamada de Alfonsillo (DOM)
    this.clearFireworks();
    this.victoryFireworksActive = false;
    this.victoryFireworksTimer = 0;

    const st = this.player.getData('stats');
    track('run_end', { won: false, hpPct: 0, levelId: this.currentLevelId, overtime: Boolean(this.currentOvertime) });
    this.checkAndNotifyAchievements();
    saveProgress();
    this.submitRunToPayroll(false);
    const earnedChapas = this.commitRunChapas();

    document.getElementById('final-time').textContent = formatTime(this.elapsedTime);
    document.getElementById('final-level').textContent = String(st.level);
    document.getElementById('final-kills').textContent = String(this.kills);
    document.getElementById('final-score').textContent = String(this.score);
    const finalChatarraEl = document.getElementById('final-chapas');
    if (finalChatarraEl) finalChatarraEl.textContent = `+${earnedChapas}`;
    gameoverScreen.classList.remove('hidden');
    this.showRunReport(false);
  },

  completeLevelVictory() {
    if (this.gameState === 'VICTORY' || this.gameState === 'GAMEOVER') return;
    // Los fuegos artificiales de victoria siguen detrás del modal; se paran al volver al menú o reiniciar.
    this.freezeRun('VICTORY');
    this.clearMapEventVisuals();

    AudioSys.fusionUnlock();

    const st = this.player.getData('stats');
    // Premio por completar el turno: según el turno (data/levels.js → victoryChapas).
    const clearBonusChapas = getLevelById(this.currentLevelId).victoryChapas ?? 30;
    this.bonusChapasEarned = (this.bonusChapasEarned || 0) + clearBonusChapas;
    if (this.runReport) this.runReport.chapas.bonus += clearBonusChapas;
    // scrap: chatarra recogida (sin el premio de completar el turno): logro oculto "Pobre pero honrado".
    track('run_end', { won: true, hpPct: Math.max(0, st.hp) / st.maxHp, levelId: this.currentLevelId, scrap: this.runChapasCollected || 0, overtime: Boolean(this.currentOvertime) });
    this.checkAndNotifyAchievements();
    saveProgress();
    this.submitRunToPayroll(true);
    const earnedChapas = this.commitRunChapas();
    const timeLabel = formatTime(this.elapsedTime);

    const hasEndImg = this.hasValidTexture('end_bg');

    const victoryModal = document.createElement('div');
    victoryModal.id = 'victory-screen-modal';

    victoryModal.innerHTML = `
      <div class="victory-card">
        <div class="victory-badge">🏆 ¡NIVEL COMPLETADO! 🏆</div>
        ${this.currentOvertime ? '<div class="victory-overtime">⏱️ HORAS EXTRA · CHATARRA ×' + (this.shift?.overtime?.chapasMult || 1) + '</div>' : ''}

        <h2 class="victory-title">¡ENHORABUENA!</h2>

        ${hasEndImg ? `
          <div class="victory-image">
            <img src="img/Menu/end.jpg" alt="Victoria" class="victory-image-img">
          </div>
        ` : `
          <div class="victory-fallback">
            🎆 ${getLevelById(this.currentLevelId).victoryText || '¡Turno superado!'} 🎆
          </div>
        `}

        <div class="victory-stats">
          <div>⏱️ Tiempo: <strong style="color:#38bdf8;">${timeLabel}</strong></div>
          <div>⭐ Nivel: <strong style="color:#facc15;">NV.${st.level}</strong></div>
          <div>💀 Bajas: <strong style="color:#f87171;">${this.kills}</strong></div>
          <div>🎯 Puntos: <strong style="color:#c084fc;">${this.score}</strong></div>
          <div class="victory-total">
            <span>⚙️ Chatarra total obtenida (+${Math.round(clearBonusChapas * (this.shift?.overtime?.chapasMult || 1))} bonus):</span>
            <strong style="color:#fde047;font-size:15px;">+${earnedChapas}</strong>
          </div>
        </div>

        <div class="victory-buttons">
          <button id="victory-restart-btn" type="button" class="action-btn victory-btn">🔄 Jugar de nuevo</button>
          <button id="victory-menu-btn" type="button" class="action-btn victory-btn">🏠 Menú principal</button>
        </div>
      </div>
    `;

    document.body.appendChild(victoryModal);
    this.showRunReport(true);

    const vRestartBtn = document.getElementById('victory-restart-btn');
    if (vRestartBtn) {
      vRestartBtn.onclick = (e) => {
        e.stopPropagation();
        victoryModal.remove();
        this.startGame();
      };
    }

    const vMenuBtn = document.getElementById('victory-menu-btn');
    if (vMenuBtn) {
      vMenuBtn.onclick = (e) => {
        e.stopPropagation();
        victoryModal.remove();
        this.returnToMenu();
      };
    }
  },

  // Lanza un evento fijo de la línea de tiempo del turno (ver js/data/shifts/index.js).
  runTimelineEvent(ev) {
    if (ev.type === 'horde') {
      this.triggerHorde(ev.id);
    } else if (ev.type === 'miniBoss') {
      // Tolcrap (variantes en systems/bosses.js) o un jefe de data/shiftBosses.js.
      if (ev.boss && ev.boss !== 'tolcrap') this.spawnShiftBoss(ev.boss);
      else this.spawnEnemy(true, false, null, null, 1, { tolcrapVariant: ev.variant || 'normal' });
      // Cerco de vallas de obra mientras luchas con él (una vez por turno: systems/enemies.js → spawnBarrierRing).
      if (ev.wallRing) this.spawnBarrierRing();
    } else if (ev.type === 'finalBoss') {
      // La tecla I (?debug=1) puede haberlo sacado ya.
      if (this.finalBossSpawned || this.doorCall) return;
      // waitForPlayer (noche): primero "la puerta roja te está llamando"; el jefe sale al llegar tú
      // a la puerta o a los `timeout` s (updateDoorCall).
      if (ev.waitForPlayer && ev.spawnAt === 'shed' && this.forestShed?.sprite?.active) {
        this.doorCall = { ev, until: this.elapsedTime + (ev.waitForPlayer.timeout || 0) };
        this.showHordeBanner('🚪 LA PUERTA ROJA TE ESTÁ LLAMANDO 🚪', '#ef4444');
        AudioSys.hordeAlert();
        this.cameras.main.flash(200, 200, 30, 30, false);
        return;
      }
      this.releaseFinalBoss(ev);
    } else {
      console.warn('[turno] tipo de evento desconocido:', ev);
    }
  },

  // Sale el jefe final. spawnAt: 'shed' → se abre la puerta roja de la caseta de la finca y sale (o
  // salen, con ev.partner: primero el compañero y luego él) andando por ella.
  releaseFinalBoss(ev) {
    this.finalBossSpawned = true;
    this.doorCall = null;
    if (this._doorGlow) this._doorGlow.clear();
    const door = ev.spawnAt === 'shed' && this.openForestShed ? this.openForestShed() : null;
    const x = door?.x ?? null;
    const y = door?.y ?? null;
    const opts = { entrance: Boolean(door), delay: 0.6 };
    // Inspector de EULEN (systems/inspector.js) o un jefe de data/shiftBosses.js.
    if (ev.boss && ev.boss !== 'inspector') {
      if (ev.partner) this.spawnShiftBossDuo(ev.boss, ev.partner, x, y, opts);
      else this.spawnShiftBoss(ev.boss, x, y, opts);
    } else {
      this.spawnInspectorBoss();
    }
    if (door) this.showHordeBanner('🚪 ¡SE ABRE LA PUERTA ROJA! 🚪', '#a855f7');
  },

  // Mientras la puerta roja te llama: brillo rojo que late en la puerta; los jefes salen cuando
  // llegas a waitForPlayer.radius px de ella, o al acabar el tiempo.
  updateDoorCall() {
    const call = this.doorCall;
    const shed = this.forestShed;
    if (!call || !shed) return;
    // La tecla de pruebas del jefe final (debug.js) ya los ha sacado.
    if (this.finalBossSpawned) {
      this.doorCall = null;
      if (this._doorGlow) this._doorGlow.clear();
      return;
    }
    const w = call.ev.waitForPlayer;
    const near = Math.hypot(this.player.x - shed.doorX, this.player.y - shed.doorY) <= w.radius;
    if (near || this.elapsedTime >= call.until) {
      this.releaseFinalBoss(call.ev);
      return;
    }
    if (!this._doorGlow) this._doorGlow = this.add.graphics();
    const g = this._doorGlow;
    const k = 0.5 + 0.5 * Math.sin(this.time.now / 1000 * 5);
    g.clear().setDepth(getWorldEntityDepth(shed.doorY, 40));
    g.fillStyle(0xef4444, 0.12 + 0.14 * k);
    g.fillEllipse(shed.doorX, shed.doorY - 4, 120 + 30 * k, 40 + 10 * k);
    g.lineStyle(3, 0xef4444, 0.5 + 0.4 * k);
    g.strokeEllipse(shed.doorX, shed.doorY - 4, 150 + 40 * k, 50 + 14 * k);
  },

  // Eventos de la partida por tiempo: fuegos de victoria, portal, hordas y jefes.
  updateRunEvents(dt) {
    if (this.victoryFireworksTimer > 0) {
      this.victoryFireworksTimer = Math.max(0, this.victoryFireworksTimer - dt);
      if (this.victoryFireworksTimer <= 0) {
        this.victoryFireworksActive = false;
      }
    }

    if (!this.inCraDimension && !this.levelCleared) {
      this.tryRollDimensionPortal(dt);
      this.updateDimensionPortalTimer(dt);
    }

    // Hordas y jefes del mapa exterior: esperan a que el jugador salga de la sala CRA
    // (antes podían aparecer dentro de la sala si se alargaba el combate).
    if (!this.levelCleared && !this.inCraDimension) {
      // Línea de tiempo del turno (js/data/shifts/): hordas y jefes, en orden.
      const timeline = this.shift.timeline;
      while (this.timelineIndex < timeline.length && this.elapsedTime >= timeline[this.timelineIndex].at) {
        this.runTimelineEvent(timeline[this.timelineIndex++]);
      }
      this.updateHordePendingGroups(dt);
      this.updateDoorCall();
      this.updatePendingShiftBosses(dt);
    }

    if (this.hordeActiveTimer > 0) {
      this.hordeActiveTimer = Math.max(0, this.hordeActiveTimer - dt);
      if (this.hordeActiveTimer <= 0) {
        this.hordeTier = 0;
      }
    }
  }
};
