// @ts-nocheck
// Gráficos de la ciudad (aceras, adoquines, líneas, pasos de cebra, STOP...), generados en pixel
// art como canvas sueltos. No son texturas de Phaser: scenes/systems/floor.js los usa para pintar
// cada trozo de mapa en un único lienzo (patrones para lo que se repite, imágenes para el resto).
import { FLOOR } from './data/floor.js?v=121';
import { makeRng } from './floorTextures.js?v=121';

let ART = null;

function canvas(w, h) {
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

// Aceras de hormigón claro: se distinguen de un vistazo de la calzada (asfalto oscuro, data/floor.js).
const CONCRETE = ['#5c5e63', '#5f6166', '#5a5c61', '#5e6065'];
const JOINT = '#47494e';
const JOINT_LIGHT = '#686a70';
const CURB_TOP = '#76797f';
const CURB_EDGE = '#85888e';
const CURB_FACE = '#3c3e43';
const CURB_SHADOW = '#26282b';
const PAINT_WHITE = '#b4b7bc';
const PAINT_WHITE_SHADE = '#8f9297';
const PAINT_YELLOW = '#b8952f';
const PAINT_YELLOW_SHADE = '#927625';

// Losa de hormigón con juntas y bordillo en los lados indicados (curbs: { l, r, t, b }).
// jointsX / jointsY: posiciones de las juntas. El bordillo ocupa 5 px: borde claro, cara superior,
// cara vertical oscura y sombra sobre la calzada.
function concreteTile(w, h, curbs, jointsX, jointsY, seed) {
  const rng = makeRng(seed);
  const { c, g } = canvas(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      px(g, x, y, CONCRETE[Math.floor(rng() * CONCRETE.length)]);
      if (rng() < 0.03) px(g, x, y, rng() < 0.5 ? '#5a5c62' : '#424449');
    }
  }
  jointsX.forEach(jx => {
    g.fillStyle = JOINT; g.fillRect(jx, 0, 1, h);
    g.fillStyle = JOINT_LIGHT; g.fillRect(jx + 1, 0, 1, h);
  });
  jointsY.forEach(jy => {
    g.fillStyle = JOINT; g.fillRect(0, jy, w, 1);
    g.fillStyle = JOINT_LIGHT; g.fillRect(0, jy + 1, w, 1);
  });
  // Bordillos: capas desde el interior de la acera hacia la calzada.
  const layers = [CURB_EDGE, CURB_TOP, CURB_TOP, CURB_FACE, CURB_SHADOW];
  layers.forEach((col, i) => {
    g.fillStyle = col;
    if (curbs.b) g.fillRect(0, h - 5 + i, w, 1);
    if (curbs.t) g.fillRect(0, 4 - i, w, 1);
    if (curbs.r) g.fillRect(w - 5 + i, 0, 1, h);
    if (curbs.l) g.fillRect(4 - i, 0, 1, h);
  });
  return c;
}

// Adoquines (aparejo a soga): ladrillos de 16x8 en filas alternas desplazadas 8 px.
function plazaTile(seed) {
  const rng = makeRng(seed);
  const { c, g } = canvas(32, 16);
  const cols = ['#6a5848', '#655446', '#705c4a', '#5f4f42', '#6b5a49'];
  for (let row = 0; row < 2; row++) {
    const off = row ? 8 : 0;
    for (let b = -1; b < 3; b++) {
      const bx = b * 16 + off;
      const col = cols[Math.floor(rng() * cols.length)];
      g.fillStyle = col;
      g.fillRect(bx, row * 8, 16, 8);
      g.fillStyle = '#7a6551';
      g.fillRect(bx + 1, row * 8 + 1, 14, 1); // brillo arriba
    }
    g.fillStyle = '#45392f';
    g.fillRect(0, row * 8 + 7, 32, 1);
    for (let b = -1; b < 3; b++) g.fillRect(b * 16 + off + 15, row * 8, 1, 8);
  }
  return c;
}

