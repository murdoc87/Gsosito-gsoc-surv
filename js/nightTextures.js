// @ts-nocheck
// Gráficos PROVISIONALES del TURNO DE NOCHE (pixel art generado por código):
//   · Enemigos de la finca: zorro, jabalí, ciervo, buitre, seta con patas, tractor y serpiente. Cada uno con dos
//     fotogramas '<tipo>_0' / '<tipo>_1' (la animación de andar se crea en SurvivorScene, animsList).
//     Miran a la IZQUIERDA (facingLeftByDefault: true en data/enemies.js).
//   · Nube de esporas de la seta ('spore_cloud').
//   · Jefes: EL ANACONDA (respaldo si no carga img/Bosses/anaconda.png), EL CIERVAN GOGH, LA SETA MADRE y sus proyectiles
//     (veneno, manchas de pintura y estrellas de colores).
//   · Proyectiles del dúo final (Director de UNION y su esbirro): grapa, carpeta, carta de despido y mesa.
// Para poner gráficos definitivos de un enemigo: añade su imagen en ENEMY_IMAGE_SPRITES
// (data/enemies.js) y estos quedan de respaldo.

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return { c, g };
}
function rect(g, x, y, w, h, col) { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function ellipse(g, cx, cy, rx, ry, col) { g.fillStyle = col; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill(); }
function circle(g, x, y, r, col) { ellipse(g, x, y, r, r, col); }

// Contorno oscuro de 1 px (para que se vean sobre el suelo oscuro de la noche).
function outlined(src, col = '#07080b') {
  const sil = canvas(src.width, src.height);
  sil.g.drawImage(src, 0, 0);
  sil.g.globalCompositeOperation = 'source-in';
  sil.g.fillStyle = col;
  sil.g.fillRect(0, 0, src.width, src.height);
  const out = canvas(src.width + 2, src.height + 2);
  [[0, 1], [2, 1], [1, 0], [1, 2]].forEach(([dx, dy]) => out.g.drawImage(sil.c, dx, dy));
  out.g.drawImage(src, 1, 1);
  return out.c;
}

// Espejo horizontal (los jefes sin imagen de 3 poses deben mirar a la DERECHA: shiftBosses.js los
// voltea al andar hacia la izquierda).
function mirrored(src) {
  const out = canvas(src.width, src.height);
  out.g.translate(src.width, 0);
  out.g.scale(-1, 1);
  out.g.drawImage(src, 0, 0);
  return out.c;
}

// Patas que se alternan: f = 0 o 1.
function legs(g, xs, y, h, col, f) {
  xs.forEach((x, i) => rect(g, x + ((i + f) % 2 ? 1 : -1), y, 2, h, col));
}

// ---------------------------------------------------------------------------------------------
// ENEMIGOS
// ---------------------------------------------------------------------------------------------
function fox(f) {
  const { c, g } = canvas(32, 20);
  rect(g, 22, 6, 9, 5, '#c2410c');           // cola
  rect(g, 28, 7, 3, 3, '#f5f5f4');           // punta blanca
  rect(g, 8, 7, 16, 7, '#ea580c');           // cuerpo
  rect(g, 9, 11, 12, 3, '#fdba74');          // tripa
  rect(g, 2, 5, 8, 6, '#ea580c');            // cabeza
  rect(g, 0, 8, 3, 2, '#fed7aa');            // hocico
  rect(g, 0, 8, 1, 1, '#111827');            // nariz
  rect(g, 4, 2, 2, 3, '#c2410c');            // orejas
  rect(g, 7, 2, 2, 3, '#c2410c');
  rect(g, 4, 7, 1, 1, '#fde047');            // ojo
  legs(g, [10, 13, 18, 21], 14, 5, '#7c2d12', f);
  return outlined(c);
}

function boar(f) {
  const { c, g } = canvas(36, 24);
  rect(g, 8, 6, 24, 12, '#3f2a1d');          // cuerpo
  rect(g, 10, 4, 18, 4, '#2a1b12');          // cresta
  for (let x = 11; x < 28; x += 3) rect(g, x, 3, 1, 2, '#1a110b');
  rect(g, 30, 8, 3, 2, '#2a1b12');           // rabito
  rect(g, 1, 8, 10, 9, '#4a3324');           // cabeza
  rect(g, 0, 12, 3, 4, '#a8a29e');           // jeta
  rect(g, 0, 13, 1, 1, '#1a110b');
  rect(g, 2, 11, 2, 1, '#f5f5f4');           // colmillo
  rect(g, 2, 16, 2, 1, '#f5f5f4');
  rect(g, 5, 10, 1, 1, '#ef4444');           // ojo (enfadado)
  rect(g, 7, 6, 3, 3, '#2a1b12');            // oreja
  legs(g, [10, 14, 24, 28], 18, 5, '#1a110b', f);
  return outlined(c);
}

function deer(f) {
  const { c, g } = canvas(34, 34);
  rect(g, 10, 14, 18, 9, '#92400e');         // cuerpo
  rect(g, 12, 20, 14, 3, '#d6b48a');         // tripa
  rect(g, 27, 14, 3, 3, '#f5f5f4');          // rabo blanco
  rect(g, 6, 8, 6, 9, '#92400e');            // cuello
  rect(g, 2, 6, 7, 6, '#a16207');            // cabeza
  rect(g, 0, 9, 3, 2, '#1c1917');            // hocico
  rect(g, 4, 7, 1, 1, '#111827');            // ojo
  rect(g, 8, 5, 3, 2, '#a16207');            // oreja
  // Cuernas
  rect(g, 4, 0, 1, 6, '#e7dcc4'); rect(g, 2, 1, 2, 1, '#e7dcc4'); rect(g, 5, 2, 2, 1, '#e7dcc4');
  rect(g, 7, 0, 1, 6, '#e7dcc4'); rect(g, 8, 1, 2, 1, '#e7dcc4');
  for (let x = 13; x < 27; x += 6) rect(g, x, 16, 2, 2, '#fef3c7'); // motas
  legs(g, [11, 14, 22, 25], 23, 10, '#78350f', f);
  return outlined(c);
}

function vulture(f) {
  const { c, g } = canvas(36, 26);
  const flap = f ? -4 : 3;
  rect(g, 10, 11, 16, 8, '#292524');         // cuerpo
  rect(g, 14, 9, 8, 3, '#f5f5f4');           // collar de plumas
  // Alas
  rect(g, 0, 10 + flap, 12, 5, '#1c1917'); rect(g, 1, 11 + flap, 10, 3, '#44403c');
  rect(g, 24, 10 + flap, 12, 5, '#1c1917'); rect(g, 25, 11 + flap, 10, 3, '#44403c');
  rect(g, 0, 14 + flap, 4, 2, '#57534e'); rect(g, 32, 14 + flap, 4, 2, '#57534e');
  // Cabeza calva, rosada, mirando a la izquierda
  rect(g, 9, 5, 6, 5, '#e7a4a0');
  rect(g, 6, 7, 4, 2, '#d6d3d1');            // pico curvo
  rect(g, 6, 9, 2, 1, '#78716c');
  rect(g, 11, 6, 1, 1, '#111827');           // ojo
  rect(g, 14, 19, 8, 2, '#1c1917');          // cola
  return outlined(c);
}

// Seta con patas: sombrero rojo con motas, cara y piernas que andan. Suelta nubes de esporas.
function shroom(f) {
  const { c, g } = canvas(26, 32);
  ellipse(g, 13, 10, 12, 9, '#7f1d1d');      // sombrero
  ellipse(g, 13, 9, 11, 7, '#dc2626');
  [[7, 6, 2], [15, 4, 2], [19, 9, 1.5], [10, 11, 1.5]].forEach(([x, y, r]) => circle(g, x, y, r, '#fef2f2'));
  rect(g, 4, 14, 18, 2, '#fca5a5');          // laminillas
  rect(g, 8, 15, 10, 9, '#f5f5dc');          // pie / cuerpo
  rect(g, 10, 17, 2, 2, '#111827');          // ojos
  rect(g, 14, 17, 2, 2, '#111827');
  rect(g, 11, 21, 4, 1, '#7c2d12');          // boca
  // Piernas
  rect(g, 9 + (f ? 1 : -1), 24, 3, 6, '#e7dcc4');
  rect(g, 14 + (f ? -1 : 1), 24, 3, 6, '#e7dcc4');
  rect(g, 8 + (f ? 1 : -1), 30, 4, 2, '#78350f');
  rect(g, 14 + (f ? -1 : 1), 30, 4, 2, '#78350f');
  // Esporas que caen
  rect(g, 3, 18 + f * 2, 1, 1, '#bef264');
  rect(g, 22, 20 - f * 2, 1, 1, '#bef264');
  return outlined(c);
}

// Tractor verde con rueda trasera grande, faros encendidos y tubo de escape.
function tractor(f) {
  const { c, g } = canvas(44, 36);
  rect(g, 4, 12, 26, 12, '#15803d');         // capó y motor
  rect(g, 4, 12, 26, 3, '#22c55e');
  rect(g, 6, 16, 16, 2, '#14532d');          // rejillas
  rect(g, 6, 19, 16, 2, '#14532d');
  rect(g, 0, 16, 5, 6, '#fde047');           // faro
  rect(g, 0, 17, 2, 4, '#fefce8');
  rect(g, 26, 2, 14, 20, '#166534');         // cabina
  rect(g, 28, 4, 10, 9, '#93c5fd');          // cristal
  rect(g, 28, 4, 10, 2, '#dbeafe');
  rect(g, 22, 4, 3, 9, '#374151');           // tubo de escape
  rect(g, 22, 2, 3, 2, '#111827');
  // Ruedas (la trasera, grande) con tacos que giran
  const wheel = (cx, cy, r) => {
    circle(g, cx, cy, r, '#111827');
    circle(g, cx, cy, r - 3, '#374151');
    circle(g, cx, cy, r - 5, '#facc15');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + f * 0.5;
      rect(g, cx + Math.cos(a) * (r - 1) - 1, cy + Math.sin(a) * (r - 1) - 1, 2, 2, '#4b5563');
    }
  };
  wheel(33, 25, 10);
  wheel(10, 28, 7);
  return outlined(c);
}

