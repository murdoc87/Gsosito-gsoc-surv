// @ts-nocheck
// Suelo del mapa exterior: una base muy tranquila que se repite + detalles sueltos repartidos al azar.
// La base no tiene nada llamativo (así no se nota que se repite) y los detalles van cada uno en un
// sitio distinto (así no forman patrón). Texturas: js/floorTextures.js · reparto: scenes/systems/floor.js.

export const FLOOR = {
  // Imagen propia para la base (se repite en mosaico). null = se genera en pixel art (base*).
  // Para volver al suelo antiguo: baseImage: 'img/World/block.png'.
  baseImage: null,

  // Base generada: asfalto de carretera. Un gris uniforme (el betún) salpicado del árido: muchas
  // piedrecitas de 1 px claras y oscuras y alguna algo mayor con su sombra. Muy poca variación a gran
  // escala (antes había "nubes" que lo hacían parecer sucio).
  baseSize: 256,
  // Algo más oscuro que las aceras (cityTextures.js) para que la calzada se reconozca al momento.
  baseColor: '#3f4247',
  baseWear: 2,                                        // variación suave de tono (en niveles de color)
  aggregateLight: ['#4c4f55', '#52555c', '#585b62'], // piedrecitas claras
  aggregateLightChance: 0.11,
  aggregateDark: ['#36383c', '#333438'],              // betún más oscuro
  aggregateDarkChance: 0.12,
  stoneColors: ['#6c6f77', '#73767e', '#6d675e'],     // piedras de 2 px (alguna más cálida)
  stoneChance: 0.006,

  // Ciudad: cuadrícula de calles (centro de cada calle cada `block` px, empezando en originX/originY)
  // con aceras y bordillos, doble línea amarilla con captafaros, líneas blancas de borde, pasos de
  // cebra en todos los cruces y, en algunos, STOP o ceda el paso. Cada manzana es de un tipo:
  //   plaza (plazaChance): zona peatonal adoquinada
  //   aparcamiento (parkingChance): asfalto con filas de plazas pintadas (único sitio con marcas
  //     de aparcamiento y flechas fuera de la calzada)
  //   solar (el resto): tierra y grava, sin asfalto
  // El jugador empieza en (0, 0), dentro de una manzana.
  city: {
    enabled: true,
    block: 1408,
    roadHalf: 64,        // media calzada (dos carriles de 64 px)
    sidewalk: 48,        // ancho de las aceras
    originX: 560,
    originY: 420,
    plazaChance: 0.3,
    parkingChance: 0.2,
    parkingBayWidth: 44,  // ancho de cada plaza de aparcamiento
    parkingBayDepth: 72,  // fondo de cada plaza (largo de las rayas)
    stopChance: 0.45,    // en cada llegada a un cruce: STOP...
    yieldChance: 0.25,   // ...o ceda el paso (si no, solo paso de cebra)
    studSpacing: 96      // captafaros de la línea central
  },

  // Reparto de detalles: el mapa se divide en trozos de chunkSize x chunkSize; cada trozo tiene una
  // cuadrícula de grid x grid huecos y en cada hueco hay un detalle con probabilidad fillChance.
  chunkSize: 512,
  grid: 5,
  fillChance: 0.75,
  // Probabilidad de que un hueco tenga un "grupito" (un bache o grieta con cosas alrededor).
  clusterChance: 0.2,

  // Tipos de detalle. weight: frecuencia relativa · variants: dibujos distintos generados ·
  // rotate: si se puede girar 90/180/270 (los hierbajos y lo que tiene luz de arriba, no) ·
  // zones: dónde puede ir ('road' calzada, 'sidewalk' acera, 'plaza' zona peatonal,
  // 'parking' aparcamiento, 'lot' solar de tierra).
  // Sin zones, va en cualquier sitio.
  decals: [
    { type: 'gravel', weight: 16, variants: 3, rotate: true },
    { type: 'crack', weight: 15, variants: 4, rotate: true, zones: ['road', 'parking'] },
    { type: 'sealcrack', weight: 10, variants: 3, rotate: true, zones: ['road', 'parking'] },
    { type: 'weeds', weight: 12, variants: 3, rotate: false },
    { type: 'dirt', weight: 11, variants: 4, rotate: false, zones: ['lot', 'plaza', 'parking'] },
    { type: 'patch', weight: 9, variants: 4, rotate: false, zones: ['road', 'parking'] },
    { type: 'debris', weight: 9, variants: 5, rotate: true },
    { type: 'papers', weight: 7, variants: 3, rotate: true },
    { type: 'leaves', weight: 7, variants: 3, rotate: true },
    { type: 'dust', weight: 6, variants: 3, rotate: true },
    { type: 'oil', weight: 5, variants: 2, rotate: true, zones: ['road', 'parking'] },
    { type: 'puddle', weight: 4, variants: 2, rotate: false },
    { type: 'tire', weight: 5, variants: 2, rotate: true, zones: ['road', 'parking'] },
    { type: 'drain', weight: 2, variants: 1, rotate: false, zones: ['road', 'parking'] },
    { type: 'paint', weight: 2.5, variants: 2, rotate: true, zones: ['parking'] },
    { type: 'parking', weight: 3, variants: 2, rotate: true, zones: ['parking'] },
    { type: 'arrow', weight: 1.5, variants: 1, rotate: true, zones: ['parking'] },
    { type: 'manhole', weight: 1.5, variants: 1, rotate: false, zones: ['road', 'parking'] }
  ],

  // Grupitos: un detalle central y 2-3 pequeños alrededor.
  clusterCenters: ['patch', 'crack', 'oil', 'dirt', 'sealcrack', 'gravel'],
  clusterSatellites: ['papers', 'weeds', 'gravel', 'debris', 'leaves']
};
