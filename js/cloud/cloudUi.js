// @ts-nocheck
// NUBE · parte visual: botón de sesión del menú, modal de cuenta (apodo, cerrar sesión) y
// modal de Nóminas. La lógica (Supabase) está en js/cloud/cloud.js.
import {
  initCloud, onCloudChange, getCloudState, signInWithGoogle, signOut,
  saveNickname, fetchPayroll, NICKNAME_RE
} from './cloud.js?v=104';
import { LEVELS, DEFAULT_LEVEL_ID } from '../data/levels.js?v=104';
import { loadProgress, invalidateShopSnapshot, refreshAchievementBadge } from '../achievements.js?v=104';
import { refreshMenuChatarraUI } from '../meta.js?v=104';
import { formatTime } from '../utils.js?v=104';
import { CHARACTERS } from '../data/characters.js?v=104';

const $ = (id) => document.getElementById(id);

let payrollLevelId = DEFAULT_LEVEL_ID;
let payrollPeriod = 'week';   // pestaña abierta: 'day', 'week' o 'total'

// Pestañas de periodo de las Nóminas (días y semanas en hora de España; ver 003_nominas.sql).
const PAYROLL_PERIODS = [
  { id: 'day', label: '📅 Día', empty: 'Hoy nadie ha cobrado todavía este turno. ¡Sé el primero!' },
  { id: 'week', label: '🗓️ Semana', empty: 'Esta semana nadie ha cobrado todavía este turno. ¡Sé el primero!' },
  { id: 'total', label: '🏦 Total', empty: 'Nadie ha cobrado todavía este turno. ¡Sé el primero!' }
];
let payrollRequest = 0;       // para ignorar respuestas de una pestaña que ya no está abierta
let nicknamePromptShown = false;

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// El juego captura W, A, S, D y las flechas para moverse: sin esto no se podrían escribir en el apodo.
function shieldInputFromGameKeys(input) {
  ['keydown', 'keyup', 'keypress'].forEach(type => input.addEventListener(type, e => e.stopPropagation()));
}

// ---------------------------------------------------------------------------------------
// BOTÓN DE SESIÓN
// ---------------------------------------------------------------------------------------

function renderAccountChip(s) {
  const chip = $('account-btn');
  if (!chip) return;
  chip.classList.toggle('hidden', !s.configured);
  if (!s.configured) return;
  chip.title = s.error || '';
  chip.disabled = !s.ready || s.syncing;
  chip.classList.toggle('is-signed-in', Boolean(s.user));
  if (!s.ready) {
    chip.innerHTML = '<span class="account-chip-icon">☁</span><span>Conectando…</span>';
  } else if (!s.user) {
    chip.innerHTML = '<span class="account-chip-g">G</span><span>Iniciar sesión</span>';
  } else if (s.syncing) {
    chip.innerHTML = '<span class="account-chip-icon">☁</span><span>Sincronizando…</span>';
  } else {
    const label = s.nickname ? escapeHtml(s.nickname) : 'Elige apodo';
    chip.innerHTML = `<span class="account-chip-icon">👤</span><span>${label}</span>${s.error ? '<span class="account-chip-warn">⚠</span>' : ''}`;
  }
}

// ---------------------------------------------------------------------------------------
// MODAL DE CUENTA
// ---------------------------------------------------------------------------------------

function openAccountModal() {
  const s = getCloudState();
  if (!s.user) return;
  const firstTime = !s.nickname;
  $('account-title').textContent = firstTime ? '¡BIENVENIDO, OPERADOR!' : 'TU CUENTA';
  $('account-text').innerHTML = firstTime
    ? 'Elige el <strong>apodo</strong> con el que aparecerás en el Nominatron. Tu progreso ya se guarda en la nube.'
    : `Sesión iniciada como <strong>${escapeHtml(s.user.email || 'cuenta de Google')}</strong>. Tu progreso se guarda en la nube.`
      + (s.error ? `<br><span style="color:#fca5a5;">⚠ ${escapeHtml(s.error)}</span>` : '');
  $('account-nickname').value = s.nickname || '';
  $('account-feedback').textContent = '';
  $('account-feedback').className = 'account-feedback';
  $('account-close-btn').textContent = firstTime ? 'Más tarde' : 'Cerrar';
  $('account-modal').classList.remove('hidden');
}

