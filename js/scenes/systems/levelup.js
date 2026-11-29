// @ts-nocheck
// XP, subidas de nivel, ticket térmico y fusión de armas.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=34';
import { AudioSys } from '../../audio.js?v=34';
import { canFuseWeapons, getUpgradeTagLabel, isUpgradeAvailable, syncSlotOrder, countOwnedWeapons, countOwnedPassives, MAX_WEAPON_SLOTS, MAX_PASSIVE_SLOTS, UPGRADES, FALLBACK_UPGRADES } from '../../data/upgrades.js?v=34';
import { levelupScreen, cardsContainer, removeDomElement } from '../../dom.js?v=34';
import { checkOrientation } from '../../orientation.js?v=34';
import { formatTime } from '../../utils.js?v=34';

// Sube un nivel y encola su ticket.
// Curva de nivel: cada nivel pide un 13 % más que el anterior + 14 (antes x1.21 + 8, se frenaba mucho a mitad de partida).
function levelUpOnce(scene, st) {
  st.level++;
  st.xpToNext = Math.round(st.xpToNext * 1.13 + 14);
  scene.pendingLevelUps = (scene.pendingLevelUps || 0) + 1;
}

export const LevelUpMethods = {
  // Suma XP y encola TODAS las subidas de nivel que alcance (antes solo se procesaba una).
  addXp(amount, opts = {}) {
    const st = this.player.getData('stats');
    if (!st) return;
    st.xp += amount;
    while (st.xp >= st.xpToNext) {
      st.xp -= st.xpToNext;
      levelUpOnce(this, st);
    }
    if (opts.holdSeconds) {
      this.levelUpHoldTimer = Math.max(this.levelUpHoldTimer || 0, opts.holdSeconds);
    }
    this.tryOpenPendingLevelUp();
  },

  // Niveles regalados (cofre del Operador Corrupto): cada uno abre su ticket, tras `holdSeconds`.
  grantFreeLevelUps(count, holdSeconds = 0) {
    const st = this.player.getData('stats');
    if (!st || count <= 0) return;
    for (let i = 0; i < count; i++) levelUpOnce(this, st);
    if (holdSeconds) {
      this.levelUpHoldTimer = Math.max(this.levelUpHoldTimer || 0, holdSeconds);
    }
    this.tryOpenPendingLevelUp();
  },

  // Abre el siguiente ticket pendiente si la partida está en juego. Se llama también desde update(),
  // así ninguna subida se pierde aunque llegue durante una pausa, un ticket o el modal de fusión.
  tryOpenPendingLevelUp() {
    if (!this.pendingLevelUps || this.gameState !== 'PLAYING' || (this.levelUpHoldTimer || 0) > 0) return;
    this.pendingLevelUps--;
    this.triggerLevelUp();
  },

  triggerLevelUp() {
    if (this.gameState === 'LEVELUP') return;
    this.gameState = 'LEVELUP';
    this.physics.pause();
    this.resetJoystick();
    this.updatePauseButtonVisibility();
    AudioSys.levelUp();
    AudioSys.ticketPrint();

    const st = this.player.getData('stats');
    // Solo las mejoras que cumplen requisitos y no han llegado a su nivel máximo.
    const availableUpgrades = UPGRADES.filter(u => isUpgradeAvailable(u, st));

    const rareFourChoice = availableUpgrades.length >= 4 && Math.random() < 0.035;
    const optionCount = rareFourChoice ? 4 : 3;
    // Si no hay suficientes mejoras (todo al máximo), se completa con opciones de relleno (cura / chatarra).
    const fillWithFallbacks = (list) => {
      const out = list.slice(0, optionCount);
      for (let i = 0; i < FALLBACK_UPGRADES.length && out.length < optionCount; i++) out.push(FALLBACK_UPGRADES[i]);
      return out;
    };
    this._currentTicketHasFireworks = rareFourChoice;
    removeDomElement('fusion-evolution-modal');
    this.clearFireworks();
    if (rareFourChoice) {
      this.spawnFireworkBurst();
      this.fireworkSpawnTimer = 0.25;
    }

    let pool = fillWithFallbacks(Phaser.Utils.Array.Shuffle([...availableUpgrades]));
    // Con varias subidas encoladas, st.level ya es el final: se muestra el nivel de ESTE ticket.
    const ticketLevel = st.level - (this.pendingLevelUps || 0);
    const ticketNum = String(ticketLevel).padStart(3, '0');

    cardsContainer.innerHTML = `
      <div class="thermal-ticket${rareFourChoice ? ' is-fireworks' : ''}" id="thermal-ticket-box">
        <div class="thermal-header">
          <div class="thermal-qr" aria-hidden="true"></div>
          <div class="thermal-header-text">
            <div class="thermal-prompt">${rareFourChoice ? '🎆 Ticket dorado: elige tu mejora, operador:' : 'Elige tu mejora, operador:'}</div>
            <div class="thermal-meta">CRA SUMINISTRO TÉRMICO · TICKET #${ticketNum} · NV.${ticketLevel} · ${formatTime(this.elapsedTime)}</div>
            <div class="thermal-meta">ARMAS ${countOwnedWeapons(st)}/${MAX_WEAPON_SLOTS} · PASIVAS ${countOwnedPassives(st)}/${MAX_PASSIVE_SLOTS}</div>
          </div>
        </div>
        <div class="thermal-items cols-${pool.length}" id="thermal-items-list" style="--cols:${pool.length}"></div>
        <div class="thermal-footer">
          <span>${rareFourChoice ? 'EVENTO RARO: 4 OPCIONES' : 'SELECCIONA 1 MEJORA'}</span>
          <button type="button" class="thermal-reroll hidden" id="thermal-reroll-btn"></button>
          <span>--UNION--</span>
        </div>
      </div>
    `;

    const itemsList = document.getElementById('thermal-items-list');
    const rerollBtn = document.getElementById('thermal-reroll-btn');
    let allOptionButtons = [];

    // Botón "re-tirar" (Reimpresora): solo se ve si quedan usos en esta partida.
    const refreshRerollButton = () => {
      if (!rerollBtn) return;
      const left = st.rerolls || 0;
      // Sin opciones distintas que ofrecer (todas las disponibles ya están en pantalla) no se muestra.
      rerollBtn.classList.toggle('hidden', left <= 0 || availableUpgrades.length <= optionCount);
      rerollBtn.textContent = `🔄 RE-TIRAR (${left})`;
    };
    if (rerollBtn) {
      rerollBtn.onclick = (e) => {
        e.stopPropagation();
        if (this.gameState !== 'LEVELUP' || (st.rerolls || 0) <= 0) return;
        if (allOptionButtons.some(b => b.disabled)) return;
        st.rerolls--;
        // Opciones nuevas: primero las que no estaban en pantalla; si no llegan, se completan con las anteriores.
        const shownIds = new Set(pool.map(u => u.id));
        const fresh = Phaser.Utils.Array.Shuffle(availableUpgrades.filter(u => !shownIds.has(u.id)));
        const repeats = Phaser.Utils.Array.Shuffle(pool.filter(u => !u.isFallback));
        pool = fillWithFallbacks(fresh.concat(repeats));
        AudioSys.ticketPrint();
        renderOptions();
        refreshRerollButton();
      };
    }

    const renderOptions = () => {
      itemsList.innerHTML = '';
      allOptionButtons = [];
      pool.forEach((upg, idx) => {
        const tagText = getUpgradeTagLabel(upg, st);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'thermal-option';
        btn.innerHTML = `
          <div class="thermal-option-top">
            <span class="thermal-icon">${upg.icon}</span>
            <span class="thermal-tag">${tagText}</span>
          </div>
          <div class="thermal-title">0${idx + 1}. ${upg.title}</div>
          <div class="thermal-desc">${upg.desc}</div>
        `;
        btn.onclick = (e) => {
          e.stopPropagation();
          if (btn.disabled || this.gameState !== 'LEVELUP') return;
          allOptionButtons.forEach(b => { b.disabled = true; });
          if (rerollBtn) rerollBtn.disabled = true;
          removeDomElement('fusion-evolution-modal');

          st.upgradeCounts = st.upgradeCounts || {};
          st.upgradeCounts[upg.id] = (Number(st.upgradeCounts[upg.id]) || 0) + 1;
          upg.apply(st, this);
          const triggeredFusion = this.checkAndTriggerFusion(st);
          // Huecos del HUD (la fusión junta láser + Domo-Fish en un solo hueco).
          syncSlotOrder(st);
          this.syncDrones(st.dronesEnabled ? st.orbitals : 0);
          this._currentTicketHasFireworks = false;
          this.clearFireworks();
          levelupScreen.classList.add('hidden');

          if (triggeredFusion) {
            this.physics.pause();
            this.gameState = 'FUSION_MODAL';
            this.updatePauseButtonVisibility();
          } else {
            this._pausedByPortrait = false;
            this.gameState = 'PLAYING';
            this.physics.resume();
            this.updatePauseButtonVisibility();
            checkOrientation();
          }
        };
        allOptionButtons.push(btn);
        itemsList.appendChild(btn);
      });
    };

    renderOptions();
    refreshRerollButton();

    // El ticket es solo HTML/CSS (nítido a cualquier resolución); la animación de "impresión" es CSS.
    levelupScreen.classList.remove('hidden');
  },

  // --- NOTIFICACIÓN MODAL ESPECTACULAR DE FUSIÓN DE ARMAMENTO ---
  showFusionUnlockBanner() {
    this._pausedByPortrait = false;
    this.gameState = 'FUSION_MODAL';
    this.physics.pause();
    this.resetJoystick();
    this.updatePauseButtonVisibility();

    this.cameras.main.flash(360, 250, 204, 21, false);
    this.cameras.main.shake(260, 0.014);
    AudioSys.fusionUnlock();

    removeDomElement('fusion-evolution-modal');
    const modal = document.createElement('div');
    modal.id = 'fusion-evolution-modal';

    modal.innerHTML = `
      <div id="fusion-evolution-card">
        <div class="fusion-badge">⚡ EVOLUCIÓN DE ARMAMENTO DESBLOQUEADA ⚡</div>
        <div class="fusion-hero-row">
          <div class="fusion-ingredient">🔴 Láser<br><span style="color:#facc15;font-size:10px;">NV. 5+</span></div>
          <div style="font-size:18px;color:#facc15;font-weight:900;">+</div>
          <div class="fusion-result-icon">🟡⚡</div>
          <div style="font-size:18px;color:#facc15;font-weight:900;">+</div>
          <div class="fusion-ingredient">🔮 Domo-Fish<br><span style="color:#38bdf8;font-size:10px;">NV. 5+</span></div>
        </div>
        <div class="fusion-title">RAYO OMEGA SOLAR</div>
        <div class="fusion-desc">
          Trás revisión de EULEN, tus dos sistemas láser se han fundido en un único plasma dorado: emite un <strong>anillo giratorio de 360°</strong> con perforación y dispara <strong>ráfagas concentradas</strong> contra el objetivo más cercano.
        </div>
        <button id="fusion-accept-btn" type="button">¡Tomo nota, gracias por la información! ▶</button>
      </div>
    `;

    document.body.appendChild(modal);

    let closed = false;
    const closeFusionModal = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (closed) return;
      closed = true;
      AudioSys.pickup();
      removeDomElement('fusion-evolution-modal');
      this._pausedByPortrait = false;
      this.gameState = 'PLAYING';
      this.physics.resume();
      this.updatePauseButtonVisibility();
      checkOrientation();
    };

    const acceptBtn = document.getElementById('fusion-accept-btn');
    if (acceptBtn) {
      acceptBtn.style.pointerEvents = 'auto';
      acceptBtn.style.position = 'relative';
      acceptBtn.style.zIndex = '2';
      acceptBtn.onclick = closeFusionModal;
    }
  },

  checkAndTriggerFusion(st) {
    if (!canFuseWeapons(st)) return false;
    st.fusionActive = true;
    st.fusionTimer = 0.05;
    st.domoFish.enabled = false;
    this.showFusionUnlockBanner();
    return true;
  },

  // Cuenta atrás de espera y apertura de tickets pendientes. Devuelve false si se ha abierto uno.
  updateLevelUpQueue(dt) {
    if (this.levelUpHoldTimer > 0) {
      this.levelUpHoldTimer = Math.max(0, this.levelUpHoldTimer - dt);
    }
    if (this.pendingLevelUps > 0) {
      this.tryOpenPendingLevelUp();
      if (this.gameState !== 'PLAYING') return false;
    }
    return true;
  }
};
