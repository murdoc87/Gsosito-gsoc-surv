// @ts-nocheck
// Obstáculos del mapa exterior (coches, barriles, cajas, barreras) y DÓNDE aparece cada uno.
// Se colocan en cada partida dentro de un cuadrado de ±mapSize alrededor del inicio, en dos pasadas:
//   1. Coches en las calles: en cada tramo de calle (entre dos cruces) hay roadCarChance de que
//      haya coches abandonados (1 o 2), alineados con su carril o aparcados junto al bordillo.
//      En las calles horizontales van los coches horizontales y en las verticales, los verticales.
//   2. Relleno por celdas: en cada celda se mira qué hay debajo (calzada, acera, zona peatonal o
//      descampado) y se elige el tipo de obstáculo con los pesos de ZONE_WEIGHTS.
// Zonas: 'road' calzada · 'sidewalk' acera · 'plaza' zona peatonal · 'parking' aparcamiento ·
// 'lot' solar de tierra
// (las define la ciudad de data/floor.js).

export const PROPS = {
  mapSize: 2200,
  cellSize: 420,          // relleno: una celda de 420x420 = como mucho un obstáculo
  minSpacing: 40,         // hueco mínimo entre las cajas de dos obstáculos
  startClearRadius: 185,  // zona libre alrededor del punto de inicio
  sameTypeRadius: 380,    // evita el mismo tipo repetido muy cerca (en el relleno)
  roadCarChance: 0.6,     // pasada 1: probabilidad de coches en cada tramo de calle
  curbParkChance: 0.35    // pasada 1: probabilidad de que el coche esté aparcado junto al bordillo
};

// kind: 'car' (orient: 'h' horizontal / 'v' vertical), 'barrier' o 'small' (barriles y cajas).
// w/h: caja de colisión. weight: frecuencia dentro de su clase.
export const PROP_TYPES = [
  { key: 'prop_car', kind: 'car', orient: 'h', w: 181, h: 83, weight: 1 },
  { key: 'prop_car_2', kind: 'car', orient: 'h', w: 192, h: 72, weight: 1 },
  { key: 'prop_car_3', kind: 'car', orient: 'v', w: 82, h: 193, weight: 1 },
  { key: 'prop_barrier', kind: 'barrier', w: 28, h: 12, weight: 1 },
  { key: 'prop_barrel', kind: 'small', w: 27, h: 32, weight: 1 },
  { key: 'prop_barrel_2', kind: 'small', w: 27, h: 32, weight: 1 },
  { key: 'prop_crate', kind: 'small', w: 48, h: 32, weight: 1 },
  { key: 'prop_crate_2', kind: 'small', w: 48, h: 32, weight: 1 }
];

// Relleno por celdas: probabilidad relativa de cada clase según lo que haya debajo.
// none = la celda se queda vacía (para que no esté todo lleno).
export const ZONE_WEIGHTS = {
  road: { car: 5, barrier: 3, small: 1, none: 3 },     // calzada: coches y barreras de obra
  sidewalk: { car: 0, barrier: 2, small: 6, none: 3 }, // acera: barriles, cajas, alguna barrera
  plaza: { car: 0, barrier: 1, small: 5, none: 4 },    // zona peatonal: sin coches
  parking: { car: 6, barrier: 1, small: 2, none: 3 },  // aparcamiento: sobre todo coches
  lot: { car: 1, barrier: 1, small: 6, none: 3 }       // solar de tierra: trastos y algún coche abandonado
};