function closeAccountModal() {
  $('account-modal')?.classList.add('hidden');
}

async function onSaveNickname() {
  const input = $('account-nickname');
  const feedback = $('account-feedback');
  const btn = $('account-save-btn');
  const nick = input.value.trim();
  if (!NICKNAME_RE.test(nick)) {
    feedback.textContent = 'De 3 a 16 letras, números o _ (sin espacios).';
    feedback.className = 'account-feedback is-error';
    return;
  }
  btn.disabled = true;
  feedback.textContent = 'Guardando…';
  feedback.className = 'account-feedback';
  const err = await saveNickname(nick);
  btn.disabled = false;
  if (err) {
    feedback.textContent = err;
    feedback.className = 'account-feedback is-error';
    return;
  }
  feedback.textContent = '✓ Apodo guardado.';
  feedback.className = 'account-feedback is-ok';
  setTimeout(closeAccountModal, 700);
}

// ---------------------------------------------------------------------------------------
// MODAL DE NÓMINAS
// ---------------------------------------------------------------------------------------

function getPayrollLevels() {
  return LEVELS.filter(l => l.available);
}

function renderPayrollTabs() {
  // Periodo
  const periods = $('payroll-periods');
  periods.innerHTML = '';
  PAYROLL_PERIODS.forEach(p => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'achv-tab' + (p.id === payrollPeriod ? ' is-active' : '');
    b.textContent = p.label;
    b.onclick = (e) => {
      e.stopPropagation();
      payrollPeriod = p.id;
      renderPayrollTabs();
      loadPayroll();
    };
    periods.appendChild(b);
  });

  // Turno: siempre se ve cuál es; con varios disponibles, se elige con pestañas.
  const level = LEVELS.find(l => l.id === payrollLevelId);
  $('payroll-level-label').textContent = level ? `${level.icon} ${level.name}` : '';
  const tabs = $('payroll-tabs');
  const levels = getPayrollLevels();
  tabs.innerHTML = '';
  tabs.classList.toggle('hidden', levels.length <= 1);
  $('payroll-level-label').classList.toggle('hidden', levels.length > 1);
  if (levels.length <= 1) return;
  levels.forEach(level => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'achv-tab' + (level.id === payrollLevelId ? ' is-active' : '');
    b.textContent = `${level.icon} ${level.name}`;
    b.onclick = (e) => {
      e.stopPropagation();
      payrollLevelId = level.id;
      renderPayrollTabs();
      loadPayroll();
    };
    tabs.appendChild(b);
  });
}

// Fila: puesto, apodo, puntos (con su € dorado) y debajo personaje, tiempo, bajas y mejoras.
function payrollRowHtml(r) {
  const rank = r.rank;
  const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
  const character = CHARACTERS.find(c => c.id === r.characterId);
  const meta = [];
  if (character) meta.push(`👤 ${escapeHtml(character.name)}`);
  meta.push(`⏱ ${formatTime(r.timeS)}`, `💀 ${r.kills}`);
  // Con mejoras / sin mejoras de la expendedora (null = partida antigua, no se sabe).
  let shopTag = '';
  if (r.shopOn === false) shopTag = ' <span class="payroll-tag is-noshop" title="Sin mejoras de la expendedora">🔌 Sin mejoras</span>';
  else if (r.shopOn === true) shopTag = ' <span class="payroll-tag" title="Con mejoras de la expendedora">🛒 Con mejoras</span>';
  return `<div class="payroll-row${r.isMe ? ' is-me' : ''}">
    <span class="payroll-rank">${medal}</span>
    <span class="payroll-name">${escapeHtml(r.nickname)}${r.won ? ' <span class="payroll-won" title="Turno completado">✔</span>' : ''}</span>
    <span class="payroll-score">${r.score.toLocaleString('es-ES')}<span class="icon-euro payroll-euro">€</span></span>
    <span class="payroll-meta">${meta.join(' · ')}${shopTag}</span>
  </div>`;
}

