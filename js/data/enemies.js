// @ts-nocheck
// Tabla de aparición de enemigos y valor de la XP.

export function getXpValueByTier(tier, baseEnemyXp) {
  const base = Math.max(6, Math.round((Number(baseEnemyXp) || 5) * 1.35));
  if (tier === 'red') return Math.max(30, Math.round(base * 4.2));
  if (tier === 'blue') return Math.max(14, Math.round(base * 2.0));
  return base;
}

// Enemigos normales por tramo de tiempo (segundos). Dentro de cada tramo se tira un número
// aleatorio y se elige la primera entrada con roll < upTo. key 'cat' = gato naranja o gris al azar.
// hp es la vida base: se multiplica por la dificultad (1 + t/270) y por hpScale.
export const ENEMY_SPAWN_TABLE = [
  {
    until: 60,
    entries: [
      { upTo: 0.55, key: 'cat', radius: 9, speed: 74, hp: 15, damage: 6, xp: 4, facingLeftByDefault: true },
      { upTo: Infinity, key: 'mutantRat', radius: 10, speed: 68, hp: 20, damage: 7, xp: 5, facingLeftByDefault: true }
    ]
  },
  {
    until: 160,
    entries: [
      { upTo: 0.28, key: 'cat', radius: 9, speed: 78, hp: 17, damage: 7, xp: 5, facingLeftByDefault: true },
      { upTo: 0.52, key: 'mutantRat', radius: 10, speed: 72, hp: 23, damage: 8, xp: 5, facingLeftByDefault: true },
      { upTo: 0.78, key: 'crow', radius: 10, speed: 90, hp: 22, damage: 8, xp: 6, facingLeftByDefault: true },
      { upTo: Infinity, key: 'thief', radius: 11, speed: 64, hp: 32, damage: 10, xp: 7, facingLeftByDefault: false }
    ]
  },
  {
    until: 270,
    entries: [
      { upTo: 0.16, key: 'cat', radius: 9, speed: 82, hp: 19, damage: 7, xp: 5, facingLeftByDefault: true },
      { upTo: 0.32, key: 'mutantRat', radius: 10, speed: 76, hp: 26, damage: 9, xp: 6, facingLeftByDefault: true },
      { upTo: 0.52, key: 'crow', radius: 10, speed: 94, hp: 26, damage: 9, xp: 7, facingLeftByDefault: true },
      { upTo: 0.70, key: 'thief', radius: 11, speed: 66, hp: 36, damage: 11, xp: 8, facingLeftByDefault: false },
      { upTo: 0.86, key: 'logistics', radius: 12, speed: 50, hp: 52, damage: 13, xp: 10, facingLeftByDefault: false },
      { upTo: Infinity, key: 'forklift', radius: 14, scale: 2, speed: 92, hp: 96, damage: 18, xp: 15, facingLeftByDefault: true }
    ]
  },
  {
    until: Infinity,
    entries: [
      { upTo: 0.12, key: 'cat', radius: 9, speed: 85, hp: 21, damage: 8, xp: 5, facingLeftByDefault: true },
      { upTo: 0.24, key: 'mutantRat', radius: 10, speed: 80, hp: 30, damage: 9, xp: 6, facingLeftByDefault: true },
      { upTo: 0.40, key: 'crow', radius: 10, speed: 98, hp: 30, damage: 10, xp: 7, facingLeftByDefault: true },
      { upTo: 0.54, key: 'thief', radius: 11, speed: 68, hp: 38, damage: 11, xp: 8, facingLeftByDefault: false },
      { upTo: 0.68, key: 'logistics', radius: 12, speed: 52, hp: 56, damage: 14, xp: 10, facingLeftByDefault: false },
      { upTo: 0.81, key: 'foreman', radius: 15, speed: 42, hp: 102, damage: 18, xp: 16, facingLeftByDefault: false },
      { upTo: 0.92, key: 'execSuit', radius: 14, speed: 48, hp: 155, damage: 22, xp: 22, facingLeftByDefault: false },
      { upTo: Infinity, key: 'forklift', radius: 14, scale: 2, speed: 96, hp: 136, damage: 21, xp: 18, facingLeftByDefault: true }
    ]
  }
];

