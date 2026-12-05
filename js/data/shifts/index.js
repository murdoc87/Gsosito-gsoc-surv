// @ts-nocheck
// GUIONES DE LOS TURNOS
// =====================
// Cada turno (nivel) de js/data/levels.js tiene aquí su guion: qué enemigos salen, qué pasa y cuándo.
// La tarjeta del menú (nombre, imagen, desbloqueo) sigue en levels.js; aquí va lo que pasa al jugarlo.
//
// CAMPOS DE UN GUION
//   waves      oleadas de enemigos normales, en orden:
//                until  hasta qué segundo de turno dura el tramo (el último, Infinity)
//                mix    { tipo: peso } (frecuencia relativa dentro del tramo; tipos en data/enemies.js)
//              Las hordas y la ¡EVACUACIÓN! usan la mezcla del tramo en el que ocurren.
//   timeline   eventos fijos, cada uno con `at` (segundo de turno) y `type`:
//                { type: 'horde', id }                     horda de js/data/hordes.js
//                { type: 'miniBoss', boss: 'tolcrap', variant }
//                                                          mini-jefe (variantes en systems/bosses.js)
//                { type: 'finalBoss', boss: 'inspector' }  jefe final: al matarlo se completa el turno
//              No hace falta que estén en orden. Esperan mientras el jugador está en la Sala CRA y
//              dejan de salir al completar el turno.
//   mapEvents  eventos aleatorios (ids: 'evacuation', 'popup', 'blackout'; ver data/mapEvents.js). Por cada
//              ventana [desde, hasta] se tira la probabilidad `chance`; si sale, el evento ocurre
//              en un momento al azar de esa ventana.
//   portal     portal a la Sala CRA: { chance, from } = probabilidad por partida y segundo mínimo.
//   toughness  opcional: { from, to, hpMult, damageMult } enemigos más duros desde `from` (segundos),
//              subiendo hasta su valor entero en `to`. Ver getShiftToughness().
//   map        mapa del turno: 'city' (ciudad, data/floor.js) o 'factory' (nave logística,
//              data/factory.js). Sin map, la ciudad.
// getShift() añade bossAt: el segundo en que sale el jefe final (lo que marca el reloj del HUD).
//
// CÓMO AÑADIR UN TURNO
//  1. Copia day.js a miTurno.js y cámbialo.
//  2. Impórtalo aquí y añádelo a SHIFTS con el mismo id que tiene en data/levels.js.
//  3. Ejecuta `npm run bump`.
import { DAY_SHIFT } from './day.js?v=123';
import { AFTERNOON_SHIFT } from './afternoon.js?v=123';
import { DEFAULT_LEVEL_ID } from '../levels.js?v=123';

export const SHIFTS = {
  day: DAY_SHIFT,
  afternoon: AFTERNOON_SHIFT
};

// Multiplicadores de dureza del turno en el segundo t: { hp, damage } (1 y 1 si no tiene).
export function getShiftToughness(shift, t) {
  const T = shift && shift.toughness;
  if (!T || t <= T.from) return { hp: 1, damage: 1 };
  const k = Math.min(1, (t - T.from) / Math.max(1, T.to - T.from));
  return { hp: 1 + (T.hpMult - 1) * k, damage: 1 + (T.damageMult - 1) * k };
}

// Guion del turno, con la línea de tiempo ordenada. Un turno sin guion usa el de día.
export function getShift(levelId) {
  const shift = SHIFTS[levelId] || SHIFTS[DEFAULT_LEVEL_ID];
  const boss = shift.timeline.find(ev => ev.type === 'finalBoss');
  return {
    ...shift,
    map: shift.map || 'city',
    bossAt: boss ? boss.at : 720,
    timeline: [...shift.timeline].sort((a, b) => a.at - b.at),
    mapEvents: shift.mapEvents || [],
    portal: shift.portal || { chance: 0, from: 0 }
  };
}
