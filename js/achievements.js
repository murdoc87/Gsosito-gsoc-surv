// @ts-nocheck
// LOGROS: guardado, estadísticas, comprobación y recompensas (sin Phaser).
// La lista de logros está en data/achievements.js; la parte visual (avisos y menú), en
// scenes/systems/achievements.js.
//
// Guardado propio en localStorage (PROGRESS_STORAGE_KEY), separado del de la tienda (meta.js):
//   { version, unlocked: { idLogro: fecha }, life: { ...estadísticas de por vida }, selectedCharacter,
//     hiredCharacters: { idPersonaje: true }, season, levelsCleared: { idTurno: veces } }
// life cuenta para los logros y se pone a cero al empezar una temporada (ACHIEVEMENTS_SEASON).
// levelsCleared son las victorias por turno que desbloquean turnos: no se borran nunca.
// codex: armas, pasivas y evoluciones descubiertas, para La Biblia por Excelencia (scenes/systems/bible.js):
//   { weapons: { idArma: true }, passives: { idPasiva: true }, evolutions: { idEvolución: true } }. No se borra al cambiar de
//   temporada de logros (solo con "Borrar logros y estadísticas").
import { ACHIEVEMENTS, ACHIEVEMENTS_ENABLED, ACHIEVEMENTS_SEASON } from './data/achievements.js?v=219';
import { LEVELS } from './data/levels.js?v=219';
import { CHARACTERS, DEFAULT_CHARACTER_ID } from './data/characters.js?v=219';
import { SHOP_UPGRADES } from './data/shop.js?v=219';
import { loadMeta, saveMeta, refreshMenuChatarraUI } from './meta.js?v=219';
import { notifyLocalSaved } from './cloud/cloud.js?v=219';

export const PROGRESS_STORAGE_KEY = 'gsosito_survivor_progress_v1';
const PROGRESS_VERSION = 1;

function emptyLife() {
  return {
    runs: 0, wins: 0, kills: 0, killsByType: {}, goldenKills: 0, bossKills: 0, revives: 0,
    goldenTickets: 0, popupsClosed: 0, popupFastest: null, evacClean: 0, tolcrapFast: 0,
    corruptDefeated: 0, evolutions: {}, winsLowHp: 0, winsLaserOnly: 0, winsNoPassive: 0, winsNoShop: 0,
    best: { runKills: 0, level: 0, noHit: 0, deadlyTime: 0, frenzies: 0 },
    levelsWon: {}, // veces que se ha completado cada turno
    overtimeWon: {}, // veces que se ha completado cada turno en modo Horas extra (data/shifts/index.js)
    winsByChar: {}, // turnos completados con cada personaje
    oneWeaponWins: {}, // turnos completados solo con el arma inicial (Navaja Suiza Táctica)
    anacondaClean: 0, winsNoScrap: 0, bossNoHit: 0, overqualified: 0, nightClockIns: 0,
    evacCleanWins: 0, // turnos completados con alguna evacuación y sin que te golpee ninguna
    winsCharLevel: {}, // turnos completados con cada personaje en cada turno ('vigilante_afternoon'...)
    noDamageWins: {} // turnos completados sin recibir ningún daño
  };
}

function emptyRun() {
  return { kills: 0, noHit: 0, newWeapons: 0, passivesPicked: 0, noShop: false, evacHit: false, evacSeen: false, evacHitAny: false, deadlyTime: 0, frenzies: 0, tookDamage: false, overqualified: false };
}

function emptyProgress() {
  // claimed: logros cuya recompensa ya se ha recogido en la Bitácora ({ idLogro: fecha }).
  return {
    version: PROGRESS_VERSION, unlocked: {}, claimed: {}, life: emptyLife(), selectedCharacter: DEFAULT_CHARACTER_ID, hiredCharacters: {},
    season: 0, levelsCleared: {}, codex: { weapons: {}, passives: {}, evolutions: {} }
  };
}

