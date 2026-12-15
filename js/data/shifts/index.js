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
//                min    enemigos vivos como mínimo (si hay menos, salen enseguida hasta llegar)
//                every  segundos entre apariciones (además del mínimo)
//              Como en Vampire Survivors: la dificultad la llevan qué enemigos salen y cuántos (la vida
//              de cada tipo es fija, data/enemies.js). Ver updateEnemySpawning() en systems/enemies.js.
//              Las hordas y la ¡EVACUACIÓN! usan la mezcla del tramo en el que ocurren.
//   timeline   eventos fijos, cada uno con `at` (segundo de turno) y `type`:
//                { type: 'horde', id }                     horda de js/data/hordes.js
//                { type: 'miniBoss', boss: 'tolcrap', variant }
//                                                          mini-jefe (variantes en systems/bosses.js)
//                { type: 'finalBoss', boss: 'inspector' }  jefe final: al matarlo se completa el turno
//                                                          (spawnAt: 'shed' = sale de la caseta de la finca)
//                  partner: 'idJefe'   sale también otro jefe en pareja (data/shiftBosses.js, duo)
//                  waitForPlayer: { radius, timeout }   (con spawnAt: 'shed') a los `at` s sale el
//                    aviso "La puerta roja te está llamando" y una flecha roja; el jefe sale cuando
//                    el jugador llega a `radius` px de la puerta, o a los `timeout` s como muy tarde.
//              No hace falta que estén en orden. Esperan mientras el jugador está en la Sala CRA y
//              dejan de salir al completar el turno.
//   mapEvents  eventos aleatorios (ids: 'evacuation', 'popup', 'blackout'; ver data/mapEvents.js).
//              Se sortean al empezar cada partida (systems/mapEvents.js → buildEventSchedule):
//                count    [mín, máx] cuántos eventos salen
//                from / until   entre qué segundos
//                weights  { id: peso } qué evento sale (más peso = más a menudo)
//                max      opcional, { id: tope } como mucho tantos de ese tipo
//                calm     segundos libres antes y después de cada horda y jefe del timeline
//                chaos    probabilidad de que un evento pueda caer junto a una horda (nunca
//                         durante el combate con un jefe): el que te puede arruinar la partida
//              (Formato antiguo, aún válido: [{ id, windows: [[desde, hasta]...], chance }].)
//   portal     portal a la Sala CRA: { chance, from, until } = probabilidad por partida y entre qué
//              segundos sale (en un momento al azar; sin until, en `from`).
//              (Desde el 15/12/2026 los tres turnos crean sus oleadas con la plantilla de Vampire Survivors:
//              buildVsWaves en data/shifts/vsTemplate.js.)
//   toughness  opcional (desde el 15/12/2026 NINGÚN turno lo usa: como en VS, la vida y el daño de cada
//              enemigo son los de su ficha, data/enemies.js; se deja por si hiciera falta).
//              { from, to, hpMult, damageMult } enemigos más duros desde `from` (segundos),
//              subiendo hasta su valor entero en `to`. Ver getShiftToughness().
//              power: opcional, { from, ramp, hp, damage }: extra SEGÚN TU EQUIPO. Desde `from`
//              (segundos), vida × (1 + hp × equipo) y daño × (1 + damage × equipo), entrando poco a
//              poco en `ramp` s. equipo (0-1) = getPlayerPower (systems/pressure.js): niveles de armas,
//              pasivas y EVOs. Puede ir solo: { power: {...} }.
//              Además, desde el principio, un extra según lo comprado en la TIENDA (data/shop.js →
//              SHOP_TOUGHNESS, systems/pressure.js → getShopMult), igual en todos los turnos.
//              (Hasta el 11/12/2026 era `late`: +X % por minuto, multiplicado por el equipo. Al final de
//              la noche los enemigos tenían ~×4-6 de vida: muro de tractores. Ahora no sube con el
//              tiempo; la dificultad del tiempo la llevan qué enemigos salen y cuántos.)
//   typeCap    opcional, { tipo: tope }: como mucho tantos vivos de ese tipo a la vez (si toca y está
//              lleno, sale otro de la mezcla). P. ej. { tractor: 10 } de noche.
//   finalCalm  opcional, { minMult, everyMult }: desde "la puerta roja te llama" y con el jefe final
//              fuera, `min` × minMult y `every` × everyMult (menos enemigos normales; no en la horda mortal).
//   map        mapa del turno: 'city' (ciudad, data/floor.js), 'factory' (nave logística,
//              data/factory.js) o 'forest' (finca, data/forest.js). Sin map, la ciudad.
//   evacuationBanner  opcional: texto del aviso de la ¡EVACUACIÓN! en este turno.
// getShift() añade bossAt: el segundo en que sale el jefe final (lo que marca el reloj del HUD; con
// waitForPlayer, el momento en que sale como muy tarde).
//
// CÓMO AÑADIR UN TURNO
//  1. Copia day.js a miTurno.js y cámbialo.
//  2. Impórtalo aquí y añádelo a SHIFTS con el mismo id que tiene en data/levels.js.
//  3. Ejecuta `npm run bump`.
import { DAY_SHIFT } from './day.js?v=219';
import { AFTERNOON_SHIFT } from './afternoon.js?v=219';
import { NIGHT_SHIFT } from './night.js?v=219';
import { DEFAULT_LEVEL_ID } from '../levels.js?v=219';

