// @ts-nocheck
// LOGO DE LA PORTADA QUE LATE Y CHISPORROTEA (menú principal, #start-screen; 12/12/2026).
// El fondo del menú es img/Menu/cover.jpg (sin logo; background-size: cover, centrado) y el logo va
// aparte, en img/Menu/logo.png: del mismo tamaño que la portada (1376x768), transparente y con el logo
// en su sitio. Encima del fondo se pone:
//   · #title-logo: el logo (solo su zona, que se mide con la transparencia al cargarlo), que late
//     despacio (css/style.css → .title-logo, @keyframes title-pulse).
//   · #title-bolts: un <canvas> que late igual, donde cada RAYOS.every s unos rayos eléctricos recorren
//     las letras (que son de cables) siguiendo los trazos de LETRAS; con cada descarga, el logo destella
//     y le brilla el contorno.
// Si logo.png no carga, no se pone nada. Solo se anima mientras el menú se ve (se para al empezar
// partida) y nada con prefers-reduced-motion.
// (Antes, con el logo pintado en cover.jpg, se recortaba esa zona del fondo con los bordes fundidos.)

const IMG = { w: 1376, h: 768 };             // medidas de img/Menu/cover.jpg y de img/Menu/logo.png
const LOGO_SRC = 'img/Menu/logo.png';
// Zona del logo en la imagen (px de la imagen): se recalcula con la transparencia de logo.png; esta es
// la que tenía al medirlo (12/12/2026), por si no se puede medir.
const LOGO = { x: 40, y: 25, w: 560, h: 312 };
// every: [mín, máx] s entre descargas · bolts: [mín, máx] rayos por descarga · life: s que dura cada
// rayo · jitter: lo que se aparta el zigzag (px de la imagen) · flash: s que destella el logo
const RAYOS = { every: [3, 6], bolts: [2, 4], life: 0.45, jitter: 9, flash: 0.22 };

// Trazos de las letras (px de logo.png), medidos sobre los cables del logo. Los rayos van por ellos.
// Si se cambia el dibujo del logo, hay que volver a medirlos.
const LETRAS = [
  [[150, 100], [105, 80], [75, 120], [80, 185], [115, 210], [150, 185], [150, 150], [125, 145]], // G
  [[215, 95], [190, 90], [180, 120], [210, 140], [220, 160], [200, 170], [180, 165]],             // S
  [[277, 75], [235, 95], [232, 140], [277, 160], [318, 138], [320, 95], [277, 75]],               // O (objetivo)
  [[375, 70], [345, 65], [335, 95], [370, 120], [375, 145], [350, 150]],                          // S
  [[397, 60], [402, 145]],                                                                         // I
  [[410, 50], [470, 50]], [[440, 50], [447, 135]],                                                // T
  [[510, 47], [475, 65], [475, 105], [510, 123], [545, 105], [545, 65], [510, 47]],               // O
  [[150, 225], [115, 230], [110, 260], [145, 275], [155, 300], [125, 310], [105, 300]],           // S
  [[175, 220], [180, 270], [205, 280], [225, 260], [220, 210]],                                   // U
  [[240, 280], [235, 205], [265, 205], [255, 235], [280, 270]],                                   // R
  [[285, 195], [315, 260], [335, 185]],                                                           // V
  [[360, 190], [370, 255]],                                                                        // I
  [[390, 185], [405, 255], [425, 170]],                                                           // V
  [[460, 165], [428, 182], [428, 222], [460, 235], [492, 222], [495, 182], [460, 165]],           // O
  [[520, 240], [510, 155], [550, 155], [535, 195], [560, 230]]                                    // R
];

const rand = (a, b) => a + Math.random() * (b - a);

