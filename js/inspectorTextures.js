// @ts-nocheck
// Texturas del Inspector de EULEN (jefe final del turno de día), generadas en pixel art.
import { pxRect, registerCanvasTexture } from './textures.js?v=204';

// Letras de 5x7 para los sellos
const FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#']
};

// Sello de tinta: palabra dentro de un marco doble, con la tinta gastada (huecos al azar).
function stampMark(scene, key, word, scale, ink, inkLight) {
  const pad = 3 * scale;
  const letterW = 5 * scale;
  const gap = scale;
  const textW = word.length * letterW + (word.length - 1) * gap;
  const w = textW + pad * 2 + 4;
  const h = 7 * scale + pad * 2 + 4;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  registerCanvasTexture(scene, key, w, h, (g) => {
    const dot = (x, y) => { if (rnd() > 0.16) { g.fillStyle = rnd() < 0.2 ? inkLight : ink; g.fillRect(x, y, 1, 1); } };
    // Marco doble
    for (let x = 0; x < w; x++) { dot(x, 0); dot(x, 1); dot(x, h - 1); dot(x, h - 2); }
    for (let y = 0; y < h; y++) { dot(0, y); dot(1, y); dot(w - 1, y); dot(w - 2, y); }
    for (let x = 3; x < w - 3; x++) { dot(x, 3); dot(x, h - 4); }
    for (let y = 3; y < h - 3; y++) { dot(3, y); dot(w - 4, y); }
    // Letras
    [...word].forEach((ch, i) => {
      const rows = FONT[ch];
      const ox = 2 + pad + i * (letterW + gap);
      const oy = 2 + pad;
      rows.forEach((row, ry) => {
        for (let rx = 0; rx < 5; rx++) {
          if (row[rx] !== '#') continue;
          for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) dot(ox + rx * scale + sx, oy + ry * scale + sy);
        }
      });
    });
  });
}

// Sello de goma (la herramienta): pomo, mango de madera, bloque y goma del color de la tinta.
function stampTool(scene, key, rubber, rubberLight) {
  registerCanvasTexture(scene, key, 30, 36, (g) => {
    pxRect(g, 10, 0, 10, 8, '#0b0f17');
    pxRect(g, 11, 1, 8, 6, '#8b5a2b');
    pxRect(g, 12, 1, 3, 2, '#b87a45');
    pxRect(g, 12, 7, 6, 10, '#0b0f17');
    pxRect(g, 13, 7, 4, 10, '#7c4a24');
    pxRect(g, 2, 16, 26, 12, '#0b0f17');
    pxRect(g, 3, 17, 24, 10, '#a0522d');
    pxRect(g, 3, 17, 24, 2, '#c2703d');
    pxRect(g, 1, 27, 28, 8, '#0b0f17');
    pxRect(g, 2, 28, 26, 6, rubber);
    pxRect(g, 2, 28, 26, 1, rubberLight);
  });
}