export const SHIFTS = {
  day: DAY_SHIFT,
  afternoon: AFTERNOON_SHIFT,
  night: NIGHT_SHIFT
};

// Multiplicadores de dureza del turno en el segundo t: { hp, damage } (1 y 1 si no tiene).
// power: tu equipo, de 0 a 1 (systems/pressure.js → getPlayerPower).
export function getShiftToughness(shift, t, power = 0) {
  const T = shift && shift.toughness;
  if (!T) return { hp: 1, damage: 1 };
  let hp = 1;
  let damage = 1;
  if (T.to != null && t > T.from) {
    const k = Math.min(1, (t - T.from) / Math.max(1, T.to - T.from));
    hp = 1 + ((T.hpMult ?? 1) - 1) * k;
    damage = 1 + ((T.damageMult ?? 1) - 1) * k;
  }
  // Extra según tu equipo (power), desde `from` y entrando en `ramp` s.
  const P = T.power;
  if (P && t > P.from) {
    const k = Math.min(1, (t - P.from) / Math.max(1, P.ramp || 1));
    const pw = Math.max(0, Math.min(1, power || 0)) * k;
    hp *= 1 + (P.hp || 0) * pw;
    damage *= 1 + (P.damage || 0) * pw;
  }
  return { hp, damage };
}

// HORAS EXTRA (14/12/2026): modo opcional de cada turno, más corto, más intenso y mejor pagado (como el
// modo Hyper de Vampire Survivors). Se desbloquea al completar el turno (achievements.js →
// isLevelCleared) y se activa con el interruptor de la selección de turno (systems/ui.js).
//   timeScale    el guion entero va más deprisa: oleadas, hordas, jefes, eventos y dureza llegan antes
//                (0,75 = el turno dura 3/4: el día, 9 minutos)
//   minMult / everyMult   más enemigos a la vez y más seguidos
//   hpMult / damageMult   vida de enemigos y jefes y daño que recibes (systems/pressure.js → getShopMult)
//   speedMult    velocidad de los enemigos normales (systems/enemies.js)
//   chapasMult   chatarra de la partida, premio de victoria incluido (systems/run.js → commitRunChapas)
// Un guion puede cambiar alguno con su propio campo `overtime: { ... }`.
// Pensado para quien tiene la tienda casi entera: con todo, ganar 1 de cada 2 de día y 1 de cada 3 de noche.
export const OVERTIME = { timeScale: 0.75, minMult: 1.3, everyMult: 0.8, hpMult: 1.2, damageMult: 1.15, speedMult: 1.12, chapasMult: 2 };

// Guion del turno, con la línea de tiempo ordenada. Un turno sin guion usa el de día.
// overtime: true = modo Horas extra (ver OVERTIME); el resultado lleva sus valores en `overtime`.
export function getShift(levelId, overtime = false) {
  const base = SHIFTS[levelId] || SHIFTS[DEFAULT_LEVEL_ID];
  const shift = overtime ? applyOvertime(base, { ...OVERTIME, ...(base.overtime || {}) }) : { ...base, overtime: null };
  const boss = shift.timeline.find(ev => ev.type === 'finalBoss');
  return {
    ...shift,
    map: shift.map || 'city',
    // waitForPlayer (la puerta roja de la noche): el jefe sale como muy tarde timeout s después.
    bossAt: boss ? boss.at + (boss.waitForPlayer?.timeout || 0) : 720,
    timeline: [...shift.timeline].sort((a, b) => a.at - b.at),
    mapEvents: shift.mapEvents || [],
    portal: shift.portal || { chance: 0, from: 0 }
  };
}

// Copia del guion con el reloj comprimido (O.timeScale) y más enemigos (O.minMult / O.everyMult).
function applyOvertime(shift, O) {
  const s = O.timeScale;
  const t = (v) => (v == null || v === Infinity ? v : Math.round(v * s));
  const out = { ...shift, overtime: O };
  out.waves = shift.waves.map(w => ({ ...w, until: t(w.until), min: Math.round(w.min * O.minMult), every: w.every * O.everyMult }));
  out.timeline = shift.timeline.map(ev => ({
    ...ev,
    at: t(ev.at),
    ...(ev.waitForPlayer ? { waitForPlayer: { ...ev.waitForPlayer, timeout: t(ev.waitForPlayer.timeout) } } : {})
  }));
  if (shift.toughness) {
    const T = shift.toughness;
    out.toughness = { ...T, from: t(T.from), to: t(T.to) };
    if (T.power) out.toughness.power = { ...T.power, from: t(T.power.from), ramp: t(T.power.ramp) };
  }
  // Eventos aleatorios (formato nuevo: objeto con from/until) y portal: en la misma proporción.
  if (shift.mapEvents && !Array.isArray(shift.mapEvents)) {
    out.mapEvents = { ...shift.mapEvents, from: t(shift.mapEvents.from), until: t(shift.mapEvents.until) };
  }
  if (shift.portal) out.portal = { ...shift.portal, from: t(shift.portal.from), until: t(shift.portal.until) };
  return out;
}
