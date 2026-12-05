// @ts-nocheck
// Gráficos de la NAVE LOGÍSTICA (turno de tarde), generados en pixel art. Configuración en
// data/factory.js. Hay cuatro grupos:
//   · buildFactoryBaseTexture  'floor_base_factory': hormigón pulido que se repite sin costuras.
//   · getFactoryArt            marcas pintadas del suelo (pasillos, pasarelas, rayados, huecos de
//                              palé, textos...). Son canvas sueltos: scenes/systems/factoryFloor.js
//                              los pinta en el lienzo de cada trozo, como la ciudad.
//   · buildFactoryDecalTexture 'factory_decals': detalles sueltos (cartones, film, flejes...).
//   · buildFactoryPropTextures obstáculos (estanterías, cintas, carretillas...) como texturas de
//                              Phaser. Su caja de colisión está en FACTORY_PROPS.
import { FACTORY } from './data/factory.js?v=123';
import { makeRng } from './floorTextures.js?v=123';

const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const between = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));

function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return { c, g };
}

function px(g, x, y, col) {
  g.fillStyle = col;
  g.fillRect(x, y, 1, 1);
}

function rect(g, x, y, w, h, col) {
  g.fillStyle = col;
  g.fillRect(x, y, w, h);
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Gira un canvas 90° en el sentido de las agujas del reloj.
function rot90(src) {
  const { c, g } = newCanvas(src.height, src.width);
  g.translate(src.height, 0);
  g.rotate(Math.PI / 2);
  g.drawImage(src, 0, 0);
  return c;
}

// Añade una sombra (la silueta desplazada abajo a la derecha), para que los obstáculos "se
// levanten" del suelo. El canvas resultante es `off` px más grande.
function withShadow(src, off = 4, alpha = 0.38) {
  const sil = newCanvas(src.width, src.height);
  sil.g.drawImage(src, 0, 0);
  sil.g.globalCompositeOperation = 'source-in';
  sil.g.fillStyle = `rgba(10,12,16,${alpha})`;
  sil.g.fillRect(0, 0, src.width, src.height);
  const { c, g } = newCanvas(src.width + off, src.height + off);
  g.drawImage(sil.c, off, off);
  g.drawImage(src, 0, 0);
  return c;
}

// Ruido suave (rejilla de valores interpolada) que se repite cada `size` px.
function wrapNoise(rng, size, cells) {
  const lattice = Array.from({ length: cells * cells }, () => rng());
  const lat = (i, j) => lattice[((j % cells) + cells) % cells * cells + ((i % cells) + cells) % cells];
  const smooth = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = (x / size) * cells;
    const fy = (y / size) * cells;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = smooth(fx - i);
    const ty = smooth(fy - j);
    return (lat(i, j) * (1 - tx) + lat(i + 1, j) * tx) * (1 - ty) + (lat(i, j + 1) * (1 - tx) + lat(i + 1, j + 1) * tx) * ty;
  };
}

// ---------------------------------------------------------------------------------------------
// LETRAS (5x7) para los rótulos pintados en el suelo
// ---------------------------------------------------------------------------------------------
const FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  J: ['..###', '...#.', '...#.', '...#.', '#..#.', '#..#.', '.##..'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.###.', '#...#', '#....', '.###.', '....#', '#...#', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....']
};

const TEXT_CACHE = new Map();
// Rótulo pintado (con desgaste) a la escala dada. colors = [pintura, sombra de la pintura].
export function getFactoryText(str, scale = 2, colors = ['#d9dde2', '#a6abb2']) {
  const key = `${str}|${scale}|${colors[0]}`;
  if (TEXT_CACHE.has(key)) return TEXT_CACHE.get(key);
  const chars = [...str.toUpperCase()];
  const w = chars.length * 5 * scale + (chars.length - 1) * scale;
  const { c, g } = newCanvas(Math.max(1, w), 7 * scale);
  const rng = makeRng(str.length * 977 + scale * 31 + str.charCodeAt(0));
  chars.forEach((ch, i) => {
    const rows = FONT[ch] || FONT[' '];
    const ox = i * 6 * scale;
    rows.forEach((row, y) => {
      for (let x = 0; x < 5; x++) {
        if (row[x] !== '#') continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            if (rng() < 0.05) continue;
            px(g, ox + x * scale + sx, y * scale + sy, sy === scale - 1 && scale > 1 ? colors[1] : colors[0]);
          }
        }
      }
    });
  });
  TEXT_CACHE.set(key, c);
  return c;
}

// ---------------------------------------------------------------------------------------------
// SUELO BASE: hormigón pulido con resina gris. Manchas muy suaves de llana, árido fino, algún
// poro y juntas de corte cada jointEvery px (se repite sin costuras cada baseSize px).
// ---------------------------------------------------------------------------------------------
export function buildFactoryBaseTexture(scene) {
  if (scene.textures.exists('floor_base_factory')) return;
  const S = FACTORY.baseSize;
  const { c, g } = newCanvas(S, S);
  const rng = makeRng(0xFAC7);
  const image = g.createImageData(S, S);
  const d = image.data;
  const base = hexToRgb(FACTORY.baseColor);
  const lowNoise = wrapNoise(rng, S, 4);
  const midNoise = wrapNoise(rng, S, 16);
  const put = (x, y, rgb, add = 0) => {
    const k = ((((y % S) + S) % S) * S + (((x % S) + S) % S)) * 4;
    d[k] = Math.max(0, Math.min(255, rgb[0] + add));
    d[k + 1] = Math.max(0, Math.min(255, rgb[1] + add));
    d[k + 2] = Math.max(0, Math.min(255, rgb[2] + add + 1));
    d[k + 3] = 255;
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let add = Math.round((lowNoise(x, y) - 0.5) * 8 + (midNoise(x, y) - 0.5) * 3);
      const r = rng();
      if (r < 0.06) add += 4;        // árido claro
      else if (r < 0.12) add -= 4;   // árido oscuro
      put(x, y, base, add);
    }
  }
  // Poros y pequeñas piedras pulidas
  for (let n = 0; n < 70; n++) {
    const x = Math.floor(rng() * S);
    const y = Math.floor(rng() * S);
    if (rng() < 0.5) put(x, y, base, -14);
    else { put(x, y, base, 12); put(x + 1, y + 1, base, -8); }
  }
  // Juntas de corte (oscura + borde claro)
  const J = FACTORY.jointEvery;
  for (let p = 0; p < S; p += J) {
    for (let i = 0; i < S; i++) {
      if (rng() > 0.04) { put(p, i, base, -17); put(i, p, base, -17); }
      put(p + 1, i, base, 6);
      put(i, p + 1, base, 6);
    }
  }
  g.putImageData(image, 0, 0);
  scene.textures.addCanvas('floor_base_factory', c);
}

// ---------------------------------------------------------------------------------------------
// MARCAS DEL SUELO
// ---------------------------------------------------------------------------------------------
const YELLOW = '#d9a21f';
const YELLOW_SHADE = '#a87b17';
const WHITE = '#cfd3d8';
const WHITE_SHADE = '#9ea3aa';
const BLUE = '#2f56b4';          // resina azul de los pasillos de carretillas
const WALK_YELLOW = '#d9ab22';   // pasarela peatonal
export const STENCIL_DARK = ['#3a3b3e', '#2a2b2e']; // rótulos sobre la pasarela amarilla

function speckleTile(size, baseCols, speckCols, speckChance, seed) {
  const rng = makeRng(seed);
  const { c, g } = newCanvas(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      px(g, x, y, rng() < speckChance ? pick(rng, speckCols) : pick(rng, baseCols));
    }
  }
  return c;
}

