// @ts-nocheck
// Menús y modales HTML: opciones, tienda, pantalla completa, avisos.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { AudioSys } from '../../audio.js?v=224';
import { SHOP_UPGRADES, getShopBonus } from '../../data/shop.js?v=224';
import { levelupScreen, pauseScreen, optionsModal, confirmResetModal, gameoverScreen, upgradesModal, charactersModal, levelSelectModal, shopUpgradesList, hudPauseBtn } from '../../dom.js?v=224';
import { LEVELS } from '../../data/levels.js?v=224';
import { loadMeta, saveMeta, resetMeta, getUpgradeCost, getTotalPurchases, PURCHASE_SURCHARGE, refreshMenuChatarraUI } from '../../meta.js?v=224';
import { resetProgress, invalidateShopSnapshot, isAchievementsEnabled, isLevelUnlocked, isLevelCleared, describeLevelRequirement, refreshAchievementBadge, isCharacterUnlocked, getSelectedCharacter } from '../../achievements.js?v=224';
import { ACHIEVEMENTS } from '../../data/achievements.js?v=224';
import { hideCloudModals } from '../../cloud/cloudUi.js?v=224';
import { SHOP_WEAPONS, SHOP_WEAPON_SLOTS } from '../../data/weaponShop.js?v=224';
import { WEAPON_BY_ID } from '../../weapons/index.js?v=224';
import { CHARACTERS } from '../../data/characters.js?v=224';
import { isInstallAvailable } from '../../install.js?v=224';
import { FEEDBACK_URL } from '../../data/feedback.js?v=224';
import { getWeaponSlotInfo, getPassiveSlotInfo, PASSIVE_UPGRADES } from '../../data/upgrades.js?v=224';
import { formatTime } from '../../utils.js?v=224';

// Textos del modal de confirmación según lo que se va a borrar.
// Mensaje en Opciones tras borrar, según lo que se haya marcado (ventana #confirm-reset-modal).
// (No hay "solo logros": se podrían volver a cobrar las recompensas de chatarra. Ver index.html.)
const RESET_DONE = {
  meta: '✓ Chatarra y mejoras reiniciadas a 0.',
  both: '✓ Borrado todo: chatarra, mejoras, logros y estadísticas.'
};