// Nube de esporas (se escala y se desvanece en systems/spores.js).
// Nube VIOLETA (La Seta Madre y sus setillas azules, 16/12/2026): solo frena, no envenena. Distinta de la
// verde (venenosa) de las setas normales.
function sporeCloudViolet() {
  const { c, g } = canvas(48, 40);
  [[14, 22, 12], [26, 16, 14], [34, 24, 11], [22, 28, 12]].forEach(([x, y, r]) => circle(g, x, y, r, 'rgba(168, 85, 247, 0.28)'));
  [[20, 18, 7], [30, 22, 6]].forEach(([x, y, r]) => circle(g, x, y, r, 'rgba(129, 140, 248, 0.32)'));
  for (let i = 0; i < 18; i++) rect(g, 6 + (i * 13) % 36, 8 + (i * 7) % 26, 1, 1, '#e9d5ff');
  return c;
}

function sporeCloud() {
  const { c, g } = canvas(48, 40);
  [[14, 22, 12], [26, 16, 14], [34, 24, 11], [22, 28, 12]].forEach(([x, y, r]) => circle(g, x, y, r, 'rgba(163, 230, 53, 0.28)'));
  [[20, 18, 7], [30, 22, 6]].forEach(([x, y, r]) => circle(g, x, y, r, 'rgba(190, 242, 100, 0.3)'));
  for (let i = 0; i < 18; i++) rect(g, 6 + (i * 13) % 36, 8 + (i * 7) % 26, 1, 1, '#ecfccb');
  return c;
}