function lineTile(len, rows, horizontal, seed, wear = 0.1) {
  const rng = makeRng(seed);
  const thick = rows.length;
  const { c, g } = newCanvas(horizontal ? len : thick, horizontal ? thick : len);
  for (let i = 0; i < len; i++) {
    for (let r = 0; r < thick; r++) {
      const col = rows[r];
      if (!col || rng() < wear) continue;
      if (horizontal) px(g, i, r, col); else px(g, r, i, col);
    }
  }
  return c;
}

// Rayado amarillo y negro a 45° (se repite sin costuras cada 16 px).
function hatchTile(seed, a = YELLOW, b = '#26272a') {
  const rng = makeRng(seed);
  const { c, g } = newCanvas(16, 16);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const band = ((x + y) % 16) < 8;
      let col = band ? a : b;
      if (band && rng() < 0.1) col = YELLOW_SHADE;
      if (!band && rng() < 0.08) col = '#34363a';
      px(g, x, y, col);
    }
  }
  return c;
}

let ART = null;

function buildArt() {
  const F = FACTORY;
  const AH = F.aisleHalf;
  const art = {};

  // Pasillo de carretillas: resina azul (como en las naves de prensas), con motas y desgaste.
  art.aisle = speckleTile(64, [BLUE, '#3058b6', '#2d53ae', '#2f55b2'], ['#3b64c2', '#26499c', '#4a6fc4'], 0.06, 101);
  // Pasarela peatonal amarilla.
  art.walk = speckleTile(32, [WALK_YELLOW, '#dbad25', '#d6a820'], ['#e6bd3e', '#b88e18'], 0.06, 102);
  // Alfombrilla antifatiga (goma negra con tacos).
  {
    const { c, g } = newCanvas(8, 8);
    rect(g, 0, 0, 8, 8, '#2a2c2f');
    rect(g, 1, 1, 2, 2, '#3a3d42'); rect(g, 5, 5, 2, 2, '#3a3d42');
    px(g, 1, 1, '#44474c'); px(g, 5, 5, '#44474c');
    art.mat = c;
  }
  art.hatch = hatchTile(103);

  // Líneas: blanca gruesa (borde del pasillo azul), amarilla fina (borde de módulo) y blanca
  // (borde de la pasarela).
  const W5 = [WHITE, WHITE, WHITE, WHITE, WHITE_SHADE];
  art.edgeH = lineTile(64, W5, true, 110);
  art.edgeV = lineTile(64, W5, false, 111);
  const Y3 = [YELLOW, YELLOW, YELLOW_SHADE];
  art.yellowThinH = lineTile(64, Y3, true, 112, 0.14);
  art.yellowThinV = lineTile(64, Y3, false, 113, 0.14);
  const W3 = [WHITE, WHITE, WHITE_SHADE];
  art.whiteH = lineTile(64, W3, true, 114);
  art.whiteV = lineTile(64, W3, false, 115);
  art.dash = lineTile(32, W3, true, 116, 0.15); // trozo de la línea discontinua (horizontal)

  // Paso de peatones de la pasarela al cruzar un pasillo: bandas blancas sobre el azul.
  {
    const { c, g } = newCanvas(16, 16);
    const rng = makeRng(117);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(g, x, y, x < 8 ? (rng() < 0.12 ? WHITE_SHADE : WHITE) : BLUE);
    art.zebraBars = c;       // bandas verticales (pasarela horizontal)
    art.zebraRows = rot90(c); // bandas horizontales (pasarela vertical)
  }

  // Flecha de sentido (apunta hacia arriba; se gira).
  {
    const { c, g } = newCanvas(22, 46);
    const rng = makeRng(118);
    for (let y = 0; y < 46; y++) {
      for (let x = 0; x < 22; x++) {
        const head = y < 18 && Math.abs(x - 10.5) <= (y * 0.62);
        const stem = y >= 18 && x >= 7 && x <= 14;
        if ((head || stem) && rng() > 0.12) px(g, x, y, y === 45 || (head && Math.abs(x - 10.5) > y * 0.62 - 1.2) ? WHITE_SHADE : WHITE);
      }
    }
    art.arrow = c;
  }

  // Huellas de la pasarela (pareja de suelas, apuntando a la derecha; se gira).
  {
    const { c, g } = newCanvas(22, 16);
    const sole = (ox, oy) => {
      [[1, 0, 6], [0, 1, 8], [0, 2, 8], [1, 3, 6], [3, 4, 2], [2, 5, 4], [2, 6, 4]].forEach(([x, y, w]) => rect(g, ox + y, oy + x, 1, w, STENCIL_DARK[0]));
    };
    sole(1, 0);
    sole(12, 7);
    art.feet = c;
  }

  // Cruce de pasillos: caja blanca con borde y aspas en diagonal sobre el azul.
  {
    const S = 2 * AH - 12;
    const { c, g } = newCanvas(S, S);
    const rng = makeRng(119);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const edge = x < 4 || y < 4 || x >= S - 4 || y >= S - 4;
        const d1 = ((x + y) % 26) < 3;
        const d2 = ((x - y + 1040) % 26) < 3;
        if ((edge || d1 || d2) && rng() > 0.13) px(g, x, y, edge && (y === S - 1 || x === S - 1) ? WHITE_SHADE : WHITE);
      }
    }
    art.junction = c;
  }

  // Hueco de palé: esquinas amarillas en L.
  {
    const w = 62;
    const h = 54;
    const { c, g } = newCanvas(w, h);
    const L = 13;
    [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]].forEach(([x, y, sx, sy]) => {
      const x0 = sx > 0 ? x : x - 3;
      const y0 = sy > 0 ? y : y - 3;
      rect(g, sx > 0 ? x : x - L, y0, L, 3, YELLOW);
      rect(g, x0, sy > 0 ? y : y - L, 3, L, YELLOW);
    });
    art.bay = c;
  }

  // Plaza de carretilla en la zona de carga: rectángulo blanco con rayo amarillo.
  {
    const w = 84;
    const h = 132;
    const { c, g } = newCanvas(w, h);
    const rng = makeRng(120);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if ((x < 3 || x >= w - 3 || y >= h - 3) && rng() > 0.12) px(g, x, y, WHITE);
      }
    }
    const bolt = [[6, 0, 8], [5, 1, 7], [4, 2, 6], [3, 3, 5], [2, 4, 4], [1, 5, 11], [6, 6, 5], [5, 7, 4], [4, 8, 3], [3, 9, 2]];
    bolt.forEach(([x, y, len]) => rect(g, 26 + x * 3, 46 + y * 4, (len - x + 1) * 2, 4, YELLOW));
    art.spot = c;
  }

  // Rampa niveladora del muelle (chapa lagrimada con labio rayado).
  {
    const w = 92;
    const h = 46;
    const { c, g } = newCanvas(w, h);
    rect(g, 0, 0, w, h, '#7b8087');
    for (let y = 2; y < h - 8; y += 5) {
      for (let x = 2 + ((y / 5) % 2) * 3; x < w - 2; x += 6) { rect(g, x, y, 3, 1, '#9aa0a7'); px(g, x + 1, y + 1, '#5d6268'); }
    }
    rect(g, 0, 0, w, 1, '#a3a9b0');
    rect(g, 0, h - 1, w, 1, '#4b4f55');
    const hz = hatchTile(121);
    g.save();
    g.fillStyle = g.createPattern(hz, 'repeat');
    g.fillRect(0, h - 8, w, 7);
    g.restore();
    art.dockPlate = c;
  }

  // Rejilla de desagüe lineal (para los muelles).
  {
    const { c, g } = newCanvas(64, 10);
    rect(g, 0, 0, 64, 10, '#3a3d41');
    for (let x = 2; x < 62; x += 4) rect(g, x, 2, 2, 6, '#1c1e21');
    rect(g, 0, 0, 64, 1, '#6c7177');
    art.channel = c;
  }
  return art;
}

export function getFactoryArt() {
  if (!ART) ART = buildArt();
  return ART;
}