let data = null;          // progreso cargado (se carga la primera vez que hace falta)
let run = emptyRun();     // partida en curso (o la última)
let shopCache = null;     // { maxed, total } de la expendedora (se recalcula al comprar o borrar)

// Carga el guardado y completa con valores por defecto lo que falte (logros o estadísticas nuevas).
export function loadProgress() {
  let parsed = null;
  try {
    parsed = JSON.parse(localStorage.getItem(PROGRESS_STORAGE_KEY) || 'null');
  } catch (e) {}
  const p = emptyProgress();
  if (parsed && typeof parsed === 'object') {
    p.unlocked = parsed.unlocked && typeof parsed.unlocked === 'object' ? parsed.unlocked : {};
    // Guardados de antes de recoger recompensas a mano: esas recompensas ya se entregaron al
    // conseguir el logro, así que cuentan como recogidas.
    p.claimed = parsed.claimed && typeof parsed.claimed === 'object' ? { ...parsed.claimed } : { ...p.unlocked };
    const life = parsed.life || {};
    Object.keys(p.life).forEach(k => {
      if (k === 'best' || k === 'killsByType' || k === 'evolutions' || k === 'levelsWon' || k === 'winsByChar' || k === 'oneWeaponWins' || k === 'winsCharLevel' || k === 'noDamageWins' || k === 'overtimeWon') return;
      if (life[k] !== undefined) p.life[k] = life[k];
    });
    p.life.killsByType = { ...(life.killsByType || {}) };
    p.life.evolutions = { ...(life.evolutions || {}) };
    p.life.best = { ...p.life.best, ...(life.best || {}) };
    p.life.levelsWon = { ...(life.levelsWon || {}) };
    p.life.winsByChar = { ...(life.winsByChar || {}) };
    p.life.oneWeaponWins = { ...(life.oneWeaponWins || {}) };
    p.life.winsCharLevel = { ...(life.winsCharLevel || {}) };
    p.life.noDamageWins = { ...(life.noDamageWins || {}) };
    p.life.overtimeWon = { ...(life.overtimeWon || {}) };
    // Guardados de antes de contar turnos: las victorias eran todas del Turno de día.
    if (!life.levelsWon && p.life.wins > 0) p.life.levelsWon.day = p.life.wins;
    p.hiredCharacters = parsed.hiredCharacters && typeof parsed.hiredCharacters === 'object' ? { ...parsed.hiredCharacters } : {};
    if (typeof parsed.selectedCharacter === 'string') p.selectedCharacter = parsed.selectedCharacter;
    // Turnos completados (para desbloquear turnos). Guardados antiguos: los de life.levelsWon.
    p.levelsCleared = { ...(parsed.levelsCleared || p.life.levelsWon) };
    p.season = Number(parsed.season) || 0;
    const cx = parsed.codex || {};
    p.codex = { weapons: { ...(cx.weapons || {}) }, passives: { ...(cx.passives || {}) }, evolutions: { ...(cx.evolutions || {}) } };
  }
  // Logros recién activados (o temporada nueva): todo el mundo empieza de cero.
  if (ACHIEVEMENTS_ENABLED && p.season !== ACHIEVEMENTS_SEASON) {
    p.life = emptyLife();
    p.unlocked = {};
    p.claimed = {};
    p.season = ACHIEVEMENTS_SEASON;
    data = p;
    saveProgress();
    return data;
  }
  data = p;
  return data;
}

function getData() {
  return data || loadProgress();
}

export function saveProgress() {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(getData()));
  } catch (e) {}
  notifyLocalSaved(); // con la sesión iniciada, se sube también a la nube (js/cloud/cloud.js)
}

// Borra logros y estadísticas (no toca la chatarra ni las mejoras de la expendedora).
export function resetProgress() {
  data = emptyProgress();
  run = emptyRun();
  saveProgress();
  refreshAchievementBadge();
}

