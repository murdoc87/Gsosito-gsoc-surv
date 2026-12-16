// @ts-nocheck
// PLANTILLA DE OLEADAS AL ESTILO VAMPIRE SURVIVORS (15/12/2026)
// ==============================================================
// Las 30 oleadas (una por minuto) del primer escenario de Vampire Survivors, Mad Forest (30 min), según la
// wiki oficial (vampire.survivors.wiki/w/Mad_Forest). Cada turno las "comprime" a su duración (el día,
// 12 min: cada oleada de VS dura 24 s; la tarde, 30 s; la noche, 40 s) y pone en cada PAPEL sus propios
// enemigos (el "reparto", `cast` en data/shifts/*.js). Así todos los turnos tienen el mismo ritmo:
//   · RESPIROS: pocos enemigos y duros (VS minutos 5, 10, 12, 14, 17), cuando suelen salir los mini-jefes.
//   · AVALANCHAS: muchos enemigos blandos de golpe (VS minuto 11 y del 21 al 29): mucha XP de una vez.
// En VS la dificultad no la ponen multiplicadores ocultos: la ponen QUÉ enemigos salen (cada tipo tiene
// su vida y su daño fijos, data/enemies.js) y CUÁNTOS.
//
// PAPELES (con la vida y el daño de referencia en VS y en el turno de día):
//   fodder    carne de cañón: rápidos y muy blandos       VS murciélagos 1-5 PS · día gato 10
//   basic     básicos                                      VS zombi, esqueleto 10-15 · día rata 13
//   flyer     voladores rápidos                            VS fantasma 10 · día cuervo 30
//   mid       medios                                       VS hombre de barro 70 · día ladrón 68
//   midHeavy  medios-duros                                 VS hombre de barro verde 150 · día logística 122
//   fastTank  rápidos y duros                              VS murciélago gigante 270, hombre lobo 180 · día carretilla 244
//   heavy     tanques (primera tanda)                      VS mantícora, momia 500 · día capataz 333
//   heavy2    tanques (segunda tanda, el final)            VS venus 500 · día trajeado 529
//   swarm     carne de cañón de las avalanchas             VS esqueletos del min. 11, murciélagos del 28-29 · día gato callejero 40
//   wall      muro que te rodea (experimental)             VS muro de flores 30 × nivel · barrera de obra 30 × nivel
//             Si el turno no tiene `wall` en su reparto, en su lugar sale `swarm`.
//             16/12/2026: en el goteo de las oleadas, el papel `wall` lo hace el `swarm` (antes salían barreras
//             sueltas, muy lentas, que nunca llegaban a formar muro). El muro de verdad es un anillo que sale una
//             vez por turno, con el segundo mini-jefe (data/shifts → miniBoss con wallRing).
//
// Cada fila: [minuto de VS, { papel: peso }, mínimo de vivos en VS, intervalo en VS (s)]
export const VS_MAD_FOREST = [
  [0, { fodder: 1 }, 15, 1.0],
  [1, { basic: 1, fodder: 1 }, 30, 1.0],
  [2, { fodder: 1 }, 50, 0.5],
  [3, { basic: 1 }, 40, 0.25],
  [4, { basic: 1, flyer: 1 }, 30, 1.0],
  [5, { midHeavy: 1 }, 10, 1.0],               // respiro (mini-jefe y muro de flores en VS)
  [6, { basic: 1, midHeavy: 1 }, 20, 0.5],
  [7, { fodder: 1, mid: 1 }, 80, 0.5],
  [8, { basic: 1 }, 100, 1.5],
  [9, { fastTank: 1, basic: 1 }, 30, 0.5],
  [10, { mid: 1, midHeavy: 1 }, 10, 0.5],      // respiro (mini-jefe y muro de flores)
  // AVALANCHAS variadas (15/12/2026, a petición del usuario): básicos, carne de cañón y voladores a la vez.
  // 16/12/2026: basic 1 (antes 2): con tanto enemigo básico, sin mejoras casi nunca se pasaba del 5:00 de día.
  [11, { basic: 1, fodder: 1, flyer: 1 }, 300, 0.1], // AVALANCHA (en VS, esqueletos de 15 PS)
  [12, { fastTank: 1, flyer: 1, basic: 1 }, 20, 0.25], // respiro
  [13, { fastTank: 1, flyer: 1 }, 150, 0.5],
  [14, { fastTank: 1 }, 20, 0.1],              // respiro
  [15, { fastTank: 1, midHeavy: 1 }, 100, 0.1],
  [16, { heavy: 1, mid: 1, midHeavy: 1 }, 100, 0.1],
  [17, { heavy: 1 }, 20, 1.0],                 // respiro
  [18, { heavy: 1, mid: 1 }, 60, 0.5],
  [19, { heavy: 1, mid: 1 }, 100, 0.5],
  [20, { heavy: 1, midHeavy: 1, fastTank: 1 }, 100, 0.1],
  [21, { wall: 1 }, 300, 0.1],                 // AVALANCHA (muro de flores en VS)
  [22, { wall: 1, heavy: 1 }, 200, 0.1],
  [23, { wall: 1, heavy: 1 }, 300, 0.1],
  [24, { wall: 1, heavy: 1 }, 300, 0.1],
  [25, { heavy2: 1 }, 100, 0.1],
  [26, { heavy2: 1, wall: 1 }, 150, 0.1],
  [27, { heavy2: 1, mid: 1, midHeavy: 1 }, 300, 0.1],
  [28, { swarm: 2, flyer: 1, fastTank: 1 }, 300, 0.1], // AVALANCHA final
  [29, { swarm: 2, basic: 1, flyer: 1, heavy2: 1 }, 300, 0.1]
];