// ---------------------------------------------------------------------------------------------
// DETALLES SUELTOS
// ---------------------------------------------------------------------------------------------
const DECAL_GEN = {
  // Marca negra de goma de rueda de carretilla (arco).
  f_scuff(rng) {
    const { c, g } = newCanvas(40, 30);
    const r = between(rng, 14, 26);
    const a0 = rng() * Math.PI * 2;
    const span = 0.6 + rng() * 1.1;
    const cx = 20 + Math.cos(a0 + Math.PI) * r * 0.5;
    const cy = 15 + Math.sin(a0 + Math.PI) * r * 0.5;
    for (let t = 0; t < span; t += 0.02) {
      const x = Math.round(cx + Math.cos(a0 + t) * r);
      const y = Math.round(cy + Math.sin(a0 + t) * r * 0.7);
      if (x < 0 || y < 0 || x >= 40 || y >= 30) continue;
      if (rng() < 0.85) px(g, x, y, 'rgba(22,23,26,0.55)');
      if (rng() < 0.5) px(g, x, y + 1, 'rgba(22,23,26,0.3)');
    }
    return c;
  },

  // Trozo de cartón aplastado con pliegue y algo de cinta.
  f_cardboard(rng, v) {
    const w = between(rng, 14, 24);
    const h = between(rng, 10, 16);
    const { c, g } = newCanvas(w + 2, h + 2);
    const base = pick(rng, ['#a8834f', '#b08b56', '#9c7846']);
    rect(g, 1, 1, w, h, 'rgba(0,0,0,0.25)');
    rect(g, 0, 0, w, h, base);
    rect(g, 0, 0, w, 1, '#c29c64');
    rect(g, 0, h - 1, w, 1, '#7d5f37');
    // Esquina doblada
    if (v % 2 === 0) { for (let i = 0; i < 4; i++) rect(g, w - 4 + i, 0, 4 - i, 1, '#00000000'); for (let i = 0; i < 4; i++) g.clearRect(w - 4 + i, i, 4 - i, 1); }
    // Pliegue
    const fx = between(rng, 4, w - 4);
    rect(g, fx, 0, 1, h, '#8a6a3e');
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (rng() < 0.05) px(g, x, y, '#94703f');
    if (v > 1) rect(g, between(rng, 1, w - 6), between(rng, 1, h - 4), 5, 3, '#d8c79a');
    return c;
  },

  // Film estirable arrugado (casi transparente, con brillos).
  f_film(rng) {
    const { c, g } = newCanvas(26, 20);
    for (let i = 0; i < 70; i++) {
      const x = 13 + Math.round((rng() - 0.5) * 22 * rng());
      const y = 10 + Math.round((rng() - 0.5) * 16 * rng());
      px(g, x, y, rng() < 0.3 ? 'rgba(235,245,250,0.55)' : 'rgba(190,210,220,0.3)');
    }
    for (let i = 0; i < 6; i++) {
      const x = between(rng, 4, 20);
      const y = between(rng, 3, 15);
      rect(g, x, y, between(rng, 2, 5), 1, 'rgba(245,250,255,0.6)');
    }
    return c;
  },

  // Fleje de plástico cortado (azul o negro) que se riza.
  f_strap(rng) {
    const { c, g } = newCanvas(36, 24);
    const col = pick(rng, ['#2f5fa8', '#1f2328', '#c2410c']);
    let x = 2;
    let y = between(rng, 6, 18);
    let a = (rng() - 0.5) * 0.6;
    for (let i = 0; i < 40; i++) {
      a += (rng() - 0.5) * 0.5;
      x += Math.cos(a);
      y += Math.sin(a);
      if (x < 1 || x > 34 || y < 1 || y > 22) break;
      px(g, Math.round(x), Math.round(y), col);
      px(g, Math.round(x), Math.round(y) + 1, 'rgba(0,0,0,0.3)');
    }
    // Hebilla
    rect(g, 2, Math.round(y) - 1, 3, 3, '#9aa0a7');
    return c;
  },

  // Etiqueta de envío arrancada (código de barras).
  f_label(rng) {
    const { c, g } = newCanvas(14, 10);
    rect(g, 1, 1, 12, 8, 'rgba(0,0,0,0.2)');
    rect(g, 0, 0, 12, 8, '#e5e7eb');
    for (let x = 1; x < 11; x++) if (rng() < 0.6) rect(g, x, 1, 1, 4, '#26282c');
    rect(g, 1, 6, between(rng, 4, 9), 1, '#6b7280');
    if (rng() < 0.5) g.clearRect(between(rng, 8, 11), 0, 4, 2);
    return c;
  },

  // Trozos de cinta adhesiva marrón.
  f_tape(rng) {
    const { c, g } = newCanvas(20, 14);
    for (let i = 0; i < 3; i++) {
      const x = between(rng, 0, 12);
      const y = between(rng, 0, 11);
      const w = between(rng, 4, 8);
      rect(g, x, y, w, 2, 'rgba(196,160,96,0.85)');
      px(g, x, y, 'rgba(230,205,150,0.9)');
    }
    return c;
  },

  // Astillas de palé.
  f_splinters(rng) {
    const { c, g } = newCanvas(28, 20);
    const n = between(rng, 3, 6);
    for (let i = 0; i < n; i++) {
      const x = between(rng, 1, 18);
      const y = between(rng, 1, 17);
      const len = between(rng, 3, 9);
      const vert = rng() < 0.4;
      const col = pick(rng, ['#a07a4a', '#b38a55', '#8a6a3e']);
      rect(g, x + 1, y + 1, vert ? 1 : len, vert ? len : 1, 'rgba(0,0,0,0.3)');
      rect(g, x, y, vert ? 2 : len, vert ? len : 2, col);
      px(g, x, y, '#c9a26c');
    }
    return c;
  },

  // Serrín.
  f_sawdust(rng) {
    const { c, g } = newCanvas(30, 20);
    for (let i = 0; i < 110; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng());
      const x = Math.round(15 + Math.cos(a) * d * 14);
      const y = Math.round(10 + Math.sin(a) * d * 9);
      px(g, x, y, pick(rng, ['rgba(201,162,108,0.8)', 'rgba(180,140,90,0.7)', 'rgba(220,190,140,0.6)']));
    }
    return c;
  },

  // Tornillos y tuercas sueltos.
  f_bolts(rng) {
    const { c, g } = newCanvas(18, 14);
    for (let i = 0; i < between(rng, 3, 5); i++) {
      const x = between(rng, 1, 14);
      const y = between(rng, 1, 10);
      if (rng() < 0.5) { rect(g, x, y, 3, 3, '#8b9096'); px(g, x + 1, y + 1, '#3b3f45'); }
      else { rect(g, x, y, 4, 1, '#9aa0a7'); px(g, x, y, '#c3c8ce'); }
      px(g, x + 1, y + 3, 'rgba(0,0,0,0.3)');
    }
    return c;
  },

  // Guante de trabajo perdido.
  f_glove(rng, v) {
    const { c, g } = newCanvas(16, 18);
    const col = v ? '#d97706' : '#9ca3af';
    const dark = v ? '#9a5405' : '#6b7280';
    rect(g, 4, 7, 8, 9, col);           // palma
    rect(g, 4, 15, 8, 2, '#4b5563');     // puño
    [[4, 1], [6, 0], [8, 0], [10, 2]].forEach(([x, y]) => rect(g, x, y, 2, 7 - y, col)); // dedos
    rect(g, 1, 8, 3, 2, col); rect(g, 0, 7, 2, 2, col); // pulgar
    rect(g, 4, 9, 8, 1, dark);
    px(g, 7, 12, dark);
    return c;
  },

  // Grieta fina de hormigón pulido.
  f_crack(rng) {
    const S = 44;
    const { c, g } = newCanvas(S, S);
    let x = between(rng, 2, 8);
    let y = between(rng, 10, 34);
    let a = (rng() - 0.5) * 0.8;
    for (let i = 0; i < 46; i++) {
      a += (rng() - 0.5) * 0.7;
      x += Math.cos(a);
      y += Math.sin(a);
      if (x < 1 || y < 1 || x > S - 2 || y > S - 2) break;
      px(g, Math.round(x), Math.round(y), 'rgba(30,32,36,0.7)');
      px(g, Math.round(x), Math.round(y) + 1, 'rgba(140,146,152,0.35)');
    }
    return c;
  },

  // Sumidero de rejilla.
  f_drain() {
    const { c, g } = newCanvas(22, 22);
    rect(g, 0, 0, 22, 22, '#3b3e43');
    rect(g, 1, 1, 20, 20, '#7d8288');
    for (let i = 3; i < 19; i += 3) rect(g, 3, i, 16, 2, '#1f2124');
    rect(g, 1, 1, 20, 1, '#a3a9b0');
    return c;
  }
};

