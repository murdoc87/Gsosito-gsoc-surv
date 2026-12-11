// @ts-nocheck
// Texturas del suelo exterior, generadas en pixel art (configuración en data/floor.js):
//   · 'floor_base': base de asfalto que se repite sin costuras.
//   · 'floor_decals': UNA sola textura con todos los detalles (grietas, baches, papeles…) como
//     frames con nombre "tipo_variante". Al compartir textura, Phaser los dibuja todos de una vez.
import { FLOOR } from './data/floor.js?v=204';

// Generador pseudoaleatorio con semilla (mulberry32): mismo resultado en cada carga.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const between = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));

function px(g, x, y, color) {
  g.fillStyle = color;
  g.fillRect(x, y, 1, 1);
}

function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return { c, g };
}

// Rellena una forma definida por inside(x, y) con un relleno, borde oscuro arriba y claro abajo
// (da sensación de hundimiento, como un bache) y un tramado suave en el borde si `soft`.
function fillShape(g, w, h, rng, inside, opts) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      const up = inside(x, y - 1);
      const down = inside(x, y + 1);
      const edge = !up || !down || !inside(x - 1, y) || !inside(x + 1, y);
      if (edge && opts.soft && rng() < 0.35) continue;
      let c = opts.fill(x, y);
      if (!up && opts.topEdge) c = opts.topEdge;
      else if (!down && opts.bottomEdge) c = opts.bottomEdge;
      else if (edge && opts.edge) c = opts.edge;
      px(g, x, y, c);
    }
  }
}

function blobInside(rng, w, h, count, rxRange, ryRange) {
  const blobs = [];
  for (let i = 0; i < count; i++) {
    const rx = rxRange[0] + rng() * (rxRange[1] - rxRange[0]);
    const ry = ryRange[0] + rng() * (ryRange[1] - ryRange[0]);
    blobs.push({ cx: rx + 1 + rng() * Math.max(0, w - 2 * rx - 2), cy: ry + 1 + rng() * Math.max(0, h - 2 * ry - 2), rx, ry });
  }
  return (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    for (const b of blobs) {
      const dx = (x + 0.5 - b.cx) / b.rx;
      const dy = (y + 0.5 - b.cy) / b.ry;
      if (dx * dx + dy * dy <= 1) return true;
    }
    return false;
  };
}

// Matojo de hierba: briznas que salen de (x, y) hacia arriba, oscuras abajo y claras en la punta.
function drawTuft(g, rng, x0, y0, blades) {
  for (let i = 0; i < blades; i++) {
    let x = x0 + between(rng, -2, 2);
    const len = between(rng, 3, 8);
    const lean = rng() < 0.5 ? -1 : 1;
    for (let j = 0; j < len; j++) {
      const y = y0 - j;
      if (j > 1 && rng() < 0.3) x += lean;
      if (x < 0 || y < 0) break;
      px(g, x, y, j < len * 0.35 ? '#3e5a32' : (j < len * 0.75 ? '#55763f' : '#6f9150'));
    }
  }
}

// --- Generadores de cada tipo de detalle: devuelven un canvas -----------------------------------