// Serpiente (la llama El Anaconda): vista desde arriba, reptando en S. Dos fotogramas con la onda
// desplazada. Mira a la izquierda.
function snake(f) {
  const { c, g } = canvas(44, 16);
  const wave = (x) => 8 + Math.sin(x * 0.32 + f * Math.PI) * 2.6;
  // Cuerpo: de la cola (derecha, fina) al cuello
  for (let x = 41; x >= 9; x--) {
    const r = 1.2 + (41 - x) / 32 * 2.6;
    circle(g, x, wave(x), r, '#3f6212');
  }
  for (let x = 40; x >= 10; x--) {
    const r = 0.6 + (40 - x) / 30 * 1.6;
    circle(g, x, wave(x) - 0.6, r, '#65a30d');
  }
  // Manchas oscuras a lo largo del lomo
  for (let x = 14; x <= 36; x += 6) rect(g, x, Math.round(wave(x)) - 1, 2, 2, '#1a2e05');
  // Cabeza
  const hy = wave(6);
  ellipse(g, 6, hy, 5, 4, '#3f6212');
  ellipse(g, 6, hy - 0.5, 4, 3, '#65a30d');
  rect(g, 4, Math.round(hy) - 3, 2, 2, '#facc15');   // ojos
  rect(g, 4, Math.round(hy) + 1, 2, 2, '#facc15');
  rect(g, 4, Math.round(hy) - 2, 1, 1, '#111827');
  rect(g, 4, Math.round(hy) + 2, 1, 1, '#111827');
  // Lengua bífida
  rect(g, 0, Math.round(hy), 2, 1, '#dc2626');
  if (f === 0) { rect(g, 0, Math.round(hy) - 1, 1, 1, '#dc2626'); rect(g, 0, Math.round(hy) + 1, 1, 1, '#dc2626'); }
  return outlined(c);
}

