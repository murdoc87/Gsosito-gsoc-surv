// @ts-nocheck
// XP, subidas de nivel, ticket térmico y modal de evolución de armas.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=219';
import { AudioSys } from '../../audio.js?v=219';
import { getUpgradeTagLabel, isUpgradeAvailable, applyUpgradePick, syncSlotOrder, countOwnedWeapons, countOwnedPassives, getPassiveSlotInfo, MAX_WEAPON_SLOTS, MAX_PASSIVE_SLOTS, UPGRADES, FALLBACK_UPGRADES, TICKET_BOMB, TICKET_BOMB_CHANCE } from '../../data/upgrades.js?v=219';
import { getReadyEvolutions, applyEvolution, getEvolutionHints } from '../../data/evolutions.js?v=219';
import { WEAPON_BY_ID } from '../../weapons/index.js?v=219';
import { describeGrowth } from '../../data/characters.js?v=219';
import { MAX_DAMAGE_REDUCTION } from '../../data/upgrades.js?v=219';
import { track } from '../../achievements.js?v=219';
import { levelupScreen, cardsContainer, removeDomElement } from '../../dom.js?v=219';
import { checkOrientation } from '../../orientation.js?v=219';
import { formatTime } from '../../utils.js?v=219';

// CURVA DE NIVEL: XP que pide el nivel `level` para pasar al siguiente.
// Igual que antes hasta el nivel 13 (las primeras subidas, rápidas) y luego crece más deprisa, pero
// sin dispararse: la build completa (4 armas al máximo + pasivas, ~nivel 50) llega hacia el minuto
// 12-13. Ajustada con el simulador (npm run sim) el 2/12/2026.
// Antes era exponencial (x1,13 + 14 por nivel): el nivel se estancaba hacia el 28-30 a partir del
// minuto 8, casi ningún arma llegaba al máximo y apenas había evoluciones.
//   Nivel:      5     10     20     30     40     50
//   Ahora:    105    244    758  1.966  3.894  6.543
//   Antes:     92    259  1.138  4.122 14.249 50.000+
// endFrom / end (7/12/2026): desde el nivel 40 cuesta bastante más subir (+6·(nivel-40)²). Con las
// oleadas nuevas se llegaba al nivel 95 en la noche y el equipo se completaba hacia el min. 13; desde
// ahí, todo eran tickets de relleno. Hasta el nivel 40 la curva es la de siempre.
export const XP_CURVE = { base: 15, linear: 20, quadratic: 0.6, lateFrom: 13, late: 1.5, endFrom: 40, end: 6 };
export function getXpToNext(level) {
  const n = Math.max(0, level - 1);
  const k = Math.max(0, level - XP_CURVE.lateFrom);
  const e = Math.max(0, level - XP_CURVE.endFrom);
  return Math.round(XP_CURVE.base + XP_CURVE.linear * n + XP_CURVE.quadratic * n * n + XP_CURVE.late * k * k + XP_CURVE.end * e * e);
}

// Baraja con peso: las mejoras con `rarity` (data/upgrades.js; por defecto 1) salen delante con esa probabilidad
// relativa (sorteo sin repetición de Efraimidis-Spirakis). P. ej. el Desodorante (0,35) sale poco.
function weightedShuffle(list) {
  return list
    .map(u => ({ u, k: Math.pow(Math.random(), 1 / Math.max(0.01, u.rarity ?? 1)) }))
    .sort((a, b) => b.k - a.k)
    .map(o => o.u);
}

// Como mucho MAX_CARDS_PER_WEAPON cartas de la misma arma en un ticket (16/12/2026): cada arma tiene muchas
// mejoras entre las que elegir y, sin tope, el ticket se llenaba de la misma. Las que sobran pasan al final
// de la lista (solo salen si no hay nada más).
const MAX_CARDS_PER_WEAPON = 2;
function limitPerWeapon(list) {
  const count = {};
  const keep = [];
  const rest = [];
  list.forEach(u => {
    if (!u.weapon) { keep.push(u); return; }
    count[u.weapon] = (count[u.weapon] || 0) + 1;
    (count[u.weapon] <= MAX_CARDS_PER_WEAPON ? keep : rest).push(u);
  });
  return keep.concat(rest);
}

