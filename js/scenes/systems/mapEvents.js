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
import { MIN_EVENT_GAP, EVENT_HORDE_DELAY } from '../../data/mapEvents.js?v=122';

// Nombre de los métodos de la escena de cada evento.
const EVENT_HANDLERS = {
  evacuation: { start: 'startEvacuation', update: 'updateEvacuation', clear: 'clearEvacuation', hide: 'clearEvacuation' },
  popup: { start: 'openGiliPopup', clear: 'clearGiliPopup' },
  blackout: { start: 'startBlackout', update: 'updateBlackout', clear: 'clearBlackout', hide: 'hideBlackout' }
};

// Cola de eventos de una partida: [{ id, at }] ordenada por tiempo, con al menos MIN_EVENT_GAP
// segundos entre uno y el siguiente.
// events: los eventos aleatorios del turno (shift.mapEvents).
export function buildEventSchedule(events, random = Math.random) {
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
    this.mapEvents = { queue: buildEventSchedule(this.shift?.mapEvents || []), active: null };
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
    // horda retrasó alguno); con una horda en curso, se retrasa.
    if (!me.active && !this.levelCleared && me.queue.length > 0 && this.elapsedTime >= me.queue[0].at) {
      if (me.lastStartAt != null && this.elapsedTime < me.lastStartAt + MIN_EVENT_GAP) {
        me.queue[0].at = me.lastStartAt + MIN_EVENT_GAP;
      } else if (this.hordeActiveTimer > 0) {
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