// ---------------------------------------------------------------------------------------------
// JEFES
// ---------------------------------------------------------------------------------------------
// EL ANACONDA: cabeza vista desde arriba (mirando a la izquierda) y segmento del cuerpo.
function anacondaHead() {
  const { c, g } = canvas(64, 44);
  ellipse(g, 34, 22, 30, 20, '#14532d');
  ellipse(g, 34, 22, 27, 17, '#4d7c0f');
  ellipse(g, 30, 22, 18, 12, '#65a30d');
  // Manchas oscuras
  [[46, 14], [50, 28], [38, 10], [40, 33]].forEach(([x, y]) => ellipse(g, x, y, 4, 3, '#1a2e05'));
  // Ojos amarillos con pupila de serpiente
  ellipse(g, 18, 12, 5, 4, '#facc15'); rect(g, 17, 9, 2, 6, '#111827');
  ellipse(g, 18, 32, 5, 4, '#facc15'); rect(g, 17, 29, 2, 6, '#111827');
  rect(g, 6, 18, 3, 2, '#1a2e05'); rect(g, 6, 24, 3, 2, '#1a2e05'); // narinas
  // Lengua bífida
  rect(g, 0, 21, 6, 2, '#dc2626'); rect(g, -1, 19, 2, 2, '#dc2626'); rect(g, -1, 23, 2, 2, '#dc2626');
  return outlined(c);
}

function anacondaSegment() {
  const { c, g } = canvas(40, 40);
  circle(g, 20, 20, 19, '#14532d');
  circle(g, 20, 20, 16, '#4d7c0f');
  circle(g, 18, 17, 10, '#65a30d');
  ellipse(g, 24, 24, 5, 4, '#1a2e05');
  ellipse(g, 13, 12, 3, 2, '#1a2e05');
  return c;
}

// EL CIERVAN GOGH: ciervo blanco enorme con gran cornamenta, una oreja vendada (le falta) y una
// paleta de pintor colgada del cuello. Dos fotogramas (patas). Mira a la izquierda.
function ciervan(f) {
  const { c, g } = canvas(72, 76);
  // Cornamenta
  const antler = (x0, dir) => {
    rect(g, x0, 2, 2, 22, '#e7dcc4');
    for (let i = 0; i < 4; i++) rect(g, dir > 0 ? x0 : x0 - 6, 4 + i * 5, 7, 2, '#e7dcc4');
    rect(g, x0 + dir * 6, 0, 2, 6, '#e7dcc4');
  };
  antler(10, -1);
  antler(22, 1);
  rect(g, 30, 34, 34, 18, '#f1f5f9');        // cuerpo
  rect(g, 32, 48, 30, 4, '#cbd5e1');
  rect(g, 18, 22, 14, 18, '#f8fafc');        // cuello
  rect(g, 6, 18, 18, 14, '#f8fafc');         // cabeza
  rect(g, 2, 24, 6, 6, '#e2e8f0');          // hocico
  rect(g, 2, 25, 2, 2, '#111827');
  rect(g, 12, 22, 2, 2, '#1e3a8a');          // ojo
  rect(g, 22, 16, 6, 4, '#f8fafc');          // la oreja que le queda
  rect(g, 4, 15, 6, 4, '#fca5a5');           // venda donde estaba la otra
  rect(g, 4, 16, 6, 1, '#b91c1c');
  // Paleta de pintor colgada
  ellipse(g, 26, 44, 7, 5, '#a16207');
  [[23, 42, '#2563eb'], [27, 41, '#facc15'], [29, 45, '#dc2626'], [24, 46, '#16a34a']].forEach(([x, y, col]) => rect(g, x, y, 2, 2, col));
  // Remolinos de "noche estrellada" en el lomo
  rect(g, 40, 38, 6, 1, '#93c5fd'); rect(g, 46, 39, 1, 3, '#93c5fd'); rect(g, 50, 40, 6, 1, '#fde68a');
  // Patas
  [33, 39, 54, 60].forEach((x, i) => rect(g, x + ((i + f) % 2 ? 2 : -2), 52, 4, 20, '#e2e8f0'));
  [33, 39, 54, 60].forEach((x, i) => rect(g, x + ((i + f) % 2 ? 2 : -2), 72, 4, 3, '#334155'));
  rect(g, 62, 36, 6, 4, '#f8fafc');          // rabo
  return outlined(c, '#0f172a');
}

