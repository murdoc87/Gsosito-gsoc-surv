// @ts-nocheck
// FINCA DEL VIP (mapa del turno de noche): suelo, caminos, zonas, obstáculos y la caseta.
// Gráficos: js/forestTextures.js · suelo: scenes/systems/forestFloor.js · obstáculos y caseta:
// scenes/systems/forestProps.js · penumbra: scenes/systems/nightAmbience.js.
// El turno elige su mapa con `map` en js/data/shifts/.
//
// La finca es una cuadrícula de parcelas separadas por CAMINOS DE TIERRA que ondulan (no son rectos).
// Cada parcela es 'woods' (bosque: grupos de árboles) o 'field' (claro: hierba, rocas, pacas...).
// En una parcela fija, junto a un camino, está la CASETA de la puerta roja: de ella sale el jefe
// final del turno (timeline con spawnAt: 'shed'). El jugador empieza en (0, 0), en un claro.

export const FOREST = {
  block: 1100,        // distancia entre caminos (centro a centro)
  originX: 550,
  originY: 420,
  pathHalf: 34,       // medio ancho del camino de tierra
  vergeWidth: 26,     // franja de hierba pisada a cada lado del camino
  // Ondulación de los caminos: amplitud (px) y longitud de onda (px). Cada camino tiene su fase.
  waveAmp: 70,
  waveLength: 900,
  woodsChance: 0.62,  // probabilidad de que una parcela sea bosque (si no, claro)

  // Suelo base (se repite cada baseSize px): sobre todo tierra, con algunas manchas de hierba.
  // grassAmount: cuanto MÁS alto, MENOS hierba (0,45 era mitad y mitad; 0,66 = sobre todo tierra).
  baseSize: 256,
  // 10/12/2026: barro marrón; la hierba solo bajo los árboles (mossColors, abajo). Antes '#5a4a33'
  // con grassAmount 0,66 (manchas verdes por todo el mapa).
  dirtColor: '#4f3c2a',
  grassColor: '#5e4a34',  // (ya no es verde: vetas de barro más claro)
  grassAmount: 0.7,
  grassBlades: 0,       // briznas de hierba sueltas en el suelo base (antes 160)
  // Hierba bajo cada bosquecillo: mancha de este radio alrededor de su centro (+ groveRadius).
  mossPad: 80,
  mossColors: ['#2e4122', '#3c5430'],

  // Obstáculos: solo dentro de ±mapSize alrededor del inicio (como en los otros mapas).
  mapSize: 2800,
  startClearRadius: 220,
  // Paso mínimo entre las cajas de colisión de dos obstáculos (los enemigos van en línea recta
  // hacia el jugador: con huecos más estrechos se atascan).
  minPassage: 70,
  pathClear: 40,        // margen libre de obstáculos a cada lado del camino
  // Bosque: grupos de árboles por parcela, árboles por grupo y radio del grupo.
  groves: [3, 5],
  treesPerGrove: [4, 7],
  groveRadius: 150,
  // Sueltos en cada parcela (intentos) y tipos (peso relativo). Los árboles van aparte.
  scatterTries: { woods: 5, field: 7 },
  scatter: {
    woods: { fo_trunk: 3, fo_stump: 3, fo_rock: 2, fo_woodpile: 1 },
    field: { fo_rock: 3, fo_rock_2: 2, fo_bale: 3, fo_stump: 1.5, fo_trunk: 1 }
  },

  // LA CASETA de la puerta roja: centro de la fachada sobre el camino horizontal j = 0, en x = shedX.
  // Se coloca justo encima del camino (la puerta mira al sur, hacia el camino), con una explanada
  // de grava delante.
  shedX: 1100,
  shedGap: 70,          // distancia entre la fachada y el borde del camino (explanada de grava)

  // Penumbra de la noche (scenes/systems/nightAmbience.js): alrededor del jugador se ve bien hasta
  // `radius` px, y a partir de `softRadius` todo queda con la oscuridad `alpha` (0 nada, 1 negro).
  // (Antes radius 230 · softRadius 430 · alpha 0,5: casi no se notaba.) inner: oscuridad dentro del
  // círculo (0 = como de día).
  night: { radius: 150, softRadius: 320, alpha: 0.8, inner: 0, color: [4, 7, 22] },

  // Reparto de detalles sueltos del suelo (como en data/factory.js; todos del atlas 'forest_decals').
  // zones: 'path' camino · 'verge' borde del camino · 'woods' bosque · 'field' claro.
  chunkGrid: 6,
  fillChance: 0.8,
  clusterChance: 0.22,
  decals: [
    { type: 'fo_grass', variants: 4, weight: 4, rotate: false, zones: ['woods'] },
    { type: 'fo_weeds', variants: 3, weight: 2, rotate: false, zones: ['woods', 'field'] },
    { type: 'fo_flowers', variants: 3, weight: 1, rotate: false, zones: ['woods'] },
    { type: 'fo_leaves', variants: 4, weight: 14, rotate: true, zones: ['woods', 'verge'] },
    { type: 'fo_twigs', variants: 3, weight: 7, rotate: true, zones: ['woods', 'field'] },
    { type: 'fo_shrooms', variants: 2, weight: 3, rotate: false, zones: ['woods'] },
    { type: 'fo_stones', variants: 3, weight: 9, rotate: true },
    { type: 'fo_mud', variants: 2, weight: 9, rotate: false, zones: ['path', 'verge', 'field'] },
    { type: 'fo_tire', variants: 3, weight: 10, rotate: true, zones: ['path', 'verge'] },
    { type: 'fo_boar_prints', variants: 2, weight: 5, rotate: true },
    { type: 'fo_deer_prints', variants: 2, weight: 5, rotate: true },
    { type: 'fo_fox_prints', variants: 2, weight: 4, rotate: true }
  ],
  clusterCenters: ['fo_mud', 'fo_leaves', 'fo_grass', 'fo_stones'],
  clusterSatellites: ['fo_grass', 'fo_twigs', 'fo_stones', 'fo_leaves', 'fo_flowers']
};