// Mejoras de la expendedora al máximo (para "Cliente VIP"). Llamar tras comprar o borrar datos.
export function invalidateShopSnapshot() {
  shopCache = null;
}

function getShopSnapshot() {
  if (!shopCache) {
    const meta = loadMeta();
    const maxed = SHOP_UPGRADES.filter(u => (meta.levels[u.id] || 0) >= u.maxLevel).length;
    shopCache = { maxed, total: SHOP_UPGRADES.length };
  }
  return shopCache;
}

// ---------------------------------------------------------------------------
// ESTADÍSTICAS
// ---------------------------------------------------------------------------

// Al empezar un turno. metaLevels: niveles de la expendedora (para "Contrato basura").
// shopDisabled: interruptor de la expendedora apagado (cuenta como no tener mejoras).
export function startRun(metaLevels = {}, shopDisabled = false) {
  getData();
  run = emptyRun();
  run.noShop = shopDisabled || Object.values(metaLevels).every(lvl => !lvl);
}

// Cuenta lo que pasa en la partida. Eventos:
//   kill { type, golden, boss, tolcrapFast, corrupt } · hit · stampede_hit · revive · golden_ticket
//   pick { newWeapon, passive } · evolution { id } · popup_closed { seconds }
//   evacuation_start · evacuation_done · run_end { won, hpPct, levelId }
export function track(type, d = {}) {
  const life = getData().life;
  switch (type) {
    case 'kill':
      life.kills++;
      run.kills++;
      if (run.kills > life.best.runKills) life.best.runKills = run.kills;
      if (d.type) life.killsByType[d.type] = (life.killsByType[d.type] || 0) + 1;
      if (d.golden) life.goldenKills++;
      if (d.boss) life.bossKills++;
      if (d.tolcrapFast) life.tolcrapFast++;
      if (d.corrupt) life.corruptDefeated++;
      if (d.anacondaClean) life.anacondaClean++;
      if (d.bossNoHit) life.bossNoHit++;
      break;
    case 'deadly_time':
      // Segundos seguidos con la horda mortal activa ("El último en salir").
      run.deadlyTime += d.dt || 0;
      if (run.deadlyTime > (life.best.deadlyTime || 0)) life.best.deadlyTime = run.deadlyTime;
      break;
    case 'frenzy':
      run.frenzies++;
      if (run.frenzies > (life.best.frenzies || 0)) life.best.frenzies = run.frenzies;
      break;
    case 'hit':
      run.noHit = 0;
      run.tookDamage = true;
      break;
    case 'night_clockin':
      // Fichar de madrugada en la pantalla de inicio (logro oculto "Noctámbulo").
      life.nightClockIns = (life.nightClockIns || 0) + 1;
      break;
    case 'overqualified':
      // Láser, Defensa y Torreta al máximo a la vez (una vez por turno).
      if (!run.overqualified) {
        run.overqualified = true;
        life.overqualified = (life.overqualified || 0) + 1;
      }
      break;
    case 'stampede_hit':
      run.evacHit = true;
      run.evacHitAny = true; // "Simulacro superado": ninguna evacuación del turno te puede golpear
      break;
    case 'revive':
      life.revives++;
      break;
    case 'golden_ticket':
      life.goldenTickets++;
      break;
    case 'pick':
      if (d.newWeapon) run.newWeapons++;
      if (d.passive) run.passivesPicked++;
      if (d.weapon) getData().codex.weapons[d.weapon] = true;
      if (d.passive && d.id) getData().codex.passives[d.id] = true;
      break;
    case 'weapon_start':
      if (d.id) getData().codex.weapons[d.id] = true;
      break;
    case 'evolution':
      if (d.id) {
        life.evolutions[d.id] = true;
        getData().codex.evolutions[d.id] = true;
      }
      break;
    case 'popup_closed':
      life.popupsClosed++;
      if (typeof d.seconds === 'number' && (life.popupFastest == null || d.seconds < life.popupFastest)) {
        life.popupFastest = Number(d.seconds.toFixed(2));
      }
      break;
    case 'evacuation_start':
      run.evacHit = false;
      run.evacSeen = true;
      break;
    case 'evacuation_done':
      if (!run.evacHit) life.evacClean++;
      break;
    case 'run_end':
      life.runs++;
      if (d.won) {
        life.wins++;
        if (d.levelId) {
          life.levelsWon[d.levelId] = (life.levelsWon[d.levelId] || 0) + 1;
          const cleared = getData().levelsCleared;
          cleared[d.levelId] = (cleared[d.levelId] || 0) + 1;
          if (d.overtime) life.overtimeWon[d.levelId] = (life.overtimeWon[d.levelId] || 0) + 1;
        }
        // Turnos completados con cada personaje (logros "Mano dura" y "Trabajo de campo").
        const charId = getSelectedCharacter();
        life.winsByChar[charId] = (life.winsByChar[charId] || 0) + 1;
        if (d.levelId) {
          const key = `${charId}_${d.levelId}`;
          life.winsCharLevel[key] = (life.winsCharLevel[key] || 0) + 1;
          if (!run.tookDamage) life.noDamageWins[d.levelId] = (life.noDamageWins[d.levelId] || 0) + 1;
        }
        if (d.hpPct < 0.1) life.winsLowHp++;
        if (run.newWeapons === 0) {
          life.winsLaserOnly++;
          if (d.levelId) life.oneWeaponWins[d.levelId] = (life.oneWeaponWins[d.levelId] || 0) + 1;
        }
        if (d.scrap === 0) life.winsNoScrap++;
        if (run.evacSeen && !run.evacHitAny) life.evacCleanWins = (life.evacCleanWins || 0) + 1;
        if (run.passivesPicked === 0) life.winsNoPassive++;
        if (run.noShop) life.winsNoShop++;
      }
      break;
    default:
      break;
  }
}

