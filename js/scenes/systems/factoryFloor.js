// @ts-nocheck
// Suelo de la NAVE LOGÍSTICA (turno de tarde): pasillos de carretillas, pasarelas peatonales y la
// distribución de cada módulo (estanterías, cintas, muelles...). Configuración en data/factory.js.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// getFactoryModule(k, j) decide (con la semilla de la partida) qué hay en cada módulo: las marcas
// pintadas en el suelo y los obstáculos. El suelo (este archivo) pinta las marcas y
// systems/factoryProps.js coloca los obstáculos con la MISMA distribución, así encajan siempre.
import { FACTORY } from '../../data/factory.js?v=182';
import { makeRng } from '../../floorTextures.js?v=182';
import { getFactoryArt, getFactoryText, FACTORY_PROPS, STENCIL_DARK, ROBOT_REACH } from '../../factoryTextures.js?v=182';
import { hash2, hashFloat } from './floor.js?v=182';

const mod = (n, m) => ((n % m) + m) % m;
const pick = (rng, list) => list[Math.floor(rng() * list.length)];


// REPARTO DE OBSTÁCULOS: los enemigos van en línea recta hacia el jugador y se atascan en los pasos
// estrechos. Se quitan los objetos SUELTOS (palés, jaulas, bidones...) que queden a menos de
// FACTORY.minPassage px de otro objeto (o encima). Los fijos del diseño (estanterías, cintas,
// robots, prensa, oficina, mesas, cargadores, carretillas aparcadas) y los palés de dentro de un
// bloque amarillo (inBlock: el bloque entero choca) se quedan siempre.
const LOOSE_PROPS = new Set([
  'f_pallet_boxes', 'f_pallet_wrap', 'f_pallet_stack', 'f_rollcage', 'f_stillage', 'f_ibc', 'f_bale',
  'f_die', 'f_die_2', 'f_die_3', 'prop_barrel', 'prop_barrel_2', 'prop_crate'
]);

function spreadFactoryProps(props) {
  const gap = FACTORY.minPassage || 64;
  const boxOf = (p) => {
    const s = FACTORY_PROPS[p.key] || { w: 40, h: 40 };
    return { x0: p.x - s.w / 2, y0: p.y - s.h / 2, x1: p.x + s.w / 2, y1: p.y + s.h / 2 };
  };
  const tooClose = (A, B) => {
    const gx = Math.max(A.x0, B.x0) - Math.min(A.x1, B.x1);
    const gy = Math.max(A.y0, B.y0) - Math.min(A.y1, B.y1);
    if (gx >= gap || gy >= gap) return false;
    if (gx > 0 && gy > 0 && Math.hypot(gx, gy) >= gap) return false;
    return true;
  };
  const isLoose = (p) => LOOSE_PROPS.has(p.key) && !p.inBlock;
  const kept = props.filter(p => !isLoose(p));
  const keptBoxes = kept.map(boxOf);
  props.filter(isLoose).forEach(p => {
    const box = boxOf(p);
    if (keptBoxes.some(k => tooClose(box, k))) return;
    kept.push(p);
    keptBoxes.push(box);
  });
  props.length = 0;
  props.push(...kept);
}

function pickWeighted(rng, weights) {
  const keys = Object.keys(weights);
  const total = keys.reduce((a, k) => a + weights[k], 0);
  let r = rng() * total;
  for (const k of keys) {
    r -= weights[k];
    if (r <= 0) return k;
  }
  return keys[keys.length - 1];
}

const MODULE_NAMES = {
  staging: 'EXPEDICION',
  conveyor: 'CLASIFICACION',
  assembly: 'LINEA DE ROBOTS',
  docks: 'MUELLES',
  packing: 'EMBALAJE',
  charging: 'CARGA DE BATERIAS',
  office: 'ZONA PEATONAL'
};

