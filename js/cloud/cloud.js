// @ts-nocheck
// NUBE: inicio de sesión con Google, guardado en la nube y Nóminas (Supabase).
// La parte visual (botón de sesión, apodo, modal de Nóminas) está en js/cloud/cloudUi.js.
// Las tablas y reglas de la base de datos, en supabase/setup.sql.
//
// CÓMO SE GUARDA
//   El juego sigue guardando en el navegador (localStorage) como siempre. Con la sesión iniciada,
//   cada guardado se sube además a la nube (agrupado: como mucho uno cada SAVE_DEBOUNCE_MS).
//   Al iniciar sesión:
//     · Si la cuenta ya tiene progreso en la nube, se descarga y sustituye al del navegador
//       (salvo que el del navegador sea de esta misma cuenta y tenga cambios sin subir, p. ej.
//       por jugar sin conexión: entonces se sube el del navegador).
//     · Si la cuenta es nueva, se sube lo que haya en el navegador (no se pierde lo jugado
//       antes de iniciar sesión), salvo que ese progreso sea de OTRA cuenta: entonces empieza de cero.
//   Al descargar, se avisa con el evento 'gsosito:progress-replaced' para refrescar el menú.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js?v=81';

// Versión fijada de la librería de Supabase (como Phaser en js/phaser.js).
const SUPABASE_JS_URL = 'https://esm.sh/@supabase/supabase-js@2.120.0';

// Las mismas claves que usan js/meta.js y js/achievements.js (no se importan para no crear
// un ciclo: esos archivos importan este).
const META_KEY = 'gsosito_survivor_meta_v1';
const PROGRESS_KEY = 'gsosito_survivor_progress_v1';
// { owner: id de la cuenta a la que pertenece el progreso del navegador, dirty: cambios sin subir }
const SYNC_KEY = 'gsosito_survivor_cloud_v1';

const SAVE_DEBOUNCE_MS = 2000;

export const NICKNAME_RE = /^[A-Za-z0-9_ÁÉÍÓÚÜÑáéíóúüñ]{3,16}$/;

const state = {
  configured: Boolean(SUPABASE_URL && SUPABASE_ANON_KEY),
  ready: false,      // ya se sabe si hay sesión o no
  user: null,        // { id, email, ... } de Supabase
  nickname: null,    // apodo público (null = aún no elegido)
  syncing: false,
  error: null
};

const listeners = new Set();
let clientPromise = null;
let applyingCloud = false;
let pushTimer = null;
let pushInFlight = null;

export function getCloudState() {
  return { ...state };
}

// fn(estado) se llama ahora y cada vez que cambie algo. Devuelve la función para darse de baja.
export function onCloudChange(fn) {
  listeners.add(fn);
  fn(getCloudState());
  return () => listeners.delete(fn);
}

function emit() {
  const snapshot = getCloudState();
  listeners.forEach(fn => {
    try { fn(snapshot); } catch (e) { console.error(e); }
  });
}

function getClient() {
  if (!state.configured) return Promise.resolve(null);
  if (!clientPromise) {
    clientPromise = import(SUPABASE_JS_URL)
      .then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      }))
      .catch(err => {
        console.warn('[nube] no se pudo cargar Supabase:', err);
        state.error = 'No se pudo conectar con el servidor.';
        return null;
      });
  }
  return clientPromise;
}

// ---------------------------------------------------------------------------------------
// ESTADO DE SINCRONIZACIÓN (en el navegador)
// ---------------------------------------------------------------------------------------

function readSync() {
  try {
    const s = JSON.parse(localStorage.getItem(SYNC_KEY) || 'null');
    return { owner: s?.owner || null, dirty: Boolean(s?.dirty) };
  } catch (e) {
    return { owner: null, dirty: false };
  }
}

function writeSync(s) {
  try { localStorage.setItem(SYNC_KEY, JSON.stringify(s)); } catch (e) {}
}

function readLocalJson(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
}