// Tierra y grava de los solares (128x128, se repite): marrones con piedrecitas y algún matojo seco.
// Todo se dibuja "dando la vuelta" por los bordes, así el mosaico no tiene cortes.
function dirtTile(seed) {
  const rng = makeRng(seed);
  const S = 128;
  const { c, g } = canvas(S, S);
  const base = ['#5a4a3a', '#564736', '#5e4d3c', '#524333', '#594938'];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) px(g, x, y, base[Math.floor(rng() * base.length)]);
  }
  const wrap = (x, y, col) => px(g, ((x % S) + S) % S, ((y % S) + S) % S, col);
  // Manchas de tierra más clara y más oscura
  for (let i = 0; i < 14; i++) {
    const cx = Math.floor(rng() * S);
    const cy = Math.floor(rng() * S);
    const r = 4 + Math.floor(rng() * 7);
    const col = rng() < 0.5 ? '#63523f' : '#4c3e30';
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y * 1.6 > r * r || rng() < 0.35) continue;
        wrap(cx + x, cy + y, col);
      }
    }
  }
  // Piedrecitas (1-2 px) con sombra
  for (let i = 0; i < 140; i++) {
    const x = Math.floor(rng() * S);
    const y = Math.floor(rng() * S);
    const col = ['#7a6a58', '#6e6a64', '#83766a', '#6b5d4c'][Math.floor(rng() * 4)];
    wrap(x, y, col);
    if (rng() < 0.4) wrap(x + 1, y, col);
    wrap(x, y + 1, '#3e3226');
  }
  // Matojos secos
  for (let i = 0; i < 6; i++) {
    const x = Math.floor(rng() * S);
    const y = Math.floor(rng() * S);
    const col = rng() < 0.5 ? '#6b7240' : '#7a7a45';
    [[0, 0], [-1, -1], [1, -1], [0, -2], [-2, -2], [2, -3]].forEach(([dx, dy]) => {
      if (rng() < 0.8) wrap(x + dx, y + dy, col);
    });
  }
  return c;
}

// Raya de plaza de aparcamiento (vertical, se gira para las filas laterales).
function bayLineTile(len, seed) {
  const rng = makeRng(seed);
  const { c, g } = canvas(3, len);
  for (let y = 0; y < len; y++) {
    for (let x = 0; x < 3; x++) {
      if (rng() < 0.12) continue;
      px(g, x, y, x === 2 ? PAINT_WHITE_SHADE : PAINT_WHITE);
    }
  }
  return c;
}

// Línea pintada gastada (se repite): horizontal (len x thick) o vertical (thick x len).
function lineTile(len, rows, horizontal, seed) {
  const rng = makeRng(seed);
  const thick = rows.length;
  const { c, g } = canvas(horizontal ? len : thick, horizontal ? thick : len);
  for (let i = 0; i < len; i++) {
    for (let r = 0; r < thick; r++) {
      const col = rows[r];
      if (!col || rng() < 0.12) continue;
      if (horizontal) px(g, i, r, col); else px(g, r, i, col);
    }
  }
  return c;
}

// Dibuja un mapa de bits (filas de '#') con pintura gastada a la escala dada.
function paintBitmap(g, rows, ox, oy, scale, rng, wear = 0.15) {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== '#') continue;
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          if (rng() < wear) continue;
          px(g, ox + x * scale + sx, oy + y * scale + sy, sy === scale - 1 ? PAINT_WHITE_SHADE : PAINT_WHITE);
        }
      }
    }
  });
}

