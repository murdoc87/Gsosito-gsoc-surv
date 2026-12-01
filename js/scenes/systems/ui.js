// @ts-nocheck
// Menús y modales HTML: opciones, tienda, pantalla completa, avisos.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { AudioSys } from '../../audio.js?v=54';
import { SHOP_UPGRADES, getShopBonus } from '../../data/shop.js?v=54';
import { levelupScreen, pauseScreen, optionsModal, confirmResetModal, gameoverScreen, upgradesModal, charactersModal, levelSelectModal, shopUpgradesList, hudPauseBtn } from '../../dom.js?v=54';
import { LEVELS } from '../../data/levels.js?v=54';
import { loadMeta, saveMeta, resetMeta, getUpgradeCost, getTotalPurchases, PURCHASE_SURCHARGE, refreshMenuChatarraUI } from '../../meta.js?v=54';
import { resetProgress, invalidateShopSnapshot, isAchievementsEnabled, isLevelUnlocked, describeLevelRequirement } from '../../achievements.js?v=54';
import { hideCloudModals } from '../../cloud/cloudUi.js?v=54';

// Textos del modal de confirmación según lo que se va a borrar.
const RESET_TEXTS = {
  meta: {
    title: '¿BORRAR CHATARRA Y MEJORAS?',
    text: 'Se eliminarán toda tu <strong>chatarra acumulada</strong> y todas las <strong>mejoras permanentes</strong> compradas. Los logros se conservan. Esta acción no se puede deshacer.',
    done: '✓ Datos borrados. Chatarra y mejoras reiniciadas a 0.'
  },
  progress: {
    title: '¿BORRAR LOGROS Y ESTADÍSTICAS?',
    text: 'Se eliminarán todos tus <strong>logros</strong>, las <strong>estadísticas</strong>, los <strong>turnos completados</strong> y los <strong>personajes desbloqueados y contratados</strong> (la chatarra gastada en ellos no se devuelve). La chatarra y las mejoras se conservan. Esta acción no se puede deshacer.',
    done: '✓ Logros y estadísticas borrados.'
  }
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
    const achievementsModal = document.getElementById('achievements-modal');
    if (achievementsModal) achievementsModal.classList.add('hidden');
    if (levelSelectModal) levelSelectModal.classList.add('hidden');
    if (upgradesModal) upgradesModal.classList.add('hidden');
    hideCloudModals(); // Nóminas y cuenta
    document.body.classList.remove('shop-modal-open');
    levelupScreen.classList.add('hidden');
  },

  ensureInRunOptionsControls() {
    if (!optionsModal) return;
    let container = document.getElementById('inrun-options-actions');
    if (!container) {
      container = document.createElement('div');
      container.id = 'inrun-options-actions';
      container.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:10px;';

      const restartRunBtn = document.createElement('button');
      restartRunBtn.type = 'button';
      restartRunBtn.className = 'action-btn';
      restartRunBtn.textContent = '🔄 Reiniciar partida';
      restartRunBtn.onclick = (e) => {
        e.stopPropagation();
        this.startGame();
      };

      const returnMenuRunBtn = document.createElement('button');
      returnMenuRunBtn.type = 'button';
      returnMenuRunBtn.className = 'action-btn';
      returnMenuRunBtn.textContent = '🏠 Volver al menú principal';
      returnMenuRunBtn.onclick = (e) => {
        e.stopPropagation();
        this.returnToMenu();
      };

      container.appendChild(restartRunBtn);
      container.appendChild(returnMenuRunBtn);

      const closeBtn = document.getElementById('close-options-btn');
      if (closeBtn && closeBtn.parentElement) {
        closeBtn.parentElement.insertBefore(container, closeBtn);
      } else {
        optionsModal.appendChild(container);
      }
    }

    const inRun = this.isInActiveRun();
    container.style.display = inRun ? 'flex' : 'none';

    const resetBtn = document.getElementById('reset-data-btn');
    const resetBox = resetBtn ? resetBtn.parentElement : null;
    const feedbackEl = document.getElementById('reset-data-feedback');
    if (resetBox) {
      resetBox.style.display = inRun ? 'none' : '';
    } else if (resetBtn) {
      resetBtn.style.display = inRun ? 'none' : '';
    }
    if (feedbackEl) {
      feedbackEl.style.display = inRun ? 'none' : '';
      if (!inRun) feedbackEl.textContent = '';
    }
  },

  openOptionsModal() {
    if (!optionsModal) return;
    this.ensureInRunOptionsControls();
    optionsModal.classList.remove('hidden');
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
        this._hireConfirmId = null;
        this.renderCharactersModal();
        if (charactersModal) charactersModal.classList.remove('hidden');
      };
    }

    const achievementsBtn = document.getElementById('achievements-btn');
    if (achievementsBtn) {
      // Interruptor ACHIEVEMENTS_ENABLED (data/achievements.js): sin logros, no hay botón.
      if (!isAchievementsEnabled()) achievementsBtn.style.display = 'none';
      achievementsBtn.onclick = (e) => {
        e.stopPropagation();
        this.openAchievementsModal();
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
        if (charactersModal) charactersModal.classList.add('hidden');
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

    const closeOptionsBtn = document.getElementById('close-options-btn');
    if (closeOptionsBtn) {
      closeOptionsBtn.onclick = (e) => {
        e.stopPropagation();
        if (optionsModal) optionsModal.classList.add('hidden');
      };
    }

    const resetDataBtn = document.getElementById('reset-data-btn');
    const resetProgressBtn = document.getElementById('reset-progress-btn');
    const confirmResetYesBtn = document.getElementById('confirm-reset-yes-btn');
    const confirmResetNoBtn = document.getElementById('confirm-reset-no-btn');

    // El mismo modal de confirmación sirve para los dos botones de borrar: cambia el texto.
    const askReset = (kind) => {
      if (this.isInActiveRun() || !confirmResetModal) return;
      this._pendingReset = kind;
      const t = RESET_TEXTS[kind];
      const titleEl = document.getElementById('confirm-reset-title');
      const textEl = document.getElementById('confirm-reset-text');
      if (titleEl) titleEl.textContent = t.title;
      if (textEl) textEl.innerHTML = t.text;
      confirmResetModal.classList.remove('hidden');
    };

    if (resetDataBtn) {
      resetDataBtn.onclick = (e) => {
        e.stopPropagation();
        askReset('meta');
      };
    }

    if (resetProgressBtn) {
      resetProgressBtn.onclick = (e) => {
        e.stopPropagation();
        askReset('progress');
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
        const kind = this._pendingReset || 'meta';
        if (kind === 'progress') {
          resetProgress();
        } else {
          resetMeta();
          invalidateShopSnapshot();
          if (shopUpgradesList && upgradesModal && !upgradesModal.classList.contains('hidden')) {
            this.renderShopUpgrades();
          }
        }
        const feedbackEl = document.getElementById('reset-data-feedback');
        if (feedbackEl) {
          feedbackEl.style.color = '#4ade80';
          feedbackEl.textContent = RESET_TEXTS[kind].done;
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

    LEVELS.forEach(level => {
      // Jugable = existe en el juego (available) y cumple su requisito (data/levels.js → unlockedBy).
      const unlocked = isLevelUnlocked(level);
      const playable = level.available && unlocked;
      const requirement = unlocked ? '' : describeLevelRequirement(level);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `level-card${playable ? '' : ' is-locked'}`;
      card.setAttribute('aria-label', playable ? level.name : `${level.name} (bloqueado)`);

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
        this.startGame(level.id);
      };
      card.onmouseenter = () => {
        if (hint) hint.textContent = playable ? `${level.name} · ${level.desc}` : lockedHint();
      };
      container.appendChild(card);
    });
  },

  openUpgradesModal() {
    if (!upgradesModal || !shopUpgradesList) return;
    this.renderShopUpgrades();
    upgradesModal.classList.remove('hidden');
    document.body.classList.add('shop-modal-open');
  },

  renderShopUpgrades() {
    const inspectorEl = document.getElementById('shop-upgrade-inspector');
    if (!shopUpgradesList || !inspectorEl) return;
    const meta = loadMeta();
    refreshMenuChatarraUI();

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

      const slotBtn = document.createElement('button');
      slotBtn.type = 'button';
      slotBtn.className = `vending-slot${isSelected ? ' is-selected' : ''}`;
      slotBtn.innerHTML = `
        <span class="vending-slot-icon">${upg.icon || '⚙️'}</span>
        <span class="vending-slot-name">${upg.name}</span>
        <span class="vending-slot-price${isMax ? ' is-max' : ''}">
          ${isMax ? 'MÁX' : `<img src="img/Items/chapa.png" alt="" width="11" height="11" style="image-rendering:pixelated;">${cost}`}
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

    inspectorEl.innerHTML = `
      <div>
        <div class="vending-inspector-head">
          <div class="vending-inspector-icon">${selectedUpg.icon || '⚙️'}</div>
          <div>
            <div class="vending-inspector-title">${selectedUpg.name}</div>
            <div class="vending-inspector-level">NIVEL ${selLvl} / ${selectedUpg.maxLevel}</div>
          </div>
        </div>
        <p class="vending-inspector-desc" style="margin-top: 10px;">${selectedUpg.desc}</p>
        <div class="vending-inspector-stat" style="margin-top: 8px;">
          <div>${selectedUpg.effectLabel(selectedUpg.perLevel)}</div>
          <div style="color: #facc15; margin-top: 3px; font-size: 11.5px;">${selectedUpg.getCurrentBonusLabel(getShopBonus(meta.levels, selectedUpg.id))}</div>
        </div>
        <div class="vending-cost-banner">
          ${
            selIsMax
              ? '<span>MEJORA COMPLETADA</span>'
              : `<img src="img/Items/chapa.png" alt="" width="15" height="15" style="image-rendering:pixelated;"><span>COSTE: ${selCost} CHATARRA</span>${surchargePct > 0 ? `<small class="vending-surcharge">+${surchargePct} % por compras realizadas</small>` : ''}`
          }
        </div>
      </div>

      <div style="display: flex; flex-direction: column; gap: 8px;">
        <button id="vending-confirm-buy-btn" type="button" class="action-btn vending-buy-btn" ${canAfford ? '' : 'disabled'}>
          ${selIsMax ? 'MÁXIMO ALCANZADO' : (canAfford ? 'COMPRAR' : 'CHATARRA INSUFICIENTE')}
        </button>
      </div>
    `;

    const confirmBtn = document.getElementById('vending-confirm-buy-btn');
    if (confirmBtn && canAfford) {
      confirmBtn.onclick = (e) => {
        e.stopPropagation();
        buySelectedUpgrade(selectedUpg);
      };
    }
  }
};