// Sustituye el progreso del navegador (null = borrarlo) y avisa al menú.
function replaceLocalProgress(meta, progress) {
  applyingCloud = true;
  try {
    if (meta && typeof meta === 'object') localStorage.setItem(META_KEY, JSON.stringify(meta));
    else localStorage.removeItem(META_KEY);
    if (progress && typeof progress === 'object') localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    else localStorage.removeItem(PROGRESS_KEY);
  } catch (e) {}
  applyingCloud = false;
  window.dispatchEvent(new CustomEvent('gsosito:progress-replaced'));
}

// ---------------------------------------------------------------------------------------
// ARRANQUE Y SESIÓN
// ---------------------------------------------------------------------------------------

export async function initCloud() {
  if (!state.configured) {
    state.ready = true;
    emit();
    return;
  }
  // Al volver de Google con un error (p. ej. el jugador canceló), Supabase lo indica en la URL.
  const params = new URLSearchParams(window.location.search);
  if (params.get('error_description')) state.error = params.get('error_description');

  const sb = await getClient();
  if (!sb) {
    state.ready = true;
    emit();
    return;
  }
  sb.auth.onAuthStateChange((_event, session) => {
    // Las llamadas a Supabase no deben hacerse dentro de este aviso (se puede quedar
    // bloqueado): se dejan para justo después.
    setTimeout(() => handleSession(session), 0);
  });

  // Sube lo pendiente al cerrar u ocultar la pestaña.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && pushTimer) flushCloudSave();
  });
}

function cleanAuthParamsFromUrl() {
  const url = new URL(window.location.href);
  let changed = false;
  ['code', 'error', 'error_code', 'error_description', 'state'].forEach(k => {
    if (url.searchParams.has(k)) { url.searchParams.delete(k); changed = true; }
  });
  if (url.hash.includes('access_token') || url.hash.includes('error')) { url.hash = ''; changed = true; }
  if (changed) window.history.replaceState(null, '', url.toString());
}

async function handleSession(session) {
  const newUser = session?.user || null;
  cleanAuthParamsFromUrl();
  // Renovación del token u otros avisos de la misma cuenta: nada que hacer.
  if (state.ready && (newUser?.id || null) === (state.user?.id || null)) return;

  state.user = newUser;
  state.nickname = null;
  if (!newUser) {
    state.ready = true;
    emit();
    return;
  }

  state.syncing = true;
  emit();
  try {
    await loadNickname();
    await syncOnLogin();
    state.error = null;
  } catch (err) {
    console.warn('[nube] error al sincronizar:', err);
    state.error = 'No se pudo sincronizar el progreso. Se reintentará al guardar.';
  }
  state.syncing = false;
  state.ready = true;
  emit();
}

export async function signInWithGoogle() {
  const sb = await getClient();
  if (!sb) return;
  // Al terminar, Google devuelve al jugador a esta misma página.
  const redirectTo = window.location.origin + window.location.pathname;
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
  if (error) {
    state.error = error.message;
    emit();
  }
}

export async function signOut() {
  const sb = await getClient();
  if (!sb) return;
  await flushCloudSave();
  await sb.auth.signOut();
}

// ---------------------------------------------------------------------------------------
// APODO
// ---------------------------------------------------------------------------------------

async function loadNickname() {
  const sb = await getClient();
  const { data, error } = await sb.from('profiles').select('nickname').eq('user_id', state.user.id).maybeSingle();
  if (error) throw error;
  state.nickname = data?.nickname || null;
}

// Devuelve null si ha ido bien, o el texto del error para mostrarlo.
export async function saveNickname(nickname) {
  const nick = String(nickname || '').trim();
  if (!NICKNAME_RE.test(nick)) return 'De 3 a 16 letras, números o _ (sin espacios).';
  const sb = await getClient();
  if (!sb || !state.user) return 'No hay sesión iniciada.';
  const { error } = await sb.from('profiles').upsert({ user_id: state.user.id, nickname: nick });
  if (error) {
    if (error.code === '23505') return 'Ese apodo ya lo tiene otra persona.';
    console.warn('[nube] error al guardar el apodo:', error);
    return 'No se pudo guardar el apodo. Inténtalo de nuevo.';
  }
  state.nickname = nick;
  emit();
  return null;
}