// LA SETA MADRE (3er mini-jefe, 15:15): seta enorme y vieja. Sombrero morado y rojo con motas que
// brillan en verde lima, una corona de setitas, cara de señora con ojos entornados, mofletes, delantal
// de hojas, brazos de tallo y patitas. Dos fotogramas (patas). Mira a la izquierda.
function setaMadre(f) {
  const { c, g } = canvas(64, 72);
  // Corona de setitas sobre el sombrero
  [[18, 6, '#dc2626'], [30, 3, '#f97316'], [42, 6, '#dc2626']].forEach(([x, y, col]) => {
    rect(g, x - 1, y + 3, 3, 5, '#f5f5dc');
    ellipse(g, x, y + 3, 5, 3.5, col);
    rect(g, x - 2, y + 1, 1, 1, '#fef2f2'); rect(g, x + 1, y + 2, 1, 1, '#fef2f2');
  });
  // Sombrero grande: borde oscuro, morado y rojo encima, motas brillantes
  ellipse(g, 32, 24, 31, 16, '#3b0764');
  ellipse(g, 32, 22, 30, 14, '#7e22ce');
  ellipse(g, 32, 19, 26, 10, '#b91c1c');
  ellipse(g, 30, 16, 18, 6, '#dc2626');
  [[12, 22, 3], [22, 14, 2.5], [36, 12, 3], [48, 17, 2.5], [54, 25, 2], [8, 28, 2], [42, 25, 2]]
    .forEach(([x, y, r]) => { circle(g, x, y, r + 1, '#365314'); circle(g, x, y, r, '#a3e635'); circle(g, x - 0.6, y - 0.6, r * 0.45, '#ecfccb'); });
  // Laminillas bajo el sombrero
  rect(g, 6, 34, 52, 3, '#c084fc');
  for (let x = 8; x < 57; x += 3) rect(g, x, 35, 1, 3, '#6b21a8');
  // Cuerpo (pie gordo) con delantal de hojas
  ellipse(g, 32, 52, 17, 15, '#e7dcc4');
  ellipse(g, 32, 54, 15, 13, '#f5f5dc');
  g.fillStyle = '#15803d';
  g.beginPath(); g.moveTo(21, 48); g.lineTo(43, 48); g.lineTo(40, 64); g.lineTo(24, 64); g.closePath(); g.fill();
  [[25, 52], [31, 55], [37, 52], [28, 60], [35, 60]].forEach(([x, y]) => { ellipse(g, x, y, 3, 2, '#22c55e'); rect(g, x, y - 1, 1, 3, '#14532d'); });
  // Cara: ojos entornados, mofletes, boca torcida y verruga
  rect(g, 22, 40, 6, 2, '#1f2937'); rect(g, 22, 39, 6, 1, '#a8a29e');
  rect(g, 34, 40, 6, 2, '#1f2937'); rect(g, 34, 39, 6, 1, '#a8a29e');
  rect(g, 24, 41, 2, 1, '#a3e635'); rect(g, 36, 41, 2, 1, '#a3e635');
  circle(g, 20, 45, 2.5, '#fda4af'); circle(g, 42, 45, 2.5, '#fda4af');
  rect(g, 27, 46, 8, 2, '#7c2d12'); rect(g, 26, 45, 2, 1, '#7c2d12');
  circle(g, 38, 44, 1, '#78350f');
  // Brazos de tallo
  rect(g, 9, 46 + f, 7, 3, '#d6cfb8'); rect(g, 6, 47 + f, 4, 4, '#d6cfb8');
  rect(g, 48, 47 - f, 7, 3, '#d6cfb8'); rect(g, 54, 44 - f, 4, 4, '#d6cfb8');
  // Patitas
  rect(g, 24 + (f ? 2 : -2), 64, 5, 6, '#d6cfb8');
  rect(g, 35 + (f ? -2 : 2), 64, 5, 6, '#d6cfb8');
  rect(g, 23 + (f ? 2 : -2), 69, 7, 3, '#78350f');
  rect(g, 34 + (f ? -2 : 2), 69, 7, 3, '#78350f');
  // Esporas que caen
  [[4, 38 + f * 3], [60, 41 - f * 3], [2, 50 - f * 2], [61, 54 + f * 2]].forEach(([x, y]) => rect(g, x, y, 2, 2, '#bef264'));
  return outlined(c);
}