// Sube un nivel y encola su ticket.
// Bono del personaje que crece con el nivel (data/characters.js → growth): cada `every` niveles, +amount
// de su estadística, hasta `max` en total. Daño y cadencia se multiplican como las demás mejoras.
function applyCharacterGrowth(scene, st) {
  const g = st.characterGrowth;
  if (!g || st.level % g.every !== 0) return;
  const given = st.growthGiven || 0;
  const step = Math.min(g.amount, g.max - given);
  if (step <= 1e-9) return;
  st.growthGiven = given + step;
  const ratio = (1 + given + step) / (1 + given);
  if (g.stat === 'damage') st.globalDamageMult = Number((st.globalDamageMult * ratio).toFixed(4));
  else if (g.stat === 'firerate') st.globalFirerateMult = Number((st.globalFirerateMult * ratio).toFixed(4));
  else if (g.stat === 'xp') st.xpValueMult = Number((st.xpValueMult * ratio).toFixed(4));
  else if (g.stat === 'armor') st.damageReduction = Math.min(MAX_DAMAGE_REDUCTION, Number(((st.damageReduction || 0) + step).toFixed(4)));
  else if (g.stat === 'skeletonLife' && st.skeletons) st.skeletons.life = (st.skeletons.life || 10) + step;
  const p = scene.player;
  if (p && scene.addFloatingText) scene.addFloatingText(p.x, p.y - 44, `⭐ ${describeGrowth(g.stat, step).toUpperCase()}`, '#facc15');
}

function levelUpOnce(scene, st) {
  st.level++;
  st.xpToNext = getXpToNext(st.level);
  applyCharacterGrowth(scene, st);
  scene.pendingLevelUps = (scene.pendingLevelUps || 0) + 1;
}