// ---------------------------------------------------------------------------------------
// GUARDADO EN LA NUBE
// ---------------------------------------------------------------------------------------

async function syncOnLogin() {
  const sb = await getClient();
  const uid = state.user.id;
  const sync = readSync();
  const { data: row, error } = await sb.from('saves').select('meta, progress').eq('user_id', uid).maybeSingle();
  if (error) throw error;

  if (!row) {
    // Cuenta nueva: se sube lo del navegador, salvo que sea el progreso de otra cuenta.
    if (sync.owner && sync.owner !== uid) replaceLocalProgress(null, null);
    await pushNow();
  } else if (sync.owner === uid && sync.dirty) {
    // El navegador tiene cambios de esta cuenta que no llegaron a subirse.
    await pushNow();
  } else {
    replaceLocalProgress(row.meta, row.progress);
    writeSync({ owner: uid, dirty: false });
  }
}

async function pushNow() {
  if (pushTimer) {
    clearTimeout(pushTimer);
    pushTimer = null;
  }
  const sb = await getClient();
  if (!sb || !state.user) return;
  const uid = state.user.id;
  // Se marca como subido ANTES de leer: si se guarda algo mientras se sube, vuelve a quedar pendiente.
  writeSync({ owner: uid, dirty: false });
  const payload = {
    user_id: uid,
    meta: readLocalJson(META_KEY) || {},
    progress: readLocalJson(PROGRESS_KEY) || {},
    updated_at: new Date().toISOString()
  };
  const { error } = await sb.from('saves').upsert(payload);
  if (error) {
    writeSync({ owner: uid, dirty: true });
    throw error;
  }
}

// Sube ya lo que esté pendiente (cerrar sesión, ocultar la pestaña).
export async function flushCloudSave() {
  if (!state.user) return;
  if (pushInFlight) await pushInFlight.catch(() => {});
  pushInFlight = pushNow().catch(err => console.warn('[nube] no se pudo subir el progreso:', err));
  await pushInFlight;
  pushInFlight = null;
}

// La llaman js/meta.js y js/achievements.js cada vez que guardan en el navegador.
export function notifyLocalSaved() {
  if (applyingCloud) return;
  const sync = readSync();
  writeSync({ owner: state.user?.id || sync.owner, dirty: true });
  if (!state.user || state.syncing) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    flushCloudSave();
  }, SAVE_DEBOUNCE_MS);
}

// ---------------------------------------------------------------------------------------
// NÓMINAS (puntuaciones)
// ---------------------------------------------------------------------------------------

// Código de error de Supabase cuando la función pedida no existe en la base de datos.
const FUNCTION_NOT_FOUND = 'PGRST202';

// Al EMPEZAR un turno: pide al servidor un "ticket de partida" (apunta la hora de inicio; ver
// supabase/002_antitrampas.sql). Devuelve una promesa con { id } del ticket, o null si no hay
// sesión/apodo (esa partida no contará para las Nóminas).
// Si la base de datos aún no tiene el antitrampas (002_antitrampas.sql sin ejecutar), devuelve
// { legacy: true } y la puntuación se envía como antes, sin ticket.
export function startRun(levelId) {
  if (!state.user || !state.nickname) return null;
  return getClient().then(async sb => {
    if (!sb) return null;
    const { data, error } = await sb.rpc('start_run', { p_level: String(levelId || 'day') });
    if (error) {
      if (error.code === FUNCTION_NOT_FOUND) return { legacy: true };
      console.warn('[nube] no se pudo empezar la partida en el servidor:', error);
      return null;
    }
    return { id: data };
  }).catch(() => null);
}

