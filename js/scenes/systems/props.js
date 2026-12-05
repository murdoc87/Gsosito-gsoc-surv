// @ts-nocheck
// Obstáculos del mapa exterior (coches, barriles, cajas, barreras), colocados según la ciudad.
// Qué va en cada sitio y con qué frecuencia: data/props.js.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=122';
import { FLOOR } from '../../data/floor.js?v=122';
import { PROPS, PROP_TYPES, ZONE_WEIGHTS } from '../../data/props.js?v=122';
import { getWorldEntityDepth } from '../../utils.js?v=122';

function pickWeighted(list, weightOf) {
  const total = list.reduce((a, it) => a + weightOf(it), 0);
  if (total <= 0) return null;
  let r = Math.random() * total;
  for (const it of list) {
    r -= weightOf(it);
    if (r <= 0) return it;
  }
  return list[list.length - 1];
}

export const PropMethods = {
  // ¿Choca un círculo de radio `clear` en (x, y) con algún obstáculo (coche, estantería...)?
  isSpotBlockedByProps(x, y, clear = 30) {
    const props = this.solidProps.getChildren();
    for (let i = 0; i < props.length; i++) {
      const b = props[i].body;
      if (!b || !b.enable) continue;
      if (x > b.x - clear && x < b.right + clear && y > b.y - clear && y < b.bottom + clear) return true;
    }
    return false;
  },

  // Un punto libre de obstáculos a entre minDist y maxDist de (cx, cy). Prueba al azar y, si no
  // encuentra ninguno, devuelve el más alejado de obstáculos que haya probado (o el centro).
  findFreeSpot(cx, cy, minDist, maxDist, clear = 30, tries = 40) {
    for (let i = 0; i < tries; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = minDist + Math.random() * Math.max(0, maxDist - minDist);
      const x = Math.round(cx + Math.cos(a) * d);
      const y = Math.round(cy + Math.sin(a) * d);
      if (!this.isSpotBlockedByProps(x, y, clear)) return { x, y };
    }
    // Último recurso: alejándose poco a poco del centro en espiral.
    for (let r = minDist; r <= maxDist + 400; r += 24) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const x = Math.round(cx + Math.cos(a) * r);
        const y = Math.round(cy + Math.sin(a) * r);
        if (!this.isSpotBlockedByProps(x, y, clear)) return { x, y };
      }
    }
    return { x: Math.round(cx), y: Math.round(cy) };
  },

  // Se llama al crear la escena y al empezar cada partida (las zonas peatonales cambian por partida).
  generateWastelandProps() {
    this.solidProps.clear(true, true);
    // Obstáculos de solo dibujo (sin colisión) de la partida anterior (factoryProps.js).
    (this.decorProps || []).forEach(img => img.destroy());
    this.decorProps = [];
    // Turno en la nave logística: otra distribución (scenes/systems/factoryProps.js).
    if (this.mapTheme === 'factory') { this.generateFactoryProps(); return; }
    const types = PROP_TYPES.filter(t => this.hasValidTexture(t.key));
    if (!types.length) return;
    const placed = [];
    const M = PROPS.mapSize;

    const canPlace = (x, y, w, h) => {
      if (Math.abs(x) > M || Math.abs(y) > M) return false;
      if (Math.hypot(x, y) < PROPS.startClearRadius + Math.max(w, h) / 2) return false;
      const pad = PROPS.minSpacing;
      return !placed.some(p => Math.abs(p.x - x) < (p.w + w) / 2 + pad && Math.abs(p.y - y) < (p.h + h) / 2 + pad);
    };
    const place = (t, x, y) => {
      x = Math.round(x);
      y = Math.round(y);
      if (!canPlace(x, y, t.w, t.h)) return false;
      const obj = this.solidProps.create(x, y, t.key);
      obj.setDepth(getWorldEntityDepth(y));
      // refreshBody() devuelve la caja al tamaño de la imagen entera: primero ese y luego la caja
      // de data/props.js, centrada (antes iba al revés y los obstáculos chocaban con toda la imagen).
      obj.refreshBody();
      obj.body.setSize(t.w, t.h, true);
      placed.push({ x, y, w: t.w, h: t.h, key: t.key });
      return true;
    };
    const ofKind = (kind, orient = null) => types.filter(t => t.kind === kind && (!orient || t.orient === orient));

    const C = FLOOR.city;
    const city = C && C.enabled;

    // --- Pasada 1: coches abandonados en las calles, alineados con su carril o junto al bordillo.
    if (city) {
      const B = C.block;
      const RH = C.roadHalf;
      const SW = C.sidewalk;
      const kMin = Math.floor((-M - C.originX) / B) - 1;
      const kMax = Math.ceil((M - C.originX) / B) + 1;
      const jMin = Math.floor((-M - C.originY) / B) - 1;
      const jMax = Math.ceil((M - C.originY) / B) + 1;
      const carsH = ofKind('car', 'h');
      const carsV = ofKind('car', 'v');
      const laneOffset = (carSize) => {
        // Carril (centrado) o aparcado junto al bordillo, sobresaliendo un poco por la acera.
        if (Math.random() < PROPS.curbParkChance) return RH + 12 - carSize / 2;
        return RH / 2 + Phaser.Math.Between(-4, 4);
      };
      for (let j = jMin; j <= jMax; j++) {
        const Y = C.originY + j * B;
        for (let k = kMin; k < kMax; k++) {
          if (!carsH.length || Math.random() > PROPS.roadCarChance) continue;
          const sx0 = C.originX + k * B + RH + SW + 40;
          const sx1 = C.originX + (k + 1) * B - RH - SW - 40;
          const n = Math.random() < 0.35 ? 2 : 1;
          for (let i = 0; i < n; i++) {
            const t = pickWeighted(carsH, c => c.weight);
            const side = Math.random() < 0.5 ? -1 : 1;
            place(t, Phaser.Math.Between(sx0 + t.w / 2, sx1 - t.w / 2), Y + side * laneOffset(t.h));
          }
        }
      }
      for (let k = kMin; k <= kMax; k++) {
        const X = C.originX + k * B;
        for (let j = jMin; j < jMax; j++) {
          if (!carsV.length || Math.random() > PROPS.roadCarChance) continue;
          const sy0 = C.originY + j * B + RH + SW + 40;
          const sy1 = C.originY + (j + 1) * B - RH - SW - 40;
          const n = Math.random() < 0.35 ? 2 : 1;
          for (let i = 0; i < n; i++) {
            const t = pickWeighted(carsV, c => c.weight);
            const side = Math.random() < 0.5 ? -1 : 1;
            place(t, X + side * laneOffset(t.w), Phaser.Math.Between(sy0 + t.h / 2, sy1 - t.h / 2));
          }
        }
      }
    }

    // --- Pasada 2: relleno por celdas, eligiendo la clase según lo que haya debajo.
    const cellSize = PROPS.cellSize;
    const margin = 45;
    const cells = [];
    for (let gx = -M; gx < M; gx += cellSize) {
      for (let gy = -M; gy < M; gy += cellSize) cells.push({ gx, gy });
    }
    Phaser.Utils.Array.Shuffle(cells);

    for (const cell of cells) {
      let px = Phaser.Math.Between(cell.gx + margin, Math.min(M, cell.gx + cellSize - margin));
      let py = Phaser.Math.Between(cell.gy + margin, Math.min(M, cell.gy + cellSize - margin));
      const zone = city ? this.getFloorZone(px, py) : 'lot';
      const weights = ZONE_WEIGHTS[zone] || ZONE_WEIGHTS.lot;
      const kind = pickWeighted(Object.keys(weights), k => weights[k]);
      if (!kind || kind === 'none') continue;

      let candidates;
      if (kind === 'car' && zone === 'road' && city) {
        // En la calzada: orientado como la calle y centrado en un carril.
        const lx = ((px - C.originX) % C.block + C.block) % C.block;
        const ly = ((py - C.originY) % C.block + C.block) % C.block;
        const dx = Math.min(lx, C.block - lx);
        const dy = Math.min(ly, C.block - ly);
        const onH = dy <= C.roadHalf;
        const onV = dx <= C.roadHalf;
        if (onH && onV) continue; // en mitad de un cruce, no
        candidates = ofKind('car', onH ? 'h' : 'v');
        if (onH) {
          const Y = py - (ly <= C.block / 2 ? ly : ly - C.block);
          py = Y + (py < Y ? -1 : 1) * C.roadHalf / 2;
        } else {
          const X = px - (lx <= C.block / 2 ? lx : lx - C.block);
          px = X + (px < X ? -1 : 1) * C.roadHalf / 2;
        }
      } else {
        candidates = ofKind(kind);
      }
      if (!candidates.length) continue;

      // Variedad: evita repetir el mismo tipo muy cerca.
      const nearby = new Set(placed.filter(p => Math.hypot(p.x - px, p.y - py) < PROPS.sameTypeRadius).map(p => p.key));
      const fresh = candidates.filter(t => !nearby.has(t.key));
      const t = pickWeighted(fresh.length ? fresh : candidates, c => c.weight);
      place(t, px, py);
    }
  }
};