export function buildFactoryDecalTexture(scene) {
  if (scene.textures.exists('factory_decals')) return scene.registry.get('factoryDecalFrames');
  const pieces = [];
  FACTORY.decals.forEach((d, ti) => {
    const gen = DECAL_GEN[d.type];
    if (!gen || d.tex !== 'factory_decals') return;
    for (let v = 0; v < (d.variants || 1); v++) {
      const rng = makeRng(0xF00D + ti * 131 + v * 7907);
      pieces.push({ name: `${d.type}_${v}`, type: d.type, canvas: gen(rng, v) });
    }
  });
  const ATLAS_W = 256;
  const PAD = 2;
  pieces.sort((a, b) => b.canvas.height - a.canvas.height);
  let x = 0;
  let y = 0;
  let rowH = 0;
  pieces.forEach(p => {
    if (x + p.canvas.width > ATLAS_W) { x = 0; y += rowH + PAD; rowH = 0; }
    p.x = x;
    p.y = y;
    x += p.canvas.width + PAD;
    rowH = Math.max(rowH, p.canvas.height);
  });
  const { c, g } = newCanvas(ATLAS_W, y + rowH);
  pieces.forEach(p => g.drawImage(p.canvas, p.x, p.y));
  const tex = scene.textures.addCanvas('factory_decals', c);
  const frames = {};
  pieces.forEach(p => {
    tex.add(p.name, 0, p.x, p.y, p.canvas.width, p.canvas.height);
    (frames[p.type] = frames[p.type] || []).push(p.name);
  });
  scene.registry.set('factoryDecalFrames', frames);
  return frames;
}

// ---------------------------------------------------------------------------------------------
// OBSTÁCULOS
// ---------------------------------------------------------------------------------------------
// Caja de colisión de cada obstáculo (w x h = tamaño del dibujo, sin la sombra). La textura es algo
// mayor por la sombra. box (opcional): colisión solo en una parte del dibujo { ox, oy, w, h }
// (p. ej. los brazos robóticos: solo choca la base, el brazo pasa por encima).
export const FACTORY_PROPS = {
  f_rack_h: { w: 192, h: 58 },
  f_rack_h_2: { w: 192, h: 58 },
  f_rack_v: { w: 58, h: 192 },
  f_rack_v_2: { w: 58, h: 192 },
  f_column: { w: 34, h: 34 },
  f_pallet_boxes: { w: 50, h: 42 },
  f_pallet_wrap: { w: 50, h: 42 },
  f_pallet_stack: { w: 50, h: 42 },
  f_rollcage: { w: 38, h: 46 },
  f_conveyor_h: { w: 160, h: 34 },
  f_conveyor_h_2: { w: 160, h: 34 },
  f_conveyor_v: { w: 34, h: 160 },
  f_conveyor_v_2: { w: 34, h: 160 },
  f_forklift_h: { w: 100, h: 50 },
  f_forklift_v: { w: 50, h: 100 },
  f_ibc: { w: 46, h: 46 },
  f_bollard: { w: 14, h: 14 },
  f_barrier_h: { w: 96, h: 12 },
  f_barrier_v: { w: 12, h: 96 },
  f_bale: { w: 54, h: 42 },
  f_wrapper: { w: 74, h: 74 },
  f_table: { w: 110, h: 48 },
  f_office: { w: 200, h: 124 },
  f_charger: { w: 34, h: 24 },
  f_die: { w: 70, h: 52 },
  f_die_2: { w: 70, h: 52 },
  f_die_3: { w: 70, h: 52 },
  f_stillage: { w: 56, h: 44 },
  f_press: { w: 180, h: 120 },
  f_press_v: { w: 120, h: 180 },
  prop_barrel: { w: 27, h: 32 },
  prop_barrel_2: { w: 27, h: 32 },
  prop_crate: { w: 48, h: 32 }
};

// Brazos robóticos: el dibujo base mira a la derecha (base a la izquierda, brazo hacia la derecha) y
// se gira para las otras orientaciones: _r derecha · _d abajo · _l izquierda · _u arriba.
// ROBOT_REACH: distancia del centro de la base al centro del dibujo (para colocarlos por la base).
export const ROBOT_REACH = 26;
const ROBOT_W = 100;
const ROBOT_H = 56;
const ROBOT_BOX = { ox: 2, oy: 6, w: 44, h: 44 };
const ROBOT_TURNS = { r: 0, d: 1, l: 2, u: 3 };
// Gira la caja (ox, oy, w, h) de un dibujo W x H un cuarto de vuelta en el sentido del reloj.
function rotBox(b, W, H) {
  return { ox: H - b.oy - b.h, oy: b.ox, w: b.h, h: b.w };
}
['f_robot', 'f_robot2'].forEach(base => {
  Object.entries(ROBOT_TURNS).forEach(([dir, turns]) => {
    let W = ROBOT_W;
    let H = ROBOT_H;
    let box = { ...ROBOT_BOX };
    for (let t = 0; t < turns; t++) { box = rotBox(box, W, H); [W, H] = [H, W]; }
    FACTORY_PROPS[`${base}_${dir}`] = { w: W, h: H, box };
  });
});


const WOOD = '#a07a4a';
const WOOD_DARK = '#6e5232';
const WOOD_LIGHT = '#bc9662';
const BOX = ['#b8915a', '#ad8752', '#c29b62', '#a57f4c'];

function drawBox(g, x, y, w, h, rng, col = null) {
  const base = col || pick(rng, BOX);
  rect(g, x, y, w, h, base);
  rect(g, x, y, w, 1, '#d1ad74');
  rect(g, x, y, 1, h, '#c9a56c');
  rect(g, x, y + h - 1, w, 1, '#6f5330');
  rect(g, x + w - 1, y, 1, h, '#7a5c36');
  // Cinta de cierre a lo largo
  if (w >= h) rect(g, x + 1, y + Math.floor(h / 2), w - 2, 1, '#d8c79a');
  else rect(g, x + Math.floor(w / 2), y + 1, 1, h - 2, '#d8c79a');
  if (rng() < 0.4 && w > 8 && h > 6) { rect(g, x + 2, y + 2, 4, 3, '#eef0f2'); px(g, x + 3, y + 3, '#555'); }
}