// Al terminar un turno (ganado o perdido). Se guarda cada partida con su turno, personaje y si
// llevaba mejoras de la expendedora (supabase/003_nominas.sql → submit_payroll).
//   characterId  personaje con el que se jugó · shopOn: jugó con mejoras de la expendedora
// Si la base de datos aún no tiene 003_nominas.sql, se envía como antes (submit_score).
// Devuelve { ok: true }, { skipped: true } (sin sesión, sin apodo o sin Nóminas: no se envía) o
// { error: 'texto' } si el servidor la rechaza (para avisar al jugador).
export async function submitScore({ runTicket, levelId, score, kills, timeS, won, characterId, shopOn }) {
  if (!state.user || !state.nickname || !runTicket) return { skipped: true };
  const ticket = await runTicket;
  if (!ticket || (!ticket.id && !ticket.legacy)) return { error: 'no se pudo abrir la partida en el servidor al empezar el turno' };
  const sb = await getClient();
  if (!sb) return { skipped: true };
  const base = {
    p_level: String(levelId || 'day'),
    p_score: Math.max(0, Math.floor(Number(score) || 0)),
    p_kills: Math.max(0, Math.floor(Number(kills) || 0)),
    p_time: Math.max(0, Math.floor(Number(timeS) || 0)),
    p_won: Boolean(won)
  };
  let { error } = await sb.rpc('submit_payroll', {
    ...base,
    p_run: ticket.id || null,
    p_character: characterId || null,
    p_shop_on: shopOn == null ? null : Boolean(shopOn)
  });
  if (error && error.code === FUNCTION_NOT_FOUND) {
    ({ error } = await sb.rpc('submit_score', base));
  }
  if (error) {
    console.warn('[nube] no se pudo enviar la puntuación:', error);
    return { error: error.message || 'error del servidor' };
  }
  return { ok: true };
}

// Clasificación de un turno en un periodo ('day' = hoy, 'week' = esta semana, 'total').
// Devuelve { rows: [{ nickname, score, kills, timeS, won, characterId, shopOn, rank, isMe }],
//            mine: la tuya si no sale en la lista (con su rank) | null, error, unavailable }.
// unavailable: la base de datos aún no tiene 003_nominas.sql (solo funciona 'total').
export async function fetchPayroll(levelId, period = 'total', limit = 50) {
  const sb = await getClient();
  if (!sb) return { rows: [], mine: null, error: 'Las Nóminas no están disponibles.' };
  const uid = state.user?.id || null;

  const { data, error } = await sb.rpc('get_payroll', { p_level: levelId, p_period: period, p_limit: limit });
  if (!error) {
    const all = (data || []).map(r => ({
      nickname: r.nickname || '???',
      score: r.score,
      kills: r.kills,
      timeS: r.time_s,
      won: r.won,
      characterId: r.character_id,
      shopOn: r.shop_on,
      rank: Number(r.rank),
      position: Number(r.pos),
      isMe: Boolean(uid && r.user_id === uid)
    }));
    const rows = all.filter(r => r.position <= limit);
    const mine = all.find(r => r.isMe && r.position > limit) || null;
    return { rows, mine, error: null };
  }
  if (error.code !== FUNCTION_NOT_FOUND) {
    console.warn('[nube] error al leer las Nóminas:', error);
    return { rows: [], mine: null, error: 'No se pudieron cargar las Nóminas.' };
  }

  // Base de datos sin 003_nominas.sql: solo la clasificación total, como antes.
  if (period !== 'total') return { rows: [], mine: null, error: null, unavailable: true };
  const old = await sb
    .from('best_scores')
    .select('user_id, score, kills, time_s, won, profiles(nickname)')
    .eq('level_id', levelId)
    .order('score', { ascending: false })
    .order('updated_at', { ascending: true })
    .limit(limit);
  if (old.error) {
    console.warn('[nube] error al leer las Nóminas:', old.error);
    return { rows: [], mine: null, error: 'No se pudieron cargar las Nóminas.' };
  }
  let lastScore = null;
  let lastRank = 0;
  const rows = (old.data || []).map((r, i) => {
    if (r.score !== lastScore) { lastRank = i + 1; lastScore = r.score; }
    return {
      nickname: r.profiles?.nickname || '???', score: r.score, kills: r.kills, timeS: r.time_s, won: r.won,
      characterId: null, shopOn: null, rank: lastRank, isMe: Boolean(uid && r.user_id === uid)
    };
  });
  return { rows, mine: null, error: null };
}
