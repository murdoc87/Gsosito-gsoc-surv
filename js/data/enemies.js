// @ts-nocheck
// Tabla de aparición de enemigos y valor de la XP.

export function getXpValueByTier(tier, baseEnemyXp) {
  const base = Math.max(6, Math.round((Number(baseEnemyXp) || 5) * 1.35));
  if (tier === 'red') return Math.max(30, Math.round(base * 4.2));
  if (tier === 'blue') return Math.max(14, Math.round(base * 2.0));
  return base;
}

// ENEMIGOS NORMALES: estadísticas de cada tipo (en un solo sitio).
//   speed  velocidad (el jugador va a 100 de base: ningún enemigo normal debe superarla, o no se
//          puede escapar corriendo) · hp: vida base · damage: daño por contacto
//   xp     experiencia base · radius: círculo de colisión (si no tiene imagen propia)
//   scale  tamaño del gráfico generado · facingLeftByDefault: hacia dónde mira el dibujo
// La vida se multiplica por la dificultad del momento (1 + t/270) y por el hpScale de cada aparición,
// así que un gato del minuto 10 es mucho más duro que uno del minuto 1.
// 'cat' sale como gato naranja o gris al azar.
export const ENEMY_TYPES = {
  cat:       { speed: 72, hp: 15, damage: 6, xp: 4, radius: 9, facingLeftByDefault: true },   // lento y blando
  mutantRat: { speed: 86, hp: 13, damage: 7, xp: 5, radius: 10, facingLeftByDefault: true },  // rápida y frágil
  // Rata de la nave (turno de tarde): la misma rata que la del día, con su propio dibujo (rat_2.png).
  rat2:      { speed: 86, hp: 13, damage: 7, xp: 5, radius: 10, facingLeftByDefault: true },
  // Otra rata del turno de tarde (rat_1.png): sale junto a la de siempre para dar variedad. Igual de dura.
  rat1:      { speed: 86, hp: 13, damage: 7, xp: 5, radius: 10, facingLeftByDefault: true },
  crow:      { speed: 92, hp: 18, damage: 7, xp: 6, radius: 10, facingLeftByDefault: true },  // la más rápida (y frágil)
  // Águila (turno de tarde, eagle.png): sustituye al cuervo en la nave. Mismas estadísticas.
  eagle:     { speed: 92, hp: 18, damage: 7, xp: 6, radius: 10, facingLeftByDefault: true },
  thief:     { speed: 66, hp: 36, damage: 9, xp: 8, radius: 11, facingLeftByDefault: false }, // aguanta más
  logistics: { speed: 52, hp: 58, damage: 14, xp: 10, radius: 12, facingLeftByDefault: false },// tanque lento
  forklift:  { speed: 88, hp: 100, damage: 18, xp: 17, radius: 14, scale: 2, facingLeftByDefault: true }, // rápida y dura
  foreman:   { speed: 44, hp: 120, damage: 19, xp: 17, radius: 15, facingLeftByDefault: false },// muy duro
  execSuit:  { speed: 50, hp: 170, damage: 23, xp: 23, radius: 14, facingLeftByDefault: false }, // el más duro
  // Personal de limpieza (turno de tarde): lento, aguanta algo y va fregando: deja un rastro de agua
  // que ralentiza al jugador (waterTrail, ver abajo y scenes/systems/waterTrail.js).
  cleaner:   { speed: 58, hp: 40, damage: 10, xp: 9, radius: 12, facingLeftByDefault: false, waterTrail: true }
};

// RASTRO DE AGUA del personal de limpieza (scenes/systems/waterTrail.js):
//   every      cada cuántos px recorridos deja un charco
//   length     largo máximo del rastro (px): los charcos más antiguos se van secando
//   life       segundos que dura un charco como mucho (aunque el limpiador muera, se secan solos)
//   radius     radio del charco que ralentiza (px)
//   slowMult   velocidad del jugador mientras pisa agua (0,55 = va al 55 %)
export const WATER_TRAIL = { every: 14, length: 220, life: 6, radius: 13, slowMult: 0.55 };

// Las OLEADAS (qué enemigos salen en cada momento) están en el guion de cada turno: js/data/shifts/.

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
  // Rata de la nave (turno de tarde). img/Enemies/rat_2.png mide 144x40 (antes 97x26): dibujos en
  // x 0-68 y x 78-143. Se alinean por el borde derecho (la cabeza): frames de 69x40 en x 0 y x 75.
  rat2: {
    sheetKey: 'rat2_sheet',
    path: 'img/Enemies/rat_2.png',
    frameRects: [[0, 0, 69, 40], [75, 0, 69, 40]],
    frames: 2,
    frameRate: 10,
    scale: 1,
    facingLeftByDefault: false,
    radius: 15,
    bodyOffset: [19, 9]
  },
  // Otra rata del turno de tarde. img/Enemies/rat_1.png mide 90x25: dibujos en x 0-42 y x 48-89.
  // Se alinean por el borde derecho (la cabeza): frames de 43x25 en x 0 y x 47.
  rat1: {
    sheetKey: 'rat1_sheet',
    path: 'img/Enemies/rat_1.png',
    frameRects: [[0, 0, 43, 25], [47, 0, 43, 25]],
    frames: 2,
    frameRate: 10,
    scale: 1,
    facingLeftByDefault: false,
    radius: 10,
    bodyOffset: [11, 5]
  },
  // Águila (turno de tarde, en lugar del cuervo). img/Enemies/eagle.png mide 80x40: dibujos en
  // x 1-32 y x 45-79, mirando a la derecha. Se alinean por el pico: frames de 34x40 en x 0 y x 46.
  eagle: {
    sheetKey: 'eagle_sheet',
    path: 'img/Enemies/eagle.png',
    frameRects: [[0, 0, 34, 40], [46, 0, 34, 40]],
    frames: 2,
    frameRate: 10,
    scale: 1,
    facingLeftByDefault: false,
    radius: 12,
    bodyOffset: [7, 14]
  },
  // Personal de limpieza. img/Enemies/limpieza.png mide 87x46: dibujos en x 3-40 y x 48-84; el
  // cuerpo está 44 px más a la derecha en el segundo, así que los frames de 43x46 empiezan en x 0 y x 44.
  cleaner: {
    sheetKey: 'cleaner_sheet',
    path: 'img/Enemies/limpieza.png',
    frameRects: [[0, 0, 43, 46], [44, 0, 43, 46]],
    frames: 2,
    frameRate: 5,
    scale: 1,
    facingLeftByDefault: false,
    radius: 12,
    bodyOffset: [8, 20]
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

// waves: las oleadas del turno (shift.waves).
export function pickEnemySpawnConfig(waves, elapsedTime, roll) {
  const wave = waves.find(w => elapsedTime < w.until) || waves[waves.length - 1];
  const entries = Object.entries(wave.mix);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let r = roll * total;
  let typeId = entries[entries.length - 1][0];
  for (const [id, w] of entries) {
    r -= w;
    if (r < 0) { typeId = id; break; }
  }
  const type = ENEMY_TYPES[typeId];
  const key = typeId === 'cat' ? (Math.random() > 0.45 ? 'catOrange' : 'catGray') : typeId;
  return { ...type, key, scale: type.scale || 1 };
}