// Palé visto desde arriba (tablas) con su carga.
function drawPallet(g, x, y, w, h, rng, load) {
  rect(g, x, y, w, h, WOOD_DARK);
  for (let yy = y + 1; yy < y + h - 1; yy += 6) {
    rect(g, x + 1, yy, w - 2, 4, WOOD);
    rect(g, x + 1, yy, w - 2, 1, WOOD_LIGHT);
  }
  if (load === 'empty') {
    // Tacos de las esquinas
    [[x + 1, y + 1], [x + w - 6, y + 1], [x + 1, y + h - 6], [x + w - 6, y + h - 6]].forEach(([bx, by]) => rect(g, bx, by, 5, 5, '#8a6a3e'));
    return;
  }
  const m = 3;
  const ix = x + m;
  const iy = y + m;
  const iw = w - 2 * m;
  const ih = h - 2 * m;
  if (load === 'drums') {
    const r = Math.floor(Math.min(iw, ih) / 4) - 1;
    const col = pick(rng, ['#2f5fa8', '#1d4ed8', '#15803d']);
    [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].forEach(([fx, fy]) => {
      const cx = Math.round(ix + iw * fx);
      const cy = Math.round(iy + ih * fy);
      g.fillStyle = col; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#93c5fd'; g.fillRect(cx - 2, cy - r + 2, 2, 2);
      g.fillStyle = '#1e293b'; g.fillRect(cx + 1, cy + 1, 2, 2);
    });
    return;
  }
  if (load === 'sacks') {
    for (let r = 0; r < 2; r++) {
      for (let k = 0; k < 2; k++) {
        const sx = ix + k * Math.floor(iw / 2);
        const sy = iy + r * Math.floor(ih / 2);
        rect(g, sx + 1, sy + 1, Math.floor(iw / 2) - 2, Math.floor(ih / 2) - 2, '#e4e0d4');
        rect(g, sx + 1, sy + 1, Math.floor(iw / 2) - 2, 1, '#f5f3ec');
        rect(g, sx + 1, sy + Math.floor(ih / 2) - 2, Math.floor(iw / 2) - 2, 1, '#b9b4a6');
        rect(g, sx + 4, sy + 4, 5, 2, '#b91c1c');
      }
    }
    return;
  }
  // Cajas en rejilla
  const cols = iw > 40 ? 3 : 2;
  const rows = 2;
  const bw = Math.floor(iw / cols);
  const bh = Math.floor(ih / rows);
  const sameCol = rng() < 0.6 ? pick(rng, BOX) : null;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) drawBox(g, ix + k * bw, iy + r * bh, bw, bh, rng, sameCol);
  }
  if (load === 'wrap') {
    // Film: velo azulado con brillos en diagonal y bordes marcados.
    g.fillStyle = 'rgba(175,200,215,0.42)';
    g.fillRect(ix - 1, iy - 1, iw + 2, ih + 2);
    for (let k = -ih; k < iw; k += 9) {
      for (let t = 0; t < ih; t++) {
        const xx = ix + k + t;
        if (xx >= ix && xx < ix + iw) px(g, xx, iy + t, 'rgba(235,245,250,0.35)');
      }
    }
    rect(g, ix - 1, iy - 1, iw + 2, 1, 'rgba(240,248,252,0.7)');
    rect(g, ix - 1, iy + ih, iw + 2, 1, 'rgba(110,130,145,0.6)');
  }
}

function palletCanvas(seed, load) {
  const rng = makeRng(seed);
  const { c, g } = newCanvas(50, 42);
  drawPallet(g, 0, 0, 50, 42, rng, load);
  return c;
}

function palletStackCanvas() {
  const { c, g } = newCanvas(50, 42);
  const rng = makeRng(7);
  drawPallet(g, 0, 0, 50, 42, rng, 'empty');
  // Bordes de los palés de debajo asomando
  for (let i = 1; i <= 3; i++) rect(g, 0, 42 - i * 2, 50, 1, i % 2 ? '#5a4229' : '#7d5f37');
  return c;
}

// Estantería de palés (dos huecos de dos palés). Puntales azules, largueros naranjas y carga.
function rackCanvas(seed) {
  const rng = makeRng(seed);
  const W = 192;
  const H = 58;
  const { c, g } = newCanvas(W, H);
  // Sombra interior (bajo la estantería)
  rect(g, 0, 0, W, H, '#2c2f33');
  // Huecos: palés con carga (o vacíos)
  const bayW = 92;
  for (let b = 0; b < 2; b++) {
    for (let p = 0; p < 2; p++) {
      const x = 6 + b * (bayW + 2) + p * 44;
      if (rng() < 0.12) continue; // hueco vacío
      const load = pick(rng, ['boxes', 'boxes', 'wrap', 'wrap', 'drums', 'sacks']);
      drawPallet(g, x, 8, 42, 42, rng, load);
    }
  }
  // Largueros naranjas delante y detrás
  const beam = (y) => { rect(g, 0, y, W, 4, '#e0782a'); rect(g, 0, y, W, 1, '#f39a4e'); rect(g, 0, y + 3, W, 1, '#a8521a'); };
  beam(2);
  beam(H - 6);
  // Puntales azules (esquinas y centro) con sus placas
  [0, 94, W - 6].forEach(x => {
    [0, H - 8].forEach(y => {
      rect(g, x, y, 6, 8, '#2f5fa8');
      rect(g, x, y, 6, 1, '#4a7cc6');
      rect(g, x + 5, y, 1, 8, '#1f3f73');
      px(g, x + 2, y + 3, '#c9d5e6');
    });
    // Arriostramiento del bastidor (diagonales)
    for (let t = 8; t < H - 8; t++) px(g, x + 2 + ((t % 10) < 5 ? 1 : 0), t, '#3d6db4');
  });
  // Etiqueta de ubicación en el larguero
  [20, 64, 114, 158].forEach(x => rect(g, x, 3, 8, 2, '#f1f5f9'));
  return c;
}

function columnCanvas() {
  const { c, g } = newCanvas(34, 34);
  // Protector rayado amarillo y negro alrededor
  for (let y = 0; y < 34; y++) {
    for (let x = 0; x < 34; x++) {
      const ring = x < 5 || y < 5 || x >= 29 || y >= 29;
      if (!ring) continue;
      px(g, x, y, ((x + y) % 10) < 5 ? '#e8b923' : '#202124');
    }
  }
  rect(g, 5, 5, 24, 24, '#8d9196');
  rect(g, 5, 5, 24, 2, '#a9adb2');
  rect(g, 5, 5, 2, 24, '#a0a4a9');
  rect(g, 5, 27, 24, 2, '#6a6e73');
  rect(g, 27, 5, 2, 24, '#72767b');
  const rng = makeRng(77);
  for (let i = 0; i < 30; i++) px(g, between(rng, 7, 26), between(rng, 7, 26), pick(rng, ['#999da2', '#82868b']));
  // Placa con número de pilar
  rect(g, 11, 13, 12, 8, '#1e3a8a');
  rect(g, 12, 14, 10, 6, '#f8fafc');
  rect(g, 14, 16, 6, 2, '#1e3a8a');
  return c;
}

function rollcageCanvas(seed) {
  const rng = makeRng(seed);
  const { c, g } = newCanvas(38, 46);
  // Ruedas
  [[0, 0], [33, 0], [0, 41], [33, 41]].forEach(([x, y]) => rect(g, x, y, 5, 5, '#1f2124'));
  // Paquetes dentro
  rect(g, 3, 3, 32, 40, '#3a3d42');
  for (let i = 0; i < 6; i++) {
    const w = between(rng, 9, 16);
    const h = between(rng, 8, 14);
    const x = between(rng, 3, 35 - w);
    const y = between(rng, 3, 43 - h);
    if (rng() < 0.3) { rect(g, x, y, w, h, pick(rng, ['#9ca3af', '#e5e7eb', '#60a5fa'])); rect(g, x, y, w, 1, '#f8fafc'); }
    else drawBox(g, x, y, w, h, rng);
  }
  // Malla metálica
  for (let x = 3; x < 35; x += 4) for (let y = 3; y < 43; y++) if (y % 2) px(g, x, y, 'rgba(200,205,212,0.55)');
  for (let y = 3; y < 43; y += 4) rect(g, 3, y, 32, 1, 'rgba(200,205,212,0.45)');
  // Marco
  g.strokeStyle = '#b6bcc4';
  g.lineWidth = 2;
  g.strokeRect(2, 2, 34, 42);
  rect(g, 2, 2, 34, 1, '#dde1e6');
  return c;
}

