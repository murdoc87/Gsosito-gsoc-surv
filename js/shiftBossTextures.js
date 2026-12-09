// @ts-nocheck
// Gráficos PROVISIONALES de los jefes del turno de tarde y sus ataques (pixel art generado).
// Para poner los definitivos: añade la imagen en SurvivorScene.preload() con la misma clave
// (boss_cleaner_tech, boss_rabito, boss_maintenance...) y aquí ya no se generará.

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return { c, g };
}
function rect(g, x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); }
function circle(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
function line(g, x0, y0, x1, y1, w, col) {
  g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
}

// Contorno oscuro de 1 px alrededor del dibujo (para que se vea sobre cualquier suelo).
function outlined(src, col = '#0b0d12') {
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

// Técnico de limpieza: gorra, chaleco naranja reflectante con un rayo, fregona y guantes de goma.
function cleanerTech() {
  const { c, g } = canvas(46, 60);
  // Fregona (detrás)
  line(g, 36, 6, 40, 52, 3, '#a16207');
  for (let i = 0; i < 9; i++) line(g, 40, 52, 34 + i * 1.6, 59, 1.5, i % 2 ? '#d1d5db' : '#9ca3af');
  // Piernas y botas
  rect(g, 12, 40, 7, 14, '#1e3a8a'); rect(g, 21, 40, 7, 14, '#1e3a8a');
  rect(g, 11, 53, 9, 5, '#111827'); rect(g, 20, 53, 9, 5, '#111827');
  // Cuerpo: polo azul y chaleco naranja
  rect(g, 9, 20, 22, 22, '#2563eb');
  rect(g, 10, 21, 20, 20, '#f97316');
  rect(g, 10, 29, 20, 3, '#fde047'); rect(g, 10, 36, 20, 2, '#fde047');
  rect(g, 18, 21, 4, 20, '#2563eb');
  // Rayo en el pecho
  [[23, 22, 3], [22, 24, 3], [21, 26, 4], [23, 27, 2], [22, 28, 2]].forEach(([x, y, w]) => rect(g, x, y, w, 2, '#facc15'));
  // Brazos con guantes de goma amarillos
  rect(g, 5, 21, 5, 14, '#2563eb'); rect(g, 30, 21, 5, 12, '#2563eb');
  rect(g, 4, 34, 6, 5, '#facc15'); rect(g, 31, 31, 7, 5, '#facc15');
  // Cabeza, gorra y cable de la mochila eléctrica
  rect(g, 13, 8, 14, 13, '#f1c27d');
  rect(g, 12, 4, 16, 6, '#1e3a8a'); rect(g, 24, 8, 8, 2, '#1e3a8a');
  rect(g, 16, 13, 2, 2, '#111827'); rect(g, 22, 13, 2, 2, '#111827');
  rect(g, 17, 18, 6, 1, '#7c2d12');
  line(g, 9, 24, 2, 34, 1.5, '#111827');
  rect(g, 0, 33, 5, 6, '#6b7280'); rect(g, 1, 34, 1, 1, '#22d3ee');
  return outlined(c);
}

// Rabito, camionero: gorra de rejilla con banderita, bigote, camisa de cuadros, chaleco naranja
// reflectante, barrigón, vaqueros, botas, llaves del camión y una chapa en la mano.
function rabito() {
  const { c, g } = canvas(66, 84);
  // Vaqueros y botas
  rect(g, 18, 58, 12, 19, '#1d4ed8'); rect(g, 36, 58, 12, 19, '#1d4ed8');
  rect(g, 19, 60, 2, 14, '#3b82f6'); rect(g, 37, 60, 2, 14, '#3b82f6');
  rect(g, 16, 76, 15, 7, '#3f2a1d'); rect(g, 35, 76, 15, 7, '#3f2a1d');
  // Barriga con camisa de cuadros rojos
  circle(g, 33, 44, 22, '#b91c1c');
  for (let y = 22; y < 66; y += 4) for (let x = 11; x < 56; x++) if (((x - 33) ** 2 + (y - 44) ** 2) < 22 * 22) g.fillStyle = '#7f1d1d', g.fillRect(x, y, 1, 1);
  for (let x = 13; x < 54; x += 4) for (let y = 22; y < 66; y++) if (((x - 33) ** 2 + (y - 44) ** 2) < 22 * 22) g.fillStyle = '#7f1d1d', g.fillRect(x, y, 1, 1);
  // Chaleco naranja reflectante (abierto por delante) con bandas amarillas
  g.fillStyle = '#f97316';
  g.beginPath(); g.moveTo(12, 30); g.lineTo(27, 26); g.lineTo(27, 62); g.lineTo(14, 60); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(54, 30); g.lineTo(39, 26); g.lineTo(39, 62); g.lineTo(52, 60); g.closePath(); g.fill();
  rect(g, 13, 44, 14, 3, '#fde047'); rect(g, 39, 44, 14, 3, '#fde047');
  rect(g, 14, 52, 13, 3, '#fde047'); rect(g, 39, 52, 13, 3, '#fde047');
  // Cinturón rojigualda
  rect(g, 16, 57, 34, 2, '#c1121f'); rect(g, 16, 59, 34, 1, '#ffc400'); rect(g, 16, 60, 34, 2, '#c1121f');
  rect(g, 31, 57, 4, 5, '#d4d4d8');
  // Brazos gordos (manga de cuadros) y manos
  rect(g, 3, 30, 10, 24, '#b91c1c'); rect(g, 53, 30, 10, 24, '#b91c1c');
  for (let y = 31; y < 54; y += 4) { rect(g, 3, y, 10, 1, '#7f1d1d'); rect(g, 53, y, 10, 1, '#7f1d1d'); }
  circle(g, 8, 57, 6, '#e8b48a'); circle(g, 58, 57, 6, '#e8b48a');
  // Chapa en la mano izquierda y llaves del camión en la derecha
  rect(g, 1, 54, 9, 7, '#d97706'); rect(g, 2, 55, 3, 2, '#fbbf24');
  rect(g, 59, 61, 2, 6, '#9ca3af'); circle(g, 60, 69, 3, '#facc15');
  // Cabeza, papada, bigote
  circle(g, 33, 18, 13, '#e8b48a');
  rect(g, 22, 24, 22, 6, '#e8b48a');
  rect(g, 26, 18, 4, 2, '#111827'); rect(g, 37, 18, 4, 2, '#111827');
  rect(g, 24, 22, 19, 4, '#3f2a1d'); rect(g, 22, 24, 3, 2, '#3f2a1d'); rect(g, 42, 24, 3, 2, '#3f2a1d');
  // Gorra de camionero: frente blanca, rejilla roja y visera; banderita de España
  rect(g, 20, 2, 26, 10, '#dc2626');
  for (let x = 21; x < 46; x += 2) for (let y = 3; y < 11; y += 2) rect(g, x, y, 1, 1, '#991b1b');
  rect(g, 25, 3, 16, 9, '#f8fafc');
  rect(g, 29, 5, 8, 2, '#c1121f'); rect(g, 29, 7, 8, 2, '#ffc400'); rect(g, 29, 9, 8, 1, '#c1121f');
  rect(g, 17, 11, 32, 3, '#991b1b');
  return outlined(c);
}

// Personal de mantenimiento: alto y delgado, melena plateada, chaqueta roja oscura, pantalón negro
// y barrera al hombro.
function maintenance() {
  const { c, g } = canvas(64, 86);
  // Barrera apoyada en el hombro (franjas rojas y blancas)
  for (let i = 0; i < 11; i++) {
    const t0 = i / 11;
    const t1 = (i + 1) / 11;
    line(g, 30 + 32 * t0, 34 - 32 * t0, 30 + 32 * t1, 34 - 32 * t1, 4, i % 2 ? '#f8fafc' : '#dc2626');
  }
  // Melena plateada (detrás)
  rect(g, 12, 8, 16, 46, '#d1d5db'); rect(g, 13, 50, 12, 8, '#cbd5e1');
  // Piernas y botas
  rect(g, 15, 52, 6, 24, '#18181b'); rect(g, 23, 52, 6, 24, '#18181b');
  rect(g, 16, 54, 1, 20, '#3f3f46'); rect(g, 24, 54, 1, 20, '#3f3f46');
  rect(g, 14, 76, 8, 8, '#111827'); rect(g, 22, 76, 8, 8, '#111827');
  // Chaqueta de trabajo rojo oscuro con cremallera y cinturón de herramientas
  rect(g, 13, 22, 18, 32, '#7f1d1d');
  rect(g, 13, 22, 18, 2, '#991b1b'); rect(g, 14, 30, 3, 3, '#991b1b');
  rect(g, 21, 22, 2, 30, '#450a0a'); rect(g, 21, 26, 2, 1, '#a1a1aa');
  rect(g, 13, 44, 18, 3, '#111827'); rect(g, 15, 45, 3, 5, '#9ca3af'); rect(g, 26, 45, 3, 6, '#facc15');
  // Brazos (el derecho sujeta la barrera)
  rect(g, 8, 23, 5, 22, '#7f1d1d'); rect(g, 31, 23, 5, 12, '#7f1d1d');
  rect(g, 8, 44, 5, 4, '#111827'); rect(g, 31, 32, 5, 4, '#111827');
  // Cara pálida y flequillo plateado
  rect(g, 15, 9, 13, 13, '#f1e4d8');
  rect(g, 14, 6, 15, 5, '#e5e7eb'); rect(g, 14, 9, 3, 10, '#e5e7eb');
  rect(g, 19, 14, 2, 2, '#22d3ee'); rect(g, 24, 14, 2, 2, '#22d3ee');
  rect(g, 20, 19, 4, 1, '#9f1239');
  return outlined(c);
}

// Barrera que blande el jefe final (gira desde la mano): franjas rojas y blancas, con contrapeso.
function barrierArm() {
  const W = 236;
  const { c, g } = canvas(W, 12);
  rect(g, 0, 1, 16, 10, '#374151'); rect(g, 2, 3, 12, 6, '#6b7280');
  for (let x = 16; x < W - 4; x += 14) rect(g, x, 3, 14, 6, ((x - 16) / 14) % 2 ? '#f8fafc' : '#dc2626');
  rect(g, 16, 3, W - 20, 1, 'rgba(255,255,255,0.5)');
  rect(g, W - 6, 2, 6, 8, '#facc15');
  return c;
}

function waterDrop() {
  const { c, g } = canvas(10, 12);
  circle(g, 5, 7, 4, '#3b82f6');
  g.fillStyle = '#3b82f6'; g.beginPath(); g.moveTo(5, 0); g.lineTo(9, 7); g.lineTo(1, 7); g.fill();
  rect(g, 3, 5, 2, 2, '#bfdbfe');
  return outlined(c, '#0c2a5c');
}

// CHATARRA de Rabito: piezas metálicas con brillo (acero, cromo y algo de óxido), con contorno
// oscuro para que se vean sobre cualquier suelo. Giran en el aire (angularVelocity).
const STEEL = { dark: '#3f4752', mid: '#8a94a3', light: '#c9d1dc', shine: '#f4f7fb', rust: '#9a5b2e' };

// Tuerca hexagonal con agujero roscado y brillo en la arista de arriba.
function scrapNut() {
  const { c, g } = canvas(12, 12);
  const hex = (r, col) => {
    g.fillStyle = col;
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g.lineTo(6 + Math.cos(a) * r, 6 + Math.sin(a) * r); }
    g.closePath();
    g.fill();
  };
  hex(5.6, STEEL.dark);
  hex(4.8, STEEL.mid);
  rect(g, 3, 2, 5, 1, STEEL.light); rect(g, 2, 3, 2, 2, STEEL.light); rect(g, 4, 2, 2, 1, STEEL.shine);
  circle(g, 6, 6, 2.2, STEEL.dark);
  circle(g, 6, 6, 1.2, '#1f242b');
  rect(g, 5, 4, 1, 1, STEEL.light);
  return outlined(c);
}

// Tornillo: cabeza hexagonal y vástago con rosca.
function scrapBolt() {
  const { c, g } = canvas(14, 7);
  rect(g, 0, 0, 4, 7, STEEL.dark); rect(g, 1, 1, 2, 5, STEEL.mid); rect(g, 1, 1, 2, 1, STEEL.shine);
  rect(g, 4, 2, 10, 3, STEEL.dark); rect(g, 4, 2, 9, 2, STEEL.mid); rect(g, 4, 2, 9, 1, STEEL.light);
  for (let x = 6; x < 13; x += 2) rect(g, x, 2, 1, 3, STEEL.dark);
  return outlined(c);
}

// Engranaje: rueda dentada con buje y un toque de óxido.
function scrapGear() {
  const { c, g } = canvas(15, 15);
  g.fillStyle = STEEL.dark;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    g.save(); g.translate(7.5, 7.5); g.rotate(a); g.fillRect(-1.5, -7.5, 3, 3); g.restore();
  }
  circle(g, 7.5, 7.5, 5.6, STEEL.dark);
  circle(g, 7.5, 7.5, 4.8, STEEL.mid);
  rect(g, 5, 3, 4, 1, STEEL.light); rect(g, 4, 4, 2, 2, STEEL.shine);
  rect(g, 9, 10, 2, 1, STEEL.rust); rect(g, 10, 9, 1, 1, STEEL.rust);
  circle(g, 7.5, 7.5, 2, STEEL.dark);
  circle(g, 7.5, 7.5, 1, '#1f242b');
  return outlined(c);
}