export function buildInspectorTextures(scene) {
  // Inspector generado (una sola pose, de frente): gorra, gafas, bigote, chaleco reflectante y
  // portapapeles. Se usa si no existe img/Bosses/inspector.png.
  registerCanvasTexture(scene, 'inspector_boss', 48, 78, (g) => {
    pxRect(g, 10, 74, 28, 4, 'rgba(0,0,0,0.35)');
    // Piernas y zapatos
    pxRect(g, 15, 54, 18, 20, '#0b0f17');
    pxRect(g, 16, 55, 7, 17, '#1e293b');
    pxRect(g, 25, 55, 7, 17, '#1e293b');
    pxRect(g, 14, 71, 10, 4, '#0b0f17');
    pxRect(g, 24, 71, 10, 4, '#0b0f17');
    // Torso: camisa y chaleco reflectante
    pxRect(g, 10, 29, 28, 27, '#0b0f17');
    pxRect(g, 11, 30, 26, 25, '#f1f5f9');
    pxRect(g, 11, 31, 9, 24, '#d9e021');
    pxRect(g, 28, 31, 9, 24, '#d9e021');
    pxRect(g, 11, 31, 2, 24, '#eef36a');
    pxRect(g, 11, 41, 9, 3, '#e2e8f0');
    pxRect(g, 28, 41, 9, 3, '#e2e8f0');
    pxRect(g, 11, 49, 9, 3, '#e2e8f0');
    pxRect(g, 28, 49, 9, 3, '#e2e8f0');
    pxRect(g, 22, 31, 4, 12, '#1e3a8a'); // corbata
    pxRect(g, 13, 34, 5, 4, '#1e3a8a');  // placa
    pxRect(g, 14, 35, 3, 2, '#facc15');
    // Brazo izquierdo y portapapeles
    pxRect(g, 5, 31, 7, 18, '#0b0f17');
    pxRect(g, 6, 32, 5, 14, '#f1f5f9');
    pxRect(g, 6, 45, 5, 3, '#f2c29b');
    pxRect(g, 33, 33, 14, 20, '#0b0f17');
    pxRect(g, 34, 34, 12, 18, '#8b5a2b');
    pxRect(g, 35, 36, 10, 15, '#f8fafc');
    pxRect(g, 38, 33, 4, 3, '#94a3b8');
    pxRect(g, 36, 39, 8, 1, '#94a3b8');
    pxRect(g, 36, 42, 7, 1, '#94a3b8');
    pxRect(g, 36, 45, 8, 1, '#94a3b8');
    pxRect(g, 36, 48, 5, 1, '#ef4444');
    pxRect(g, 33, 46, 4, 4, '#f2c29b');
    // Cabeza, gafas y bigote
    pxRect(g, 13, 11, 22, 20, '#0b0f17');
    pxRect(g, 14, 12, 20, 18, '#f2c29b');
    pxRect(g, 14, 25, 20, 5, '#e0a97f');
    pxRect(g, 15, 17, 8, 5, '#0b0f17');
    pxRect(g, 25, 17, 8, 5, '#0b0f17');
    pxRect(g, 16, 18, 6, 3, '#93c5fd');
    pxRect(g, 26, 18, 6, 3, '#93c5fd');
    pxRect(g, 16, 18, 2, 1, '#e0f2fe');
    pxRect(g, 26, 18, 2, 1, '#e0f2fe');
    pxRect(g, 23, 18, 2, 1, '#0b0f17');
    pxRect(g, 18, 24, 12, 3, '#5b3a29');
    pxRect(g, 20, 28, 8, 1, '#9a5b45');
    // Gorra con visera y emblema
    pxRect(g, 12, 4, 24, 10, '#0b0f17');
    pxRect(g, 13, 5, 22, 7, '#1e3a8a');
    pxRect(g, 13, 5, 22, 2, '#2b4fb0');
    pxRect(g, 10, 11, 28, 3, '#0b0f17');
    pxRect(g, 11, 11, 26, 2, '#172554');
    pxRect(g, 22, 6, 4, 4, '#facc15');
  });

  // Hoja de papel (proyectil): blanca, con renglones y la esquina doblada
  registerCanvasTexture(scene, 'paper_sheet', 12, 14, (g) => {
    pxRect(g, 0, 0, 12, 14, '#0b0f17');
    pxRect(g, 1, 1, 10, 12, '#f8fafc');
    pxRect(g, 8, 1, 3, 3, '#cbd5e1');
    pxRect(g, 2, 4, 7, 1, '#94a3b8');
    pxRect(g, 2, 6, 8, 1, '#94a3b8');
    pxRect(g, 2, 8, 6, 1, '#94a3b8');
    pxRect(g, 2, 10, 4, 1, '#ef4444');
  });

  stampMark(scene, 'stamp_denied', 'DENEGADO', 2, '#dc2626', '#f87171');
  stampMark(scene, 'stamp_approved', 'APROBADO', 3, '#16a34a', '#4ade80');
  stampTool(scene, 'stamp_tool_red', '#b91c1c', '#ef4444');
  stampTool(scene, 'stamp_tool_green', '#15803d', '#4ade80');
}