async function loadPayroll() {
  const list = $('payroll-list');
  const footer = $('payroll-footer');
  const s = getCloudState();

  if (!s.configured) {
    list.innerHTML = '<div class="payroll-empty">El Nominatron aún no está activado.</div>';
    footer.textContent = '';
    return;
  }

  const req = ++payrollRequest;
  list.innerHTML = '<div class="payroll-empty">Cargando Nominatron…</div>';
  footer.textContent = '';
  const { rows, mine, error, unavailable } = await fetchPayroll(payrollLevelId, payrollPeriod);
  if (req !== payrollRequest) return;

  const periodInfo = PAYROLL_PERIODS.find(p => p.id === payrollPeriod);
  if (error) {
    list.innerHTML = `<div class="payroll-empty">${escapeHtml(error)}</div>`;
  } else if (unavailable) {
    list.innerHTML = '<div class="payroll-empty">Las clasificaciones por día y por semana llegarán muy pronto. De momento, mira el Total.</div>';
  } else if (rows.length === 0) {
    list.innerHTML = `<div class="payroll-empty">${periodInfo?.empty || ''}</div>`;
  } else {
    list.innerHTML = rows.map(payrollRowHtml).join('');
  }

  if (!s.user) {
    footer.textContent = 'Inicia sesión con Google para aparecer en el Nominatron.';
  } else if (!s.nickname) {
    footer.textContent = 'Elige un apodo (pulsa tu cuenta, arriba a la izquierda) para aparecer en el Nominatron.';
  } else if (mine) {
    footer.innerHTML = `Tu puesto: <strong>#${mine.rank}</strong> · ${mine.score.toLocaleString('es-ES')}<span class="icon-euro payroll-euro">€</span>`;
  } else if (!rows.some(r => r.isMe)) {
    footer.textContent = 'Juega este turno para aparecer en el Nominatron.';
  }
}

function openPayrollModal() {
  const levels = getPayrollLevels();
  if (!levels.some(l => l.id === payrollLevelId)) payrollLevelId = levels[0]?.id || DEFAULT_LEVEL_ID;
  renderPayrollTabs();
  $('payroll-modal').classList.remove('hidden');
  loadPayroll();
}

// ---------------------------------------------------------------------------------------
// ARRANQUE
// ---------------------------------------------------------------------------------------

// La llama ui.js → hideAllMenuOverlays() (al empezar partida, volver al menú...).
export function hideCloudModals() {
  $('payroll-modal')?.classList.add('hidden');
  closeAccountModal();
}

export function initCloudUi() {
  const chip = $('account-btn');
  if (chip) {
    chip.onclick = (e) => {
      e.stopPropagation();
      const s = getCloudState();
      if (!s.ready || s.syncing) return;
      if (!s.user) signInWithGoogle();
      else openAccountModal();
    };
  }

  const payrollBtn = $('payroll-btn');
  if (payrollBtn) {
    payrollBtn.onclick = (e) => {
      e.stopPropagation();
      openPayrollModal();
    };
  }
  $('close-payroll-btn').onclick = (e) => {
    e.stopPropagation();
    $('payroll-modal').classList.add('hidden');
  };

  const input = $('account-nickname');
  shieldInputFromGameKeys(input);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') onSaveNickname(); });
  $('account-save-btn').onclick = (e) => { e.stopPropagation(); onSaveNickname(); };
  $('account-close-btn').onclick = (e) => { e.stopPropagation(); closeAccountModal(); };
  $('account-signout-btn').onclick = async (e) => {
    e.stopPropagation();
    closeAccountModal();
    await signOut();
  };

  // Progreso descargado de la nube: se recarga en memoria y se refresca el menú.
  window.addEventListener('gsosito:progress-replaced', () => {
    loadProgress();
    invalidateShopSnapshot();
    refreshMenuChatarraUI();
    refreshAchievementBadge();
  });

  onCloudChange(s => {
    renderAccountChip(s);
    // Primera vez con la cuenta: se pide el apodo (una vez por visita; luego, desde el botón).
    // Con error (p. ej. servidor pausado) no se sabe si ya tiene apodo: no se pide.
    const onMenu = !$('start-screen')?.classList.contains('hidden');
    if (s.ready && s.user && !s.syncing && !s.error && !s.nickname && !nicknamePromptShown && onMenu) {
      nicknamePromptShown = true;
      openAccountModal();
    }
    if (!s.user) nicknamePromptShown = false;
  });

  initCloud();
}