// Lo descubierto para La Biblia por Excelencia: { weapons, passives, evolutions } y, para guardados de antes
// del codex, las evoluciones que ya constaban en las estadísticas (lifeEvolutions).
export function getCodex() {
  const d = getData();
  return { weapons: d.codex.weapons, passives: d.codex.passives || {}, evolutions: d.codex.evolutions, lifeEvolutions: d.life.evolutions || {} };
}

// Cada frame jugando: tiempo seguido sin daño y nivel máximo alcanzado.
export function tickRun(dt, stats) {
  const life = getData().life;
  run.noHit += dt;
  if (run.noHit > life.best.noHit) life.best.noHit = run.noHit;
  if (stats && stats.level > life.best.level) life.best.level = stats.level;
}

// ---------------------------------------------------------------------------
// COMPROBACIÓN Y RECOMPENSAS
// ---------------------------------------------------------------------------

function progressOf(ach, s) {
  try {
    return Math.max(0, Number(ach.progress(s)) || 0);
  } catch (e) {
    return 0;
  }
}

function makeContext() {
  return { life: getData().life, run, shop: getShopSnapshot() };
}

// ¿Sistema de logros activo? (interruptor ACHIEVEMENTS_ENABLED; con ?debug=1 siempre activo)
export function isAchievementsEnabled() {
  if (ACHIEVEMENTS_ENABLED) return true;
  try {
    return new URLSearchParams(window.location.search).has('debug');
  } catch (e) {
    return false;
  }
}