function venomBall() {
  const { c, g } = canvas(14, 14);
  circle(g, 7, 7, 6, '#365314');
  circle(g, 7, 7, 5, '#84cc16');
  circle(g, 5, 5, 2, '#d9f99d');
  return c;
}

// Manchas de pintura de colores (proyectiles de "La noche estrellada").
function paintBlob(col, light) {
  const { c, g } = canvas(14, 14);
  circle(g, 7, 7, 6, '#0f172a');
  circle(g, 7, 7, 5, col);
  circle(g, 5, 5, 2, light);
  rect(g, 11, 3, 2, 2, col);
  return c;
}

export const PAINT_KEYS = ['paint_blue', 'paint_yellow', 'paint_red', 'paint_white'];

// Estrellas de 5 puntas de colores (proyectiles de "La noche estrellada" desde la versión 155).
function starShape(col, light) {
  const { c, g } = canvas(18, 18);
  const pts = (R, r) => {
    const out = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r : R;
      out.push([9 + Math.cos(a) * rr, 9.5 + Math.sin(a) * rr]);
    }
    return out;
  };
  const poly = (list, fill) => {
    g.beginPath();
    list.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  poly(pts(8.6, 3.9), '#0f172a'); // contorno
  poly(pts(7, 3), col);
  poly(pts(3.2, 1.5), light);     // brillo del centro
  return c;
}
// Proyectiles del dúo final (Director de UNION y su esbirro): grapa, carpeta, carta de despido y
// la mesa del Director (cae del cielo).
function officeStaple() {
  const { c, g } = canvas(12, 8);
  rect(g, 0, 0, 12, 8, '#0f172a');
  rect(g, 1, 1, 10, 2, '#cbd5e1');
  rect(g, 1, 1, 2, 6, '#cbd5e1');
  rect(g, 9, 1, 2, 6, '#cbd5e1');
  g.clearRect(3, 3, 6, 5);
  return c;
}
function officeFolder() {
  const { c, g } = canvas(16, 13);
  rect(g, 0, 1, 16, 12, '#0f172a');
  rect(g, 1, 0, 6, 3, '#0f172a');
  rect(g, 2, 1, 4, 2, '#f59e0b');
  rect(g, 1, 3, 14, 9, '#fbbf24');
  rect(g, 2, 4, 12, 2, '#fde68a');
  rect(g, 4, 7, 8, 1, '#b45309');
  return c;
}
function layoffLetter() {
  const { c, g } = canvas(14, 17);
  rect(g, 0, 0, 14, 17, '#0f172a');
  rect(g, 1, 1, 12, 15, '#f8fafc');
  [3, 5, 7].forEach(y => rect(g, 3, y, 8, 1, '#94a3b8'));
  rect(g, 3, 10, 5, 1, '#94a3b8');
  circle(g, 9, 12, 3, '#dc2626');      // sello rojo
  rect(g, 8, 12, 3, 1, '#fecaca');
  return c;
}
function officeDesk() {
  const { c, g } = canvas(44, 30);
  rect(g, 0, 0, 44, 14, '#0f172a');
  rect(g, 1, 1, 42, 12, '#92400e');
  rect(g, 2, 2, 40, 3, '#b45309');
  rect(g, 3, 13, 8, 17, '#0f172a'); rect(g, 4, 13, 6, 16, '#78350f');
  rect(g, 33, 13, 8, 17, '#0f172a'); rect(g, 34, 13, 6, 16, '#78350f');
  rect(g, 14, 14, 16, 8, '#0f172a'); rect(g, 15, 14, 14, 7, '#78350f');
  rect(g, 20, 17, 4, 1, '#fbbf24');    // tirador del cajón
  rect(g, 28, 0, 9, 3, '#f8fafc');      // papeles encima
  return c;
}
// Papel suelto (¡Hay que revisarlo TODO!, del esbirro).
function officePaper() {
  const { c, g } = canvas(13, 16);
  rect(g, 0, 0, 13, 16, '#0f172a');
  rect(g, 1, 1, 11, 14, '#f8fafc');
  rect(g, 9, 1, 3, 3, '#cbd5e1');      // esquina doblada
  [4, 6, 8, 10, 12].forEach(y => rect(g, 3, y, y === 12 ? 4 : 7, 1, '#94a3b8'));
  return c;
}
// Fajo de billetes (¡Bonus para nadie!, del Director): cae del cielo como la mesa.
function cashWad() {
  const { c, g } = canvas(26, 15);
  rect(g, 0, 0, 26, 15, '#0f172a');
  rect(g, 1, 1, 24, 13, '#4d7c0f');
  rect(g, 1, 1, 24, 3, '#84cc16');
  [6, 9, 12].forEach(y => rect(g, 1, y, 24, 1, '#365314'));
  rect(g, 10, 1, 6, 13, '#f8fafc');    // faja de papel
  rect(g, 11, 1, 4, 13, '#e2e8f0');
  rect(g, 12, 6, 2, 3, '#ca8a04');
  return c;
}
// Billete suelto (sale volando al caer el fajo).
function cashBill() {
  const { c, g } = canvas(16, 9);
  rect(g, 0, 0, 16, 9, '#0f172a');
  rect(g, 1, 1, 14, 7, '#65a30d');
  rect(g, 2, 2, 12, 5, '#84cc16');
  circle(g, 8, 4.5, 2, '#d9f99d');
  return c;
}
// Lápiz (lluvia de lápices de El Ciervan Gogh): cae de punta.
function pencil() {
  const { c, g } = canvas(10, 30);
  rect(g, 1, 0, 8, 22, '#0f172a');
  rect(g, 2, 0, 6, 4, '#f9a8d4');       // goma
  rect(g, 2, 4, 6, 2, '#cbd5e1');       // virola
  rect(g, 2, 6, 6, 15, '#facc15');      // cuerpo
  rect(g, 2, 6, 2, 15, '#fde047');
  rect(g, 6, 6, 2, 15, '#ca8a04');
  rect(g, 2, 21, 6, 2, '#0f172a');
  rect(g, 2, 22, 6, 3, '#fde68a');      // madera afilada
  rect(g, 3, 25, 4, 2, '#fde68a');
  rect(g, 4, 27, 2, 3, '#1e293b');      // mina
  return c;
}
export const STAR_KEYS = ['star_yellow', 'star_blue', 'star_pink', 'star_green', 'star_white'];