// Chapa de acero doblada, con remaches y algo de óxido.
function scrapPlate() {
  const { c, g } = canvas(14, 11);
  g.fillStyle = STEEL.dark;
  g.beginPath(); g.moveTo(0, 3); g.lineTo(9, 0); g.lineTo(14, 4); g.lineTo(12, 11); g.lineTo(2, 10); g.closePath(); g.fill();
  g.fillStyle = STEEL.mid;
  g.beginPath(); g.moveTo(1, 4); g.lineTo(9, 1); g.lineTo(13, 4.5); g.lineTo(11, 10); g.lineTo(2.5, 9); g.closePath(); g.fill();
  rect(g, 2, 4, 6, 1, STEEL.light); rect(g, 3, 3, 3, 1, STEEL.shine);
  rect(g, 8, 2, 1, 7, STEEL.dark); // pliegue
  [[3, 7], [11, 5], [10, 8]].forEach(([x, y]) => { rect(g, x, y, 1, 1, STEEL.shine); rect(g, x + 1, y + 1, 1, 1, STEEL.dark); });
  rect(g, 4, 8, 3, 1, STEEL.rust); rect(g, 5, 7, 1, 1, STEEL.rust);
  return outlined(c);
}

// Tapacubos cromado con radios.
function scrapHubcap() {
  const { c, g } = canvas(15, 15);
  circle(g, 7.5, 7.5, 7, STEEL.dark);
  circle(g, 7.5, 7.5, 6.2, STEEL.light);
  circle(g, 7.5, 7.5, 4.6, STEEL.mid);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5 - Math.PI / 2;
    line(g, 7.5 + Math.cos(a) * 2, 7.5 + Math.sin(a) * 2, 7.5 + Math.cos(a) * 5, 7.5 + Math.sin(a) * 5, 1.4, STEEL.light);
  }
  circle(g, 7.5, 7.5, 1.8, STEEL.dark);
  rect(g, 4, 2, 3, 1, STEEL.shine); rect(g, 3, 3, 1, 2, STEEL.shine);
  return outlined(c);
}