// Desbloquea los logros conseguidos. Devuelve los nuevos (para avisar).
// La recompensa NO se entrega aquí: se recoge en la Bitácora (claimAchievement). Los logros sin
// recompensa se dan por recogidos.
// Un logro desbloqueado no se vuelve a bloquear nunca. Con los logros desactivados no desbloquea nada
// (las estadísticas se siguen contando y se desbloquearán al activarlos).
export function checkAchievements() {
  if (!isAchievementsEnabled()) return [];
  const d = getData();
  const s = makeContext();
  const fresh = [];
  ACHIEVEMENTS.forEach(ach => {
    if (d.unlocked[ach.id]) return;
    if (progressOf(ach, s) >= (ach.target || 1)) {
      d.unlocked[ach.id] = Date.now();
      if (!hasReward(ach)) d.claimed[ach.id] = d.unlocked[ach.id];
      fresh.push(ach);
    }
  });
  if (fresh.length === 0) return fresh;
  saveProgress();
  refreshAchievementBadge();
  return fresh;
}

export function isAchievementUnlocked(id) {
  return Boolean(getData().unlocked[id]);
}

// ---------------------------------------------------------------------------
// RECOMPENSAS: se recogen en la Bitácora del Operador
// ---------------------------------------------------------------------------

function hasReward(ach) {
  return Boolean(ach?.reward && (ach.reward.chapas || ach.reward.character));
}

export function isAchievementClaimed(id) {
  return Boolean(getData().claimed[id]);
}

// Conseguido pero con la recompensa sin recoger.
export function isAchievementClaimable(id) {
  const d = getData();
  return Boolean(d.unlocked[id] && !d.claimed[id]);
}

export function getClaimableAchievements() {
  if (!isAchievementsEnabled()) return [];
  return ACHIEVEMENTS.filter(a => isAchievementClaimable(a.id));
}

// Recoge la recompensa de un logro. Devuelve el logro, o null si no había nada que recoger.
export function claimAchievement(id) {
  if (!isAchievementClaimable(id)) return null;
  const ach = ACHIEVEMENTS.find(a => a.id === id);
  if (!ach) return null;
  getData().claimed[id] = Date.now();
  const chapas = Number(ach.reward?.chapas) || 0;
  if (chapas > 0) {
    const meta = loadMeta();
    meta.chapas += chapas;
    saveMeta(meta);
    refreshMenuChatarraUI();
  }
  saveProgress();
  refreshAchievementBadge();
  return ach;
}

// Recoge todas las pendientes. Devuelve { count, chapas }.
export function claimAllAchievements() {
  const pending = getClaimableAchievements();
  let chapas = 0;
  pending.forEach(a => { if (claimAchievement(a.id)) chapas += Number(a.reward?.chapas) || 0; });
  return { count: pending.length, chapas };
}

// Globo rojo con el número de recompensas pendientes en el botón 🏆 del menú.
export function refreshAchievementBadge() {
  const btn = document.getElementById('achievements-btn');
  if (!btn) return;
  let badge = btn.querySelector('.menu-badge');
  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'menu-badge';
    btn.appendChild(badge);
  }
  const n = getClaimableAchievements().length;
  badge.textContent = n > 9 ? '9+' : String(n);
  badge.classList.toggle('hidden', n === 0);
  btn.title = n > 0 ? `Bitácora del Operador · ${n} recompensa${n === 1 ? '' : 's'} por recoger` : 'Bitácora del Operador (logros)';
}

// Datos para el menú de logros: cada logro con su estado y progreso.
export function getAchievementView() {
  const d = getData();
  const s = makeContext();
  return ACHIEVEMENTS.map(ach => {
    const target = ach.target || 1;
    const unlocked = Boolean(d.unlocked[ach.id]);
    const claimable = unlocked && !d.claimed[ach.id];
    const value = unlocked ? target : Math.min(target, progressOf(ach, s));
    return { ach, unlocked, claimable, value, target, pct: value / target, hiddenLocked: Boolean(ach.hidden) && !unlocked };
  });
}