export function initTitleFx() {
  const screen = document.getElementById('start-screen');
  if (!screen) return;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;

  // Primero se carga logo.png: sin él no se pone nada (el fondo ya no trae logo que recortar).
  const img = new Image();
  img.onload = () => setup(img);
  img.src = LOGO_SRC;

  function setup(src) {
  // Zona del logo: la caja de los píxeles no transparentes de logo.png (+ un margen).
  try {
    const c = document.createElement('canvas');
    c.width = src.naturalWidth;
    c.height = src.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y += 2) {
      for (let x = 0; x < c.width; x += 2) {
        if (d[(y * c.width + x) * 4 + 3] > 16) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 > x0 && y1 > y0) {
      const k = IMG.w / c.width; // por si logo.png no tiene exactamente el tamaño de la portada
      Object.assign(LOGO, { x: Math.max(0, x0 * k - 8), y: Math.max(0, y0 * k - 8), w: (x1 - x0) * k + 16, h: (y1 - y0) * k + 16 });
    }
  } catch (e) { /* sin poder medir: la zona por defecto */ }

  const logo = document.createElement('div');
  logo.id = 'title-logo';
  logo.className = 'title-logo';
  logo.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  canvas.id = 'title-bolts';
  canvas.className = 'title-bolts';
  canvas.setAttribute('aria-hidden', 'true');
  screen.prepend(canvas);
  screen.prepend(logo);
  const ctx = canvas.getContext('2d');

  let map = null;   // { s, ox, oy, pad }: escala y desplazamiento de la imagen en pantalla
  let raf = 0;
  let last = 0;
  let nextAt = 0;
  let flashT = 0;
  const bolts = [];

  // Dónde cae el logo en pantalla con background-size: cover centrado.
  function layout() {
    const W = screen.clientWidth;
    const H = screen.clientHeight;
    if (!W || !H) return;
    const s = Math.max(W / IMG.w, H / IMG.h);
    const ox = (W - IMG.w * s) / 2;
    const oy = (H - IMG.h * s) / 2;
    const pad = 30 * s;
    map = { s, ox, oy, pad };
    Object.assign(logo.style, {
      left: `${ox + LOGO.x * s}px`,
      top: `${oy + LOGO.y * s}px`,
      width: `${LOGO.w * s}px`,
      height: `${LOGO.h * s}px`,
      backgroundImage: `url('${LOGO_SRC}')`,
      backgroundSize: `${IMG.w * s}px ${IMG.h * s}px`,
      backgroundPosition: `${-LOGO.x * s}px ${-LOGO.y * s}px`
    });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = LOGO.w * s + pad * 2;
    const ch = LOGO.h * s + pad * 2;
    Object.assign(canvas.style, {
      left: `${ox + LOGO.x * s - pad}px`,
      top: `${oy + LOGO.y * s - pad}px`,
      width: `${cw}px`,
      height: `${ch}px`
    });
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Punto de la imagen → punto del canvas.
  const P = ([x, y]) => [(x - LOGO.x) * map.s + map.pad, (y - LOGO.y) * map.s + map.pad];

  // Rayo: un trazo de letra (o un salto entre dos letras), en zigzag.
  function spawnBolt() {
    let path;
    if (Math.random() < 0.25) {
      const a = LETRAS[Math.floor(Math.random() * LETRAS.length)];
      const b = LETRAS[Math.floor(Math.random() * LETRAS.length)];
      path = [a[Math.floor(Math.random() * a.length)], b[Math.floor(Math.random() * b.length)]];
    } else {
      path = LETRAS[Math.floor(Math.random() * LETRAS.length)];
    }
    bolts.push({ path, t: 0, life: RAYOS.life * rand(0.8, 1.3), hue: Math.random() < 0.7 ? 'blue' : 'white' });
  }

  // Zigzag por un trazo: cada tramo se parte en trocitos que se apartan al azar (cambia cada frame:
  // chisporrotea).
  function zigzag(path) {
    const out = [];
    for (let i = 0; i < path.length - 1; i++) {
      const [x0, y0] = path[i];
      const [x1, y1] = path[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(2, Math.round(len / 12));
      for (let k = 0; k < n; k++) {
        const f = k / n;
        const j = k === 0 && i === 0 ? 0 : RAYOS.jitter;
        out.push([x0 + (x1 - x0) * f + rand(-j, j), y0 + (y1 - y0) * f + rand(-j, j)]);
      }
    }
    out.push(path[path.length - 1]);
    return out.map(P);
  }

  function drawBolt(b, alpha) {
    const pts = zigzag(b.path);
    const core = b.hue === 'blue' ? '#e0f2fe' : '#ffffff';
    const glow = b.hue === 'blue' ? 'rgba(56, 189, 248,' : 'rgba(186, 230, 253,';
    const line = (w, style) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.lineWidth = w;
      ctx.strokeStyle = style;
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    line(18 * map.s, `${glow}${0.16 * alpha})`);
    line(8 * map.s, `${glow}${0.5 * alpha})`);
    line(2.8 * map.s + 0.8, core);
    // Ramitas que salen del rayo
    for (let i = 2; i < pts.length - 1; i += 3) {
      if (Math.random() < 0.45) continue;
      const [x, y] = pts[i];
      const a = Math.random() * Math.PI * 2;
      const l = rand(8, 20) * map.s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l * 0.5 + rand(-3, 3), y + Math.sin(a) * l * 0.5 + rand(-3, 3));
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.lineWidth = 1.8 * map.s + 0.5;
      ctx.strokeStyle = `${glow}${0.8 * alpha})`;
      ctx.stroke();
    }
  }

  function frame(now) {
    raf = 0;
    if (!running()) return;
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    const t = now / 1000;
    if (!nextAt) nextAt = t + rand(1, 2.5);
    if (t >= nextAt) {
      nextAt = t + rand(RAYOS.every[0], RAYOS.every[1]);
      const n = Math.round(rand(RAYOS.bolts[0], RAYOS.bolts[1]));
      for (let i = 0; i < n; i++) setTimeout(spawnBolt, i * rand(40, 120));
      flashT = RAYOS.flash;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (map) {
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        b.t += dt;
        if (b.t >= b.life) { bolts.splice(i, 1); continue; }
        // Parpadea: algunos frames no se ve.
        if (Math.random() < 0.2) continue;
        drawBolt(b, 1 - b.t / b.life);
      }
    }
    flashT = Math.max(0, flashT - dt);
    logo.classList.toggle('is-flash', flashT > 0);
    raf = requestAnimationFrame(frame);
  }

  // (offsetParent no sirve: el menú es position: fixed y siempre lo da null.)
  const running = () => !screen.classList.contains('hidden') && getComputedStyle(screen).display !== 'none';
  function start() {
    if (raf || !running()) return;
    layout();
    last = 0;
    raf = requestAnimationFrame(frame);
  }

  // Se vuelve a medir al cambiar el tamaño o la orientación, y arranca al volver al menú.
  window.addEventListener('resize', () => { layout(); start(); });
  new MutationObserver(start).observe(screen, { attributes: true, attributeFilter: ['class', 'style'] });
  // Para probarlo (consola o tests): window.__titleFx.zap() fuerza una descarga.
  window.__titleFx = { zap: () => { nextAt = 0.001; }, layout };
  start();
  }
}