// Mandarina (partículas de ¡VITAMINA!): naranja con brillo y hojita verde.
function mandarin() {
  const { c, g } = canvas(12, 12);
  circle(g, 6, 7, 5, '#ea580c');
  circle(g, 6, 7, 4, '#f97316');
  circle(g, 5, 6, 2, '#fdba74');
  rect(g, 4, 5, 1, 1, '#fff7ed');
  rect(g, 6, 1, 1, 2, '#3f6212');
  rect(g, 7, 1, 3, 2, '#65a30d');
  return outlined(c, '#7c2d12');
}

// Cubo de fregar azul con asa metálica y agua salpicando por arriba.
function bucketPail() {
  const { c, g } = canvas(16, 18);
  // Agua que sale del cubo
  rect(g, 4, 0, 2, 2, '#bfdbfe'); rect(g, 9, 1, 2, 1, '#93c5fd'); rect(g, 12, 0, 1, 2, '#bfdbfe');
  rect(g, 3, 3, 10, 2, '#60a5fa'); rect(g, 5, 3, 3, 1, '#dbeafe');
  // Asa
  g.strokeStyle = '#9ca3af'; g.lineWidth = 1;
  g.beginPath(); g.arc(8, 6, 6, Math.PI, 0); g.stroke();
  // Cuerpo (más ancho arriba)
  g.fillStyle = '#1d4ed8';
  g.beginPath(); g.moveTo(1, 5); g.lineTo(15, 5); g.lineTo(13, 17); g.lineTo(3, 17); g.closePath(); g.fill();
  g.fillStyle = '#3b82f6';
  g.beginPath(); g.moveTo(2, 6); g.lineTo(9, 6); g.lineTo(8, 16); g.lineTo(4, 16); g.closePath(); g.fill();
  rect(g, 1, 5, 14, 1, '#93c5fd');
  rect(g, 3, 11, 10, 1, '#1e3a8a');
  return outlined(c);
}

