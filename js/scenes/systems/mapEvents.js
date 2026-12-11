// @ts-nocheck
// ORGANIZADOR DE EVENTOS DEL MAPA
// ===============================
// Programa al empezar la partida los eventos aleatorios del guion del turno (mapEvents en
// js/data/shifts/) y los lanza cuando les toca, de uno en uno. Cada evento vive en su propio
// archivo de systems/.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// CÓMO AÑADIR UN EVENTO
//  1. Añade una entrada a mapEvents en el guion de los turnos donde salga (js/data/shifts/),
//     con su id, ventanas y probabilidad.
//  2. Crea systems/eventMiEvento.js con sus métodos:
//       start()            lo empieza y devuelve su estado (un objeto cualquiera).
//       update(estado, dt) opcional: se llama cada frame mientras se juega; devuelve false al terminar.
//                          Sin update, el evento termina cuando él mismo llame a this.finishMapEvent().
//       clear()            opcional: quita sus gráficos (al terminar la partida, volver al menú...).
//       hide()             opcional: oculta sus gráficos mientras el jugador está en la Sala CRA.
//  3. Registra esos métodos en EVENT_HANDLERS (abajo) y añade el archivo en SurvivorScene.js
//     (import y Object.assign), como eventEvacuation.js.
import { MIN_EVENT_GAP, EVENT_HORDE_DELAY, EVENT_BOSS_FIGHT, EVENT_HORDE_SPAN } from '../../data/mapEvents.js?v=204';

// Nombre de los métodos de la escena de cada evento.
const EVENT_HANDLERS = {
  evacuation: { start: 'startEvacuation', update: 'updateEvacuation', clear: 'clearEvacuation', hide: 'clearEvacuation' },
  popup: { start: 'openGiliPopup', clear: 'clearGiliPopup' },
  blackout: { start: 'startBlackout', update: 'updateBlackout', clear: 'clearBlackout', hide: 'hideBlackout' },
  call: { start: 'startCall', update: 'updateCall', clear: 'clearCall', hide: 'hideCall' }
};

// Cola de eventos de una partida: [{ id, at, chaos }] ordenada por tiempo, con al menos
// MIN_EVENT_GAP segundos entre uno y el siguiente.
//   cfg: shift.mapEvents. Formato "bombo" (ver js/data/shifts/index.js):
//     { count: [mín, máx], from, until, weights: { id: peso }, max: { id: tope }, calm, chaos }
//   Formato antiguo (lista de { id, windows, chance }): sigue funcionando.
//   timeline: shift.timeline (hordas y jefes, que los eventos evitan).
export function buildEventSchedule(cfg, timeline = [], random = Math.random) {
  if (Array.isArray(cfg)) return buildWindowSchedule(cfg, random);
  if (!cfg || !cfg.weights) return [];
  const [cMin, cMax] = cfg.count || [0, 0];
  const n = cMin + Math.floor(random() * (cMax - cMin + 1));
  const calm = cfg.calm ?? 25;
  // Zonas prohibidas: [desde, hasta, esJefe]
  const zones = [];
  timeline.forEach(ev => {
    if (ev.type === 'horde') zones.push([ev.at - calm, ev.at + EVENT_HORDE_SPAN + calm, false]);
    else if (ev.type === 'miniBoss') zones.push([ev.at - calm, ev.at + EVENT_BOSS_FIGHT + calm, true]);
    else if (ev.type === 'finalBoss') zones.push([ev.at - calm, Infinity, true]);
  });
  const counts = {};
  const queue = [];
  for (let i = 0; i < n; i++) {
    // Tipo, por pesos (sin pasar de su tope)
    const ids = Object.keys(cfg.weights).filter(id => !(cfg.max && cfg.max[id] != null && (counts[id] || 0) >= cfg.max[id]));
    const total = ids.reduce((t, id) => t + cfg.weights[id], 0);
    if (total <= 0) break;
    let r = random() * total;
    let id = ids[ids.length - 1];
    for (const k of ids) { r -= cfg.weights[k]; if (r < 0) { id = k; break; } }
    // chaos: este evento puede caer junto a una horda (nunca en el combate con un jefe).
    const chaos = random() < (cfg.chaos || 0);
    let at = null;
    for (let tries = 0; tries < 30 && at == null; tries++) {
      const t = cfg.from + random() * (cfg.until - cfg.from);
      if (zones.some(([a, b, boss]) => t >= a && t <= b && (boss || !chaos))) continue;
      if (queue.some(q => Math.abs(q.at - t) < MIN_EVENT_GAP)) continue;
      at = t;
    }
    if (at == null) continue;
    counts[id] = (counts[id] || 0) + 1;
    queue.push({ id, at, chaos });
  }
  return queue.sort((x, y) => x.at - y.at);
}