export const FactoryFloorMethods = {
  // ---------------------------------------------------------------------------
  // ZONAS
  // ---------------------------------------------------------------------------

  // ¿Qué hay en (x, y)? 'aisle' pasillo · 'walkway' pasarela · o el tipo de módulo.
  getFactoryZone(x, y) {
    const F = FACTORY;
    const lx = mod(x - F.originX, F.block);
    const ly = mod(y - F.originY, F.block);
    const dx = Math.min(lx, F.block - lx);
    const dy = Math.min(ly, F.block - ly);
    if (dx <= F.aisleHalf || dy <= F.aisleHalf) return 'aisle';
    if ((lx > F.aisleHalf && lx <= F.aisleHalf + F.walkway) || (ly > F.aisleHalf && ly <= F.aisleHalf + F.walkway)) return 'walkway';
    return this.getFactoryModuleKind(Math.floor((x - F.originX) / F.block), Math.floor((y - F.originY) / F.block));
  },

  getFactoryModuleKind(k, j) {
    const r = hashFloat(this._floorSeed ^ 0x7ac70e, k, j);
    const W = FACTORY.moduleWeights;
    const total = Object.values(W).reduce((a, b) => a + b, 0);
    let acc = 0;
    for (const kind of Object.keys(W)) {
      acc += W[kind] / total;
      if (r < acc) return kind;
    }
    return 'racks';
  },

  // Límites del interior del módulo (k, j) (sin pasillos ni pasarelas).
  getFactoryModuleBounds(k, j) {
    const F = FACTORY;
    const x0 = F.originX + k * F.block + F.aisleHalf + F.walkway;
    const y0 = F.originY + j * F.block + F.aisleHalf + F.walkway;
    return { x0, y0, x1: F.originX + (k + 1) * F.block - F.aisleHalf, y1: F.originY + (j + 1) * F.block - F.aisleHalf };
  },

  // ---------------------------------------------------------------------------
  // DISTRIBUCIÓN DE UN MÓDULO
  // ---------------------------------------------------------------------------
  // Devuelve { kind, x0, y0, x1, y1, marks, props }:
  //   marks: lo pintado en el suelo
  //     { t: 'fill', tile, x0, y0, x1, y1 }   patrón (mat, hatch, walk)
  //     { t: 'shade', x0, y0, x1, y1, a }     sombra/mancha oscura
  //     { t: 'rect', col, x0, y0, x1, y1 }    color liso (líneas)
  //     { t: 'img', art, x, y, deg }          dibujo suelto (bay, spot, dockPlate, channel)
  //     { t: 'text', str, scale, x, y, cols } rótulo
  //   props: obstáculos { key, x, y } (x, y = centro del dibujo)
  getFactoryModule(k, j) {
    if (!this._factoryModules) this._factoryModules = new Map();
    const id = `${k},${j}`;
    const cached = this._factoryModules.get(id);
    if (cached) return cached;
    if (this._factoryModules.size > 400) this._factoryModules.clear();

    const F = FACTORY;
    const kind = this.getFactoryModuleKind(k, j);
    const b = this.getFactoryModuleBounds(k, j);
    const rng = makeRng(hash2(this._floorSeed ^ 0xbadc0de, k, j));
    const W = b.x1 - b.x0;
    const H = b.y1 - b.y0;
    const marks = [];
    const props = [];
    const clear = []; // zonas que el relleno suelto debe dejar libres
    // Bloques macizos sin dibujo (solo colisión; scenes/systems/factoryProps.js). Los bloques de palés
    // ya no los usan (7/12/2026): chocaban enteros, también en los huecos vacíos del recuadro.
    const blockers = [];
    const vertical = rng() < 0.5;
    const moduleNo = mod(k * 7 + j * 13, 89) + 10;

    // Coordenadas locales (u a lo largo, v a lo ancho). En los módulos "verticales" se giran.
    const turned = vertical && (kind === 'racks' || kind === 'conveyor' || kind === 'assembly');
    const P = (u, v) => turned ? { x: b.x0 + v, y: b.y0 + u } : { x: b.x0 + u, y: b.y0 + v };
    const R = (u0, v0, u1, v1) => {
      const a = P(u0, v0);
      const c = P(u1, v1);
      return { x0: Math.min(a.x, c.x), y0: Math.min(a.y, c.y), x1: Math.max(a.x, c.x), y1: Math.max(a.y, c.y) };
    };
    const rot = (key) => turned ? key.replace('_h', '_v') : key;
    const addProp = (key, u, v, opts = {}) => { const p = P(u, v); props.push({ key: rot(key), x: Math.round(p.x), y: Math.round(p.y), ...opts }); };
    const addPropXY = (key, x, y, opts = {}) => props.push({ key, x: Math.round(x), y: Math.round(y), ...opts });
    const text = (str, scale, x, y, cols) => marks.push({ t: 'text', str, scale, x: Math.round(x), y: Math.round(y), cols });
    const title = () => { if (MODULE_NAMES[kind]) text(MODULE_NAMES[kind], 3, b.x0 + W / 2, b.y0 + 60); };
    // Bloque de almacenaje en el suelo: recuadro amarillo con palés en filas (y algún hueco).
    // Entre palé y palé queda un pasillo de F.palletPassage px por el que pasan los enemigos (antes los
    // palés iban casi pegados y el bloque entero chocaba como un macizo, también en sus huecos vacíos).
    const palletBlock = (cx, cy, cols, rows, label, stock) => {
      const pass = F.palletPassage || 72;
      const cw = Math.max(...stock.map(k => FACTORY_PROPS[k]?.w || 50)) + pass;
      const ch = Math.max(...stock.map(k => FACTORY_PROPS[k]?.h || 42)) + pass;
      const bx0 = cx - (cols * cw) / 2;
      const by0 = cy - (rows * ch) / 2;
      marks.push({ t: 'shade', x0: bx0 - 8, y0: by0 - 8, x1: bx0 + cols * cw + 8, y1: by0 + rows * ch + 8, a: 0.08 });
      marks.push({ t: 'outline', col: '#c4921c', w: 3, x0: bx0 - 8, y0: by0 - 8, x1: bx0 + cols * cw + 8, y1: by0 + rows * ch + 8 });
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (rng() < 0.2) continue;
          // inBlock: parte del bloque (el reparto del relleno suelto no los quita).
          addPropXY(pick(rng, stock), bx0 + c * cw + cw / 2, by0 + r * ch + ch / 2, { inBlock: true });
        }
      }
      if (label) text(label, 2, cx, by0 + rows * ch + 30);
      clear.push({ x0: bx0 - 30, y0: by0 - 30, x1: bx0 + cols * cw + 30, y1: by0 + rows * ch + 50 });
    };

    if (kind === 'racks') {
      // Filas de estanterías: dos tramos de dos módulos por fila con un pasillo transversal.
      const L = vertical ? H : W;
      const D = vertical ? W : H;
      const rackW = 192;
      const rackD = 58;
      const pitch = 240; // antes 176: pasillos de picking más anchos y menos filas
      const rows = Math.floor((D - 140 + (pitch - rackD)) / pitch);
      const used = rows * rackD + (rows - 1) * (pitch - rackD);
      const v0 = Math.round((D - used) / 2);
      const gap = 130;
      const runLen = 2 * rackW;
      const u0 = Math.round((L - (2 * runLen + gap)) / 2);
      for (let r = 0; r < rows; r++) {
        const v = v0 + r * pitch + rackD / 2;
        [u0, u0 + runLen + gap].forEach((ru, side) => {
          // Un solo módulo de estantería por tramo (192 px; antes podían ir dos pegados, una pared de
          // 384 px donde se atascaban los enemigos): el hueco de al lado queda de paso.
          if (rng() < 0.2) return;
          const segs = [rng() < 0.5 ? 0 : 1];
          // Huella pintada de la estantería (sombra + línea amarilla), solo bajo los tramos que hay
          const sa = ru + segs[0] * rackW;
          const sb = ru + (segs[segs.length - 1] + 1) * rackW;
          const box = R(sa - 6, v - rackD / 2 - 6, sb + 6, v + rackD / 2 + 6);
          marks.push({ t: 'shade', ...box, a: 0.14 });
          marks.push({ t: 'outline', col: '#c4921c', w: 2, ...box });
          segs.forEach(s => addProp(rng() < 0.5 ? 'f_rack_h' : 'f_rack_h_2', ru + s * rackW + rackW / 2, v));
        });
        // Pasillo de picking entre esta fila y la siguiente: libre, con su código.
        if (r < rows - 1) {
          const va = v + rackD / 2;
          const vb = va + (pitch - rackD);
          clear.push(R(u0 - 30, va, u0 + 2 * runLen + gap + 30, vb));
          const code = `${String.fromCharCode(65 + r)}-${moduleNo}`;
          const pc = P(u0 + 40, (va + vb) / 2);
          const pc2 = P(u0 + 2 * runLen + gap - 40, (va + vb) / 2);
          text(code, 2, pc.x, pc.y);
          text(code, 2, pc2.x, pc2.y);
        }
      }
      // Pasillo transversal
      clear.push(R(u0 + runLen - 10, 0, u0 + runLen + gap + 10, D));
    } else if (kind === 'staging') {
      title();
      const bw = 74;
      const bh = 76;
      const colsN = 5;
      const rowsN = 3;
      const blockW = colsN * bw;
      const gapX = W - 2 * blockW - 140;
      const startX = b.x0 + 70;
      const bandYs = [b.y0 + 170, b.y0 + 170 + rowsN * bh + 130];
      let n = 1;
      bandYs.forEach(by => {
        [startX, startX + blockW + gapX].forEach(bx => {
          for (let r = 0; r < rowsN; r++) {
            for (let c = 0; c < colsN; c++) {
              const cx = bx + c * bw + bw / 2;
              const cy = by + r * bh + 30;
              marks.push({ t: 'img', art: 'bay', x: cx, y: cy });
              text(`${String.fromCharCode(66 + (moduleNo % 6))}${String(n++).padStart(2, '0')}`, 1, cx, cy + 34);
              // Palé solo en huecos alternos (fila y columna pares): quedan ~100 px entre palés y los
              // enemigos pueden rodearlos (antes, palés en huecos contiguos formaban muros).
              if (r % 2 === 0 && c % 2 === 0 && rng() < 0.5) addPropXY(pick(rng, ['f_pallet_boxes', 'f_pallet_wrap', 'f_pallet_wrap', 'f_pallet_stack']), cx, cy);
            }
          }
        });
      });
      // Zona rayada de "no apilar" junto al título y pasillo central libre
      marks.push({ t: 'fill', tile: 'hatch', x0: b.x0 + W - 260, y0: b.y0 + 40, x1: b.x0 + W - 60, y1: b.y0 + 100 });
      clear.push({ x0: startX + blockW + 10, y0: b.y0, x1: startX + blockW + gapX - 10, y1: b.y1 });
    } else if (kind === 'conveyor') {
      // Líneas de cinta con su zona de seguridad rayada: tramos de UNA cinta (160 px) con un paso de
      // `pass` px entre tramo y tramo (7/12/2026: antes tramos de 2-3 cintas seguidas, paredes de hasta
      // 480 px donde se atascaba una cuarta parte de los enemigos atascados de la tarde).
      const L = vertical ? H : W;
      const D = vertical ? W : H;
      const lines = 2; // antes 3
      const segW = 160;
      const pass = 90;
      for (let i = 0; i < lines; i++) {
        const v = Math.round(D * (i + 1) / (lines + 1));
        const n = Math.max(2, Math.min(4, Math.floor((L - 160 + pass) / (segW + pass))));
        for (let s = 0; s < n; s++) {
          const u = 80 + s * (segW + pass);
          marks.push({ t: 'fill', tile: 'hatch', ...R(u - 10, v - 27, u + segW + 10, v + 27) });
          marks.push({ t: 'shade', ...R(u - 2, v - 19, u + segW + 2, v + 19), a: 0.35 });
          addProp(rng() < 0.5 ? 'f_conveyor_h' : 'f_conveyor_h_2', u + segW / 2, v);
          if (s < n - 1) clear.push(R(u + segW + 5, v - 60, u + segW + pass - 5, v + 60));
        }
        // Jaulas rodantes esperando al final de la línea
        if (rng() < 0.7) addProp('f_rollcage', L - 40, v + (rng() < 0.5 ? -60 : 60));
      }
      text(MODULE_NAMES.conveyor, 3, b.x0 + W / 2, b.y0 + 40);
    } else if (kind === 'assembly') {
      // Línea de robots: cinta central (dos tramos con un paso en medio), brazos robóticos a los
      // dos lados mirando a la cinta, cada uno en su célula rayada, y una prensa transfer al final.
      const D = vertical ? W : H;
      const segW = 160;
      const mid = Math.round(D / 2);
      // Tres tramos de una cinta con pasos de 110 px (7/12/2026: antes dos tramos de dos cintas
      // pegadas, 320 px, donde se atascaban los enemigos junto a los robots).
      const runs = [[60, 1], [330, 1], [600, 1]];
      runs.forEach(([u, n]) => {
        marks.push({ t: 'shade', ...R(u - 2, mid - 19, u + n * segW + 2, mid + 19), a: 0.35 });
        for (let s = 0; s < n; s++) addProp(rng() < 0.5 ? 'f_conveyor_h' : 'f_conveyor_h_2', u + s * segW + segW / 2, mid);
      });
      clear.push(R(225, 0, 325, D));
      clear.push(R(495, 0, 595, D));
      // Brazos: dir = hacia dónde apunta el brazo (hacia la cinta)
      const toward = (side) => (side > 0 ? (turned ? 'l' : 'u') : (turned ? 'r' : 'd'));
      [150, 320, 580, 750].forEach(u => {
        [-1, 1].forEach(side => {
          const v = mid + side * 112;
          const cell = R(u - 48, v - 48, u + 48, v + 48);
          marks.push({ t: 'fill', tile: 'hatch', ...cell });
          marks.push({ t: 'shade', ...R(u - 40, v - 40, u + 40, v + 40), a: 0.45 });
          const dir = toward(side);
          const pose = rng() < 0.5 ? 'f_robot' : 'f_robot2';
          const base = P(u, v);
          const off = { r: [ROBOT_REACH, 0], l: [-ROBOT_REACH, 0], d: [0, ROBOT_REACH], u: [0, -ROBOT_REACH] }[dir];
          addPropXY(`${pose}_${dir}`, base.x + off[0], base.y + off[1]);
          clear.push(cell);
        });
      });
      // Prensa transfer al final de la línea, con su zona rayada delante
      const pc = P(930, mid);
      marks.push({ t: 'fill', tile: 'hatch', ...R(828, mid - 76, 840, mid + 76) });
      addPropXY(turned ? 'f_press_v' : 'f_press', pc.x, pc.y);
      clear.push(R(820, mid - 90, 1040, mid + 90));
      text(MODULE_NAMES.assembly, 3, b.x0 + W / 2, b.y0 + 40);
      clear.push({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y0 + 70 });
    } else if (kind === 'docks') {
      // Borde de muelle (arriba): rayado, canaleta y rampas; calles numeradas hacia abajo.
      marks.push({ t: 'fill', tile: 'hatch', x0: b.x0 + 30, y0: b.y0 + 20, x1: b.x1 - 30, y1: b.y0 + 46 });
      const lanes = 6;
      const laneW = 150;
      const lx0 = b.x0 + Math.round((W - lanes * laneW) / 2);
      const laneLen = 420;
      const first = 1 + mod(k * 3 + j * 5, 8) * lanes;
      for (let i = 0; i < lanes; i++) {
        const cx = lx0 + i * laneW + laneW / 2;
        marks.push({ t: 'img', art: 'dockPlate', x: cx, y: b.y0 + 33 });
        marks.push({ t: 'img', art: 'channel', x: cx, y: b.y0 + 62 });
        marks.push({ t: 'rect', col: '#cfd3d8', x0: lx0 + i * laneW, y0: b.y0 + 70, x1: lx0 + i * laneW + 3, y1: b.y0 + 70 + laneLen });
        if (i === lanes - 1) marks.push({ t: 'rect', col: '#cfd3d8', x0: lx0 + lanes * laneW - 3, y0: b.y0 + 70, x1: lx0 + lanes * laneW, y1: b.y0 + 70 + laneLen });
        text(String(first + i), 4, cx, b.y0 + 104);
        // Carga en la calle: palés en fila (centrados y pegados: antes iban a ±30 px y entre calles
        // dejaban huecos de 10-40 px donde se encajaban los enemigos) o una carretilla
        const r = rng();
        if (r < 0.18) addPropXY('f_forklift_v', cx, b.y0 + 220);
        else if (r < 0.75) {
          const n = 1 + Math.floor(rng() * 4);
          for (let p = 0; p < n; p++) addPropXY(pick(rng, ['f_pallet_wrap', 'f_pallet_wrap', 'f_pallet_boxes', 'f_pallet_stack']), cx, b.y0 + 170 + p * 44);
        }
      }
      text(MODULE_NAMES.docks, 3, b.x0 + W / 2, b.y0 + 70 + laneLen + 50);
      marks.push({ t: 'fill', tile: 'hatch', x0: b.x0 + W / 2 - 160, y0: b.y0 + 70 + laneLen + 80, x1: b.x0 + W / 2 + 160, y1: b.y0 + 70 + laneLen + 96 });
      // Palés esperando carga, a los lados de abajo
      palletBlock(b.x0 + W * 0.25, b.y0 + 830, 2, 2, 'PREPARADO', ['f_pallet_wrap', 'f_pallet_wrap', 'f_pallet_boxes']);
      palletBlock(b.x0 + W * 0.75, b.y0 + 830, 2, 2, 'DEVOLUCIONES', ['f_pallet_boxes', 'f_stillage', 'f_stillage', 'f_rollcage']);
    } else if (kind === 'packing') {
      title();
      const cols = [0.2, 0.5, 0.8].map(f => b.x0 + W * f);
      const rows = [b.y0 + 280, b.y0 + 560];
      rows.forEach(y => cols.forEach(x => {
        marks.push({ t: 'fill', tile: 'mat', x0: x - 70, y0: y - 34, x1: x + 70, y1: y + 70 });
        addPropXY('f_table', x, y);
        clear.push({ x0: x - 80, y0: y + 20, x1: x + 80, y1: y + 80 });
      }));
      addPropXY('f_wrapper', b.x0 + W * 0.3, b.y0 + 840);
      marks.push({ t: 'fill', tile: 'hatch', x0: b.x0 + W * 0.3 - 60, y0: b.y0 + 780, x1: b.x0 + W * 0.3 + 60, y1: b.y0 + 790 });
      const n = 2 + Math.floor(rng() * 3);
      for (let i = 0; i < n; i++) addPropXY('f_bale', b.x0 + W * 0.72 + (i % 2) * 64, b.y0 + 800 + Math.floor(i / 2) * 52);
    } else if (kind === 'charging') {
      const n = 6;
      const sx = b.x0 + Math.round((W - n * 150) / 2) + 75;
      marks.push({ t: 'fill', tile: 'hatch', x0: sx - 75, y0: b.y0 + 30, x1: sx - 75 + n * 150, y1: b.y0 + 50 });
      for (let i = 0; i < n; i++) {
        const cx = sx + i * 150;
        addPropXY('f_charger', cx, b.y0 + 40);
        marks.push({ t: 'img', art: 'spot', x: cx, y: b.y0 + 136 });
        if (rng() < 0.5) addPropXY('f_forklift_v', cx, b.y0 + 140);
        else clear.push({ x0: cx - 42, y0: b.y0 + 70, x1: cx + 42, y1: b.y0 + 202 });
      }
      text(MODULE_NAMES.charging, 2, b.x0 + W / 2, b.y0 + 236);
      text('PROHIBIDO FUMAR', 1, b.x0 + W / 2, b.y0 + 256);
      clear.push({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y0 + 270 });
      // Abajo: palés vacíos y un rincón de líquidos (GRG y bidones sobre zona rayada)
      palletBlock(b.x0 + W * 0.22, b.y0 + 640, 2, 2, 'PALETS VACIOS', ['f_pallet_stack']);
      palletBlock(b.x0 + W * 0.5, b.y0 + 640, 2, 2, 'UTILLAJES', ['f_die', 'f_die_2', 'f_die_3']);
      const lx = b.x0 + W * 0.78;
      const ly = b.y0 + 620;
      marks.push({ t: 'fill', tile: 'hatch', x0: lx - 110, y0: ly - 80, x1: lx + 110, y1: ly + 80 });
      marks.push({ t: 'shade', x0: lx - 96, y0: ly - 66, x1: lx + 96, y1: ly + 66, a: 0.5 });
      [[-50, -28], [0, -28], [50, -28], [-50, 28]].forEach(([dx, dy]) => addPropXY('f_ibc', lx + dx, ly + dy));
      addPropXY('prop_barrel', lx + 6, ly + 30);
      addPropXY('prop_barrel_2', lx + 40, ly + 30);
      text('LIQUIDOS', 2, lx, ly + 104);
      clear.push({ x0: lx - 130, y0: ly - 100, x1: lx + 130, y1: ly + 120 });
    } else if (kind === 'office') {
      const ox = b.x0 + W / 2;
      const oy = b.y0 + H * 0.42;
      marks.push({ t: 'fill', tile: 'walk', x0: ox - 150, y0: oy - 110, x1: ox + 150, y1: oy + 130 });
      marks.push({ t: 'outline', col: '#cfd3d8', w: 3, x0: ox - 150, y0: oy - 110, x1: ox + 150, y1: oy + 130 });
      addPropXY('f_office', ox, oy);
      addPropXY('f_barrier_h', ox - 100, oy + 140);
      addPropXY('f_barrier_h', ox + 100, oy + 140);
      text(MODULE_NAMES.office, 2, ox, oy + 160);
      clear.push({ x0: ox - 50, y0: oy + 60, x1: ox + 50, y1: oy + 220 });
      clear.push({ x0: ox - 170, y0: oy - 130, x1: ox + 170, y1: oy + 150 });
      palletBlock(b.x0 + W * 0.2, b.y0 + H * 0.82, 2, 2, 'INCIDENCIAS', ['f_pallet_boxes', 'f_rollcage', 'prop_crate']);
      palletBlock(b.x0 + W * 0.8, b.y0 + H * 0.82, 2, 2, 'CUARENTENA', ['f_pallet_wrap', 'f_ibc']);
    }

    // (Antes había columnas y bolardos en las esquinas de cada módulo y al final de las estanterías:
    // se quitaron porque los enemigos se atascaban en ellos.)

    // Relleno suelto: palés, jaulas, bidones... donde quede sitio.
    this.scatterFactoryProps(rng, b, props, clear);
    // Reparto: fuera los objetos sueltos que dejan pasos estrechos (ver spreadFactoryProps).
    spreadFactoryProps(props);

    const layout = { kind, ...b, marks, props, blockers };
    this._factoryModules.set(id, layout);
    return layout;
  },

  scatterFactoryProps(rng, b, props, clear) {
    const F = FACTORY;
    const sizes = FACTORY_PROPS;
    const boxOf = (p) => {
      const s = sizes[p.key] || { w: 40, h: 40 };
      return { x0: p.x - s.w / 2, y0: p.y - s.h / 2, x1: p.x + s.w / 2, y1: p.y + s.h / 2 };
    };
    const hits = (a, c, pad) => a.x0 - pad < c.x1 && a.x1 + pad > c.x0 && a.y0 - pad < c.y1 && a.y1 + pad > c.y0;
    for (let i = 0; i < F.scatterTries; i++) {
      const key = pickWeighted(rng, F.scatter);
      const x = b.x0 + 70 + rng() * (b.x1 - b.x0 - 140);
      const y = b.y0 + 90 + rng() * (b.y1 - b.y0 - 160);
      const cand = { key, x: Math.round(x), y: Math.round(y) };
      const box = boxOf(cand);
      if (clear.some(c => hits(box, c, 6))) continue;
      if (props.some(p => hits(box, boxOf(p), F.minSpacing))) continue;
      props.push(cand);
      // A veces, un segundo del mismo tipo al lado (las cosas se dejan en grupitos)
      if (rng() < 0.15) {
        const s = sizes[key] || { w: 40, h: 40 };
        const twin = { key, x: cand.x + s.w + 8, y: cand.y };
        const tb = boxOf(twin);
        if (tb.x1 < b.x1 - 40 && !clear.some(c => hits(tb, c, 6)) && !props.some(p => hits(tb, boxOf(p), 4))) props.push(twin);
      }
    }
  },

  // ---------------------------------------------------------------------------
  // PINTADO DE UN TROZO
  // ---------------------------------------------------------------------------
  buildFactoryChunkImage(cx, cy, S) {
    const F = FACTORY;
    const x0 = cx * S;
    const y0 = cy * S;
    const x1 = x0 + S;
    const y1 = y0 + S;
    const B = F.block;
    const AH = F.aisleHalf;
    const WW = F.walkway;
    const reach = AH + WW;
    const kMin = Math.floor((x0 - F.originX - reach) / B) - 1;
    const kMax = Math.ceil((x1 - F.originX + reach) / B) + 1;
    const jMin = Math.floor((y0 - F.originY - reach) / B) - 1;
    const jMax = Math.ceil((y1 - F.originY + reach) / B) + 1;
    const RX = k => F.originX + k * B;
    const RY = j => F.originY + j * B;
    const art = getFactoryArt();

    let slot = null;
    let g = null;
    const ensure = () => {
      if (g) return;
      slot = this.acquireCityTexture();
      g = slot.g;
    };
    const overlaps = (ax0, ay0, ax1, ay1) => ax1 > x0 && ax0 < x1 && ay1 > y0 && ay0 < y1;
    const strip = (img, ax0, ay0, ax1, ay1, anchorX = 0, anchorY = 0) => {
      if (ax1 <= ax0 || ay1 <= ay0 || !overlaps(ax0, ay0, ax1, ay1)) return;
      ensure();
      const tx = anchorX - x0;
      const ty = anchorY - y0;
      g.save();
      g.translate(tx, ty);
      g.fillStyle = g.createPattern(img, 'repeat');
      g.fillRect(ax0 - x0 - tx, ay0 - y0 - ty, ax1 - ax0, ay1 - ay0);
      g.restore();
    };
    const box = (col, ax0, ay0, ax1, ay1) => {
      if (ax1 <= ax0 || ay1 <= ay0 || !overlaps(ax0, ay0, ax1, ay1)) return;
      ensure();
      g.fillStyle = col;
      g.fillRect(Math.round(ax0 - x0), Math.round(ay0 - y0), Math.round(ax1 - ax0), Math.round(ay1 - ay0));
    };
    const stamp = (img, wx, wy, deg = 0) => {
      const r = Math.max(img.width, img.height) / 2 + 1;
      if (!overlaps(wx - r, wy - r, wx + r, wy + r)) return;
      ensure();
      g.save();
      g.translate(Math.round(wx - x0), Math.round(wy - y0));
      if (deg) g.rotate((deg * Math.PI) / 180);
      g.drawImage(img, -Math.round(img.width / 2), -Math.round(img.height / 2));
      g.restore();
    };

    // 1. Interior de los módulos: borde amarillo y sus marcas.
    for (let j = jMin; j < jMax; j++) {
      for (let k = kMin; k < kMax; k++) {
        const mb = this.getFactoryModuleBounds(k, j);
        if (!overlaps(mb.x0, mb.y0, mb.x1, mb.y1)) continue;
        const m = this.getFactoryModule(k, j);
        const I = F.inset;
        strip(art.yellowThinH, mb.x0 + I, mb.y0 + I, mb.x1 - I, mb.y0 + I + 3, 0, mb.y0 + I);
        strip(art.yellowThinH, mb.x0 + I, mb.y1 - I - 3, mb.x1 - I, mb.y1 - I, 0, mb.y1 - I - 3);
        strip(art.yellowThinV, mb.x0 + I, mb.y0 + I, mb.x0 + I + 3, mb.y1 - I, mb.x0 + I, 0);
        strip(art.yellowThinV, mb.x1 - I - 3, mb.y0 + I, mb.x1 - I, mb.y1 - I, mb.x1 - I - 3, 0);
        for (const mk of m.marks) {
          if (mk.t === 'fill') strip(art[mk.tile], mk.x0, mk.y0, mk.x1, mk.y1);
          else if (mk.t === 'shade') box(`rgba(12,14,18,${mk.a})`, mk.x0, mk.y0, mk.x1, mk.y1);
          else if (mk.t === 'rect') box(mk.col, mk.x0, mk.y0, mk.x1, mk.y1);
          else if (mk.t === 'outline') {
            const w = mk.w || 2;
            box(mk.col, mk.x0, mk.y0, mk.x1, mk.y0 + w);
            box(mk.col, mk.x0, mk.y1 - w, mk.x1, mk.y1);
            box(mk.col, mk.x0, mk.y0, mk.x0 + w, mk.y1);
            box(mk.col, mk.x1 - w, mk.y0, mk.x1, mk.y1);
          } else if (mk.t === 'img') stamp(art[mk.art], mk.x, mk.y, mk.deg || 0);
          else if (mk.t === 'text') stamp(getFactoryText(mk.str, mk.scale, mk.cols), mk.x, mk.y);
        }
      }
    }

    // 2. Pasillos (horizontales y verticales) con sus pasarelas.
    for (let j = jMin; j <= jMax; j++) {
      const Y = RY(j);
      if (Y + reach <= y0 || Y - reach >= y1) continue;
      strip(art.aisle, x0, Y - AH, x1, Y + AH);
    }
    for (let k = kMin; k <= kMax; k++) {
      const X = RX(k);
      if (X + reach <= x0 || X - reach >= x1) continue;
      strip(art.aisle, X - AH, y0, X + AH, y1);
    }
    for (let j = jMin; j <= jMax; j++) {
      const Y = RY(j);
      if (Y + reach <= y0 || Y - reach >= y1) continue;
      for (let k = kMin; k < kMax; k++) {
        const sx0 = RX(k) + AH;
        const sx1 = RX(k + 1) - AH;
        if (sx1 + reach <= x0 || sx0 - reach >= x1) continue;
        // Pasarela (al sur) y su paso de peatones sobre el pasillo vertical siguiente
        strip(art.walk, sx0, Y + AH, sx1, Y + AH + WW);
        strip(art.zebraBars, sx1, Y + AH, sx1 + 2 * AH, Y + AH + WW, 0, Y + AH);
        strip(art.whiteH, sx0 + WW, Y + AH + WW - 3, sx1, Y + AH + WW, 0, Y + AH + WW - 3);
        for (let x = sx0 + WW + 120; x < sx1 - 60; x += 240) {
          if ((Math.floor(x / 240) % 3) === 0) stamp(getFactoryText('PEATONES', 2, STENCIL_DARK), x, Y + AH + WW / 2);
          else stamp(art.feet, x, Y + AH + WW / 2);
        }
        // Bordes amarillos, línea central discontinua y flechas de sentido
        strip(art.edgeH, sx0 + WW, Y - AH, sx1, Y - AH + 5, 0, Y - AH);
        strip(art.edgeH, sx0 + WW, Y + AH - 5, sx1, Y + AH, 0, Y + AH - 5);
        for (let x = sx0 + WW + 24; x < sx1 - 24; x += F.dashSpacing) stamp(art.dash, x, Y);
        for (let x = sx0 + WW + 170; x < sx1 - 100; x += F.arrowSpacing) {
          stamp(art.arrow, x, Y - AH / 2, -90);
          stamp(art.arrow, x + F.arrowSpacing / 2, Y + AH / 2, 90);
        }
      }
    }
    for (let k = kMin; k <= kMax; k++) {
      const X = RX(k);
      if (X + reach <= x0 || X - reach >= x1) continue;
      for (let j = jMin; j < jMax; j++) {
        const sy0 = RY(j) + AH;
        const sy1 = RY(j + 1) - AH;
        if (sy1 + reach <= y0 || sy0 - reach >= y1) continue;
        // Pasarela (al este) y su paso sobre el pasillo horizontal siguiente
        strip(art.walk, X + AH, sy0, X + AH + WW, sy1);
        strip(art.zebraRows, X + AH, sy1, X + AH + WW, sy1 + 2 * AH, X + AH, 0);
        strip(art.whiteV, X + AH + WW - 3, sy0 + WW, X + AH + WW, sy1, X + AH + WW - 3, 0);
        for (let y = sy0 + WW + 120; y < sy1 - 60; y += 240) stamp(art.feet, X + AH + WW / 2, y, 90);
        strip(art.edgeV, X - AH, sy0 + WW, X - AH + 5, sy1, X - AH, 0);
        strip(art.edgeV, X + AH - 5, sy0 + WW, X + AH, sy1, X + AH - 5, 0);
        for (let y = sy0 + WW + 24; y < sy1 - 24; y += F.dashSpacing) stamp(art.dash, X, y, 90);
        for (let y = sy0 + WW + 170; y < sy1 - 100; y += F.arrowSpacing) {
          stamp(art.arrow, X - AH / 2, y, 180);
          stamp(art.arrow, X + AH / 2, y + F.arrowSpacing / 2, 0);
        }
      }
    }

    // 3. Cruces: caja amarilla
    for (let k = kMin; k <= kMax; k++) {
      for (let j = jMin; j <= jMax; j++) stamp(art.junction, RX(k), RY(j));
    }

    if (!g) return null;
    const texKey = slot.key;
    slot.tex.refresh();
    const img = this.add.image(x0, y0, texKey).setOrigin(0, 0);
    img.setData('floorTex', texKey);
    return img;
  }
};