// Bomba de Rabito ("¡VIVA ESPAÑA!"): bomba de aviación cayendo de morro, con aletas arriba y el
// cuerpo pintado con la bandera de España (rojo, amarillo, rojo).
function flagBomb() {
  const { c, g } = canvas(16, 30);
  // Aletas (arriba: cae de morro)
  rect(g, 2, 0, 3, 7, '#374151'); rect(g, 11, 0, 3, 7, '#374151');
  rect(g, 6, 0, 4, 8, '#4b5563');
  rect(g, 5, 6, 6, 3, '#1f2937');
  // Cuerpo: franjas de la bandera
  rect(g, 3, 9, 10, 5, '#c60b1e');
  rect(g, 3, 14, 10, 6, '#ffc400');
  rect(g, 3, 20, 10, 4, '#c60b1e');
  rect(g, 4, 9, 2, 14, 'rgba(255,255,255,0.25)'); // brillo
  // Morro
  rect(g, 4, 24, 8, 3, '#c60b1e');
  rect(g, 5, 27, 6, 2, '#1f2937');
  rect(g, 6, 29, 4, 1, '#111827');
  return outlined(c);
}

function wrench() {
  const { c, g } = canvas(20, 9);
  rect(g, 3, 3, 13, 3, '#9ca3af');
  circle(g, 3.5, 4.5, 3.5, '#9ca3af'); rect(g, 0, 3, 3, 3, 'rgba(0,0,0,0)');
  g.clearRect(0, 3, 3, 3);
  rect(g, 15, 1, 5, 7, '#9ca3af'); g.clearRect(17, 3, 3, 3);
  rect(g, 5, 3, 8, 1, '#e5e7eb');
  return c;
}