function conveyorCanvas(seed) {
  const rng = makeRng(seed);
  const W = 160;
  const H = 34;
  const { c, g } = newCanvas(W, H);
  // Rodillos
  rect(g, 0, 4, W, H - 8, '#2b2e33');
  for (let x = 1; x < W - 1; x += 5) {
    rect(g, x, 5, 3, H - 10, '#8b939d');
    rect(g, x, 5, 1, H - 10, '#b9c0c8');
    rect(g, x + 2, 5, 1, H - 10, '#5b626b');
  }
  // Tramo de banda negra en el centro
  if (seed % 2) {
    rect(g, 52, 5, 56, H - 10, '#1c1e21');
    for (let x = 54; x < 106; x += 6) rect(g, x, 6, 1, H - 12, '#2c2f33');
  }
  // Barandillas laterales
  [0, H - 4].forEach(y => { rect(g, 0, y, W, 4, '#6b7280'); rect(g, 0, y, W, 1, '#9ca3af'); rect(g, 0, y + 3, W, 1, '#4b5563'); });
  // Patas / soportes asomando
  [10, 80, 148].forEach(x => { rect(g, x, 0, 3, 2, '#4b5563'); rect(g, x, H - 2, 3, 2, '#4b5563'); });
  // Paquetes en marcha
  let x = between(rng, 4, 16);
  while (x < W - 24) {
    const w = between(rng, 14, 26);
    const h = between(rng, 12, 20);
    if (rng() < 0.75) {
      if (rng() < 0.25) { rect(g, x, (H - h) / 2, w, h, pick(rng, ['#e5e7eb', '#cbd5e1', '#93c5fd'])); rect(g, x, (H - h) / 2, w, 1, '#ffffff'); }
      else drawBox(g, x, Math.round((H - h) / 2), w, h, rng);
    }
    x += w + between(rng, 8, 22);
  }
  // Seta de emergencia
  rect(g, W - 9, 0, 7, 4, '#facc15');
  rect(g, W - 7, 0, 3, 3, '#dc2626');
  return c;
}

// Carretilla elevadora aparcada (mirando a la derecha).
function forkliftCanvas() {
  const W = 100;
  const H = 50;
  const { c, g } = newCanvas(W, H);
  // Ruedas
  [[10, 0], [10, H - 6], [56, 0], [56, H - 6]].forEach(([x, y]) => { rect(g, x, y, 16, 6, '#151618'); rect(g, x + 2, y + 1, 12, 1, '#3a3c40'); });
  // Horquillas
  rect(g, 76, 10, 24, 5, '#6b7280'); rect(g, 76, 10, 24, 1, '#9ca3af');
  rect(g, 76, 35, 24, 5, '#6b7280'); rect(g, 76, 35, 24, 1, '#9ca3af');
  // Mástil
  rect(g, 68, 5, 9, 40, '#2b2d31');
  rect(g, 69, 6, 2, 38, '#4b4f55');
  rect(g, 74, 6, 2, 38, '#4b4f55');
  // Chasis
  rect(g, 2, 5, 68, 40, '#e8a317');
  rect(g, 2, 5, 68, 2, '#f8c548');
  rect(g, 2, 43, 68, 2, '#a87410');
  // Contrapeso
  rect(g, 0, 7, 16, 36, '#3f4247');
  rect(g, 0, 7, 16, 2, '#5b5f65');
  for (let y = 12; y < 40; y += 5) rect(g, 2, y, 12, 1, '#2d3034');
  // Asiento y volante
  rect(g, 26, 16, 14, 18, '#1f2124');
  rect(g, 27, 17, 12, 4, '#33363b');
  rect(g, 46, 20, 3, 10, '#1f2124');
  // Tejadillo protector (rejilla)
  g.strokeStyle = '#1b1c1f';
  g.lineWidth = 2;
  g.strokeRect(20, 8, 42, 34);
  for (let x = 26; x < 62; x += 6) rect(g, x, 8, 1, 34, '#1b1c1f');
  // Rotativo naranja
  rect(g, 21, 9, 4, 4, '#f97316');
  px(g, 22, 10, '#fed7aa');
  return c;
}

