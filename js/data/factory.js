// @ts-nocheck
// NAVE LOGÍSTICA (mapa del turno de tarde): suelo, zonas y obstáculos.
// Gráficos: js/factoryTextures.js · suelo: scenes/systems/factoryFloor.js · obstáculos:
// scenes/systems/factoryProps.js. El turno elige su mapa con `map` en js/data/shifts/.
//
// La nave es una cuadrícula de módulos (como las manzanas de la ciudad) separados por pasillos de
// carretillas. Cada pasillo tiene una pasarela peatonal verde a un lado (al sur en los pasillos
// horizontales y al este en los verticales). Dentro de cada módulo hay una zona de trabajo:
//   racks     almacén: filas de estanterías de palés con sus códigos de pasillo (A-01...)
//   staging   preparación de pedidos: huecos de palé pintados en el suelo, palés listos
//   conveyor  clasificación: cintas transportadoras con su zona de seguridad rayada
//   docks     muelles de carga: calles numeradas, rampas niveladoras, palés y carretillas
//   packing   embalaje: mesas con alfombrillas, enfardadora, balas de cartón
//   charging  carga de baterías: cargadores en la pared y plazas de carretilla con su rayo
//   office    caseta de oficina prefabricada con su zona peatonal
//   assembly  línea de robots: cinta central con brazos robóticos a los lados y una prensa transfer
// El jugador empieza en (0, 0), dentro de un módulo.

export const FACTORY = {
  block: 1280,       // distancia entre pasillos (centro a centro)
  aisleHalf: 80,     // medio pasillo de carretillas (dos carriles de 80 px)
  walkway: 40,       // ancho de la pasarela peatonal verde
  originX: 560,
  originY: 420,
  inset: 22,         // línea amarilla del borde de cada módulo, a esta distancia del borde
  arrowSpacing: 420, // flechas de sentido en los carriles
  dashSpacing: 64,   // línea blanca discontinua del centro del pasillo

  // Probabilidad relativa de cada tipo de módulo. Menos almacén (racks: el más lleno) y más módulos
  // abiertos (preparación y embalaje): con tantos obstáculos los enemigos se atascaban y el turno
  // era demasiado fácil.
  moduleWeights: { racks: 16, staging: 18, conveyor: 12, assembly: 12, docks: 11, packing: 16, charging: 7, office: 6 },

  // Suelo base (hormigón pulido con resina, se repite cada baseSize px).
  baseSize: 256,
  baseColor: '#7a7d80',
  jointEvery: 128,     // juntas de corte del hormigón

  // Obstáculos: solo dentro de ±mapSize alrededor del inicio (como en la ciudad).
  mapSize: 2600,
  startClearRadius: 190,
  // Hueco mínimo entre obstáculos del relleno (antes 26 y luego 64: los enemigos se encajaban en esos
  // huecos; con 110 queda sitio de sobra para pasar).
  // Los huecos más estrechos que minPassage se tapan con bloques invisibles (factoryProps.js).
  minSpacing: 110,
  // Obstáculos que solo se DIBUJAN (no chocan): las columnas y los bolardos de las esquinas de cada
  // módulo y del final de las estanterías. Juntos dejaban huecos que se tapaban con bloques
  // invisibles y formaban muros pequeños donde se encajaban los enemigos.
  decorProps: ['f_column', 'f_bollard'],
  minPassage: 64,
  // Relleno suelto dentro de cada módulo (además de su disposición fija): intentos por módulo y
  // tipos (peso relativo). Antes 9 intentos: llenaba demasiado.
  scatterTries: 3,
  scatter: { f_pallet_boxes: 3, f_pallet_wrap: 3, f_pallet_stack: 2, f_rollcage: 2.5, f_stillage: 2.5, f_die: 1, f_die_2: 1, f_die_3: 1, prop_barrel: 1.5, prop_barrel_2: 1, f_ibc: 1.2, prop_crate: 1 },

  // Reparto de detalles sueltos (como en data/floor.js). tex: atlas del que sale el dibujo
  // ('floor_decals' = los de la ciudad, 'factory_decals' = los nuevos de la nave).
  // zones: 'aisle' pasillo · 'walkway' pasarela · o el tipo de módulo.
  chunkGrid: 5,
  fillChance: 0.7,
  clusterChance: 0.18,
  decals: [
    { type: 'tire', tex: 'floor_decals', weight: 12, rotate: true, zones: ['aisle', 'docks', 'charging'] },
    { type: 'oil', tex: 'floor_decals', weight: 6, rotate: true, zones: ['aisle', 'docks', 'charging', 'racks'] },
    { type: 'puddle', tex: 'floor_decals', weight: 2, rotate: false },
    { type: 'dust', tex: 'floor_decals', weight: 6, rotate: true },
    { type: 'papers', tex: 'floor_decals', weight: 4, rotate: true },
    { type: 'f_scuff', tex: 'factory_decals', variants: 4, weight: 14, rotate: true },
    { type: 'f_cardboard', tex: 'factory_decals', variants: 4, weight: 8, rotate: true },
    { type: 'f_film', tex: 'factory_decals', variants: 3, weight: 7, rotate: true },
    { type: 'f_strap', tex: 'factory_decals', variants: 3, weight: 6, rotate: true },
    { type: 'f_label', tex: 'factory_decals', variants: 3, weight: 5, rotate: true },
    { type: 'f_tape', tex: 'factory_decals', variants: 3, weight: 4, rotate: true },
    { type: 'f_splinters', tex: 'factory_decals', variants: 3, weight: 6, rotate: true, zones: ['racks', 'staging', 'docks', 'packing'] },
    { type: 'f_sawdust', tex: 'factory_decals', variants: 2, weight: 3, rotate: true, zones: ['racks', 'staging', 'docks'] },
    { type: 'f_bolts', tex: 'factory_decals', variants: 2, weight: 3, rotate: true },
    { type: 'f_glove', tex: 'factory_decals', variants: 2, weight: 1.2, rotate: true },
    { type: 'f_crack', tex: 'factory_decals', variants: 3, weight: 5, rotate: true },
    { type: 'f_drain', tex: 'factory_decals', variants: 1, weight: 1.5, rotate: false, zones: ['aisle', 'docks'] }
  ],
  clusterCenters: ['oil', 'f_cardboard', 'f_film', 'f_splinters', 'f_crack'],
  clusterSatellites: ['f_label', 'f_tape', 'f_strap', 'f_splinters', 'papers', 'f_bolts']
};