// Esqueleto de dibujos animados (cuando te electrocutan en un charco), estilo RAYOS X: silueta azul
// oscura con los huesos blancos encima (solo los huesos blancos no se distinguían sobre el suelo claro).
function skeleton() {
  const { c, g } = canvas(32, 48);
  const B = '#f8fafc';
  // Silueta (cuerpo electrocutado, brazos arriba): primero un borde azul claro y luego el relleno.
  [['#60a5fa', 2], ['#0f1f4d', 0]].forEach(([col, grow]) => {
    circle(g, 16, 9, 8 + grow, col);
    rect(g, 9 - grow, 16 - grow, 14 + grow * 2, 22 + grow * 2, col);
    line(g, 10, 20, 4, 12, 5 + grow * 2, col); line(g, 4, 12, 2, 3, 5 + grow * 2, col);
    line(g, 22, 20, 28, 12, 5 + grow * 2, col); line(g, 28, 12, 30, 3, 5 + grow * 2, col);
    line(g, 13, 36, 11, 46, 5 + grow * 2, col); line(g, 19, 36, 21, 46, 5 + grow * 2, col);
  });
  // Calavera
  circle(g, 16, 9, 7, B);
  rect(g, 12, 13, 8, 4, B);
  rect(g, 12, 7, 3, 3, '#0b0d12'); rect(g, 17, 7, 3, 3, '#0b0d12');
  rect(g, 15, 11, 2, 2, '#0b0d12');
  for (let x = 12; x < 20; x += 2) rect(g, x, 15, 1, 2, '#0b0d12');
  // Columna y costillas
  rect(g, 15, 18, 2, 16, B);
  for (let y = 20; y < 31; y += 3) { rect(g, 10, y, 12, 1, B); rect(g, 9, y + 1, 1, 1, B); rect(g, 22, y + 1, 1, 1, B); }
  // Pelvis
  rect(g, 11, 33, 10, 3, B);
  // Brazos levantados (electrocutado)
  line(g, 10, 20, 4, 12, 2, B); line(g, 4, 12, 2, 4, 2, B);
  line(g, 22, 20, 28, 12, 2, B); line(g, 28, 12, 30, 4, 2, B);
  // Piernas
  line(g, 13, 36, 11, 46, 2, B); line(g, 19, 36, 21, 46, 2, B);
  return outlined(c, '#1e3a8a');
}

export function buildShiftBossTextures(scene) {
  const add = (key, fn) => { if (!scene.textures.exists(key)) scene.textures.addCanvas(key, fn()); };
  add('boss_cleaner_tech', cleanerTech);
  add('boss_rabito', rabito);
  add('boss_maintenance', maintenance);
  add('boss_barrier_arm', barrierArm);
  add('water_drop', waterDrop);
  add('scrap_nut', scrapNut);
  add('scrap_bolt', scrapBolt);
  add('scrap_gear', scrapGear);
  add('scrap_plate', scrapPlate);
  add('scrap_hubcap', scrapHubcap);
  add('flag_bomb', flagBomb);
  add('bucket_pail', bucketPail);
  add('mandarin', mandarin);
  add('tool_wrench', wrench);
  add('player_skeleton', skeleton);
}
