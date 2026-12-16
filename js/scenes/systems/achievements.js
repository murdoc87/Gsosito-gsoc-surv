// @ts-nocheck
// Logros (parte visual): avisos al desbloquear, menú de logros y menú de personajes.
// La lógica (estadísticas, comprobación, recompensas y guardado) está en js/achievements.js
// y la lista editable, en data/achievements.js.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { AudioSys } from '../../audio.js?v=224';
import { ACHIEVEMENT_CATEGORIES } from '../../data/achievements.js?v=224';
import { CHARACTERS, LOCKED_PORTRAIT, CHARACTER_SHEET, getCharacterStatBars, getCharacterTraits } from '../../data/characters.js?v=224';
import {
  tickRun, track, checkAchievements, saveProgress, getAchievementView, describeReward, isAchievementsEnabled,
  isCharacterUnlocked, isCharacterAvailable, hireCharacter, getSelectedCharacter, selectCharacter,
  isAchievementUnlocked, claimAchievement, claimAllAchievements, getClaimableAchievements, refreshAchievementBadge
} from '../../achievements.js?v=224';
import { loadMeta } from '../../meta.js?v=224';
import { isWeaponOwned, isWeaponMaxed, WEAPON_BY_ID } from '../../weapons/index.js?v=224';

// 3.000 en vez de 3000 (toLocaleString('es-ES') no pone el punto en números de 4 cifras).
const thousands = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');

// Descripción del personaje con sus palabras clave resaltadas en negrita y con su color (css/style.css):
// Frenesí (Vigilante) en rojo y Puesto fijo (Técnico) en azul, como sus efectos en la partida.
const CHAR_KEYWORDS = [
  ['Frenesí', 'char-kw-frenzy'],
  ['Puesto fijo', 'char-kw-stand']
];
function highlightCharDesc(desc) {
  return CHAR_KEYWORDS.reduce((text, [word, cls]) => text.split(word).join(`<strong class="${cls}">${word}</strong>`), String(desc || ''));
}

const TOAST_SECONDS = 3.5;
const CHECK_INTERVAL = 1;   // comprobación de logros durante la partida (s)
const SAVE_INTERVAL = 30;   // guardado de estadísticas durante la partida (s)

// Icono de un logro: emoji o imagen (si es una ruta).
function iconHtml(icon, cls = '') {
  const s = String(icon || '🏆');
  if (/\.(png|jpe?g|gif|webp|svg)$/i.test(s) || s.includes('/')) {
    return `<img class="${cls} achv-icon-img" src="${s}" alt="">`;
  }
  return `<span class="${cls}">${s}</span>`;
}