// Formato antiguo: por cada ventana [desde, hasta] de cada evento, `chance` de que salga.
function buildWindowSchedule(events, random) {
  const queue = [];
  events.forEach(ev => {
    ev.windows.forEach(([a, b]) => {
      if (random() < ev.chance) queue.push({ id: ev.id, at: a + random() * (b - a) });
    });
  });
  queue.sort((x, y) => x.at - y.at);
  for (let i = 1; i < queue.length; i++) {
    if (queue[i].at < queue[i - 1].at + MIN_EVENT_GAP) queue[i].at = queue[i - 1].at + MIN_EVENT_GAP;
  }
  return queue;
}

export const MapEventMethods = {
  // Al empezar partida: se programa la cola de eventos.
  resetMapEvents() {
    this.clearMapEventVisuals();
    this.mapEvents = { queue: buildEventSchedule(this.shift?.mapEvents, this.shift?.timeline || []), active: null };
  },

  // Quita el evento en curso y sus gráficos (fin de partida, volver al menú, reinicio).
  clearMapEventVisuals() {
    const active = this.mapEvents?.active;
    if (active) {
      const h = EVENT_HANDLERS[active.id];
      if (h?.clear) this[h.clear](active.state);
      this.mapEvents.active = null;
    }
    // Por si acaso: gráficos que pudieran quedar de un evento anterior.
    this.clearEvacuation();
    this.clearBlackout();
    this.clearCall();
  },

  // Lanza un evento ahora (lo usa el organizador y las teclas de prueba). false si ya hay otro en curso.
  triggerMapEvent(id) {
    const me = this.mapEvents;
    const h = EVENT_HANDLERS[id];
    if (!me || !h || me.active) return false;
    me.active = { id, state: null };
    me.lastStartAt = this.elapsedTime;
    me.active.state = this[h.start]();
    return true;
  },

  // Da por terminado el evento en curso (los eventos sin update, como el pop-up, la llaman al cerrar).
  finishMapEvent(id) {
    const me = this.mapEvents;
    if (me?.active && (!id || me.active.id === id)) me.active = null;
  },

  updateMapEvents(dt) {
    const me = this.mapEvents;
    if (!me) return;
    // Dentro de la Sala CRA los eventos se quedan en espera (el reloj del turno también está parado).
    if (this.inCraDimension) {
      const h = me.active && EVENT_HANDLERS[me.active.id];
      if (h?.hide) this[h.hide](me.active.state);
      return;
    }

    // ¿Toca el siguiente? Nunca dos a la vez ni a menos de MIN_EVENT_GAP del anterior (por si una
    // horda retrasó alguno); con una horda en curso, se retrasa (salvo los de `chaos`: esos pueden
    // caer encima de la horda a propósito).
    if (!me.active && !this.levelCleared && me.queue.length > 0 && this.elapsedTime >= me.queue[0].at) {
      if (me.lastStartAt != null && this.elapsedTime < me.lastStartAt + MIN_EVENT_GAP) {
        me.queue[0].at = me.lastStartAt + MIN_EVENT_GAP;
      } else if (this.hordeActiveTimer > 0 && !me.queue[0].chaos) {
        me.queue[0].at = this.elapsedTime + EVENT_HORDE_DELAY;
      } else {
        this.triggerMapEvent(me.queue.shift().id);
        // El evento puede haber cambiado el estado de la partida (el pop-up la congela).
        if (this.gameState !== 'PLAYING') return;
      }
    }

    const active = me.active;
    if (!active) return;
    const h = EVENT_HANDLERS[active.id];
    if (h?.update && this[h.update](active.state, dt) === false) me.active = null;
  }
};