const LETTERS = {
  S: ['.###.', '#...#', '#....', '.###.', '....#', '#...#', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....']
};

function buildArt() {
  const C = FLOOR.city;
  const SW = C.sidewalk;
  const RH = C.roadHalf;
  const midSW = Math.floor((SW - 5) / 2);
  const art = {};

  // Aceras (se repiten): calle horizontal -> acera norte (bordillo abajo) y sur (bordillo arriba);
  // calle vertical -> acera oeste (bordillo a la derecha) y este (bordillo a la izquierda).
  art.swN = concreteTile(48, SW, { b: 1 }, [0], [midSW], 11);
  art.swS = concreteTile(48, SW, { t: 1 }, [0], [SW - 1 - midSW], 12);
  art.swW = concreteTile(SW, 48, { r: 1 }, [midSW], [0], 13);
  art.swE = concreteTile(SW, 48, { l: 1 }, [SW - 1 - midSW], [0], 14);
  // Esquinas de los cruces: bordillo en los dos lados que dan a la calzada.
  art.cornerNE = concreteTile(SW, SW, { l: 1, b: 1 }, [], [], 21);
  art.cornerNW = concreteTile(SW, SW, { r: 1, b: 1 }, [], [], 22);
  art.cornerSE = concreteTile(SW, SW, { l: 1, t: 1 }, [], [], 23);
  art.cornerSW = concreteTile(SW, SW, { r: 1, t: 1 }, [], [], 24);
  art.plaza = plazaTile(31);
  art.dirt = dirtTile(32);
  art.bayLine = bayLineTile(C.parkingBayDepth || 72, 33);
  art.bayEnd = lineTile(64, [PAINT_WHITE, PAINT_WHITE, PAINT_WHITE_SHADE], true, 34);

  // Líneas: blanca de borde (3 px) y doble amarilla central (2 + hueco 2 + 2).
  art.whiteH = lineTile(64, [PAINT_WHITE, PAINT_WHITE, PAINT_WHITE_SHADE], true, 41);
  art.whiteV = lineTile(64, [PAINT_WHITE, PAINT_WHITE, PAINT_WHITE_SHADE], false, 42);
  const Y2 = [PAINT_YELLOW, PAINT_YELLOW_SHADE, null, null, PAINT_YELLOW, PAINT_YELLOW_SHADE];
  art.yellowH = lineTile(64, Y2, true, 43);
  art.yellowV = lineTile(64, Y2, false, 44);

  // Paso de cebra (para calle horizontal; en las verticales se gira 90°): bandas de 8 px.
  {
    const rng = makeRng(51);
    const w = SW - 10;
    const h = 2 * RH - 18;
    const { c, g } = canvas(w, h);
    for (let y = 2; y + 8 <= h; y += 15) {
      for (let yy = 0; yy < 8; yy++) {
        for (let x = 0; x < w; x++) {
          if (rng() < 0.14) continue;
          px(g, x, y + yy, yy === 7 ? PAINT_WHITE_SHADE : PAINT_WHITE);
        }
      }
    }
    art.crosswalk = c;
  }

  // Línea de detención (barra vertical que cruza un carril de una calle horizontal).
  {
    const rng = makeRng(52);
    const h = RH - 12;
    const { c, g } = canvas(5, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < 5; x++) if (rng() > 0.12) px(g, x, y, x === 4 ? PAINT_WHITE_SHADE : PAINT_WHITE);
    art.stopLine = c;
  }

  // "STOP" (letras de 5x7 a escala 2), con la parte de arriba hacia el cruce.
  {
    const rng = makeRng(53);
    const word = 'STOP';
    const scale = 2;
    const w = word.length * 5 * scale + (word.length - 1) * 3;
    const { c, g } = canvas(w, 7 * scale);
    [...word].forEach((ch, i) => paintBitmap(g, LETTERS[ch], i * (5 * scale + 3), 0, scale, rng));
    art.stopText = c;
  }

  // Ceda el paso: fila de "dientes de tiburón" apuntando al conductor.
  {
    const rng = makeRng(54);
    const n = 4;
    const tw = 11;
    const { c, g } = canvas(n * (tw + 2), 10);
    for (let t = 0; t < n; t++) {
      const ox = t * (tw + 2);
      for (let y = 0; y < 10; y++) {
        const half = Math.round(((10 - y) / 10) * (tw / 2));
        for (let x = Math.round(tw / 2) - half; x <= Math.round(tw / 2) + half - 1; x++) {
          if (rng() < 0.12) continue;
          px(g, ox + x, y, y === 9 ? PAINT_WHITE_SHADE : PAINT_WHITE);
        }
      }
    }
    art.yieldTeeth = c;
  }

  // Captafaro ámbar de la línea central.
  {
    const { c, g } = canvas(6, 4);
    g.fillStyle = '#1f2937'; g.fillRect(0, 0, 6, 4);
    g.fillStyle = '#9aa3af'; g.fillRect(1, 0, 4, 3);
    g.fillStyle = '#f59e0b'; g.fillRect(1, 1, 4, 1);
    art.stud = c;
  }
  return art;
}

export function getCityArt() {
  if (!ART) ART = buildArt();
  return ART;
}