export const AchievementMethods = {
  // Cada frame mientras se juega (desde update()).
  updateAchievements(dt) {
    const st = this.player.getData('stats');
    tickRun(dt, st);
    // "El último en salir": tiempo con la horda mortal activa.
    if (this.hordeTier === 3) track('deadly_time', { dt });
    this._achvCheckT = (this._achvCheckT ?? CHECK_INTERVAL) - dt;
    if (this._achvCheckT <= 0) {
      this._achvCheckT = CHECK_INTERVAL;
      // Logro oculto "Sobrecualificado": Láser, Defensa y Torreta al máximo a la vez.
      if (st && ['laser', 'baton', 'turret'].every(id => isWeaponOwned(id, st) && isWeaponMaxed(id, st))) track('overqualified');
      this.checkAndNotifyAchievements();
    }
    this._achvSaveT = (this._achvSaveT ?? SAVE_INTERVAL) - dt;
    if (this._achvSaveT <= 0) {
      this._achvSaveT = SAVE_INTERVAL;
      saveProgress();
    }
  },

  // Comprueba los logros y avisa de los nuevos (también desde el menú, p. ej. al comprar).
  checkAndNotifyAchievements() {
    const fresh = checkAchievements();
    fresh.forEach(ach => this.queueAchievementToast(ach));
    return fresh;
  },

  // ---------------------------------------------------------------------------
  // AVISO "LOGRO DESBLOQUEADO" (arriba, sin parar la partida; si llegan varios, van en cola)
  // ---------------------------------------------------------------------------
  queueAchievementToast(ach) {
    this._achvToastQueue = this._achvToastQueue || [];
    this._achvToastQueue.push(ach);
    if (!this._achvToastBusy) this.showNextAchievementToast();
  },

  showNextAchievementToast() {
    const ach = this._achvToastQueue.shift();
    if (!ach) {
      this._achvToastBusy = false;
      return;
    }
    this._achvToastBusy = true;
    let el = document.getElementById('achievement-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'achievement-toast';
      document.body.appendChild(el);
    }
    const reward = describeReward(ach.reward);
    el.innerHTML = `
      ${iconHtml(ach.icon, 'achv-toast-icon')}
      <div class="achv-toast-text">
        <small>🏆 LOGRO DESBLOQUEADO</small>
        <strong>${ach.name}</strong>
        ${reward ? `<span class="achv-toast-reward">🎁 ${reward} · recógelo en la Bitácora</span>` : ''}
      </div>
    `;
    el.classList.remove('is-visible');
    void el.offsetWidth; // reinicia la animación de entrada
    el.classList.add('is-visible');
    AudioSys.achievement();
    setTimeout(() => {
      el.classList.remove('is-visible');
      setTimeout(() => this.showNextAchievementToast(), 350);
    }, TOAST_SECONDS * 1000);
  },

  // ---------------------------------------------------------------------------
  // MENÚ DE LOGROS
  // ---------------------------------------------------------------------------
  openAchievementsModal() {
    const modal = document.getElementById('achievements-modal');
    if (!modal) return;
    this._achvCategory = this._achvCategory || 'all';
    this.renderAchievementsModal();
    modal.classList.remove('hidden');
  },

  // Recoge la recompensa de un logro (o todas, con id = null) desde la Bitácora.
  claimAchievementRewards(id) {
    let chapas = 0;
    let count = 0;
    if (id) {
      const ach = claimAchievement(id);
      if (ach) { count = 1; chapas = Number(ach.reward?.chapas) || 0; }
    } else {
      ({ count, chapas } = claimAllAchievements());
    }
    if (count === 0) return;
    AudioSys.chestPickup();
    const fb = document.getElementById('achievements-claim-feedback');
    if (fb) {
      const parts = [];
      if (chapas > 0) parts.push(`+${chapas} chatarra`);
      if (count > 1) parts.push(`${count} recompensas`);
      fb.textContent = `🎁 ¡Recogido! ${parts.join(' · ')}`;
      fb.classList.remove('is-visible');
      void fb.offsetWidth; // reinicia la animación
      fb.classList.add('is-visible');
    }
    this.renderAchievementsModal();
  },

  renderAchievementsModal() {
    const tabs = document.getElementById('achievements-tabs');
    const list = document.getElementById('achievements-list');
    const counter = document.getElementById('achievements-counter');
    if (!tabs || !list) return;
    const view = getAchievementView();
    const done = view.filter(v => v.unlocked).length;
    if (counter) counter.textContent = `${done}/${view.length} · ${Math.round((done / Math.max(1, view.length)) * 100)} %`;
    refreshAchievementBadge();

    // "Recoger todo": solo con varias recompensas pendientes.
    const claimAllBtn = document.getElementById('achievements-claim-all-btn');
    const pendingCount = getClaimableAchievements().length;
    if (claimAllBtn) {
      claimAllBtn.classList.toggle('hidden', pendingCount < 2);
      claimAllBtn.textContent = `🎁 RECOGER TODO (${pendingCount})`;
      claimAllBtn.onclick = (e) => {
        e.stopPropagation();
        this.claimAchievementRewards(null);
      };
    }

    const cat = this._achvCategory || 'all';
    tabs.innerHTML = '';
    ACHIEVEMENT_CATEGORIES.forEach(c => {
      const inCat = c.id === 'all' ? view : view.filter(v => v.ach.category === c.id);
      if (inCat.length === 0) return;
      const doneCat = inCat.filter(v => v.unlocked).length;
      const pendingCat = inCat.filter(v => v.claimable).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `achv-tab${c.id === cat ? ' is-active' : ''}`;
      btn.innerHTML = `${c.icon} ${c.name} <small>${doneCat}/${inCat.length}</small>${pendingCat ? ' <span class="achv-tab-dot">🎁</span>' : ''}`;
      btn.onclick = (e) => {
        e.stopPropagation();
        this._achvCategory = c.id;
        AudioSys.pickup();
        this.renderAchievementsModal();
      };
      tabs.appendChild(btn);
    });

    // Las recompensas por recoger, las primeras.
    const shown = (cat === 'all' ? view : view.filter(v => v.ach.category === cat))
      .slice().sort((a, b) => Number(b.claimable) - Number(a.claimable));
    list.innerHTML = shown.map(v => {
      const a = v.ach;
      const cls = (v.unlocked ? 'is-unlocked' : (v.hiddenLocked ? 'is-hidden' : 'is-locked')) + (v.claimable ? ' is-claimable' : '');
      const name = v.hiddenLocked ? '???' : a.name;
      // Secretos: en lugar de la descripción, su pista (hint) si la tienen.
      const desc = v.hiddenLocked ? (a.hint ? `🔎 ${a.hint}` : 'Logro oculto. Sigue jugando para descubrirlo.') : a.desc;
      const icon = v.hiddenLocked ? '<span class="achv-card-icon">❔</span>' : iconHtml(a.icon, 'achv-card-icon');
      const showBar = !v.unlocked && !v.hiddenLocked && v.target > 1;
      const bar = showBar
        ? `<div class="achv-bar"><div class="achv-bar-fill" style="width:${Math.round(v.pct * 100)}%"></div><span>${thousands(Math.floor(v.value))} / ${thousands(v.target)}</span></div>`
        : '';
      // secretReward: el personaje del premio sale como "???" hasta conseguir el logro.
      const reward = describeReward(a.reward, Boolean(a.secretReward) && !v.unlocked);
      let rewardHtml = '';
      if (reward && !v.hiddenLocked) {
        rewardHtml = v.claimable
          ? `<button type="button" class="achv-claim-btn" data-claim="${a.id}">🎁 RECOGER · ${reward}</button>`
          : `<div class="achv-reward${v.unlocked ? ' is-claimed' : ''}">${v.unlocked ? '✔ Recogido' : '🎁'} ${reward}</div>`;
      }
      const check = v.unlocked ? '<span class="achv-check">✔</span>' : '';
      return `
        <div class="achv-card ${cls}">
          <div class="achv-card-icon-box">${icon}</div>
          <div class="achv-card-body">
            <div class="achv-card-name">${name}${check}</div>
            <div class="achv-card-desc">${desc}</div>
            ${bar}
            ${rewardHtml}
          </div>
        </div>`;
    }).join('');
    list.querySelectorAll('[data-claim]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        this.claimAchievementRewards(btn.dataset.claim);
      };
    });
  },

  // ---------------------------------------------------------------------------
  // MENÚ DE PERSONAJES (generado desde data/characters.js), estilo "elige luchador" (15/12/2026):
  //   · Izquierda: rejilla de retratos. Tocar uno lo muestra a la derecha (no lo elige todavía).
  //   · Derecha: ficha con el personaje animado andando (dibujado desde su hoja de Phaser), su arma,
  //     barras de estadísticas, rasgos (growth, habilidades, bonos) y el botón ELEGIR / CONTRATAR.
  // Estados: bloqueado (silueta + logro) · desbloqueado pero aún no jugable · contratar (dos toques:
  // "CONTRATAR" → "¿CONFIRMAR?") · elegir / activo.
  // ---------------------------------------------------------------------------
  renderCharactersModal() {
    const list = document.getElementById('characters-list');
    const detail = document.getElementById('char-detail');
    if (!list) return;
    const balanceEl = document.getElementById('characters-chapas-val');
    const chapas = loadMeta().chapas;
    if (balanceEl) balanceEl.textContent = String(chapas);
    const footer = document.getElementById('characters-footer');
    if (footer) {
      footer.textContent = isAchievementsEnabled()
        ? 'Desbloquea nuevos operadores consiguiendo logros de la Bitácora del Operador (🏆 en el menú principal) y contrátalos con chatarra.'
        : 'Más operadores próximamente.';
    }
    const selected = getSelectedCharacter();
    if (!this._charPreviewId || !CHARACTERS.some(c => c.id === this._charPreviewId)) this._charPreviewId = selected;

    // Rejilla de retratos
    list.innerHTML = '';
    CHARACTERS.forEach(c => {
      const unlocked = isCharacterUnlocked(c.id);
      const available = isCharacterAvailable(c.id);
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `char-tile${unlocked ? '' : ' is-locked'}${unlocked && !available ? ' is-unhired' : ''}${!c.playable ? ' is-soon' : ''}${c.id === selected ? ' is-selected' : ''}${c.id === this._charPreviewId ? ' is-preview' : ''}`;
      tile.setAttribute('aria-label', unlocked ? c.name : 'Personaje bloqueado');
      const img = unlocked || c.portrait ? (c.portrait || LOCKED_PORTRAIT) : LOCKED_PORTRAIT;
      tile.innerHTML = `
        <img src="${img}" alt="" width="48" height="48">
        ${unlocked ? '' : '<span class="char-tile-lock">🔒</span>'}
        ${c.id === selected ? '<span class="char-tile-active">✔</span>' : ''}
        <span class="char-tile-name">${unlocked ? c.name : '???'}</span>`;
      tile.onclick = (e) => {
        e.stopPropagation();
        AudioSys.pickup();
        this._hireConfirmId = null;
        this._charPreviewId = c.id;
        this.renderCharactersModal();
      };
      list.appendChild(tile);
    });

    if (detail) this.renderCharacterDetail(detail, CHARACTERS.find(c => c.id === this._charPreviewId), chapas, selected);
  },

  // Ficha de la derecha.
  renderCharacterDetail(detail, c, chapas, selected) {
    if (!c) { detail.innerHTML = ''; return; }
    const unlocked = isCharacterUnlocked(c.id);
    const available = isCharacterAvailable(c.id);
    const needsHire = unlocked && !available;
    const confirming = this._hireConfirmId === c.id;
    const view = getAchievementView();

    // Botón de acción
    let action;
    let actionCls = '';
    if (!unlocked) {
      const req = view.find(v => v.ach.id === c.unlockedBy);
      const reqName = req ? (req.hiddenLocked ? '???' : req.ach.name) : c.unlockedBy;
      action = isAchievementUnlocked(c.unlockedBy) ? '🎁 Recógelo en la Bitácora' : `🔒 Logro: ${reqName}`;
      actionCls = 'is-locked';
    } else if (!c.playable) {
      action = 'PRÓXIMAMENTE';
      actionCls = 'is-locked';
    } else if (needsHire) {
      action = confirming ? `¿CONFIRMAR? · ${c.cost} ⚙️` : `CONTRATAR · ${c.cost} ⚙️`;
      actionCls = confirming ? 'is-confirm' : (chapas >= c.cost ? 'is-hire' : 'is-hire is-poor');
    } else if (c.id === selected) {
      action = '✔ ACTIVO';
      actionCls = 'is-active';
    } else {
      action = 'ELEGIR';
    }

    const weapon = WEAPON_BY_ID.get(c.startingWeapon);
    const weaponIco = weapon ? (weapon.iconImage ? `<img src="${weapon.iconImage}" alt="" width="16" height="16">` : weapon.icon) : '❔';
    const stats = getCharacterStatBars(c);
    const bars = stats.map(s => `
      <div class="cd-stat"><span class="cd-stat-name">${s.label}</span>
        <span class="cd-bar">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= s.bars ? 'on' : ''}${i <= s.bars && s.bars > 3 ? ' up' : ''}${i <= s.bars && s.bars < 3 ? ' down' : ''}"></i>`).join('')}</span>
      </div>`).join('');
    const traits = getCharacterTraits(c).map(t => `<li><span class="cd-trait-ico">${t.icon}</span><span>${t.text}</span></li>`).join('');

    detail.innerHTML = `
      <div class="cd-stage">
        <canvas id="char-preview-canvas" width="96" height="144" class="${unlocked ? '' : 'is-silhouette'}"></canvas>
      </div>
      <div class="cd-info">
        <div class="cd-name">${unlocked ? c.name.toUpperCase() : '???'}</div>
        <div class="cd-title">${unlocked ? c.title : 'Personaje bloqueado'}</div>
        ${unlocked ? `<div class="cd-weapon"><span class="cd-weapon-ico">${weaponIco}</span><span>Arma inicial: <strong>${weapon ? weapon.name : '—'}</strong></span></div>` : ''}
        ${unlocked ? `<div class="cd-stats">${bars}</div>` : ''}
        ${unlocked ? `<ul class="cd-traits">${traits}</ul>` : '<p class="cd-locked-txt">Consigue su logro para desbloquearlo.</p>'}
        <button type="button" class="cd-action ${actionCls}" id="char-action-btn">${action}</button>
      </div>`;

    const btn = document.getElementById('char-action-btn');
    if (btn) btn.onclick = (e) => {
      e.stopPropagation();
      if (!unlocked || !c.playable) return;
      if (needsHire) {
        if (!confirming) {
          // Primer toque: pide confirmación (un toque accidental no gasta chatarra).
          this._hireConfirmId = c.id;
          AudioSys.pickup();
          this.renderCharactersModal();
          return;
        }
        this._hireConfirmId = null;
        const res = hireCharacter(c.id);
        if (res.ok) {
          AudioSys.chestPickup();
          selectCharacter(c.id);
          this.renderCharactersModal();
        } else {
          this.renderCharactersModal();
          const again = document.getElementById('char-action-btn');
          if (again && res.reason === 'no_chapas') {
            again.textContent = 'CHATARRA INSUFICIENTE';
            again.classList.add('shake');
          }
        }
        return;
      }
      this._hireConfirmId = null;
      if (selectCharacter(c.id)) {
        AudioSys.chestPickup();
        this.renderCharactersModal();
      }
    };

    this.startCharacterPreview(c, unlocked);
  },

  // Dibujo animado del personaje en la ficha: anda de frente, de lado y de espaldas (cambia cada 2,5 s),
  // con los fotogramas de su hoja (SurvivorScene.registerCharacterSheets). Se para al cerrar el menú.
  startCharacterPreview(c, unlocked) {
    const canvas = document.getElementById('char-preview-canvas');
    if (!canvas) return;
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    const key = c.sprites?.key;
    const texKey = key ? `${key}_sheet` : null;
    const src = texKey && this.hasValidTexture(texKey) ? this.textures.get(texKey).getSourceImage() : null;
    const S = CHARACTER_SHEET;
    const dirs = ['down', 'side', 'up'];
    const framesOf = (dir) => {
      const a = key && this.anims.get(`${key}_${dir}`);
      return a ? a.frames.map(f => Number(f.textureFrame)) : [0];
    };
    const token = (this._charAnimToken = (this._charAnimToken || 0) + 1);
    const start = performance.now();
    const draw = (now) => {
      if (token !== this._charAnimToken || !canvas.isConnected) return;
      g.clearRect(0, 0, canvas.width, canvas.height);
      if (src) {
        const t = (now - start) / 1000;
        const dir = dirs[Math.floor(t / 2.5) % dirs.length];
        const frames = framesOf(dir);
        const rate = S.rate[dir] || 5;
        const idx = frames[Math.floor(t * rate) % frames.length] || 0;
        const sx = (idx % S.cols) * S.cellW;
        const sy = Math.floor(idx / S.cols) * S.cellH;
        g.drawImage(src, sx, sy, S.cellW, S.cellH, 0, 0, canvas.width, canvas.height);
      } else if (c.portrait) {
        // Sin hoja de sprites (personaje sin arte): su retrato.
        if (!this._charPortraitImg || this._charPortraitImg.dataset.src !== c.portrait) {
          this._charPortraitImg = new Image();
          this._charPortraitImg.dataset.src = c.portrait;
          this._charPortraitImg.src = c.portrait;
        }
        if (this._charPortraitImg.complete) g.drawImage(this._charPortraitImg, 0, 24, 96, 96);
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }
};