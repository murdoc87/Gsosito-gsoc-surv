// @ts-nocheck
// Gráficos de la FINCA DEL VIP (turno de noche), generados en pixel art. Configuración en
// data/forest.js. Como la nave logística (js/factoryTextures.js), hay cuatro grupos:
//   · buildForestBaseTexture   'floor_base_forest': tierra con matas de hierba que se repite sin costuras.
//   · getForestArt             texturas del suelo que pinta scenes/systems/forestFloor.js en cada
//                              trozo (tierra del camino, hierba pisada, grava, roderas).
//   · buildForestDecalTexture  'forest_decals': detalles sueltos (hierbajos, hojas, huellas...).
//   · buildForestPropTextures  obstáculos (árboles, troncos, rocas...) y la caseta de la puerta roja.
//                              Su caja de colisión está en FOREST_PROPS.
import { FOREST } from './data/forest.js?v=204';
import { makeRng } from './floorTextures.js?v=204';

function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return { c, g };
}

function rect(g, x, y, w, h, col) {
  g.fillStyle = col;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function ellipse(g, cx, cy, rx, ry, col) {
  g.fillStyle = col;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Sombra abajo a la derecha (como withShadow de factoryTextures.js): el canvas crece `off` px.
function withShadow(src, off = 5, alpha = 0.42) {
  const sil = newCanvas(src.width, src.height);
  sil.g.drawImage(src, 0, 0);
  sil.g.globalCompositeOperation = 'source-in';
  sil.g.fillStyle = `rgba(6,8,12,${alpha})`;
  sil.g.fillRect(0, 0, src.width, src.height);
  const { c, g } = newCanvas(src.width + off, src.height + off);
  g.drawImage(sil.c, off, off);
  g.drawImage(src, 0, 0);
  return c;
}

// Ruido suave que se repite sin costuras (mismo que factoryTextures.js).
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

// Tesela de ruido de dos colores (tierra/hierba, grava...) que se repite sin costuras.
function noiseTile(S, seed, colA, colB, opts = {}) {
  const { c, g } = newCanvas(S, S);
  const rng = makeRng(seed);
  const img = g.createImageData(S, S);
  const d = img.data;
  const a = hexToRgb(colA);
  const b = hexToRgb(colB);
  const low = wrapNoise(rng, S, opts.cells || 4);
  const mid = wrapNoise(rng, S, (opts.cells || 4) * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = low(x, y) * 0.7 + mid(x, y) * 0.3;
      const t = Math.max(0, Math.min(1, (n - (opts.threshold ?? 0.5)) * (opts.contrast ?? 3) + 0.5));
      const r = rng();
      const add = r < 0.08 ? 10 : r < 0.16 ? -10 : 0;
      const k = (y * S + x) * 4;
      d[k] = Math.max(0, Math.min(255, a[0] + (b[0] - a[0]) * t + add));
      d[k + 1] = Math.max(0, Math.min(255, a[1] + (b[1] - a[1]) * t + add));
      d[k + 2] = Math.max(0, Math.min(255, a[2] + (b[2] - a[2]) * t + add));
      d[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return { c, g, rng };
}

// ---------------------------------------------------------------------------------------------
// SUELO BASE: tierra oscura con manchas de hierba, briznas y alguna piedrecita.
// ---------------------------------------------------------------------------------------------
export function buildForestBaseTexture(scene) {
  if (scene.textures.exists('floor_base_forest')) return;
  const S = FOREST.baseSize;
  const { c, g, rng } = noiseTile(S, 0xF0E57, FOREST.dirtColor, FOREST.grassColor, { cells: 4, threshold: FOREST.grassAmount, contrast: 3.2 });
  // Briznas de hierba (2-3 px de alto) y piedrecitas
  for (let n = 0; n < (FOREST.grassBlades ?? 160); n++) {
    const x = Math.floor(rng() * S);
    const y = Math.floor(rng() * S);
    const col = rng() < 0.5 ? '#4b6a35' : '#2b3d22';
    rect(g, x, y, 1, 2 + Math.floor(rng() * 2), col);
  }
  for (let n = 0; n < 40; n++) {
    const x = Math.floor(rng() * (S - 2));
    const y = Math.floor(rng() * (S - 2));
    rect(g, x, y, 2, 1, '#6b6152');
    rect(g, x, y + 1, 2, 1, '#2e2a22');
  }
  scene.textures.addCanvas('floor_base_forest', c);
}

// ---------------------------------------------------------------------------------------------
// TEXTURAS DEL SUELO para el pintado de cada trozo (canvas sueltos, se crean una vez).
// ---------------------------------------------------------------------------------------------
let ART = null;
export function getForestArt() {
  if (ART) return ART;
  const path = noiseTile(64, 0xBA7, '#7a6448', '#6a553b', { cells: 2, contrast: 2 });
  // Piedrecitas del camino
  for (let n = 0; n < 26; n++) {
    const x = Math.floor(path.rng() * 62);
    const y = Math.floor(path.rng() * 62);
    rect(path.g, x, y, 2, 2, path.rng() < 0.5 ? '#9a8668' : '#4f4232');
  }
  // Borde del camino: barro pisado (antes hierba pisada; 10/12/2026 la hierba va solo bajo los árboles).
  const verge = noiseTile(64, 0x7E6, '#5a4632', '#4a3a28', { cells: 2, contrast: 2.5 });
  for (let n = 0; n < 40; n++) rect(verge.g, Math.floor(verge.rng() * 64), Math.floor(verge.rng() * 63), 2, 1, '#3d2f20');
  // Hierba de los bosquecillos (systems/forestFloor.js la pinta bajo cada grupo de árboles).
  const moss = noiseTile(64, 0x3055, FOREST.mossColors[0], FOREST.mossColors[1], { cells: 3, contrast: 2.2 });
  for (let n = 0; n < 90; n++) rect(moss.g, Math.floor(moss.rng() * 64), Math.floor(moss.rng() * 62), 1, 2 + Math.floor(moss.rng() * 2), moss.rng() < 0.5 ? '#4b6a35' : '#24351b');
  const gravel = noiseTile(64, 0x6A7, '#8a8478', '#6d675c', { cells: 4, contrast: 1.5 });
  for (let n = 0; n < 160; n++) {
    const x = Math.floor(gravel.rng() * 63);
    const y = Math.floor(gravel.rng() * 63);
    rect(gravel.g, x, y, 1 + Math.floor(gravel.rng() * 2), 1, gravel.rng() < 0.5 ? '#b2ab9c' : '#4d483f');
  }
  // Rodera: franja de tierra hundida y más oscura, con marcas del dibujo del neumático.
  const rut = newCanvas(8, 8);
  rect(rut.g, 0, 0, 8, 8, '#4e3f2c');
  rect(rut.g, 0, 0, 8, 1, '#3a2f20');
  rect(rut.g, 1, 3, 2, 2, '#3a2f20');
  rect(rut.g, 5, 3, 2, 2, '#3a2f20');
  rect(rut.g, 0, 7, 8, 1, '#8a7456');
  ART = { path: path.c, verge: verge.c, gravel: gravel.c, rut: rut.c, moss: moss.c };
  return ART;
}

// ---------------------------------------------------------------------------------------------
// DETALLES SUELTOS ('forest_decals')
// ---------------------------------------------------------------------------------------------
const DECAL_GEN = {
  fo_grass(rng) {
    const { c, g } = newCanvas(18, 12);
    for (let i = 0; i < 9; i++) {
      const x = 2 + Math.floor(rng() * 14);
      const h = 4 + Math.floor(rng() * 7);
      rect(g, x, 12 - h, 1, h, rng() < 0.5 ? '#5d7f3c' : '#3f5a2a');
      if (rng() < 0.4) rect(g, x + 1, 12 - h + 1, 1, 1, '#7ea152');
    }
    return c;
  },
  fo_weeds(rng) {
    const { c, g } = newCanvas(20, 14);
    for (let i = 0; i < 6; i++) {
      const x = 3 + Math.floor(rng() * 14);
      const h = 6 + Math.floor(rng() * 7);
      rect(g, x, 14 - h, 1, h, '#4d5e2c');
      rect(g, x - 1, 14 - h + 2, 1, 1, '#6c7d3a');
      rect(g, x + 1, 14 - h + 4, 1, 1, '#6c7d3a');
      if (rng() < 0.5) rect(g, x, 14 - h - 1, 1, 1, '#a39a54');
    }
    return c;
  },
  fo_flowers(rng) {
    const { c, g } = newCanvas(16, 12);
    const col = ['#e5e7eb', '#facc15', '#c084fc'][Math.floor(rng() * 3)];
    for (let i = 0; i < 4; i++) {
      const x = 2 + Math.floor(rng() * 12);
      const y = 3 + Math.floor(rng() * 6);
      rect(g, x, y + 1, 1, 3, '#3f5a2a');
      rect(g, x - 1, y, 3, 1, col);
      rect(g, x, y - 1, 1, 3, col);
      rect(g, x, y, 1, 1, '#f59e0b');
    }
    return c;
  },
  fo_leaves(rng) {
    const { c, g } = newCanvas(22, 16);
    const cols = ['#7c4a1e', '#a0612a', '#5e3a1a', '#8a7a2a'];
    for (let i = 0; i < 9; i++) {
      const x = Math.floor(rng() * 19);
      const y = Math.floor(rng() * 14);
      const col = cols[Math.floor(rng() * cols.length)];
      rect(g, x, y, 3, 2, col);
      rect(g, x + 1, y - 1, 1, 1, col);
    }
    return c;
  },
  fo_twigs(rng) {
    const { c, g } = newCanvas(22, 14);
    for (let i = 0; i < 3; i++) {
      let x = 2 + Math.floor(rng() * 6);
      let y = 2 + Math.floor(rng() * 10);
      const dy = rng() < 0.5 ? 1 : -1;
      for (let s = 0; s < 12; s++) {
        rect(g, x, y, 1, 1, '#5a4029');
        x++;
        if (rng() < 0.3) y = Math.max(0, Math.min(13, y + dy));
      }
    }
    return c;
  },
  fo_shrooms(rng) {
    const { c, g } = newCanvas(16, 12);
    for (let i = 0; i < 3; i++) {
      const x = 2 + Math.floor(rng() * 10);
      const y = 4 + Math.floor(rng() * 4);
      rect(g, x + 1, y + 2, 1, 3, '#e7dcc4');
      rect(g, x, y, 3, 2, rng() < 0.5 ? '#b91c1c' : '#c08a4a');
      rect(g, x + 1, y, 1, 1, '#fef3c7');
    }
    return c;
  },
  fo_stones(rng) {
    const { c, g } = newCanvas(16, 10);
    for (let i = 0; i < 4; i++) {
      const x = Math.floor(rng() * 13);
      const y = Math.floor(rng() * 8);
      rect(g, x, y, 3, 2, '#7f7a70');
      rect(g, x, y, 2, 1, '#a39d90');
      rect(g, x, y + 2, 3, 1, '#3a372f');
    }
    return c;
  },
  fo_mud(rng) {
    const { c, g } = newCanvas(34, 20);
    ellipse(g, 17, 10, 15, 8, '#3b2f22');
    ellipse(g, 16, 9, 11, 5, '#4a3b2a');
    ellipse(g, 14, 8, 4, 2, '#5f5a63');   // reflejo de agua
    rect(g, 22, 12, 2, 1, '#5f5a63');
    return c;
  },
  // Rodera de jeep: dos bandas paralelas con el dibujo del neumático.
  fo_tire(rng) {
    const { c, g } = newCanvas(40, 22);
    [3, 15].forEach(y0 => {
      rect(g, 0, y0, 40, 5, 'rgba(40,30,20,0.55)');
      for (let x = 1; x < 40; x += 4) rect(g, x, y0 + 1, 2, 3, 'rgba(25,18,12,0.6)');
    });
    return c;
  },
  // Rastros de huellas: jabalí (pezuña doble), ciervo (pezuña alargada), zorro (almohadillas).
  fo_boar_prints(rng) {
    const { c, g } = newCanvas(36, 18);
    for (let i = 0; i < 4; i++) {
      const x = 2 + i * 9;
      const y = i % 2 ? 2 : 10;
      rect(g, x, y, 2, 4, 'rgba(30,22,14,0.7)');
      rect(g, x + 3, y, 2, 4, 'rgba(30,22,14,0.7)');
    }
    return c;
  },
  fo_deer_prints(rng) {
    const { c, g } = newCanvas(40, 18);
    for (let i = 0; i < 4; i++) {
      const x = 2 + i * 10;
      const y = i % 2 ? 2 : 10;
      rect(g, x, y + 1, 2, 5, 'rgba(30,22,14,0.65)');
      rect(g, x + 3, y, 2, 5, 'rgba(30,22,14,0.65)');
    }
    return c;
  },
  fo_fox_prints(rng) {
    const { c, g } = newCanvas(34, 16);
    for (let i = 0; i < 4; i++) {
      const x = 2 + i * 8;
      const y = i % 2 ? 2 : 9;
      rect(g, x + 1, y + 2, 3, 2, 'rgba(30,22,14,0.65)');
      rect(g, x, y, 1, 1, 'rgba(30,22,14,0.65)');
      rect(g, x + 2, y - 1, 1, 1, 'rgba(30,22,14,0.65)');
      rect(g, x + 4, y, 1, 1, 'rgba(30,22,14,0.65)');
    }
    return c;
  }
};

export function buildForestDecalTexture(scene) {
  if (scene.textures.exists('forest_decals')) return scene.registry.get('forestDecalFrames');
  const pieces = [];
  FOREST.decals.forEach((d, ti) => {
    const gen = DECAL_GEN[d.type];
    if (!gen) return;
    for (let v = 0; v < (d.variants || 1); v++) {
      const rng = makeRng(0xF0F0 + ti * 131 + v * 7907);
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
  const tex = scene.textures.addCanvas('forest_decals', c);
  const frames = {};
  pieces.forEach(p => {
    tex.add(p.name, 0, p.x, p.y, p.canvas.width, p.canvas.height);
    (frames[p.type] = frames[p.type] || []).push(p.name);
  });
  scene.registry.set('forestDecalFrames', frames);
  return frames;
}

// ---------------------------------------------------------------------------------------------
// OBSTÁCULOS
// ---------------------------------------------------------------------------------------------
// w x h = tamaño del dibujo (sin la sombra). box (opcional): colisión solo en una parte del dibujo
// { ox, oy, w, h } (los árboles solo chocan por el tronco: la copa pasa por encima).
export const FOREST_PROPS = {
  fo_tree: { w: 76, h: 92, box: { ox: 28, oy: 70, w: 20, h: 16 } },
  fo_tree_2: { w: 60, h: 96, box: { ox: 21, oy: 78, w: 18, h: 14 } },
  fo_trunk: { w: 92, h: 26 },
  fo_trunk_v: { w: 26, h: 92 },
  fo_stump: { w: 28, h: 22 },
  fo_rock: { w: 34, h: 26 },
  fo_rock_2: { w: 52, h: 38 },
  fo_bale: { w: 40, h: 34 },
  fo_woodpile: { w: 64, h: 34 },
  // La caseta: choca toda su planta (tejado y fachada). Solo quedan fuera los 24 px de arriba (al
  // pasar por detrás, la cabeza del jugador queda tapada por el tejado) y la sombra del suelo.
  fo_shed: { w: 300, h: 206, box: { ox: 4, oy: 24, w: 292, h: 172 } },
  fo_shed_open: { w: 300, h: 206, box: { ox: 4, oy: 24, w: 292, h: 172 } }
};

// Árbol de copa redonda (encina/roble): tronco abajo y copa grande con luces y sombras.
function treeCanvas(seed) {
  const { c, g } = newCanvas(76, 92);
  const rng = makeRng(seed);
  rect(g, 30, 60, 16, 26, '#2a1d12');       // tronco
  rect(g, 32, 60, 12, 26, '#4a3220');
  rect(g, 33, 62, 3, 22, '#5e4129');
  rect(g, 26, 84, 24, 4, '#2a1d12');        // raíces
  ellipse(g, 38, 38, 36, 32, '#14240f');    // copa: contorno
  ellipse(g, 38, 37, 33, 29, '#24401a');
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * 22;
    ellipse(g, 38 + Math.cos(a) * d, 36 + Math.sin(a) * d * 0.8, 9, 7, rng() < 0.5 ? '#2f5222' : '#1d3415');
  }
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI * 0.8 + rng() * Math.PI * 0.6;
    const d = 8 + rng() * 16;
    ellipse(g, 34 + Math.cos(a) * d, 30 + Math.sin(a) * d, 5, 4, '#3f6b2c');
  }
  return c;
}

// Pino: copa en pisos triangulares.
function pineCanvas(seed) {
  const { c, g } = newCanvas(60, 96);
  rect(g, 24, 72, 12, 22, '#2a1d12');
  rect(g, 26, 72, 8, 22, '#4a3220');
  const tier = (y, half, h) => {
    g.fillStyle = '#0f1f12';
    g.beginPath(); g.moveTo(30, y - h); g.lineTo(30 + half + 2, y + 1); g.lineTo(30 - half - 2, y + 1); g.closePath(); g.fill();
    g.fillStyle = '#1e3a22';
    g.beginPath(); g.moveTo(30, y - h + 2); g.lineTo(30 + half, y); g.lineTo(30 - half, y); g.closePath(); g.fill();
    g.fillStyle = '#2c5230';
    g.beginPath(); g.moveTo(30, y - h + 4); g.lineTo(30 - 2, y - 2); g.lineTo(30 - half + 4, y - 2); g.closePath(); g.fill();
  };
  tier(78, 28, 30);
  tier(58, 23, 28);
  tier(38, 17, 26);
  tier(20, 10, 20);
  return c;
}

function trunkCanvas() {
  const { c, g } = newCanvas(92, 26);
  rect(g, 0, 2, 92, 22, '#2a1d12');
  rect(g, 2, 4, 86, 18, '#5a3d24');
  rect(g, 2, 6, 86, 3, '#6f4c2d');
  for (let x = 8; x < 84; x += 13) rect(g, x, 12, 6, 1, '#3d2a18');
  rect(g, 84, 3, 8, 20, '#2a1d12');          // corte (anillos)
  rect(g, 86, 5, 5, 16, '#b08a5a');
  rect(g, 87, 9, 3, 8, '#8a6a42');
  rect(g, 28, 0, 3, 4, '#3d2a18');           // rama rota
  rect(g, 56, 22, 3, 4, '#3d2a18');
  rect(g, 40, 5, 6, 3, '#3f6b2c');           // musgo
  return c;
}

function stumpCanvas() {
  const { c, g } = newCanvas(28, 22);
  rect(g, 3, 8, 22, 13, '#2a1d12');
  rect(g, 5, 9, 18, 11, '#4a3220');
  ellipse(g, 14, 8, 11, 6, '#2a1d12');
  ellipse(g, 14, 8, 9, 4, '#b08a5a');
  ellipse(g, 14, 8, 5, 2, '#8a6a42');
  rect(g, 0, 18, 4, 3, '#2a1d12');
  rect(g, 24, 18, 4, 3, '#2a1d12');
  return c;
}

function rockCanvas(w, h, seed) {
  const { c, g } = newCanvas(w, h);
  const rng = makeRng(seed);
  ellipse(g, w / 2, h / 2 + 1, w / 2, h / 2 - 1, '#2b2a27');
  ellipse(g, w / 2, h / 2, w / 2 - 2, h / 2 - 3, '#6b6860');
  ellipse(g, w / 2 - 3, h / 2 - 3, w / 3, h / 4, '#8a867b');
  for (let i = 0; i < 6; i++) rect(g, 4 + rng() * (w - 10), 4 + rng() * (h - 10), 3, 1, '#4a4842');
  rect(g, w * 0.55, h * 0.25, 5, 3, '#3f6b2c'); // musgo
  return c;
}

function baleCanvas() {
  const { c, g } = newCanvas(40, 34);
  ellipse(g, 20, 17, 20, 17, '#5a4316');
  ellipse(g, 20, 17, 18, 15, '#c9a94a');
  ellipse(g, 20, 17, 12, 10, '#b08d35');
  ellipse(g, 20, 17, 6, 5, '#9a7a2a');
  for (let i = 0; i < 10; i++) rect(g, 6 + (i * 7) % 28, 6 + (i * 5) % 22, 3, 1, '#e2c76a');
  return c;
}

function woodpileCanvas() {
  const { c, g } = newCanvas(64, 34);
  const log = (x, y) => {
    ellipse(g, x, y, 7, 7, '#2a1d12');
    ellipse(g, x, y, 5, 5, '#b08a5a');
    ellipse(g, x, y, 2, 2, '#8a6a42');
  };
  [[8, 26], [22, 26], [36, 26], [50, 26], [15, 15], [29, 15], [43, 15], [22, 6], [36, 6]].forEach(([x, y]) => log(x, y));
  return c;
}

// LA CASETA: construcción amplia de PIEDRA con tejado de tejas oscuras, un farol y la gran PUERTA
// ROJA METÁLICA, lisa y sin adornos (sin carteles ni ventanas: solo la estructura y su puerta) (abierta = hueco oscuro con la puerta subida). Abajo, un zócalo de
// piedra y la sombra de contacto con el suelo, dibujados aquí mismo (sin sombra desplazada, que la
// hacía parecer flotar).
function shedCanvas(open) {
  const W = 300;
  const H = 206;
  const { c, g } = newCanvas(W, H);
  const rng = makeRng(0x5ED);
  // Sombra de contacto con el suelo (por debajo y a los lados del zócalo)
  g.fillStyle = 'rgba(8, 10, 6, 0.45)';
  g.fillRect(0, H - 10, W, 10);
  g.fillStyle = 'rgba(8, 10, 6, 0.3)';
  g.fillRect(2, H - 12, W - 4, 2);
  // Tejado de tejas (se ve desde arriba, inclinado): filas de tejas pizarra con luz arriba
  rect(g, 4, 0, W - 8, 66, '#1a1714');
  for (let y = 2, row = 0; y < 62; y += 8, row++) {
    for (let x = 6 + (row % 2) * 7; x < W - 10; x += 14) {
      const shade = ['#4a4038', '#3f362f', '#544a40'][Math.floor(rng() * 3)];
      rect(g, x, y, 13, 7, shade);
      rect(g, x, y, 13, 1, '#6b5f52');
      rect(g, x + 12, y, 1, 7, '#2a241f');
    }
  }
  rect(g, 4, 62, W - 8, 5, '#2a241f');        // alero de madera
  rect(g, 4, 66, W - 8, 2, '#120f0c');
  // Fachada de PIEDRA: mampostería irregular con juntas de mortero oscuro
  rect(g, 6, 68, W - 12, H - 80, '#2c2924');  // mortero
  const stoneCols = ['#7a7266', '#6b645a', '#857c6e', '#5f594f', '#8e8574'];
  for (let y = 69, row = 0; y < H - 14; row++) {
    const h = 10 + Math.floor(rng() * 4);
    let x = 7 - (row % 2) * 8;
    while (x < W - 7) {
      const w = 16 + Math.floor(rng() * 14);
      const x0 = Math.max(7, x);
      const x1 = Math.min(W - 7, x + w - 2);
      if (x1 - x0 > 3) {
        const col = stoneCols[Math.floor(rng() * stoneCols.length)];
        rect(g, x0, y, x1 - x0, h - 2, col);
        rect(g, x0, y, x1 - x0, 1, '#a39a88');          // luz arriba
        rect(g, x0, y + h - 3, x1 - x0, 1, '#4a453d');  // sombra abajo
        if (rng() < 0.25) rect(g, x0 + 3, y + 3, 4, 2, '#4f6b34'); // musgo
      }
      x += w;
    }
    y += h;
  }
  // Esquinas de sillares grandes
  for (let y = 70; y < H - 16; y += 18) {
    rect(g, 6, y, 14, 15, '#918876'); rect(g, 6, y, 14, 1, '#b0a690');
    rect(g, W - 20, y + 9, 14, 15, '#918876'); rect(g, W - 20, y + 9, 14, 1, '#b0a690');
  }
  // Zócalo de piedra más oscuro, apoyado en el suelo
  rect(g, 4, H - 16, W - 8, 8, '#3d3a33');
  for (let x = 6; x < W - 8; x += 18) rect(g, x, H - 15, 16, 6, '#55504a');
  // Farol encima de la puerta
  rect(g, 144, 72, 12, 10, '#1f1a14');
  rect(g, 146, 74, 8, 6, '#fde68a');
  rect(g, 147, 75, 3, 2, '#fffbeb');
  // PUERTA ROJA METÁLICA (marco gris y chapa roja lisa)
  const dx = 110;
  const dw = 80;
  const dy = 88;
  const dh = H - 16 - 88;
  rect(g, dx - 6, dy - 6, dw + 12, dh + 6, '#2b2f35');
  rect(g, dx - 4, dy - 4, dw + 8, dh + 4, '#6b7280');
  if (open) {
    rect(g, dx, dy, dw, dh, '#050608');                    // hueco oscuro
    rect(g, dx, dy, dw, 16, '#7f1d1d');                    // la puerta enrollada arriba
    for (let x = dx; x < dx + dw; x += 6) rect(g, x, dy + 2, 3, 12, '#b91c1c');
    rect(g, dx + 4, dy + 30, 18, 3, '#7c3aed');            // ojos/brillos dentro (algo espera)
    rect(g, dx + dw - 22, dy + 30, 18, 3, '#7c3aed');
  } else {
    // Puerta lisa, sin adornos: chapa roja oscura con el borde más oscuro, un degradado muy suave
    // hacia abajo y la junta de las dos hojas apenas visible.
    rect(g, dx, dy, dw, dh, '#5f1414');
    const reds = ['#9f1c1c', '#981a1a', '#911818', '#8a1717', '#831515', '#7c1414'];
    for (let y = dy + 2, i = 0; y < dy + dh - 2; y += 2, i++) {
      rect(g, dx + 2, y, dw - 4, 2, reds[Math.min(reds.length - 1, Math.floor((i / ((dh - 4) / 2)) * reds.length))]);
    }
    rect(g, dx + 2, dy + 2, dw - 4, 1, '#b42323');            // luz arriba
    rect(g, dx + Math.floor(dw / 2), dy + 3, 1, dh - 6, '#6a1515'); // junta de las dos hojas
  }
  return c;
}

export function buildForestPropTextures(scene) {
  if (scene.textures.exists('fo_tree')) return;
  const list = [
    ['fo_tree', treeCanvas(0x7AEE), 6, 0.4],
    ['fo_tree_2', pineCanvas(0x9A1E), 6, 0.4],
    ['fo_trunk', trunkCanvas(), 4, 0.42],
    ['fo_stump', stumpCanvas(), 3, 0.42],
    ['fo_rock', rockCanvas(34, 26, 0x50C1), 3, 0.42],
    ['fo_rock_2', rockCanvas(52, 38, 0x50C2), 4, 0.42],
    ['fo_bale', baleCanvas(), 4, 0.42],
    ['fo_woodpile', woodpileCanvas(), 4, 0.42],
    ['fo_shed', shedCanvas(false), 0, 0],
    ['fo_shed_open', shedCanvas(true), 0, 0]
  ];
  // Tronco caído en vertical (girado 90°)
  const t = trunkCanvas();
  const v = newCanvas(t.height, t.width);
  v.g.translate(t.height, 0);
  v.g.rotate(Math.PI / 2);
  v.g.drawImage(t, 0, 0);
  list.push(['fo_trunk_v', v.c, 4, 0.42]);
  list.forEach(([key, canvas, off, alpha]) => scene.textures.addCanvas(key, withShadow(canvas, off, alpha)));
}