function ibcCanvas() {
  const { c, g } = newCanvas(46, 46);
  rect(g, 0, 0, 46, 46, '#4b5563');
  rect(g, 2, 2, 42, 42, '#e8ebee');
  rect(g, 2, 2, 42, 2, '#f8fafc');
  for (let i = 2; i < 44; i += 8) { rect(g, i, 2, 2, 42, '#8b939d'); rect(g, 2, i, 42, 2, '#8b939d'); }
  // Tapón
  g.fillStyle = '#1f2937'; g.beginPath(); g.arc(23, 23, 6, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#4b5563'; g.beginPath(); g.arc(23, 23, 4, 0, Math.PI * 2); g.fill();
  // Etiqueta de peligro
  rect(g, 31, 31, 9, 9, '#f97316');
  rect(g, 33, 33, 5, 5, '#111827');
  return c;
}

function bollardCanvas() {
  const { c, g } = newCanvas(14, 14);
  g.fillStyle = '#e8b923'; g.beginPath(); g.arc(7, 7, 7, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#202124'; g.beginPath(); g.arc(7, 7, 5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e8b923'; g.beginPath(); g.arc(7, 7, 3, 0, Math.PI * 2); g.fill();
  px(g, 5, 4, '#fde68a'); px(g, 6, 4, '#fde68a');
  return c;
}

function barrierCanvas() {
  const { c, g } = newCanvas(96, 12);
  for (let x = 0; x < 96; x++) {
    for (let y = 2; y < 10; y++) px(g, x, y, ((x - y + 96) % 12) < 6 ? '#e8b923' : '#202124');
  }
  rect(g, 0, 2, 96, 1, '#fde68a');
  rect(g, 0, 9, 96, 1, '#8a6a10');
  // Postes
  [0, 44, 88].forEach(x => { rect(g, x, 0, 8, 12, '#d9a21f'); rect(g, x + 1, 1, 6, 1, '#fde68a'); rect(g, x + 2, 4, 4, 4, '#555'); });
  return c;
}

function baleCanvas(seed) {
  const rng = makeRng(seed);
  const { c, g } = newCanvas(54, 42);
  for (let y = 0; y < 42; y++) {
    const col = pick(rng, ['#a8834f', '#9c7846', '#b08b56', '#94703f']);
    rect(g, 0, y, 54, 1, col);
    if (rng() < 0.4) rect(g, between(rng, 0, 40), y, between(rng, 4, 14), 1, pick(rng, ['#c29c64', '#7d5f37', '#d6d3cb', '#6a8fb5']));
  }
  // Flejes de alambre
  [10, 27, 44].forEach(x => { rect(g, x, 0, 2, 42, '#b6bcc4'); rect(g, x + 1, 0, 1, 42, '#6b7280'); });
  rect(g, 0, 0, 54, 1, '#c9a56c');
  rect(g, 0, 41, 54, 1, '#5c4428');
  return c;
}

function wrapperCanvas() {
  const { c, g } = newCanvas(74, 74);
  // Base cuadrada
  rect(g, 0, 0, 74, 74, '#3f4247');
  rect(g, 0, 0, 74, 2, '#5b5f65');
  // Plato giratorio
  g.fillStyle = '#9aa0a7'; g.beginPath(); g.arc(37, 37, 34, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7b8087'; g.beginPath(); g.arc(37, 37, 30, 0, Math.PI * 2); g.fill();
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) px(g, Math.round(37 + Math.cos(a) * 32), Math.round(37 + Math.sin(a) * 32), '#cfd3d8');
  // Palé envuelto encima
  const rng = makeRng(55);
  drawPallet(g, 14, 17, 46, 40, rng, 'wrap');
  // Torre del carro de film (amarilla)
  rect(g, 60, 0, 14, 14, '#e8a317');
  rect(g, 60, 0, 14, 2, '#f8c548');
  rect(g, 63, 4, 8, 6, '#1f2124');
  g.fillStyle = '#e5eef3'; g.beginPath(); g.arc(67, 18, 4, 0, Math.PI * 2); g.fill();
  return c;
}

function tableCanvas(seed) {
  const rng = makeRng(seed);
  const W = 110;
  const H = 48;
  const { c, g } = newCanvas(W, H);
  rect(g, 0, 0, W, H, '#5b6168');
  rect(g, 2, 2, W - 4, H - 4, '#c3c8ce');
  rect(g, 2, 2, W - 4, 1, '#e2e5e9');
  // Monitor y teclado
  rect(g, 8, 6, 22, 6, '#111827'); rect(g, 9, 7, 20, 4, '#1e3a8a');
  rect(g, 10, 15, 18, 5, '#374151');
  // Báscula
  rect(g, 36, 8, 18, 16, '#6b7280'); rect(g, 37, 9, 16, 14, '#9ca3af'); rect(g, 41, 24, 8, 3, '#0f172a'); rect(g, 42, 25, 4, 1, '#22c55e');
  // Pistola de precinto
  rect(g, 58, 30, 10, 6, '#dc2626'); rect(g, 60, 26, 6, 4, '#c4a060');
  // Rollo de etiquetas
  g.fillStyle = '#f8fafc'; g.beginPath(); g.arc(14, 34, 6, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#9ca3af'; g.beginPath(); g.arc(14, 34, 2, 0, Math.PI * 2); g.fill();
  // Cajas abiertas
  for (let i = 0; i < 2; i++) {
    const x = 70 + i * 18;
    const w = between(rng, 14, 18);
    const h = between(rng, 14, 20);
    drawBox(g, x, 6 + i * 12, w, h, rng);
    rect(g, x + 2, 8 + i * 12, w - 4, h - 4, '#6f5330');
  }
  // Papeles
  rect(g, 30, 30, 12, 9, '#f1f5f9'); rect(g, 32, 32, 8, 1, '#94a3b8'); rect(g, 32, 34, 6, 1, '#94a3b8');
  return c;
}

function officeCanvas() {
  const W = 200;
  const H = 124;
  const { c, g } = newCanvas(W, H);
  rect(g, 0, 0, W, H, '#4b5563');
  rect(g, 3, 3, W - 6, H - 6, '#d4d8dc');
  // Cubierta de chapa grecada
  for (let x = 3; x < W - 3; x += 6) { rect(g, x, 3, 1, H - 6, '#eef0f2'); rect(g, x + 3, 3, 1, H - 6, '#aeb3b9'); }
  rect(g, 3, 3, W - 6, 2, '#f8fafc');
  rect(g, 3, H - 6, W - 6, 3, '#9aa0a7');
  // Máquina del aire acondicionado
  rect(g, 20, 22, 40, 30, '#9ca3af'); rect(g, 20, 22, 40, 2, '#d1d5db');
  g.fillStyle = '#374151'; g.beginPath(); g.arc(40, 37, 11, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#9ca3af'; g.lineWidth = 1;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 3) { g.beginPath(); g.moveTo(40, 37); g.lineTo(40 + Math.cos(a) * 9, 37 + Math.sin(a) * 9); g.stroke(); }
  // Rejillas de ventilación
  [[140, 20], [160, 20]].forEach(([x, y]) => { rect(g, x, y, 14, 14, '#6b7280'); for (let i = 2; i < 14; i += 3) rect(g, x + 2, y + i, 10, 1, '#374151'); });
  // Rótulo en la cubierta
  const t = getFactoryText('OFICINA', 2, ['#1e3a8a', '#172554']);
  g.drawImage(t, Math.round((W - t.width) / 2), 72);
  // Canalón y bajante
  rect(g, W - 10, 3, 4, H - 6, '#7b8087');
  return c;
}

function chargerCanvas() {
  const { c, g } = newCanvas(34, 24);
  rect(g, 0, 0, 34, 24, '#374151');
  rect(g, 2, 2, 30, 20, '#4b5563');
  rect(g, 2, 2, 30, 1, '#6b7280');
  rect(g, 5, 5, 12, 6, '#0f172a'); rect(g, 6, 6, 8, 1, '#22c55e');
  px(g, 21, 6, '#22c55e'); px(g, 24, 6, '#facc15'); px(g, 27, 6, '#ef4444');
  rect(g, 5, 14, 24, 2, '#1f2937');
  // Pegatina de alta tensión
  rect(g, 22, 13, 8, 7, '#facc15'); rect(g, 25, 14, 2, 5, '#111827');
  return c;
}

// Brazo robótico industrial (amarillo sobre base azul), mirando a la derecha. pose 0 o 1.
function robotCanvas(pose) {
  const { c, g } = newCanvas(ROBOT_W, ROBOT_H);
  const bx = ROBOT_BOX.ox;
  const by = ROBOT_BOX.oy;
  const bs = ROBOT_BOX.w;
  // Placa de anclaje con tornillos
  rect(g, bx, by, bs, bs, '#1e3a7a');
  rect(g, bx, by, bs, 2, '#3a5fae');
  rect(g, bx, by, 2, bs, '#33569f');
  rect(g, bx, by + bs - 2, bs, 2, '#122554');
  rect(g, bx + bs - 2, by, 2, bs, '#16295d');
  [[bx + 4, by + 4], [bx + bs - 7, by + 4], [bx + 4, by + bs - 7], [bx + bs - 7, by + bs - 7]].forEach(([x, y]) => { rect(g, x, y, 3, 3, '#9aa0a7'); px(g, x + 1, y + 1, '#d1d5db'); });
  const cx = bx + bs / 2;
  const cy = by + bs / 2;
  // Cuerpo giratorio
  g.fillStyle = '#9a7410'; g.beginPath(); g.arc(cx + 1, cy + 1, 16, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e8b423'; g.beginPath(); g.arc(cx, cy, 15, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f7d266'; g.beginPath(); g.arc(cx - 4, cy - 5, 6, 0, Math.PI * 2); g.fill();
  // Tramos del brazo
  const elbow = pose ? [cx + 36, cy + 10] : [cx + 38, cy - 9];
  const wrist = pose ? [cx + 64, cy - 4] : [cx + 64, cy + 3];
  const seg = (a, b, w, col, shade) => {
    g.lineCap = 'round';
    g.strokeStyle = shade; g.lineWidth = w; g.beginPath(); g.moveTo(a[0] + 1, a[1] + 2); g.lineTo(b[0] + 1, b[1] + 2); g.stroke();
    g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    g.strokeStyle = 'rgba(255,240,180,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(a[0], a[1] - w / 2 + 2); g.lineTo(b[0], b[1] - w / 2 + 2); g.stroke();
  };
  seg([cx, cy], elbow, 13, '#e8b423', '#8a680e');
  seg(elbow, wrist, 9, '#e8b423', '#8a680e');
  // Cable negro a lo largo del brazo
  g.strokeStyle = '#1b1c1f'; g.lineWidth = 1.5; g.lineCap = 'butt';
  g.beginPath(); g.moveTo(cx + 6, cy + 4); g.quadraticCurveTo(elbow[0] - 6, elbow[1] + 7, wrist[0] - 4, wrist[1] + 3); g.stroke();
  // Articulaciones
  const hub = (p, r) => {
    g.fillStyle = '#3b3f45'; g.beginPath(); g.arc(p[0], p[1], r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#9aa0a7'; g.beginPath(); g.arc(p[0], p[1], r - 2, 0, Math.PI * 2); g.fill();
    px(g, Math.round(p[0]) - 1, Math.round(p[1]) - 1, '#e5e7eb');
  };
  hub([cx, cy], 6);
  hub(elbow, 6);
  hub(wrist, 4);
  // Pinza
  const [wx, wy] = wrist;
  rect(g, wx + 3, wy - 6, 4, 12, '#4b5563');
  rect(g, wx + 7, wy - 6, 8, 3, '#9aa0a7');
  rect(g, wx + 7, wy + 3, 8, 3, '#9aa0a7');
  rect(g, wx + 7, wy - 6, 8, 1, '#d1d5db');
  // Piloto de estado
  px(g, bx + bs - 9, by + bs - 4, '#22c55e');
  return c;
}

// Prensa transfer azul (vista desde arriba): cuerpo azul, cantos naranjas, pasarela amarilla.
function pressCanvas() {
  const W = 180;
  const H = 120;
  const { c, g } = newCanvas(W, H);
  rect(g, 0, 0, W, H, '#1f3f8f');
  rect(g, 4, 4, W - 8, H - 8, '#2f62c4');
  rect(g, 4, 4, W - 8, 2, '#5b86da');
  // Paneles del techo
  for (let x = 12; x < W - 20; x += 40) {
    rect(g, x, 14, 32, 44, '#2a58b2');
    rect(g, x, 14, 32, 1, '#4d7bd2');
    rect(g, x + 31, 14, 1, 44, '#1d428c');
    for (let y = 20; y < 54; y += 6) rect(g, x + 4, y, 24, 2, '#234c9e');
  }
  // Pasarela con barandilla amarilla
  rect(g, 4, 66, W - 8, 18, '#6b7280');
  for (let x = 6; x < W - 6; x += 4) rect(g, x, 68, 2, 14, '#565c66');
  rect(g, 4, 64, W - 8, 3, '#e8b423');
  rect(g, 4, 84, W - 8, 3, '#e8b423');
  for (let x = 6; x < W - 6; x += 22) rect(g, x, 64, 3, 23, '#c99a19');
  // Cantos naranjas y rayado en la base
  rect(g, 0, 0, W, 3, '#d9572b');
  rect(g, 0, H - 3, W, 3, '#d9572b');
  const hz = hatchTile(131);
  g.save(); g.fillStyle = g.createPattern(hz, 'repeat'); g.fillRect(4, H - 14, W - 8, 10); g.restore();
  // Rótulo
  const t = getFactoryText('TRANSFER 2', 2, ['#f1f5f9', '#cbd5e1']);
  rect(g, Math.round((W - t.width) / 2) - 4, 92, t.width + 8, 18, '#1f3f8f');
  g.drawImage(t, Math.round((W - t.width) / 2), 94);
  // Bobina de chapa en la entrada
  g.fillStyle = '#9ca3af'; g.beginPath(); g.arc(W - 22, 34, 14, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#d1d5db'; g.beginPath(); g.arc(W - 22, 34, 10, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#4b5563'; g.beginPath(); g.arc(W - 22, 34, 4, 0, Math.PI * 2); g.fill();
  return c;
}

// Utillaje / troquel azul con cantos naranjas y rótulo de operación.
function dieCanvas(label) {
  const W = 70;
  const H = 52;
  const { c, g } = newCanvas(W, H);
  rect(g, 0, 0, W, H, '#2b5fb3');
  rect(g, 0, 0, W, 2, '#5b8bd8');
  rect(g, 0, 0, W, 4, '#d9572b');
  rect(g, 0, H - 4, W, 4, '#c24a22');
  // Huecos y nervios
  [[4, 8, 12, 14], [54, 8, 12, 14], [4, 30, 12, 14], [54, 30, 12, 14]].forEach(([x, y, w, h]) => { rect(g, x, y, w, h, '#173a7a'); rect(g, x, y, w, 1, '#0f2a5c'); });
  rect(g, 20, 8, 30, 2, '#3a70c6');
  // Asas de elevación
  [[22, 44], [44, 44]].forEach(([x, y]) => rect(g, x, y - 2, 6, 3, '#9aa0a7'));
  const t = getFactoryText(label, 2, ['#f1f5f9', '#cbd5e1']);
  g.drawImage(t, Math.round((W - t.width) / 2), 18);
  return c;
}

// Jaula metálica de chapa (gris) con puntales verdes y chapas apiladas.
function stillageCanvas() {
  const W = 56;
  const H = 44;
  const { c, g } = newCanvas(W, H);
  rect(g, 0, 0, W, H, '#6b7178');
  rect(g, 3, 3, W - 6, H - 6, '#8d939a');
  for (let y = 6; y < H - 6; y += 3) { rect(g, 6, y, W - 12, 2, '#b8bdc2'); rect(g, 6, y + 2, W - 12, 1, '#7a8088'); }
  rect(g, 0, 0, W, 2, '#a7adb4');
  [[0, 0], [W - 6, 0], [0, H - 6], [W - 6, H - 6]].forEach(([x, y]) => { rect(g, x, y, 6, 6, '#2f7a4a'); rect(g, x, y, 6, 1, '#4fa36e'); });
  return c;
}

export function buildFactoryPropTextures(scene) {
  if (scene.textures.exists('f_rack_h')) return;
  // [clave, dibujo sin sombra, separación de la sombra, opacidad de la sombra]
  const rack1 = rackCanvas(301);
  const rack2 = rackCanvas(302);
  const conv1 = conveyorCanvas(331);
  const conv2 = conveyorCanvas(332);
  const fork = forkliftCanvas();
  const barrier = barrierCanvas();
  const list = [
    ['f_rack_h', rack1, 5, 0.42], ['f_rack_h_2', rack2, 5, 0.42],
    ['f_rack_v', rot90(rack1), 5, 0.42], ['f_rack_v_2', rot90(rack2), 5, 0.42],
    ['f_column', columnCanvas(), 4, 0.4],
    ['f_pallet_boxes', palletCanvas(311, 'boxes'), 4, 0.38],
    ['f_pallet_wrap', palletCanvas(312, 'wrap'), 4, 0.38],
    ['f_pallet_stack', palletStackCanvas(), 6, 0.38],
    ['f_rollcage', rollcageCanvas(321), 4, 0.38],
    ['f_conveyor_h', conv1, 4, 0.36], ['f_conveyor_h_2', conv2, 4, 0.36],
    ['f_conveyor_v', rot90(conv1), 4, 0.36], ['f_conveyor_v_2', rot90(conv2), 4, 0.36],
    ['f_forklift_h', fork, 4, 0.38], ['f_forklift_v', rot90(fork), 4, 0.38],
    ['f_ibc', ibcCanvas(), 4, 0.38],
    ['f_bollard', bollardCanvas(), 4, 0.45],
    ['f_barrier_h', barrier, 4, 0.4], ['f_barrier_v', rot90(barrier), 4, 0.4],
    ['f_bale', baleCanvas(341), 5, 0.38],
    ['f_wrapper', wrapperCanvas(), 4, 0.38],
    ['f_table', tableCanvas(351), 4, 0.38],
    ['f_office', officeCanvas(), 6, 0.42],
    ['f_charger', chargerCanvas(), 4, 0.4],
    ['f_die', dieCanvas('OP 20'), 4, 0.4],
    ['f_die_2', dieCanvas('S1'), 4, 0.4],
    ['f_die_3', dieCanvas('OP 40'), 4, 0.4],
    ['f_stillage', stillageCanvas(), 4, 0.38],
    ['f_press', pressCanvas(), 7, 0.42],
    ['f_press_v', rot90(pressCanvas()), 7, 0.42]
  ];
  // Brazos robóticos: dos posturas, cuatro orientaciones.
  [['f_robot', 0], ['f_robot2', 1]].forEach(([base, pose]) => {
    let canvas = robotCanvas(pose);
    ['r', 'd', 'l', 'u'].forEach(dir => {
      list.push([`${base}_${dir}`, canvas, 5, 0.4]);
      canvas = rot90(canvas);
    });
  });
  list.forEach(([key, canvas, off, alpha]) => scene.textures.addCanvas(key, withShadow(canvas, off, alpha)));
}