// Texto de la recompensa ("+100 chatarra · 👤 Vigilante"). secret: el personaje sale como "???"
// (logros con secretReward que aún no se han conseguido).
export function describeReward(reward, secret = false) {
  if (!reward) return '';
  const parts = [];
  if (reward.chapas) parts.push(`+${reward.chapas} chatarra`);
  if (reward.character) {
    const c = CHARACTERS.find(ch => ch.id === reward.character);
    parts.push(`👤 ${secret ? '???' : (c ? c.name : reward.character)}`);
  }
  return parts.join(' · ');
}

// ---------------------------------------------------------------------------
// PERSONAJES
// ---------------------------------------------------------------------------

export function isCharacterUnlocked(id) {
  const c = CHARACTERS.find(ch => ch.id === id);
  if (!c) return false;
  // El personaje es la recompensa de su logro: queda libre al RECOGERLA en la Bitácora.
  return !c.unlockedBy || (isAchievementUnlocked(c.unlockedBy) && isAchievementClaimed(c.unlockedBy));
}

// Desbloqueado y (gratis o ya contratado).
export function isCharacterHired(id) {
  return Boolean(getData().hiredCharacters[id]);
}

export function isCharacterAvailable(id) {
  const c = CHARACTERS.find(ch => ch.id === id);
  if (!c || !isCharacterUnlocked(id)) return false;
  return !(c.cost > 0) || isCharacterHired(id);
}

// Contrata un personaje desbloqueado pagando su coste en chatarra.
// Devuelve { ok, reason } (reason: 'locked', 'not_playable', 'already', 'no_chapas').
export function hireCharacter(id) {
  const c = CHARACTERS.find(ch => ch.id === id);
  if (!c || !isCharacterUnlocked(id)) return { ok: false, reason: 'locked' };
  if (!c.playable) return { ok: false, reason: 'not_playable' };
  if (isCharacterAvailable(id)) return { ok: false, reason: 'already' };
  const meta = loadMeta();
  if (meta.chapas < c.cost) return { ok: false, reason: 'no_chapas' };
  meta.chapas -= c.cost;
  saveMeta(meta);
  getData().hiredCharacters[id] = true;
  saveProgress();
  refreshMenuChatarraUI();
  return { ok: true };
}

export function getSelectedCharacter() {
  const id = getData().selectedCharacter;
  const c = CHARACTERS.find(ch => ch.id === id);
  return c && c.playable && isCharacterAvailable(c.id) ? c.id : DEFAULT_CHARACTER_ID;
}

export function selectCharacter(id) {
  const c = CHARACTERS.find(ch => ch.id === id);
  if (!c || !c.playable || !isCharacterAvailable(id)) return false;
  getData().selectedCharacter = id;
  saveProgress();
  return true;
}

// ---------------------------------------------------------------------------
// TURNOS (desbloqueo escalonado y gratis; requisitos en data/levels.js → unlockedBy)
// ---------------------------------------------------------------------------

// Turno completado al menos una vez (desbloquea su modo Horas extra: systems/ui.js → renderLevelSelect).
export function isLevelCleared(levelId) {
  return getData().levelsCleared[levelId] > 0;
}

export function isLevelUnlocked(level) {
  const req = level?.unlockedBy;
  if (!req) return true;
  if (req.level && !(getData().levelsCleared[req.level] > 0)) return false;
  if (req.achievement && !isAchievementUnlocked(req.achievement)) return false;
  return true;
}

// Texto de lo que falta para desbloquear un turno ("Completa el Turno de día · Logro: ???").
export function describeLevelRequirement(level) {
  const req = level?.unlockedBy;
  if (!req) return '';
  const parts = [];
  if (req.level && !(getData().levelsCleared[req.level] > 0)) {
    const l = LEVELS.find(x => x.id === req.level);
    parts.push(`Completa el ${l ? l.name : req.level}`);
  }
  if (req.achievement && !isAchievementUnlocked(req.achievement)) {
    const a = ACHIEVEMENTS.find(x => x.id === req.achievement);
    parts.push(`Logro: ${a ? (a.hidden ? '???' : a.name) : req.achievement}`);
  }
  return parts.join(' · ');
}