const GEN = {
  gravel(rng) {
    const { c, g } = newCanvas(18, 12);
    const n = between(rng, 6, 12);
    const stones = [];
    for (let i = 0; i < n; i++) stones.push([between(rng, 1, 15), between(rng, 1, 9), rng() < 0.3]);
    // Sombras primero y piedras encima
    stones.forEach(([x, y, big]) => { px(g, x, y + 1, '#2f3238'); if (big) px(g, x + 1, y + 1, '#2f3238'); });
    stones.forEach(([x, y, big]) => {
      const col = pick(rng, ['#6b707b', '#5f646e', '#565b64', '#73695c']);
      px(g, x, y, col);
      if (big) px(g, x + 1, y, col);
    });
    return c;
  },

  crack(rng) {
    const S = 48;
    const { c, g } = newCanvas(S, S);
    const dark = new Set();
    const walk = (x, y, ang, steps, wobble) => {
      for (let i = 0; i < steps; i++) {
        ang += (rng() - 0.5) * wobble;
        x += Math.cos(ang);
        y += Math.sin(ang);
        const ix = Math.round(x);
        const iy = Math.round(y);
        if (ix < 1 || iy < 1 || ix > S - 2 || iy > S - 3) return [];
        dark.add(`${ix},${iy}`);
        if (rng() < 0.18) dark.add(`${ix + 1},${iy}`);
        // Ramas
        if (steps > 12 && i > 6 && rng() < 0.08) walk(ix, iy, ang + (rng() < 0.5 ? 1 : -1) * (0.7 + rng() * 0.5), between(rng, 5, 12), 0.6);
      }
      return [];
    };
    walk(between(rng, 3, 10), between(rng, 12, 36), (rng() - 0.5) * 0.8, between(rng, 30, 44), 0.7);
    // Borde claro debajo (relieve) y luego la grieta oscura
    dark.forEach(k => {
      const [x, y] = k.split(',').map(Number);
      if (!dark.has(`${x},${y + 1}`)) px(g, x, y + 1, '#565b65');
    });
    dark.forEach(k => {
      const [x, y] = k.split(',').map(Number);
      px(g, x, y, '#25282d');
    });
    return c;
  },

  // Variante 0: bache (hundido, con borde oscuro arriba y claro abajo). Resto: parche de
  // reparación, asfalto más nuevo y oscuro con bordes rectos, como los de las carreteras.
  patch(rng, variant) {
    if (variant === 0) {
      const w = 36;
      const h = 26;
      const { c, g } = newCanvas(w, h);
      const inside = blobInside(rng, w, h, 3, [6, 11], [4, 8]);
      const deep = blobInside(rng, w, h, 1, [4, 6], [3, 4]);
      fillShape(g, w, h, rng, inside, {
        fill: (x, y) => (deep(x, y) ? '#34373d' : (rng() < 0.2 ? '#3f424a' : '#3b3e45')),
        topEdge: '#2c2f34',
        bottomEdge: '#5b606a'
      });
      for (let k = 0; k < 6; k++) {
        const x = between(rng, 0, w - 1);
        const y = between(rng, 0, h - 1);
        if (!inside(x, y)) px(g, x, y, rng() < 0.6 ? '#5a5f69' : '#383b41');
      }
      return c;
    }
    const w = between(rng, 40, 58);
    const h = between(rng, 24, 36);
    const { c, g } = newCanvas(w + 2, h + 2);
    // Bordes casi rectos: cada lado se desplaza 0-1 px de vez en cuando.
    const offs = (n) => { let o = 0; return Array.from({ length: n }, () => { if (rng() < 0.12) o = o === 0 ? 1 : 0; return o; }); };
    const top = offs(w);
    const bottom = offs(w);
    const left = offs(h);
    const right = offs(h);
    const inside = (x, y) => x >= 1 + (left[y - 1] || 0) && x <= w - (right[y - 1] || 0) &&
      y >= 1 + (top[x - 1] || 0) && y <= h - (bottom[x - 1] || 0);
    for (let y = 0; y < h + 2; y++) {
      for (let x = 0; x < w + 2; x++) {
        if (!inside(x, y)) continue;
        let col = rng() < 0.18 ? '#3d4048' : (rng() < 0.5 ? '#393c43' : '#3b3e45');
        if (!inside(x, y - 1) || !inside(x - 1, y)) col = '#30333a';
        else if (!inside(x, y + 1) || !inside(x + 1, y)) col = '#50545d';
        px(g, x, y, col);
      }
    }
    return c;
  },

  oil(rng) {
    const w = 30;
    const h = 20;
    const { c, g } = newCanvas(w, h);
    const inside = blobInside(rng, w, h, 3, [5, 10], [3, 6]);
    fillShape(g, w, h, rng, inside, { fill: () => (rng() < 0.15 ? '#36383f' : '#323439'), soft: true });
    // Brillo tornasolado
    let x = between(rng, 9, 18);
    let y = between(rng, 6, 11);
    const sheen = ['#4b3f6b', '#2f5d62', '#5f5a30', '#3f4f6e'];
    for (let i = 0; i < 5; i++) {
      if (inside(x, y)) px(g, x, y, sheen[i % sheen.length]);
      x += 1;
      y += rng() < 0.4 ? (rng() < 0.5 ? -1 : 1) : 0;
    }
    return c;
  },

  puddle(rng) {
    const w = 32;
    const h = 16;
    const { c, g } = newCanvas(w, h);
    const inside = blobInside(rng, w, h, 2, [7, 13], [3, 5]);
    fillShape(g, w, h, rng, inside, { fill: () => (rng() < 0.1 ? '#3f4d5e' : '#3a4757'), edge: '#313c4a' });
    // Reflejo
    const y = between(rng, 4, 6);
    const x0 = between(rng, 8, 14);
    const len = between(rng, 4, 7);
    for (let i = 0; i < len; i++) if (inside(x0 + i, y)) px(g, x0 + i, y, '#7d91a6');
    if (inside(x0 + len + 2, y + 1)) px(g, x0 + len + 2, y + 1, '#9fb2c4');
    return c;
  },

  papers(rng) {
    const { c, g } = newCanvas(16, 14);
    const n = between(rng, 2, 3);
    for (let i = 0; i < n; i++) {
      const crumpled = rng() < 0.3;
      const w = crumpled ? 3 : between(rng, 4, 5);
      const h = crumpled ? 3 : between(rng, 4, 6);
      const x = between(rng, 0, 15 - w - 1);
      const y = between(rng, 0, 13 - h - 1);
      g.fillStyle = '#2c2f35';
      g.fillRect(x + 1, y + 1, w, h);
      g.fillStyle = crumpled ? '#bdb7a1' : pick(rng, ['#d8d3c2', '#cbc5b0', '#e0dccd']);
      g.fillRect(x, y, w, h);
      if (crumpled) {
        px(g, x + 1, y, '#e6e1d0');
        px(g, x + 2, y + 2, '#9e9883');
      } else {
        for (let ly = y + 1; ly < y + h - 1; ly += 2) {
          g.fillStyle = '#9e9883';
          g.fillRect(x + 1, ly, Math.max(1, w - 2 - (rng() < 0.5 ? 1 : 0)), 1);
        }
      }
    }
    return c;
  },

  // Mata de hierbajos: 2-3 matojos juntos con algo de tierra en la base.
  weeds(rng) {
    const w = 24;
    const h = 14;
    const { c, g } = newCanvas(w, h);
    const n = between(rng, 2, 3);
    for (let k = 0; k < n; k++) {
      const x = between(rng, 5, w - 6);
      const y = between(rng, h - 4, h - 2);
      for (let d = 0; d < 3; d++) px(g, x + between(rng, -2, 2), y + 1, rng() < 0.5 ? '#3a352f' : '#2f3329');
      drawTuft(g, rng, x, y, between(rng, 4, 7));
    }
    return c;
  },

  // Calva de tierra donde falta el asfalto: borde roto (sombra arriba, labio claro abajo),
  // tierra tramada con piedrecitas y hierbajos que crecen en el borde.
  dirt(rng) {
    const w = between(rng, 56, 80);
    const h = between(rng, 36, 50);
    const { c, g } = newCanvas(w, h);
    const inside0 = blobInside(rng, w, h - 6, 4, [9, 18], [6, 11]);
    const inside = (x, y) => inside0(x, y);
    const earth = ['#574c43', '#5d5147', '#52473f', '#625649'];
    fillShape(g, w, h, rng, inside, {
      fill: () => pick(rng, earth),
      topEdge: '#2e2b29',
      bottomEdge: '#5c616b',
      soft: false
    });
    // Piedrecitas
    for (let k = 0; k < 14; k++) {
      const x = between(rng, 0, w - 1);
      const y = between(rng, 0, h - 1);
      if (inside(x, y) && inside(x, y + 1)) {
        px(g, x, y, rng() < 0.6 ? '#7a6f63' : '#867b6d');
        px(g, x, y + 1, '#3f3833');
      }
    }
    // Hierbajos en el borde
    const tufts = between(rng, 2, 4);
    for (let k = 0, tries = 0; k < tufts && tries < 200; tries++) {
      const x = between(rng, 3, w - 4);
      const y = between(rng, 6, h - 8);
      if (inside(x, y) && (!inside(x, y + 3) || !inside(x - 4, y) || !inside(x + 4, y))) {
        drawTuft(g, rng, x, y, between(rng, 4, 8));
        k++;
      }
    }
    return c;
  },

  debris(rng, variant) {
    const { c, g } = newCanvas(12, 9);
    if (variant === 0) {
      // Lata aplastada
      g.fillStyle = '#2c2f35'; g.fillRect(3, 4, 5, 3);
      g.fillStyle = '#8f97a2'; g.fillRect(2, 3, 5, 3);
      g.fillStyle = '#a83a3a'; g.fillRect(4, 3, 2, 3);
      px(g, 2, 3, '#c3c9d1');
    } else if (variant === 1) {
      // Colillas
      for (let i = 0; i < 2; i++) {
        const x = between(rng, 1, 7);
        const y = between(rng, 1, 7);
        g.fillStyle = '#e5dfcf'; g.fillRect(x, y, 3, 1);
        px(g, x + 3, y, '#c9883a');
      }
    } else if (variant === 2) {
      // Cristales de botella
      for (let i = 0; i < 6; i++) {
        const x = between(rng, 1, 10);
        const y = between(rng, 1, 7);
        px(g, x, y, i % 3 === 0 ? '#7fc29a' : '#3f7a52');
      }
    } else if (variant === 3) {
      // Chapas de botella
      for (let i = 0; i < 2; i++) {
        const x = between(rng, 1, 7);
        const y = between(rng, 1, 4);
        g.fillStyle = '#2c2f35'; g.fillRect(x + 1, y + 1, 3, 3);
        g.fillStyle = i ? '#c0392b' : '#d4a017'; g.fillRect(x, y, 3, 3);
        px(g, x + 1, y + 1, '#e2e8f0');
      }
    } else {
      // Tuerca y tornillo
      g.fillStyle = '#2c2f35'; g.fillRect(3, 3, 4, 4);
      g.fillStyle = '#7d838c'; g.fillRect(2, 2, 4, 4);
      px(g, 3, 3, '#2f3238'); px(g, 4, 3, '#2f3238'); px(g, 2, 2, '#a3a9b2');
      g.fillStyle = '#6b717a'; g.fillRect(7, 5, 4, 1);
      px(g, 10, 4, '#8c929b'); px(g, 10, 6, '#8c929b');
    }
    return c;
  },

  // Grieta sellada con alquitrán (las "culebras" negras y brillantes de las carreteras).
  sealcrack(rng) {
    const w = 72;
    const h = 40;
    const { c, g } = newCanvas(w, h);
    const pts = new Set();
    let x = between(rng, 2, 8);
    let y = between(rng, 12, 28);
    let ang = (rng() - 0.5) * 0.5;
    const steps = between(rng, 45, 66);
    for (let i = 0; i < steps; i++) {
      ang += (rng() - 0.5) * 0.55;
      ang = Math.max(-0.9, Math.min(0.9, ang));
      x += Math.cos(ang);
      y += Math.sin(ang);
      const ix = Math.round(x);
      const iy = Math.round(y);
      if (ix < 1 || iy < 2 || ix > w - 3 || iy > h - 3) break;
      pts.add(`${ix},${iy}`);
      pts.add(`${ix},${iy + 1}`);
      if (rng() < 0.35) pts.add(`${ix + 1},${iy}`);
    }
    pts.forEach(k => {
      const [px0, py0] = k.split(',').map(Number);
      px(g, px0, py0, pts.has(`${px0},${py0 - 1}`) ? '#1f2024' : '#50535b'); // brillo arriba
    });
    return c;
  },

  // Hojas secas
  leaves(rng) {
    const { c, g } = newCanvas(20, 14);
    const n = between(rng, 4, 7);
    const cols = ['#8a5a2b', '#a8692e', '#6e4a26', '#9b8a3a', '#b4532a'];
    for (let i = 0; i < n; i++) {
      const x = between(rng, 1, 16);
      const y = between(rng, 1, 10);
      const col = pick(rng, cols);
      const wide = rng() < 0.6;
      px(g, x + 1, y + 2, '#2c2f35');
      g.fillStyle = col;
      g.fillRect(x, y, wide ? 3 : 2, 2);
      px(g, x + (wide ? 1 : 0), y + 1, '#4a3220');
    }
    return c;
  },

  // Arena/polvo acumulado: mancha clara y muy tenue (tramado al 50 %)
  dust(rng) {
    const w = 44;
    const h = 28;
    const { c, g } = newCanvas(w, h);
    const inside = blobInside(rng, w, h, 3, [7, 14], [5, 9]);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!inside(x, y)) continue;
        const edge = !inside(x - 2, y) || !inside(x + 2, y) || !inside(x, y - 2) || !inside(x, y + 2);
        if (rng() < (edge ? 0.75 : 0.45)) continue;
        px(g, x, y, rng() < 0.5 ? '#56554f' : '#5c5a53');
      }
    }
    return c;
  },

  // Plazas de aparcamiento pintadas (3 o 4), con la pintura gastada
  parking(rng, variant) {
    const bays = variant === 0 ? 4 : 3;
    const bw = 30;
    const w = bays * bw + 3;
    const h = 46;
    const { c, g } = newCanvas(w, h);
    for (let b = 0; b <= bays; b++) {
      const x = b * bw;
      for (let y = 2; y < h - 2; y++) {
        if (rng() < 0.15) continue;
        px(g, x, y, '#b0b3b9');
        if (rng() > 0.15) px(g, x + 1, y, '#8a8d93');
      }
    }
    // Tope de rueda en alguna plaza
    for (let b = 0; b < bays; b++) {
      if (rng() < 0.4) continue;
      const x = b * bw + 8;
      g.fillStyle = '#2c2f35'; g.fillRect(x + 1, 6, 14, 3);
      g.fillStyle = '#7d8189'; g.fillRect(x, 5, 14, 3);
      g.fillStyle = '#b8952f'; g.fillRect(x + 4, 5, 2, 3); g.fillRect(x + 9, 5, 2, 3);
    }
    return c;
  },

  // Captafaro (ojo de gato) de carretera
  stud(rng, variant) {
    const { c, g } = newCanvas(8, 7);
    g.fillStyle = '#1f2937'; g.fillRect(0, 1, 8, 5);
    g.fillStyle = '#9aa3af'; g.fillRect(1, 1, 6, 4);
    g.fillStyle = '#cbd5e1'; g.fillRect(1, 1, 6, 1);
    g.fillStyle = variant === 0 ? '#f59e0b' : '#ef4444'; g.fillRect(2, 3, 4, 1);
    g.fillStyle = '#2c2f35'; g.fillRect(1, 6, 7, 1);
    return c;
  },

  // Rejilla de desagüe
  drain() {
    const w = 30;
    const h = 16;
    const { c, g } = newCanvas(w, h);
    g.fillStyle = '#26282d'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5b6068'; g.fillRect(1, 1, w - 2, 1);
    g.fillStyle = '#16171a'; g.fillRect(2, 3, w - 4, h - 5);
    for (let x = 3; x < w - 3; x += 3) {
      g.fillStyle = '#4e535b'; g.fillRect(x, 3, 1, h - 5);
      px(g, x, 3, '#6b7079');
    }
    g.fillStyle = '#3a3d43'; g.fillRect(1, h - 2, w - 2, 1);
    return c;
  },

  // Flecha de carril pintada, muy gastada
  arrow(rng) {
    const w = 30;
    const h = 62;
    const { c, g } = newCanvas(w, h);
    const inside = (x, y) => {
      if (y >= 22 && y <= 59) return x >= 11 && x <= 18;           // fuste
      if (y >= 2 && y < 22) { const half = (y - 2) * 0.7; return Math.abs(x - 14.5) <= half; } // punta
      return false;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!inside(x, y) || rng() < 0.28) continue;
        px(g, x, y, inside(x, y + 1) ? '#b0b3b9' : '#8a8d93');
      }
    }
    return c;
  },

  tire(rng) {
    const w = 64;
    const h = 16;
    const { c, g } = newCanvas(w, h);
    const bend = (rng() < 0.5 ? -1 : 1) * (1 + rng() * 2.5);
    [4, 10].forEach(base => {
      for (let x = 0; x < w; x++) {
        const fade = Math.min(x, w - 1 - x) / 10; // se difumina en los extremos
        if (rng() > Math.min(1, fade)) continue;
        if (x % 4 === 0) continue; // dibujo de la rueda
        const y = Math.round(base + Math.sin((x / w) * Math.PI) * bend);
        px(g, x, y, '#383b42');
        if (rng() < 0.7) px(g, x, y + 1, '#3b3e45');
      }
    });
    return c;
  },

  paint(rng, variant) {
    const w = 46;
    const h = 7;
    const { c, g } = newCanvas(w, h);
    const top = variant === 0 ? '#b3922f' : '#b4b7bd';
    const bottom = variant === 0 ? '#8c7226' : '#8a8d94';
    const holes = new Set();
    for (let i = 0; i < 4; i++) {
      const hx = between(rng, 3, 40);
      const hy = between(rng, 1, 3);
      holes.add(`${hx},${hy}`); holes.add(`${hx + 1},${hy}`); holes.add(`${hx},${hy + 1}`);
    }
    for (let y = 1; y <= 4; y++) {
      for (let x = 3; x < 43; x++) {
        const endFade = x < 6 || x > 39 ? 0.45 : 0.12;
        if (holes.has(`${x},${y}`) || rng() < endFade) continue;
        px(g, x, y, y === 4 ? bottom : top);
      }
    }
    return c;
  },

  manhole() {
    const S = 24;
    const { c, g } = newCanvas(S, S);
    const cx = 11.5;
    const cy = 11.5;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= 10.6 && d > 9.4) px(g, x, y, '#2a2c31');
        else if (d <= 9.4) {
          let col = (y % 3 === 0) ? '#3c4047' : '#525760';
          if (d > 7.8 && x + y < 22) col = '#6b7079'; // brillo arriba a la izquierda
          px(g, x, y, col);
        } else if (d <= 11.6 && x + y > 24) {
          px(g, x, y, '#30333a'); // sombra abajo a la derecha
        }
      }
    }
    return c;
  }
};

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Suelo base: asfalto de carretera. Betún gris uniforme + árido (piedrecitas de 1 px claras y
// oscuras muy repartidas) + alguna piedra de 2 px con sombra. Una variación de tono muy suave que
// se repite exactamente cada baseSize px (sin costuras). Se pinta con ImageData (rápido).
export function buildFloorBaseTexture(scene) {
  if (scene.textures.exists('floor_base')) return;
  const S = FLOOR.baseSize;
  const { c, g } = newCanvas(S, S);
  const rng = makeRng(0xA5FA17);
  const image = g.createImageData(S, S);
  const d = image.data;
  const base = hexToRgb(FLOOR.baseColor);
  const lights = FLOOR.aggregateLight.map(hexToRgb);
  const darks = FLOOR.aggregateDark.map(hexToRgb);
  const pL = FLOOR.aggregateLightChance;
  const pD = FLOOR.aggregateDarkChance;

  const G = 2;
  const lattice = Array.from({ length: G * G }, () => rng());
  const lat = (i, j) => lattice[((j % G) + G) % G * G + ((i % G) + G) % G];
  const smooth = t => t * t * (3 - 2 * t);

  const put = (x, y, rgb, wear = 0) => {
    const k = ((((y % S) + S) % S) * S + (((x % S) + S) % S)) * 4;
    d[k] = Math.max(0, Math.min(255, rgb[0] + wear));
    d[k + 1] = Math.max(0, Math.min(255, rgb[1] + wear));
    d[k + 2] = Math.max(0, Math.min(255, rgb[2] + wear));
    d[k + 3] = 255;
  };

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const fx = (x / S) * G;
      const fy = (y / S) * G;
      const i = Math.floor(fx);
      const j = Math.floor(fy);
      const tx = smooth(fx - i);
      const ty = smooth(fy - j);
      const low = (lat(i, j) * (1 - tx) + lat(i + 1, j) * tx) * (1 - ty) + (lat(i, j + 1) * (1 - tx) + lat(i + 1, j + 1) * tx) * ty;
      const wear = Math.round((low - 0.5) * 2 * FLOOR.baseWear);
      const r = rng();
      let col = base;
      if (r < pL) col = lights[Math.floor(rng() * lights.length)];
      else if (r < pL + pD) col = darks[Math.floor(rng() * darks.length)];
      put(x, y, col, wear);
    }
  }
  // Piedras de 2 px con sombra abajo a la derecha (dan el relieve del árido).
  const stones = FLOOR.stoneColors.map(hexToRgb);
  const shadow = hexToRgb('#2f3034');
  const count = Math.round(S * S * FLOOR.stoneChance);
  for (let n = 0; n < count; n++) {
    const x = Math.floor(rng() * S);
    const y = Math.floor(rng() * S);
    const col = stones[Math.floor(rng() * stones.length)];
    const wide = rng() < 0.6;
    put(x + 1, y + 1, shadow);
    if (wide) put(x + 2, y + 1, shadow);
    put(x, y, col);
    if (wide) put(x + 1, y, col);
  }
  g.putImageData(image, 0, 0);
  scene.textures.addCanvas('floor_base', c);
}

// Genera todos los detalles y los coloca en una sola textura ('floor_decals'), con un frame por
// dibujo. Devuelve { tipo: [nombres de frame] }.
export function buildFloorDecalTexture(scene) {
  if (scene.textures.exists('floor_decals')) return scene.registry.get('floorDecalFrames');
  const pieces = [];
  FLOOR.decals.forEach((d, ti) => {
    for (let v = 0; v < d.variants; v++) {
      const rng = makeRng(0x5EED + ti * 101 + v * 7919);
      pieces.push({ name: `${d.type}_${v}`, type: d.type, canvas: GEN[d.type](rng, v) });
    }
  });

  // Empaquetado en filas (de más alto a más bajo), con 2 px de separación.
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
  const atlasH = y + rowH;
  const { c, g } = newCanvas(ATLAS_W, atlasH);
  pieces.forEach(p => g.drawImage(p.canvas, p.x, p.y));

  const tex = scene.textures.addCanvas('floor_decals', c);
  const frames = {};
  pieces.forEach(p => {
    tex.add(p.name, 0, p.x, p.y, p.canvas.width, p.canvas.height);
    (frames[p.type] = frames[p.type] || []).push(p.name);
  });
  scene.registry.set('floorDecalFrames', frames);
  return frames;
}