export const LevelUpMethods = {
  // Suma XP y encola TODAS las subidas de nivel que alcance (antes solo se procesaba una).
  addXp(amount, opts = {}) {
    const st = this.player.getData('stats');
    if (!st) return;
    st.xp += amount;
    if (this.runReport) this.runReport.xp += amount;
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
    const availableUpgrades = UPGRADES.filter(u => isUpgradeAvailable(u, st)); // (el veto quita de aquí)

    // Ticket dorado de 4 opciones: 3,5 % × la Suerte (como en Vampire Survivors; ~6 % con toda la Suerte).
    const rareFourChoice = availableUpgrades.length >= 4 && Math.random() < 0.035 * (st.luck || 1);
    if (rareFourChoice) track('golden_ticket');
    const optionCount = rareFourChoice ? 4 : 3;
    // Si no hay suficientes mejoras (todo al máximo), se completa con opciones de relleno (cura / chatarra).
    const fillWithFallbacks = (list) => {
      const out = limitPerWeapon(list).slice(0, optionCount);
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

    let pool = fillWithFallbacks(weightedShuffle(availableUpgrades));
    // Muy de vez en cuando, una de las opciones es la bomba (data/upgrades.js → TICKET_BOMB).
    if (pool.length && Math.random() < TICKET_BOMB_CHANCE) pool[Math.floor(Math.random() * pool.length)] = TICKET_BOMB;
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
          <span id="thermal-footer-hint">${rareFourChoice ? 'EVENTO RARO: 4 OPCIONES' : 'SELECCIONA 1 MEJORA'}</span>
          <div class="thermal-footer-actions">
            <button type="button" class="thermal-reroll thermal-veto-confirm hidden" id="thermal-veto-confirm">✅ CONFIRMAR VETO</button>
            <button type="button" class="thermal-reroll thermal-veto-btn hidden" id="thermal-veto-btn" title="Cambio de cuadrante: quita una opción para el resto del turno"></button>
            <button type="button" class="thermal-reroll hidden" id="thermal-reroll-btn"></button>
            <button type="button" class="thermal-reroll thermal-skip" id="thermal-skip-btn" title="No coger ninguna mejora en este ticket">⏭ PASAR</button>
          </div>
          <span>--UNION--</span>
        </div>
        <div class="thermal-powered">--POWERED BY PENYCA--</div>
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
        this.reportTicket('reroll', null, ticketLevel);
        // Opciones nuevas: primero las que no estaban en pantalla; si no llegan, se completan con las anteriores.
        const shownIds = new Set(pool.map(u => u.id));
        const fresh = weightedShuffle(availableUpgrades.filter(u => !shownIds.has(u.id)));
        const repeats = Phaser.Utils.Array.Shuffle(pool.filter(u => !u.isFallback));
        pool = fillWithFallbacks(fresh.concat(repeats));
        AudioSys.ticketPrint();
        renderOptions();
        refreshRerollButton();
      };
    }

    // Cambio de cuadrante: botón "VETAR" del pie → modo veto (tocas la tarjeta a quitar) → "CONFIRMAR".
    // Pensado para el móvil: se toca la tarjeta entera, no un icono pequeño.
    const ticketBox = document.getElementById('thermal-ticket-box');
    const vetoBtn = document.getElementById('thermal-veto-btn');
    const vetoConfirm = document.getElementById('thermal-veto-confirm');
    const footerHint = document.getElementById('thermal-footer-hint');
    const footerHintText = footerHint ? footerHint.textContent : '';
    let vetoMode = false;
    let vetoPick = -1;
    const setVetoMode = (on) => {
      vetoMode = on;
      vetoPick = -1;
      ticketBox?.classList.toggle('is-veto-mode', on);
      allOptionButtons.forEach(b => b.classList.remove('is-veto-armed'));
      if (footerHint) footerHint.textContent = on ? 'TOCA LA OPCIÓN A VETAR' : footerHintText;
      if (rerollBtn) rerollBtn.disabled = on;
      const skip = document.getElementById('thermal-skip-btn');
      if (skip) skip.disabled = on;
      refreshVetoCount();
    };
    const refreshVetoCount = () => {
      if (vetoBtn) {
        vetoBtn.classList.toggle('hidden', !(st.vetoes > 0));
        vetoBtn.classList.toggle('is-active', vetoMode);
        vetoBtn.textContent = vetoMode ? '✖ CANCELAR' : `🚫 VETAR (${st.vetoes || 0})`;
      }
      if (vetoConfirm) vetoConfirm.classList.toggle('hidden', !(vetoMode && vetoPick >= 0));
    };
    const markVeto = (idx) => {
      if (pool[idx]?.isFallback) return;
      vetoPick = idx;
      allOptionButtons.forEach((b, i) => b.classList.toggle('is-veto-armed', i === idx));
      refreshVetoCount();
    };
    if (vetoBtn) {
      vetoBtn.onclick = (e) => {
        e.stopPropagation();
        if (this.gameState !== 'LEVELUP' || allOptionButtons.some(b => b.disabled)) return;
        if (!vetoMode && !(st.vetoes > 0)) return;
        setVetoMode(!vetoMode);
      };
    }
    if (vetoConfirm) {
      vetoConfirm.onclick = (e) => {
        e.stopPropagation();
        if (!vetoMode || vetoPick < 0) return;
        const idx = vetoPick;
        setVetoMode(false);
        vetoOption(idx);
      };
    }
    const vetoOption = (idx) => {
      const upg = pool[idx];
      if (!upg || upg.isFallback || !(st.vetoes > 0) || this.gameState !== 'LEVELUP') return;
      st.vetoes--;
      st.vetoed = st.vetoed || {};
      st.vetoed[upg.id] = true;
      const k = availableUpgrades.findIndex(u => u.id === upg.id);
      if (k >= 0) availableUpgrades.splice(k, 1);
      // En su lugar, otra que no esté ya en pantalla (o una de relleno si no queda ninguna).
      const shown = new Set(pool.map(u => u.id));
      const fresh = Phaser.Utils.Array.Shuffle(availableUpgrades.filter(u => !shown.has(u.id)));
      pool[idx] = fresh[0] || FALLBACK_UPGRADES.find(f => !shown.has(f.id)) || FALLBACK_UPGRADES[0];
      this.reportTicket('veto', upg, ticketLevel);
      AudioSys.ticketPrint();
      renderOptions();
      refreshVetoCount();
      refreshRerollButton();
    };

    // Cierra el ticket y vuelve a la partida (tras elegir una mejora o pasar).
    const closeTicket = () => {
      this._ticketOptionButtons = null;
      this._currentTicketHasFireworks = false;
      this.clearFireworks();
      levelupScreen.classList.add('hidden');

      this._pausedByPortrait = false;
      this.gameState = 'PLAYING';
      this.physics.resume();
      this.updatePauseButtonVisibility();
      checkOrientation();
      // Se eligió la bomba del ticket: explota ya en juego.
      if (this._pendingTicketBomb) {
        this._pendingTicketBomb = false;
        this.detonateBombDrop();
      }
    };

    // "Pasar": no coger nada (para quien quiera jugar con desventaja). Pide un segundo toque para
    // confirmar, que en el móvil es fácil pulsarlo sin querer.
    const skipBtn = document.getElementById('thermal-skip-btn');
    if (skipBtn) {
      let armed = false;
      skipBtn.onclick = (e) => {
        e.stopPropagation();
        if (this.gameState !== 'LEVELUP' || allOptionButtons.some(b => b.disabled)) return;
        if (!armed) {
          armed = true;
          skipBtn.textContent = '¿SEGURO? PASAR';
          skipBtn.classList.add('is-armed');
          return;
        }
        allOptionButtons.forEach(b => { b.disabled = true; });
        if (rerollBtn) rerollBtn.disabled = true;
        if (vetoBtn) vetoBtn.disabled = true;
        skipBtn.disabled = true;
        removeDomElement('fusion-evolution-modal');
        track('skip');
        this.reportTicket('skip', null, ticketLevel);
        closeTicket();
      };
    }

    const renderOptions = () => {
      itemsList.innerHTML = '';
      allOptionButtons = [];
      pool.forEach((upg, idx) => {
        const tagText = getUpgradeTagLabel(upg, st);
        // Marca 🧬 si esta mejora es ingrediente de una evolución (así se descubren las recetas).
        const evoHints = getEvolutionHints(upg, st);
        const evoHtml = evoHints.length
          ? `<div class="thermal-evo-hint">🧬 ${evoHints.map(ev => `${ev.icon} ${ev.name}`).join(' · ')}</div>`
          : '';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'thermal-option';
        btn.innerHTML = `
          <div class="thermal-option-top">
            <span class="thermal-icon">${upg.icon}</span>
            <span class="thermal-tag">${tagText}</span>
          </div>
          <div class="thermal-title">0${idx + 1}. ${upg.title}</div>
          <kbd class="thermal-key" aria-hidden="true">${idx + 1}</kbd>
          <div class="thermal-desc">${upg.desc}</div>
          ${evoHtml}
        `;
        if (upg.isFallback) btn.classList.add('is-fallback');
        btn.onclick = (e) => {
          e.stopPropagation();
          if (btn.disabled || this.gameState !== 'LEVELUP') return;
          if (vetoMode) { markVeto(idx); return; } // en modo veto, tocar marca la opción (no la elige)
          allOptionButtons.forEach(b => { b.disabled = true; });
          if (rerollBtn) rerollBtn.disabled = true;
          if (vetoBtn) vetoBtn.disabled = true;
          removeDomElement('fusion-evolution-modal');

          // weapon: arma nueva / id de una pasiva → descubierta para La Biblia por Excelencia (systems/bible.js).
          track('pick', { id: upg.id, newWeapon: Boolean(upg.activator), passive: Boolean(upg.passive), weapon: upg.activator ? upg.weapon : null });
          this.reportTicket('pick', upg, ticketLevel);
          applyUpgradePick(upg, st, this);
          closeTicket();
        };
        allOptionButtons.push(btn);
        itemsList.appendChild(btn);
      });
      this._ticketOptionButtons = allOptionButtons; // atajos 1-4 (onTicketHotkey)
    };

    renderOptions();
    refreshRerollButton();
    refreshVetoCount();
    this._ticketOpenedAt = performance.now();

    // El ticket es solo HTML/CSS (nítido a cualquier resolución); la animación de "impresión" es CSS.
    levelupScreen.classList.remove('hidden');
  },

  // Atajos de teclado del ticket: 1, 2, 3 y 4 (fila de números o teclado numérico) eligen esa
  // opción, igual que pulsarla. Se ignoran los primeros 250 ms (una tecla que ya estaba pulsada al
  // abrirse no elige sin querer) y las repeticiones de tecla mantenida.
  onTicketHotkey(e) {
    if (this.gameState !== 'LEVELUP' || !e || e.repeat) return;
    const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code || '');
    if (!m) return;
    if (performance.now() - (this._ticketOpenedAt || 0) < 250) return;
    const btn = this._ticketOptionButtons?.[Number(m[1]) - 1];
    if (!btn || btn.disabled) return;
    e.preventDefault?.();
    btn.click();
  },

  // ---------------------------------------------------------------------------
  // EVOLUCIONES (las reglas están en data/evolutions.js; se entregan en cofres, ver combat.js)
  // ---------------------------------------------------------------------------

  // Entrega UNA evolución por cofre (las demás esperan al siguiente cofre). Con varias listas, el
  // jugador elige cuál (showEvolutionChoice, 11/12/2026; antes, al azar). Devuelve el arma
  // evolucionada, null si no había ninguna, o 'choice' si se está eligiendo.
  // opts.silent: sin modal y al azar (p. ej. el cofre del Operador, que la enseña en su propio aviso).
  grantReadyEvolution(opts = {}) {
    const st = this.player.getData('stats');
    const ready = getReadyEvolutions(st);
    if (ready.length === 0) return null;
    if (ready.length > 1 && !opts.silent) {
      this.showEvolutionChoice(ready);
      return 'choice';
    }
    const w = ready[Math.floor(Math.random() * ready.length)];
    this.applyChosenEvolution(w, opts);
    return w;
  },

  applyChosenEvolution(w, opts = {}) {
    const st = this.player.getData('stats');
    applyEvolution(w, st);
    track('evolution', { id: w.evolution.id });
    this.checkAndNotifyAchievements();
    syncSlotOrder(st);
    if (!opts.silent) this.showEvolutionModal(w);
  },

  // 🧬 ELIGE TU EVOLUCIÓN: una tarjeta por cada evolución lista (teclas 1-3). El juego se queda en
  // pausa hasta elegir; luego sale la tarjeta de siempre de esa evolución (showEvolutionModal).
  showEvolutionChoice(ready) {
    this._pausedByPortrait = false;
    this.gameState = 'FUSION_MODAL';
    this.physics.pause();
    this.resetJoystick();
    this.updatePauseButtonVisibility();
    this.cameras.main.flash(300, 232, 121, 249, false);
    AudioSys.fusionUnlock();

    const list = ready.slice(0, 4);
    removeDomElement('fusion-evolution-modal');
    const modal = document.createElement('div');
    modal.id = 'fusion-evolution-modal';
    modal.innerHTML = `
      <div id="fusion-evolution-card" class="is-choice">
        <div class="fusion-badge">🧬 ELIGE TU EVOLUCIÓN 🧬</div>
        <div class="evo-choice-sub">Tienes ${ready.length} listas. Las demás esperan al siguiente cofre.</div>
        <div class="evo-choice-grid">
          ${list.map((w, i) => `
            <button type="button" class="evo-choice-btn" data-idx="${i}">
              <span class="evo-choice-key">${i + 1}</span>
              <span class="evo-choice-icon">${w.evolution.icon}</span>
              <span class="evo-choice-name">${w.evolution.name.toUpperCase()}</span>
              <span class="evo-choice-from">${w.icon} ${w.name}</span>
              <span class="evo-choice-desc">${w.evolution.desc}</span>
            </button>`).join('')}
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    let done = false;
    const pick = (i) => {
      if (done || !list[i] || this.gameState !== 'FUSION_MODAL') return;
      done = true;
      this.removeEvoChoiceKeys();
      removeDomElement('fusion-evolution-modal');
      this.applyChosenEvolution(list[i]);
    };
    const onKey = (e) => {
      const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code || '');
      if (!m || e.repeat) return;
      e.preventDefault();
      pick(Number(m[1]) - 1);
    };
    // Guardado en la escena para poder quitarlo también si la partida acaba con el modal abierto
    // (run.js → clearRunEntities / freezeRun): si no, el 1-4 de otra partida aplicaría esta evolución.
    this.removeEvoChoiceKeys();
    this._evoChoiceKeyHandler = onKey;
    window.addEventListener('keydown', onKey);
    modal.querySelectorAll('.evo-choice-btn').forEach(btn => {
      btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); pick(Number(btn.dataset.idx)); });
    });
  },

  // Quita las teclas 1-4 de "Elige tu evolución" (si estaban puestas).
  removeEvoChoiceKeys() {
    if (!this._evoChoiceKeyHandler) return;
    window.removeEventListener('keydown', this._evoChoiceKeyHandler);
    this._evoChoiceKeyHandler = null;
  },

  // --- MODAL ESPECTACULAR DE EVOLUCIÓN DE ARMAMENTO (generado a partir de la ficha del arma) ---
  showEvolutionModal(w) {
    const evo = w.evolution;
    const st = this.player.getData('stats');
    this._pausedByPortrait = false;
    this.gameState = 'FUSION_MODAL';
    this.physics.pause();
    this.resetJoystick();
    this.updatePauseButtonVisibility();

    this.cameras.main.flash(360, 250, 204, 21, false);
    this.cameras.main.shake(260, 0.014);
    AudioSys.fusionUnlock();

    // Ingredientes: el arma al máximo + la pasiva o las otras armas de la receta.
    const ingredient = (icon, name, sub, color) =>
      `<div class="fusion-ingredient">${icon} ${name}<br><span style="color:${color};font-size:10px;">${sub}</span></div>`;
    const parts = [ingredient(w.icon, w.name, 'NV. MAX', '#facc15')];
    if (evo.passive) {
      const p = getPassiveSlotInfo(evo.passive, st);
      parts.push(ingredient(p.icon, p.name, 'PASIVA', '#38bdf8'));
    }
    Object.entries(evo.requiresWeapons || {}).forEach(([id, lvl]) => {
      const other = WEAPON_BY_ID.get(id);
      if (other) parts.push(ingredient(other.icon, other.name, `NV. ${lvl}+`, '#38bdf8'));
    });
    const plus = '<div style="font-size:18px;color:#facc15;font-weight:900;">+</div>';
    const heroRow = `${parts[0]}${plus}<div class="fusion-result-icon">${evo.icon}</div>${parts.slice(1).map(p => plus + p).join('')}`;

    removeDomElement('fusion-evolution-modal');
    const modal = document.createElement('div');
    modal.id = 'fusion-evolution-modal';
    modal.innerHTML = `
      <div id="fusion-evolution-card">
        <div class="fusion-badge">⚡ EVOLUCIÓN DE ARMAMENTO DESBLOQUEADA ⚡</div>
        <div class="fusion-hero-row">${heroRow}</div>
        <div class="fusion-title">${evo.name.toUpperCase()}</div>
        <div class="fusion-desc">${evo.desc}</div>
        <button id="fusion-accept-btn" type="button">¡Tomo nota, gracias por la información! ▶</button>
      </div>
    `;

    document.body.appendChild(modal);

    let closed = false;
    const closeModal = (e) => {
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
      acceptBtn.onclick = closeModal;
    }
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