export function buildNightTextures(scene) {
  const add = (key, fn) => { if (!scene.textures.exists(key)) scene.textures.addCanvas(key, fn()); };
  [['fox', fox], ['boar', boar], ['deer', deer], ['vulture', vulture], ['shroom', shroom], ['tractor', tractor], ['snake', snake]]
    .forEach(([key, fn]) => [0, 1].forEach(f => add(`${key}_${f}`, () => fn(f))));
  add('spore_cloud', sporeCloud);
  add('spore_cloud_violet', sporeCloudViolet);
  add('boss_anaconda', () => mirrored(anacondaHead()));
  add('anaconda_segment', anacondaSegment);
  add('boss_ciervan', () => mirrored(ciervan(0)));
  add('boss_ciervan_1', () => mirrored(ciervan(1)));
  add('boss_seta_madre', () => mirrored(setaMadre(0)));
  add('boss_seta_madre_1', () => mirrored(setaMadre(1)));
  add('venom_ball', venomBall);
  add('paint_blue', () => paintBlob('#2563eb', '#93c5fd'));
  add('paint_yellow', () => paintBlob('#eab308', '#fef08a'));
  add('paint_red', () => paintBlob('#dc2626', '#fca5a5'));
  add('paint_white', () => paintBlob('#e2e8f0', '#ffffff'));
  add('star_yellow', () => starShape('#facc15', '#fef9c3'));
  add('star_blue', () => starShape('#3b82f6', '#bfdbfe'));
  add('star_pink', () => starShape('#ec4899', '#fbcfe8'));
  add('star_green', () => starShape('#22c55e', '#bbf7d0'));
  add('star_white', () => starShape('#e2e8f0', '#ffffff'));
  add('office_staple', officeStaple);
  add('office_folder', officeFolder);
  add('layoff_letter', layoffLetter);
  add('office_desk', officeDesk);
  add('office_paper', officePaper);
  add('cash_wad', cashWad);
  add('cash_bill', cashBill);
  add('pencil', pencil);
}