export const UiMethods = {
  updatePauseButtonVisibility() {
    // Se llama en cada cambio de estado, así que también sincroniza el reloj del mundo.
    this.syncWorldClock();
    if (!hudPauseBtn) return;
    if (this.gameState === 'PLAYING' || this.gameState === 'PAUSED') {
      hudPauseBtn.classList.remove('hidden');
      hudPauseBtn.textContent = this.gameState === 'PAUSED' ? '▶' : '⏸';
    } else {
      hudPauseBtn.classList.add('hidden');
    }
  },

  hideAllMenuOverlays() {
    gameoverScreen.classList.add('hidden');
    if (pauseScreen) pauseScreen.classList.add('hidden');
    if (confirmResetModal) confirmResetModal.classList.add('hidden');
    if (optionsModal) optionsModal.classList.add('hidden');
    if (charactersModal) charactersModal.classList.add('hidden');
    this._charsFromLevelSelect = false;
    this._charAnimToken = (this._charAnimToken || 0) + 1;
    const achievementsModal = document.getElementById('achievements-modal');
    if (achievementsModal) achievementsModal.classList.add('hidden');
    if (levelSelectModal) levelSelectModal.classList.add('hidden');
    if (upgradesModal) upgradesModal.classList.add('hidden');
    hideCloudModals(); // Nóminas y cuenta
    document.body.classList.remove('shop-modal-open');
    levelupScreen.classList.add('hidden');
  },

  // Opciones: en partida se ven "Reiniciar" y "Volver al menú"; en el menú principal, la zona de
  // borrar datos y, si se puede, "Instalar el juego" (index.html → #options-modal).
  ensureInRunOptionsControls() {
    if (!optionsModal) return;
    const inRun = this.isInActiveRun();
    document.getElementById('inrun-options-actions')?.classList.toggle('hidden', !inRun);
    optionsModal.querySelector('.reset-data-box')?.classList.toggle('hidden', inRun);
    document.getElementById('install-section')?.classList.toggle('hidden', inRun || !isInstallAvailable());
    // Opinión de los jugadores (js/data/feedback.js): solo si hay enlace al formulario.
    document.getElementById('feedback-section')?.classList.toggle('hidden', !FEEDBACK_URL);
    const feedbackEl = document.getElementById('reset-data-feedback');
    if (feedbackEl && !inRun) feedbackEl.textContent = '';
  },

  openOptionsModal() {
    if (!optionsModal) return;
    this.ensureInRunOptionsControls();
    this.refreshVolumeControls();
    optionsModal.classList.remove('hidden');
  },

  // Volumen de efectos y de música (js/audio.js). Cada canal: botón de silencio, barra y porcentaje.
  getVolumeChannels() {
    return [
      {
        row: 'volume-row-sfx', slider: 'volume-slider', value: 'volume-value', mute: 'mute-btn',
        onIcon: '🔊', offIcon: '🔇', name: 'los efectos',
        get: () => AudioSys.getVolume(), set: v => AudioSys.setVolume(v),
        muted: () => AudioSys.isMuted(), setMuted: m => AudioSys.setMuted(m),
        preview: () => AudioSys.previewVolume()
      },
      {
        row: 'volume-row-music', slider: 'music-slider', value: 'music-value', mute: 'music-mute-btn',
        onIcon: '🎵', offIcon: '🔇', name: 'la música',
        get: () => AudioSys.getMusicVolume(), set: v => AudioSys.setMusicVolume(v),
        muted: () => AudioSys.isMusicMuted(), setMuted: m => AudioSys.setMusicMuted(m),
        preview: () => {} // la música ya se oye (en el menú) al moverla
      }
    ];
  },

  refreshVolumeControls() {
    this.getVolumeChannels().forEach(ch => {
      const slider = document.getElementById(ch.slider);
      const valueEl = document.getElementById(ch.value);
      const muteBtn = document.getElementById(ch.mute);
      const pct = Math.round(ch.get() * 100);
      const muted = ch.muted();
      if (slider) slider.value = String(pct);
      if (valueEl) valueEl.textContent = muted ? 'Silencio' : `${pct} %`;
      if (muteBtn) {
        muteBtn.textContent = muted || pct === 0 ? ch.offIcon : ch.onIcon;
        muteBtn.title = muted ? `Activar ${ch.name}` : `Silenciar ${ch.name}`;
        muteBtn.setAttribute('aria-label', muteBtn.title);
      }
      document.getElementById(ch.row)?.classList.toggle('is-muted', muted);
    });
  },

  bindOptionsControls() {
    this.getVolumeChannels().forEach(ch => {
      const slider = document.getElementById(ch.slider);
      if (slider) {
        // Mientras se arrastra cambia el volumen; al soltar, los efectos suenan para probarlo.
        slider.addEventListener('input', () => {
          ch.setMuted(false);
          ch.set(Number(slider.value) / 100);
          this.refreshVolumeControls();
        });
        slider.addEventListener('change', () => ch.preview());
        // El juego usa las flechas para moverse: que no las robe al ajustar el volumen con el teclado.
        ['keydown', 'keyup'].forEach(t => slider.addEventListener(t, e => e.stopPropagation()));
      }
      const muteBtn = document.getElementById(ch.mute);
      if (muteBtn) {
        muteBtn.onclick = (e) => {
          e.stopPropagation();
          ch.setMuted(!ch.muted());
          if (!ch.muted() && ch.get() <= 0) ch.set(0.5);
          this.refreshVolumeControls();
          if (!ch.muted()) ch.preview();
        };
      }
    });

    const restartBtn = document.getElementById('options-restart-btn');
    if (restartBtn) {
      restartBtn.onclick = (e) => {
        e.stopPropagation();
        this.startGame();
      };
    }

    const menuBtn = document.getElementById('options-menu-btn');
    if (menuBtn) {
      menuBtn.onclick = (e) => {
        e.stopPropagation();
        this.returnToMenu();
      };
    }

    const closeX = document.getElementById('close-options-x-btn');
    if (closeX) {
      closeX.onclick = (e) => {
        e.stopPropagation();
        if (optionsModal) optionsModal.classList.add('hidden');
      };
    }
  },

  isIOSDevice() {
    const ua = navigator.userAgent || '';
    const iOSByUA = /iPad|iPhone|iPod/.test(ua);
    const iPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    return iOSByUA || iPadOS;
  },

  isStandaloneApp() {
    return (
      window.navigator.standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches
    );
  },

  showToastMessage(text, duration = 4500) {
    const toast = document.getElementById('ios-fs-toast');
    if (!toast) return;
    toast.textContent = text;
    toast.classList.remove('hidden');
    if (this._toastTimeout) clearTimeout(this._toastTimeout);
    this._toastTimeout = setTimeout(() => {
      toast.classList.add('hidden');
    }, duration);
  },

  showIOSFullscreenHint() {
    if (this.isStandaloneApp()) {
      this.showToastMessage('Ya estás ejecutando el juego en modo pantalla completa de iOS.', 3000);
      return;
    }
    this.showToastMessage(
      'En iPhone/iPad: pulsa Compartir (↑) en Safari y elige "Añadir a pantalla de inicio" para jugar a pantalla completa.',
      5500
    );
  },

  triggerFullscreenOrIOSGuide() {
    AudioSys.init();

    const isFullscreenNow = Boolean(
      document.fullscreenElement || document.webkitFullscreenElement
    );

    if (isFullscreenNow) {
      const exitFs = document.exitFullscreen || document.webkitExitFullscreen;
      if (exitFs) {
        Promise.resolve(exitFs.call(document)).catch(() => {});
      }
      return;
    }

    const targetEl = document.documentElement;
    const reqFs = targetEl.requestFullscreen || targetEl.webkitRequestFullscreen;

    if (reqFs && !this.isIOSDevice()) {
      Promise.resolve(reqFs.call(targetEl)).catch(() => {
        this.showIOSFullscreenHint();
      });
      return;
    }

    try {
      window.scrollTo(0, 1);
    } catch (e) {}
    this.showIOSFullscreenHint();
  },

  bindUIEvents() {
    refreshMenuChatarraUI();
    if (this._uiBound) return;
    this._uiBound = true;

    // "Empezar turno" abre la selección de turno; la partida empieza al elegir uno.
    const startBtn = document.getElementById('start-btn');
    if (startBtn) {
      startBtn.onclick = (e) => {
        e.stopPropagation();
        this.openLevelSelect();
      };
    }

    const closeLevelSelectBtn = document.getElementById('close-level-select-btn');
    if (closeLevelSelectBtn) {
      closeLevelSelectBtn.onclick = (e) => {
        e.stopPropagation();
        if (levelSelectModal) levelSelectModal.classList.add('hidden');
      };
    }

    const upgradesBtn = document.getElementById('upgrades-btn');
    if (upgradesBtn) {
      upgradesBtn.onclick = (e) => {
        e.stopPropagation();
        this.openUpgradesModal();
      };
    }

    const closeUpgradesBtn = document.getElementById('close-upgrades-btn');
    if (closeUpgradesBtn) {
      closeUpgradesBtn.onclick = (e) => {
        e.stopPropagation();
        if (upgradesModal) upgradesModal.classList.add('hidden');
        document.body.classList.remove('shop-modal-open');
        refreshMenuChatarraUI();
      };
    }

    const charactersBtn = document.getElementById('characters-btn');
    if (charactersBtn) {
      charactersBtn.onclick = (e) => {
        e.stopPropagation();
        this.openCharactersModal(false);
      };
    }

    const achievementsBtn = document.getElementById('achievements-btn');
    if (achievementsBtn) {
      // Interruptor ACHIEVEMENTS_ENABLED (data/achievements.js): sin logros, no hay botón.
      if (!isAchievementsEnabled()) achievementsBtn.style.display = 'none';
      refreshAchievementBadge(); // globo con las recompensas por recoger
      achievementsBtn.onclick = (e) => {
        e.stopPropagation();
        this.openAchievementsModal();
      };
    }

    // La Biblia por Excelencia (systems/bible.js).
    const bibleBtn = document.getElementById('bible-btn');
    if (bibleBtn) {
      bibleBtn.onclick = (e) => {
        e.stopPropagation();
        AudioSys.pickup();
        this.openBibleModal();
      };
    }
    const closeBibleBtn = document.getElementById('close-bible-btn');
    if (closeBibleBtn) {
      closeBibleBtn.onclick = (e) => {
        e.stopPropagation();
        document.getElementById('bible-modal')?.classList.add('hidden');
      };
    }

    const closeAchievementsBtn = document.getElementById('close-achievements-btn');
    if (closeAchievementsBtn) {
      closeAchievementsBtn.onclick = (e) => {
        e.stopPropagation();
        const modal = document.getElementById('achievements-modal');
        if (modal) modal.classList.add('hidden');
      };
    }

    const closeCharactersBtn = document.getElementById('close-characters-btn');
    if (closeCharactersBtn) {
      closeCharactersBtn.onclick = (e) => {
        e.stopPropagation();
        this.closeCharactersModal();
      };
    }

    const optionsBtn = document.getElementById('options-btn');
    if (optionsBtn) {
      optionsBtn.onclick = (e) => {
        e.stopPropagation();
        this.openOptionsModal();
      };
    }

    const pauseOptionsBtn = document.getElementById('pause-options-btn');
    if (pauseOptionsBtn) {
      pauseOptionsBtn.onclick = (e) => {
        e.stopPropagation();
        this.openOptionsModal();
      };
    }

    this.bindOptionsControls();

    const closeOptionsBtn = document.getElementById('close-options-btn');
    if (closeOptionsBtn) {
      closeOptionsBtn.onclick = (e) => {
        e.stopPropagation();
        if (optionsModal) optionsModal.classList.add('hidden');
      };
    }

    // Botón de opinión (Opciones): abre el formulario en otra pestaña (js/data/feedback.js).
    const feedbackBtn = document.getElementById('feedback-btn');
    if (feedbackBtn) {
      feedbackBtn.onclick = (e) => {
        e.stopPropagation();
        if (FEEDBACK_URL) window.open(FEEDBACK_URL, '_blank', 'noopener');
      };
    }

    const resetDataBtn = document.getElementById('reset-data-btn');
    const confirmResetYesBtn = document.getElementById('confirm-reset-yes-btn');
    const confirmResetNoBtn = document.getElementById('confirm-reset-no-btn');
    const resetOptMeta = document.getElementById('reset-opt-meta');
    const resetOptAll = document.getElementById('reset-opt-all');

    // "Sí, borrar" solo se puede pulsar con una opción elegida.
    const syncResetChoice = () => {
      if (confirmResetYesBtn) confirmResetYesBtn.disabled = !(resetOptMeta?.checked || resetOptAll?.checked);
    };
    [resetOptMeta, resetOptAll].forEach(box => {
      if (!box) return;
      box.onchange = syncResetChoice;
      box.onclick = (e) => e.stopPropagation();
    });

    // Botón único "Borrar datos guardados": abre la ventana con las casillas, sin nada marcado.
    if (resetDataBtn) {
      resetDataBtn.onclick = (e) => {
        e.stopPropagation();
        if (this.isInActiveRun() || !confirmResetModal) return;
        if (resetOptMeta) resetOptMeta.checked = false;
        if (resetOptAll) resetOptAll.checked = false;
        syncResetChoice();
        confirmResetModal.classList.remove('hidden');
      };
    }

    if (confirmResetNoBtn) {
      confirmResetNoBtn.onclick = (e) => {
        e.stopPropagation();
        if (confirmResetModal) confirmResetModal.classList.add('hidden');
      };
    }

    if (confirmResetYesBtn) {
      confirmResetYesBtn.onclick = (e) => {
        e.stopPropagation();
        if (confirmResetModal) confirmResetModal.classList.add('hidden');
        if (this.isInActiveRun()) return;
        // "Borrar todo" borra también la chatarra: los logros nunca se borran solos.
        const progress = Boolean(resetOptAll?.checked);
        const meta = progress || Boolean(resetOptMeta?.checked);
        if (!meta) return;
        if (progress) resetProgress();
        if (meta) {
          resetMeta();
          invalidateShopSnapshot();
          if (shopUpgradesList && upgradesModal && !upgradesModal.classList.contains('hidden')) {
            this.renderShopUpgrades();
          }
        }
        const feedbackEl = document.getElementById('reset-data-feedback');
        if (feedbackEl) {
          feedbackEl.style.color = '#4ade80';
          feedbackEl.textContent = RESET_DONE[progress ? 'both' : 'meta'];
        }
      };
    }

    if (hudPauseBtn) {
      hudPauseBtn.onclick = (e) => {
        e.stopPropagation();
        this.togglePause();
      };
    }

    const resumeBtn = document.getElementById('resume-btn');
    if (resumeBtn) {
      resumeBtn.onclick = (e) => {
        e.stopPropagation();
        this.resumeGame();
      };
    }

    const pauseMenuBtn = document.getElementById('pause-menu-btn');
    if (pauseMenuBtn) {
      pauseMenuBtn.onclick = (e) => {
        e.stopPropagation();
        this.returnToMenu();
      };
    }

    const restartBtn = document.getElementById('restart-btn');
    if (restartBtn) {
      restartBtn.onclick = (e) => {
        e.stopPropagation();
        this.startGame();
      };
    }

    const menuBtn = document.getElementById('menu-btn');
    if (menuBtn) {
      menuBtn.onclick = (e) => {
        e.stopPropagation();
        this.returnToMenu();
      };
    }

    const fsBtn = document.getElementById('fullscreen-btn');
    if (fsBtn) {
      fsBtn.onclick = (e) => {
        e.stopPropagation();
        this.triggerFullscreenOrIOSGuide();
      };

      const onFsChange = () => {
        const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
        fsBtn.textContent = active ? '✕' : '⛶';
        fsBtn.title = active ? 'Salir de pantalla completa' : 'Pantalla completa';
      };

      document.addEventListener('fullscreenchange', onFsChange);
      document.addEventListener('webkitfullscreenchange', onFsChange);
    }

    const toastEl = document.getElementById('ios-fs-toast');
    if (toastEl) {
      toastEl.onclick = (e) => {
        e.stopPropagation();
        toastEl.classList.add('hidden');
      };
    }
  },

  // PAUSA (15/12/2026): a la izquierda el equipo (armas y pasivas con su nivel) y a la derecha las
  // estadísticas de la partida. Se rellena al pausar (systems/run.js → pauseGame).
  renderPauseInfo() {
    const left = document.getElementById('pause-info-left');
    const right = document.getElementById('pause-info-right');
    const st = this.player?.getData('stats');
    if (!left || !right || !st) return;
    const esc = (s) => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const row = (ico, name, val, cls = '') => `<div class="pi-row"><span class="pi-ico">${ico}</span><span class="pi-name">${esc(name)}</span><span class="pi-val ${cls}">${val}</span></div>`;
    const pct = (v) => `+${Math.round(v * 100)} %`;

    // --- Equipo ---
    let html = '<h3>🧰 ARMAS</h3>';
    const weapons = st.weaponOrder || [];
    if (!weapons.length) html += '<div class="pi-empty">(ninguna)</div>';
    weapons.forEach(id => {
      const w = getWeaponSlotInfo(id, st);
      const def = WEAPON_BY_ID.get(id);
      const ico = w.iconKey && def?.iconImage ? `<img src="${def.iconImage}" alt="">` : w.icon;
      const val = w.evolved ? '✨ EVO' : (w.maxed ? 'MAX' : `NV.${w.level}`);
      html += row(ico, w.name, val, w.evolved ? 'pi-evo' : (w.maxed ? 'pi-max' : ''));
    });
    html += '<h3>🎒 PASIVAS</h3>';
    const passives = st.passiveOrder || [];
    if (!passives.length) html += '<div class="pi-empty">(ninguna)</div>';
    passives.forEach(id => {
      const p = getPassiveSlotInfo(id, st);
      const max = PASSIVE_UPGRADES.find(u => u.id === id)?.maxLevel || 1;
      const ico = p.iconColor ? `<span style="color:${p.iconColor}">${p.icon}</span>` : p.icon;
      html += row(ico, p.name, p.maxed ? 'MAX' : `NV.${p.level}/${max}`, p.maxed ? 'pi-max' : '');
    });
    left.innerHTML = html;

    // --- Estadísticas ---
    const dmgMult = (st.globalDamageMult || 1) * (this._specialistMult || 1) * (st.frenzyTimer > 0 ? (st.frenzyDamageMult || 1) : 1);
    let s = '<h3>📊 ESTADÍSTICAS</h3>';
    s += row('❤️', 'Vida', `${Math.ceil(st.hp)} / ${st.maxHp}`);
    s += row('💥', 'Daño', pct(dmgMult - 1));
    s += row('☕', 'Cadencia', pct((st.globalFirerateMult || 1) - 1));
    s += row('🎯', 'Crítico', `${Math.round((st.critChance || 0) * 100)} % · ×${st.critMult || 2}`);
    s += row('🍀', 'Suerte', pct((st.luck || 1) - 1));
    const red = Math.round((st.damageReduction || 0) * 100);
    s += row('🛡️', 'Daño recibido', red > 0 ? `−${red} %` : '0 %');
    s += row('👁️', 'Área', pct((st.areaMult || 1) - 1));
    s += row('📜', 'Duración', pct((st.durationMult || 1) - 1));
    s += row('🥾', 'Velocidad', `${Math.round(st.speed || 100)}`);
    s += row('🧲', 'Recogida', `${Math.round(st.pickupRange || 0)} px`);
    if (st.hpRegen > 0) s += row('➕', 'Regeneración', `${Number(st.hpRegen.toFixed(2))} PS/s`);
    if (st.amountBonus > 0) s += row('📦', 'Proyectiles extra', `+${st.amountBonus}`);
    if (st.deodorant?.max > 0) s += row('🧴', 'Desodorante', `${st.deodorant.charges} / ${st.deodorant.max}`);
    if (st.revives > 0) s += row('💗', 'Resurrecciones', String(st.revives));
    if (st.rerolls > 0) s += row('🔄', 'Re-tiradas', String(st.rerolls));
    if (st.vetoes > 0) s += row('🚫', 'Vetos', String(st.vetoes));
    s += '<h3>⏱️ PARTIDA</h3>';
    s += row('⏱️', 'Tiempo', `${formatTime(this.elapsedTime || 0)} / ${formatTime(this.shift?.bossAt || 0)}`);
    s += row('⭐', 'Nivel', String(st.level));
    s += row('💀', 'Bajas', String(this.kills || 0));
    s += row('⚙️', 'Chatarra', String((this.runChapasCollected || 0) + (this.bonusChapasEarned || 0)));
    right.innerHTML = s;
  },

  // Selección de personaje (systems/achievements.js → renderCharactersModal). fromLevelSelect: se abrió desde
  // la barra «OPERADOR» de «Elige tu turno»; al cerrarla se vuelve allí con el personaje nuevo.
  openCharactersModal(fromLevelSelect) {
    this._charsFromLevelSelect = Boolean(fromLevelSelect);
    this._hireConfirmId = null;
    this._charPreviewId = null; // la ficha empieza mostrando el elegido
    if (fromLevelSelect && levelSelectModal) levelSelectModal.classList.add('hidden');
    this.renderCharactersModal();
    if (charactersModal) charactersModal.classList.remove('hidden');
  },

  closeCharactersModal() {
    this._charAnimToken = (this._charAnimToken || 0) + 1; // para la animación de la ficha
    if (charactersModal) charactersModal.classList.add('hidden');
    if (this._charsFromLevelSelect) {
      this._charsFromLevelSelect = false;
      this.openLevelSelect();
    }
  },

  // Barra «OPERADOR» de «Elige tu turno»: el personaje elegido; al tocarla se cambia.
  renderLevelSelectOperator() {
    const bar = document.getElementById('level-select-operator');
    if (!bar) return;
    const c = CHARACTERS.find(ch => ch.id === getSelectedCharacter()) || CHARACTERS[0];
    bar.innerHTML = `<img class="level-operator-portrait" src="${c.portrait}" alt="">` +
      `<span class="level-operator-text"><small>OPERADOR</small><strong>${c.name}</strong><em>${c.title || ''}</em></span>` +
      '<span class="level-operator-change">🔄 CAMBIAR</span>';
    bar.setAttribute('aria-label', `Personaje: ${c.name}. Tocar para cambiar`);
    bar.onclick = (e) => {
      e.stopPropagation();
      AudioSys.init();
      AudioSys.pickup();
      this.openCharactersModal(true);
    };
  },

  // Selección de turno: una tarjeta por cada turno de data/levels.js. Los bloqueados no se pueden elegir.
  openLevelSelect() {
    if (!levelSelectModal) {
      this.startGame();
      return;
    }
    this.renderLevelSelect();
    levelSelectModal.classList.remove('hidden');
  },

  renderLevelSelect() {
    const container = document.getElementById('level-cards');
    const hint = document.getElementById('level-select-hint');
    if (!container) return;
    container.innerHTML = '';
    if (hint) hint.textContent = 'Elige un turno para empezar.';
    // (Versión 210: había un interruptor general de Horas extra encima de las tarjetas; ahora cada turno
    // tiene el suyo debajo de la tarjeta.)
    document.getElementById('overtime-toggle')?.remove();
    // Horas extra elegidas en cada turno (data/shifts/index.js → OVERTIME): { idTurno: true }.
    if (!this.overtimeByLevel) this.overtimeByLevel = {};
    this.renderLevelSelectOperator();

    LEVELS.forEach(level => {
      // Jugable = existe en el juego (available) y cumple su requisito (data/levels.js → unlockedBy).
      const unlocked = isLevelUnlocked(level);
      const playable = level.available && unlocked;
      const requirement = unlocked ? '' : describeLevelRequirement(level);
      // Horas extra: se puede activar si el turno se ha completado alguna vez.
      const cleared = playable && isLevelCleared(level.id);
      if (!cleared) this.overtimeByLevel[level.id] = false;
      const overtime = Boolean(this.overtimeByLevel[level.id]);

      const slot = document.createElement('div');
      slot.className = 'level-slot';
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `level-card${playable ? '' : ' is-locked'}${overtime ? ' is-overtime' : ''}`;
      card.setAttribute('aria-label', playable ? `${level.name}${overtime ? ' (Horas extra)' : ''}` : `${level.name} (bloqueado)`);

      // Ilustración: degradado + icono de fondo, y encima la imagen si existe.
      const art = document.createElement('div');
      art.className = 'level-card-art';
      art.style.background = level.gradient;
      const artIcon = document.createElement('span');
      artIcon.className = 'level-card-art-icon';
      artIcon.textContent = level.icon;
      art.appendChild(artIcon);
      if (level.img) {
        const img = document.createElement('img');
        img.className = 'level-card-img';
        img.alt = '';
        img.onerror = () => img.remove();
        img.src = level.img;
        art.appendChild(img);
      }
      if (!playable) {
        const lock = document.createElement('div');
        lock.className = 'level-card-lock';
        const label = !level.available ? 'PRÓXIMAMENTE' : 'BLOQUEADO';
        lock.innerHTML = `<span>🔒</span><small>${label}</small>${requirement ? `<small class="level-card-req">${requirement}</small>` : ''}`;
        art.appendChild(lock);
      }
      // Cartelito (p. ej. BETA) en la esquina, por encima del candado
      if (level.badge) {
        const badge = document.createElement('span');
        badge.className = 'level-card-badge';
        badge.textContent = level.badge;
        art.appendChild(badge);
      }
      card.appendChild(art);

      const info = document.createElement('div');
      info.className = 'level-card-info';
      info.innerHTML = `<strong>${level.name}</strong><small>${level.hours}</small>`;
      card.appendChild(info);

      const lockedHint = () => {
        if (requirement) return `🔒 ${level.name}: ${requirement}.${level.available ? '' : ' (Próximamente)'}`;
        return `🔒 ${level.name}: ¡próximamente!`;
      };

      card.onclick = (e) => {
        e.stopPropagation();
        AudioSys.init();
        if (!playable) {
          card.classList.remove('shake');
          void card.offsetWidth; // reinicia la animación
          card.classList.add('shake');
          if (hint) hint.textContent = lockedHint();
          return;
        }
        if (levelSelectModal) levelSelectModal.classList.add('hidden');
        this.startGame(level.id, { overtime });
      };
      card.onmouseenter = () => {
        if (!hint) return;
        if (!playable) hint.textContent = lockedHint();
        else if (overtime) hint.textContent = `⏱️ ${level.name} en Horas extra: más corto, más rápido y más duro · chatarra ×2.`;
        else hint.textContent = `${level.name} · ${level.desc}`;
      };
      slot.appendChild(card);

      // Botón de Horas extra debajo de la tarjeta (no en los turnos que aún no existen).
      if (level.available) {
        const ot = document.createElement('button');
        ot.type = 'button';
        ot.className = `overtime-btn${cleared ? '' : ' is-locked'}${overtime ? ' is-on' : ''}`;
        ot.innerHTML = !cleared
          ? '🔒 HORAS EXTRA'
          : `⏱️ HORAS EXTRA: <strong>${overtime ? 'SÍ' : 'NO'}</strong>`;
        ot.setAttribute('aria-pressed', String(overtime));
        ot.onclick = (e) => {
          e.stopPropagation();
          AudioSys.init();
          if (!cleared) {
            ot.classList.remove('shake');
            void ot.offsetWidth;
            ot.classList.add('shake');
            if (hint) hint.textContent = playable
              ? `🔒 Completa el ${level.name} para desbloquear sus Horas extra.`
              : lockedHint();
            return;
          }
          this.overtimeByLevel[level.id] = !overtime;
          this.renderLevelSelect();
          const h = document.getElementById('level-select-hint');
          if (h) h.textContent = !overtime
            ? `⏱️ ${level.name} en Horas extra: más corto, más rápido y más duro · chatarra ×2.`
            : `${level.name}: modo normal.`;
        };
        slot.appendChild(ot);
      }
      container.appendChild(slot);
    });
  },

  openUpgradesModal() {
    if (!upgradesModal || !shopUpgradesList) return;
    this.renderShopUpgrades();
    this.setShopTab('upgrades'); // siempre abre en Mejoras
    upgradesModal.classList.remove('hidden');
    document.body.classList.add('shop-modal-open');
  },

  // Pestañas de la Tienda: 'upgrades' (máquina de mejoras) o 'weapons' (Armas Chang Choo Yo).
  // El interruptor MEJORAS ON/OFF solo se ve en la de mejoras (no afecta a las armas compradas).
  setShopTab(tab) {
    if (tab === 'weapons') this.renderShopWeapons();
    document.querySelectorAll('#upgrades-modal [data-shop-tab]').forEach(btn => {
      const active = btn.dataset.shopTab === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
      btn.onclick = (e) => {
        e.stopPropagation();
        if (btn.dataset.shopTab !== tab) this.setShopTab(btn.dataset.shopTab);
      };
    });
    document.getElementById('shop-tab-upgrades')?.classList.toggle('hidden', tab !== 'upgrades');
    document.getElementById('shop-tab-weapons')?.classList.toggle('hidden', tab !== 'weapons');
    document.getElementById('shop-toggle-btn')?.classList.toggle('hidden', tab !== 'upgrades');
  },

  // ¿Cómo sale un arma de la tienda? { locked, secret, character, ach }. Bloqueada: lleva personaje
  // (data/weaponShop.js → character), aún no lo has desbloqueado y no la tenías comprada. Secreta: el
  // logro de ese personaje es oculto o tiene secretReward (sale como "???").
  getShopWeaponLock(sw, meta) {
    if (!sw.character || meta.weapons?.[sw.id] || isCharacterUnlocked(sw.character)) return { locked: false };
    const character = CHARACTERS.find(c => c.id === sw.character);
    const ach = ACHIEVEMENTS.find(a => a.id === character?.unlockedBy);
    return { locked: true, secret: Boolean(ach && (ach.hidden || ach.secretReward)), character, ach };
  },

  // Armas Chang Choo Yo (data/weaponShop.js): un hueco por arma a la venta, los demás "Próximamente",
  // y debajo la ficha de la elegida con su botón de compra. Lo comprado va a meta.weapons.
  // Las armas de un personaje salen bloqueadas hasta desbloquearlo (getShopWeaponLock).
  renderShopWeapons() {
    const list = document.getElementById('shop-weapons-list');
    const detail = document.getElementById('shop-weapon-detail');
    if (!list || !detail) return;
    const meta = loadMeta();
    refreshMenuChatarraUI();
    // Ficha de cada hueco: la del arma (js/weapons/) o, si es un objeto, la suya (sw.item).
    const infoOf = (sw) => WEAPON_BY_ID.get(sw.id) || sw.item;
    const items = SHOP_WEAPONS.filter(sw => infoOf(sw));
    if (!items.some(sw => sw.id === this.selectedShopWeaponId)) this.selectedShopWeaponId = items[0]?.id;
    const iconHtml = (w, cls) => w.iconImage
      ? `<img class="${cls}" src="${w.iconImage}" alt="">`
      : `<span class="${cls} is-emoji">${w.icon}</span>`; // emoji: su tamaño va en style.css (.is-emoji)
    const chapa = '<img src="img/Items/chatarra.png" alt="" width="14" height="14" style="image-rendering:pixelated;">';

    list.innerHTML = '';
    items.forEach(sw => {
      const w = infoOf(sw);
      const owned = Boolean(meta.weapons?.[sw.id]);
      const lock = this.getShopWeaponLock(sw, meta);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shop-cs-slot is-weapon${owned ? ' is-owned' : ''}${lock.locked ? ' is-locked' : ''}${sw.id === this.selectedShopWeaponId ? ' is-selected' : ''}`;
      if (lock.secret) {
        btn.innerHTML = '<span class="shop-cs-icon is-emoji">❔</span><span class="shop-cs-price">???</span>';
      } else if (lock.locked) {
        btn.innerHTML = `${iconHtml(w, 'shop-cs-icon')}<span class="shop-cs-price">🔒</span>`;
      } else {
        btn.innerHTML = `${iconHtml(w, 'shop-cs-icon')}<span class="shop-cs-price">${owned ? '✓ TUYA' : `${chapa}${sw.price}`}</span>`;
      }
      btn.onclick = (e) => {
        e.stopPropagation();
        this.selectedShopWeaponId = sw.id;
        AudioSys.pickup();
        this.renderShopWeapons();
      };
      list.appendChild(btn);
    });
    for (let i = items.length; i < SHOP_WEAPON_SLOTS; i++) {
      const slot = document.createElement('div');
      slot.className = 'shop-cs-slot';
      slot.setAttribute('aria-hidden', 'true');
      slot.innerHTML = '<span>🔒</span><small>PRONTO</small>';
      list.appendChild(slot);
    }

    const sel = items.find(sw => sw.id === this.selectedShopWeaponId);
    if (!sel) { detail.innerHTML = ''; return; }
    const w = infoOf(sel);
    const owned = Boolean(meta.weapons?.[sel.id]);
    const lock = this.getShopWeaponLock(sel, meta);
    if (lock.locked) {
      // Bloqueada: secreta ("???", sin pistas) o con el personaje y el logro que la desbloquean.
      const who = lock.character ? lock.character.name : sel.character;
      detail.innerHTML = lock.secret ? `
        <span class="shop-weapon-detail-icon is-emoji">❔</span>
        <div class="shop-weapon-detail-text">
          <div class="shop-weapon-detail-name">???</div>
          <p class="shop-weapon-detail-desc">Arma secreta. Sigue jugando para descubrirla.</p>
        </div>
        <button type="button" class="action-btn vending-buy-btn" disabled>BLOQUEADA</button>
      ` : `
        ${iconHtml(w, 'shop-weapon-detail-icon')}
        <div class="shop-weapon-detail-text">
          <div class="shop-weapon-detail-name">${w.name}</div>
          <p class="shop-weapon-detail-desc">${sel.blurb}</p>
          <div class="shop-weapon-detail-note">🔒 Desbloquea al personaje ${who}${lock.ach ? ` (logro «${lock.ach.name}»)` : ''} para poder comprarla.</div>
        </div>
        <button type="button" class="action-btn vending-buy-btn" disabled>BLOQUEADA · ${sel.price}</button>
      `;
      return;
    }
    const canAfford = !owned && meta.chapas >= sel.price;
    const starters = CHARACTERS.filter(c => c.playable && c.startingWeapon === sel.id).map(c => c.name);
    detail.innerHTML = `
      ${iconHtml(w, 'shop-weapon-detail-icon')}
      <div class="shop-weapon-detail-text">
        <div class="shop-weapon-detail-name">${w.name}</div>
        <p class="shop-weapon-detail-desc">${sel.blurb}</p>
        ${starters.length ? `<div class="shop-weapon-detail-note">De serie con: ${starters.join(', ')}</div>` : ''}
      </div>
      <button id="shop-weapon-buy-btn" type="button" class="action-btn vending-buy-btn" ${canAfford ? '' : 'disabled'}>
        ${owned ? 'EN TU ARSENAL' : (canAfford ? `COMPRAR · ${sel.price}` : `FALTA CHATARRA · ${sel.price}`)}
      </button>
    `;
    const buyBtn = document.getElementById('shop-weapon-buy-btn');
    if (buyBtn && canAfford) {
      buyBtn.onclick = (e) => {
        e.stopPropagation();
        const latest = loadMeta();
        if (latest.weapons?.[sel.id] || latest.chapas < sel.price) return;
        latest.chapas -= sel.price;
        latest.weapons = { ...(latest.weapons || {}), [sel.id]: true };
        saveMeta(latest);
        AudioSys.pickup();
        this.renderShopWeapons();
      };
    }
  },

  // Interruptor "Jugar sin mejoras": con OFF, las partidas se juegan como si no se hubiera
  // comprado nada (meta.disabled; se aplica en getDefaultStats). Se puede seguir comprando.
  renderShopToggle(meta) {
    const btn = document.getElementById('shop-toggle-btn');
    if (!btn) return;
    const on = !meta.disabled;
    btn.classList.toggle('is-off', !on);
    btn.setAttribute('aria-checked', String(on));
    btn.innerHTML = `<span class="vending-toggle-knob"></span><span>MEJORAS: ${on ? 'ON' : 'OFF'}</span>`;
    btn.onclick = (e) => {
      e.stopPropagation();
      const latest = loadMeta();
      latest.disabled = !latest.disabled;
      saveMeta(latest);
      AudioSys.pickup();
      this.renderShopUpgrades();
    };
    if (upgradesModal) upgradesModal.classList.toggle('shop-is-off', !on);
  },

  renderShopUpgrades() {
    const inspectorEl = document.getElementById('shop-upgrade-inspector');
    if (!shopUpgradesList || !inspectorEl) return;
    const meta = loadMeta();
    refreshMenuChatarraUI();
    this.renderShopToggle(meta);

    if (!this.selectedShopUpgradeId || !SHOP_UPGRADES.some(u => u.id === this.selectedShopUpgradeId)) {
      this.selectedShopUpgradeId = SHOP_UPGRADES[0]?.id;
    }

    const selectedUpg = SHOP_UPGRADES.find(u => u.id === this.selectedShopUpgradeId) || SHOP_UPGRADES[0];

    const buySelectedUpgrade = (upg) => {
      const latest = loadMeta();
      const lvl = latest.levels[upg.id] || 0;
      const price = getUpgradeCost(upg, lvl, latest.levels);
      if (lvl < upg.maxLevel && latest.chapas >= price) {
        latest.chapas -= price;
        latest.levels[upg.id] = lvl + 1;
        saveMeta(latest);
        AudioSys.pickup();
        // Logro "Cliente VIP" (todas las mejoras al máximo).
        invalidateShopSnapshot();
        this.checkAndNotifyAchievements();
        this.renderShopUpgrades();
      }
    };

    shopUpgradesList.innerHTML = '';
    SHOP_UPGRADES.forEach(upg => {
      const currentLvl = meta.levels[upg.id] || 0;
      const isMax = currentLvl >= upg.maxLevel;
      const cost = getUpgradeCost(upg, currentLvl, meta.levels);
      const isSelected = selectedUpg && upg.id === selectedUpg.id;
      // Desactivada a mano (meta.off): X roja sobre el icono (CSS .vending-slot.is-off).
      const isOff = currentLvl > 0 && Boolean(meta.off?.[upg.id]);

      const slotBtn = document.createElement('button');
      slotBtn.type = 'button';
      slotBtn.className = `vending-slot${isSelected ? ' is-selected' : ''}${isOff ? ' is-off' : ''}`;
      slotBtn.title = isOff ? `${upg.name} (desactivada)` : upg.name;
      slotBtn.setAttribute('aria-label', slotBtn.title); // en el móvil el hueco no muestra el nombre
      slotBtn.innerHTML = `
        <span class="vending-slot-icon">${upg.icon || '⚙️'}</span>
        <span class="vending-slot-name">${upg.name}</span>
        <span class="vending-slot-price${isMax ? ' is-max' : ''}">
          ${isMax ? 'MÁX' : `<img src="img/Items/chatarra.png" alt="" width="14" height="14" style="image-rendering:pixelated;">${cost}`}
        </span>
      `;

      slotBtn.onclick = (e) => {
        e.stopPropagation();
        this.selectedShopUpgradeId = upg.id;
        AudioSys.pickup();
        this.renderShopUpgrades();
      };

      shopUpgradesList.appendChild(slotBtn);
    });

    if (!selectedUpg) {
      inspectorEl.innerHTML = '';
      return;
    }

    const selLvl = meta.levels[selectedUpg.id] || 0;
    const selIsMax = selLvl >= selectedUpg.maxLevel;
    const selCost = getUpgradeCost(selectedUpg, selLvl, meta.levels);
    // Recargo global por las compras ya hechas (meta.js → PURCHASE_SURCHARGE).
    const surchargePct = Math.round(PURCHASE_SURCHARGE * getTotalPurchases(meta.levels) * 100);
    const canAfford = !selIsMax && meta.chapas >= selCost;
    // Activar o desactivar esta mejora por separado (solo si ya tiene algún nivel).
    const selOff = Boolean(meta.off?.[selectedUpg.id]);
    const toggleHtml = selLvl > 0
      ? `<button id="vending-item-toggle-btn" type="button" class="vending-item-toggle${selOff ? ' is-off' : ''}" aria-pressed="${!selOff}">${selOff ? '❌ DESACTIVADA' : '✅ ACTIVA'}</button>
         ${selOff ? '<div class="vending-off-note">❌ <strong>Desactivada:</strong> juegas como si no la tuvieras. No pierdes los niveles.</div>' : ''}`
      : '';

    // El cuerpo hace scroll si no cabe (móvil): los botones de abajo se ven siempre.
    inspectorEl.innerHTML = `
      <div class="vending-inspector-body">
        ${meta.disabled ? '<div class="vending-off-note vending-off-global">🔌 <strong>Mejoras desactivadas:</strong> <span class="vending-off-long">jugarás sin ninguna, como al principio. No pierdes nada: puedes seguir comprando y vuelven al ponerlas en ON.</span><span class="vending-off-short">juegas sin ninguna (no pierdes nada).</span></div>' : ''}
        <div class="vending-inspector-head">
          <div class="vending-inspector-icon">${selectedUpg.icon || '⚙️'}</div>
          <div>
            <div class="vending-inspector-title">${selectedUpg.name}</div>
            <div class="vending-inspector-level">NIVEL ${selLvl} / ${selectedUpg.maxLevel}</div>
            <div class="vending-level-pips" aria-hidden="true">${Array.from({ length: selectedUpg.maxLevel }, (_, i) => `<span class="${i < selLvl ? 'is-on' : ''}"></span>`).join('')}</div>
          </div>
        </div>
        <p class="vending-inspector-desc">${selectedUpg.desc}</p>
        <div class="vending-inspector-stat">
          <div>${selectedUpg.effectLabel(selectedUpg.perLevel)}</div>
          <div class="vending-inspector-bonus">${selectedUpg.getCurrentBonusLabel(getShopBonus(meta.levels, selectedUpg.id))}</div>
        </div>
        <div class="vending-cost-banner">
          ${
            selIsMax
              ? '<span>MEJORA COMPLETADA</span>'
              : `<img src="img/Items/chatarra.png" alt="" width="20" height="20" style="image-rendering:pixelated;"><span>COSTE: ${selCost} CHATARRA</span>${surchargePct > 0 ? `<small class="vending-surcharge">+${surchargePct} % por compras realizadas</small>` : ''}`
          }
        </div>
      </div>

      <div class="vending-actions">
        ${toggleHtml}
        <button id="vending-confirm-buy-btn" type="button" class="action-btn vending-buy-btn" ${canAfford ? '' : 'disabled'}>
          ${selIsMax ? 'MÁXIMO ALCANZADO' : (canAfford ? 'COMPRAR' : 'CHATARRA INSUFICIENTE')}
        </button>
      </div>
    `;

    const toggleBtn = document.getElementById('vending-item-toggle-btn');
    if (toggleBtn) {
      toggleBtn.onclick = (e) => {
        e.stopPropagation();
        const latest = loadMeta();
        latest.off = latest.off || {};
        if (latest.off[selectedUpg.id]) delete latest.off[selectedUpg.id];
        else latest.off[selectedUpg.id] = true;
        saveMeta(latest);
        AudioSys.pickup();
        this.renderShopUpgrades();
      };
    }

    const confirmBtn = document.getElementById('vending-confirm-buy-btn');
    if (confirmBtn && canAfford) {
      confirmBtn.onclick = (e) => {
        e.stopPropagation();
        buySelectedUpgrade(selectedUpg);
      };
    }
  }
};