// Enemigos que usan una imagen (hoja de sprites) en lugar del gráfico generado por código.
// Si la imagen no carga, se sigue usando el gráfico de textures.js con los valores de la tabla.
//   frameWidth/frameHeight: tamaño de cada frame en la hoja · frames: nº de frames de la animación
//   scale: escala del sprite · facingLeftByDefault: hacia dónde mira el dibujo original
//   radius / bodyOffset: círculo de colisión (en píxeles del frame, sin escalar)
//   frameRects: opcional, para hojas cuyos frames no están a distancias iguales: [x, y, ancho, alto]
//               de cada frame dentro de la imagen (sustituye a frameWidth/frameHeight).
//   outline: opcional (solo con frameRects), color de un reborde de 1 px que se añade al cargar,
//            para sprites oscuros que se pierden contra el fondo. Los frameRects y el bodyOffset
//            se siguen escribiendo con las medidas de la imagen original.
export const ENEMY_IMAGE_SPRITES = {
  // img/Enemies/carretilla.png mide 221x80: dibujos en x 0-107 y x 112-219.
  forklift: {
    sheetKey: 'forklift_sheet',
    path: 'img/Enemies/carretilla.png',
    frameRects: [[0, 0, 109, 80], [112, 0, 109, 80]],
    frames: 2,
    frameRate: 8,
    scale: 1,
    facingLeftByDefault: false,
    radius: 29,
    bodyOffset: [25, 19]
  },
  // img/Enemies/ladron.png mide 95x50 y sus dos dibujos no están a la misma distancia (x 1-37 y x 57-94),
  // así que se recortan a mano para que el personaje no "salte" al cambiar de frame.
  thief: {
    sheetKey: 'thief_sheet',
    path: 'img/Enemies/ladron.png',
    frameRects: [[0, 0, 39, 50], [56, 0, 39, 50]],
    frames: 2,
    frameRate: 7,
    scale: 1,
    facingLeftByDefault: false,
    radius: 12,
    bodyOffset: [8, 22]
  },
  // img/Enemies/logistica_1.png mide 76x50: dibujos en x 1-33 y x 41-74.
  logistics: {
    sheetKey: 'logistics_sheet',
    path: 'img/Enemies/logistica_1.png',
    frameRects: [[0, 0, 36, 50], [40, 0, 36, 50]],
    frames: 2,
    frameRate: 6,
    scale: 1,
    facingLeftByDefault: false,
    radius: 12,
    bodyOffset: [6, 22]
  },
  // Capataz (la versión fuerte de logística). img/Enemies/logistica_2.png mide 127x70: dibujos en x 1-58 y
  // x 72-125. El segundo está desplazado 67 px respecto al primero (casco, torso y caja coinciden),
  // así que los frames de 60x70 empiezan en x 0 y x 67 para que el personaje no "salte" al andar.
  foreman: {
    sheetKey: 'foreman_sheet',
    path: 'img/Enemies/logistica_2.png',
    frameRects: [[0, 0, 60, 70], [67, 0, 60, 70]],
    frames: 2,
    frameRate: 5,
    scale: 1,
    facingLeftByDefault: false,
    radius: 19,
    bodyOffset: [9, 28]
  },
  // img/Enemies/cuervo.png mide 60x30: dibujos en x 0-25 y x 32-59.
  crow: {
    sheetKey: 'crow_sheet',
    path: 'img/Enemies/cuervo.png',
    frameRects: [[0, 0, 28, 30], [32, 0, 28, 30]],
    outline: 'rgba(170, 178, 192, 0.9)',
    frames: 2,
    frameRate: 10,
    scale: 1,
    facingLeftByDefault: false,
    radius: 10,
    bodyOffset: [4, 5]
  },
  // img/Enemies/rat.png mide 74x20: dibujos en x 0-35 y x 40-72. Se alinean por el borde derecho (la cabeza).
  mutantRat: {
    sheetKey: 'rat_sheet',
    path: 'img/Enemies/rat.png',
    frameRects: [[0, 0, 36, 20], [37, 0, 36, 20]],
    frames: 2,
    frameRate: 10,
    scale: 1,
    facingLeftByDefault: false,
    radius: 9,
    bodyOffset: [9, 1]
  },
  // Hombre trajeado. img/Enemies/trajeado.png mide 91x52: dibujos en x 0-42 y x 50-88; la cabeza está en
  // x 26 y x 76, así que el segundo recorte empieza en x 49 para que no "salte" al andar.
  execSuit: {
    sheetKey: 'suit_sheet',
    path: 'img/Enemies/trajeado.png',
    frameRects: [[0, 0, 43, 52], [49, 0, 43, 52]],
    frames: 2,
    frameRate: 5,
    scale: 1,
    facingLeftByDefault: false,
    radius: 14,
    bodyOffset: [8, 20]
  }
};

export function pickEnemySpawnConfig(elapsedTime, roll) {
  const bracket = ENEMY_SPAWN_TABLE.find(b => elapsedTime < b.until) || ENEMY_SPAWN_TABLE[ENEMY_SPAWN_TABLE.length - 1];
  const entry = bracket.entries.find(e => roll < e.upTo) || bracket.entries[bracket.entries.length - 1];
  const key = entry.key === 'cat' ? (Math.random() > 0.45 ? 'catOrange' : 'catGray') : entry.key;
  return { ...entry, key, scale: entry.scale || 1 };
}