// Oleadas (formato de data/shifts/index.js: { until, mix, min, every }) de un turno a partir de la
// plantilla. opts:
//   duration  segundos que dura la plantilla en este turno (normalmente, cuando sale el jefe final)
//   cast      reparto: { papel: { tipo: peso } } (tipos de data/enemies.js)
//   minMult   mínimo de vivos = el de VS × minMult (VS tiene tope de 300 vivos; aquí, 180)
//   minCap    como mucho este mínimo (deja sitio a hordas, jefes y dorados dentro del tope de 180)
//   minFloor  como poco este mínimo
//   midMinMult   × al mínimo del tramo central (minutos 7-15 de VS): es donde cae quien juega sin mejoras
//   lateMinMult  × al mínimo desde el minuto 16 de VS (segunda mitad), donde casi solo llega quien va
//             fuerte. Con los dos se ajusta cada parte del turno sin tocar las demás.
//   everyMult intervalo = el de VS × everyMult, entre everyMin y everyMax s
// La última oleada dura hasta el final del turno (y la horda mortal).
// (everyMin 0,45, 15/12/2026: con 0,3, los tramos de VS de 0,1 s llenaban el tope de carretillas hacia el 5:00.)
// (15/12/2026, tras la partida del usuario: minMult 0,5 → 0,8, everyMult 1,5 → 1 y everyMin 0,45 → 0,3. Con
// los valores de antes, de día había 9-35 enemigos vivos: morían antes de acercarse.)
export function buildVsWaves({ duration, cast, minMult = 0.8, midMinMult = 1, lateMinMult = 1, minCap = 150, minFloor = 8, everyMult = 1, everyMin = 0.3, everyMax = 1.6 }) {
  const rows = VS_MAD_FOREST;
  return rows.map(([m, roles, vsMin, vsEvery], i) => {
    const mix = {};
    Object.entries(roles).forEach(([role, w]) => {
      const types = role === 'wall' ? cast.swarm : cast[role];
      if (!types) throw new Error(`[oleadas] el reparto no tiene el papel "${role}"`);
      const total = Object.values(types).reduce((s, v) => s + v, 0) || 1;
      Object.entries(types).forEach(([type, tw]) => { mix[type] = (mix[type] || 0) + w * tw / total; });
    });
    return {
      until: i === rows.length - 1 ? Infinity : Math.round(((m + 1) / rows.length) * duration),
      min: Math.max(minFloor, Math.min(minCap, Math.round(vsMin * minMult * (m >= 16 ? lateMinMult : m >= 7 ? midMinMult : 1)))),
      every: Math.max(everyMin, Math.min(everyMax, Number((vsEvery * everyMult).toFixed(2)))),
      mix,
      vsMinute: m // (informativo: minuto de VS del que sale)
    };
  });
}
