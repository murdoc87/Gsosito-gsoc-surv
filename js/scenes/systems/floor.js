// @ts-nocheck
// Suelo exterior: ciudad (calles, aceras, marcas viales, zonas peatonales) + detalles sueltos
// repartidos al azar. Configuración en data/floor.js.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// El mapa es infinito, así que se divide en trozos de FLOOR.chunkSize. Solo existen los trozos que
// tocan la vista (más medio trozo de margen); los que se alejan se destruyen. Cada trozo:
//   1. Pinta su parte de ciudad en UN lienzo propio (una sola imagen y un solo dibujado por trozo).
//      Los elementos que cruzan el borde entre trozos se pintan en los dos, así las líneas siguen
//      sin cortes.
//   2. Coloca sus detalles (grietas, papeles...) con una semilla sacada de sus coordenadas y de la
//      semilla de la partida, respetando las zonas de cada tipo (nada de manchas de aceite en las aceras).
import { FLOOR } from '../../data/floor.js?v=177';
import { makeRng, buildFloorDecalTexture } from '../../floorTextures.js?v=177';
import { getCityArt } from '../../cityTextures.js?v=177';
import { FACTORY } from '../../data/factory.js?v=177';
import { buildFactoryDecalTexture } from '../../factoryTextures.js?v=177';
import { FOREST } from '../../data/forest.js?v=177';
import { buildForestDecalTexture } from '../../forestTextures.js?v=177';

const CITY_DEPTH = 0;   // dentro de la capa: la ciudad debajo...
const DECAL_DEPTH = 5;  // ...y los detalles encima
const LAYER_DEPTH = -900; // la capa entera: sobre el suelo base (-1000) y bajo todo lo demás

export function hash2(seed, a, b) {
  let h = (seed ^ Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export const hashFloat = (seed, a, b) => hash2(seed, a, b) / 4294967296;
const mod = (n, m) => ((n % m) + m) % m;

export const FloorMethods = {
  initFloorDecals() {
    this.floorDecalFrames = buildFloorDecalTexture(this);
    this.floorDecalLayer = this.add.layer().setDepth(LAYER_DEPTH);
    this.floorChunks = new Map();
    this._floorRangeKey = null;
    this._floorSeed = (Math.random() * 0xffffffff) >>> 0;
    this._floorTexSeq = 0;
    this._cityTexPool = []; // texturas de trozo libres, para reutilizar
    this._floorQueue = [];
    this._floorSyncFill = true; // la primera vez se rellena la vista entera de golpe
    // Detalles de cada mapa: la ciudad (data/floor.js) y la nave logística (data/factory.js).
    const factoryFrames = buildFactoryDecalTexture(this);
    const forestFrames = buildForestDecalTexture(this);
    const defs = (list, framesOf) => list.map(d => ({ ...d, tex: d.tex || 'floor_decals', frames: framesOf(d) || [] }))
      .filter(d => d.frames.length);
    this._floorSets = {
      city: {
        weights: defs(FLOOR.decals, d => this.floorDecalFrames[d.type]),
        grid: FLOOR.grid, fillChance: FLOOR.fillChance, clusterChance: FLOOR.clusterChance,
        centers: FLOOR.clusterCenters, satellites: FLOOR.clusterSatellites
      },
      factory: {
        weights: defs(FACTORY.decals, d => (d.tex === 'factory_decals' ? factoryFrames : this.floorDecalFrames)[d.type]),
        grid: FACTORY.chunkGrid, fillChance: FACTORY.fillChance, clusterChance: FACTORY.clusterChance,
        centers: FACTORY.clusterCenters, satellites: FACTORY.clusterSatellites
      },
      // Finca del turno de noche (data/forest.js): todos sus detalles salen del atlas 'forest_decals'.
      forest: {
        weights: defs(FOREST.decals.map(d => ({ ...d, tex: 'forest_decals' })), d => forestFrames[d.type]),
        grid: FOREST.chunkGrid, fillChance: FOREST.fillChance, clusterChance: FOREST.clusterChance,
        centers: FOREST.clusterCenters, satellites: FOREST.clusterSatellites
      }
    };
    this.setMapTheme('city');
  },

  // Mapa del turno: 'city' (ciudad), 'factory' (nave logística) o 'forest' (finca). Cambia el suelo
  // base y los detalles; los trozos ya pintados se rehacen en reseedFloorDecals().
  setMapTheme(theme) {
    this.mapTheme = theme === 'factory' || theme === 'forest' ? theme : 'city';
    this._floorSet = this._floorSets[this.mapTheme];
    this._floorWeights = this._floorSet.weights;
    if (this.bgTile) {
      const tex = this.mapTheme === 'factory' ? 'floor_base_factory'
        : this.mapTheme === 'forest' ? 'floor_base_forest' : this._cityGroundTex;
      if (tex && this.bgTile.texture.key !== tex) this.bgTile.setTexture(tex);
    }
  },

  // Destruye un objeto del suelo. Si es la imagen de ciudad de un trozo, su textura vuelve al
  // grupo de reutilizables (crear una textura nueva de 512x512 costaba ~6 ms por trozo).
  destroyFloorObject(obj) {
    const texKey = obj.getData ? obj.getData('floorTex') : null;
    obj.destroy();
    if (texKey) this.releaseCityTexture(texKey);
  },

  acquireCityTexture() {
    const S = FLOOR.chunkSize;
    let key = this._cityTexPool.pop();
    if (!key || !this.textures.exists(key)) {
      key = `__floor_city_${this._floorTexSeq++}`;
      this.textures.createCanvas(key, S, S);
    }
    const tex = this.textures.get(key);
    const g = tex.getContext();
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, S, S);
    return { key, tex, g };
  },

  releaseCityTexture(key) {
    if (!this.textures.exists(key)) return;
    if (this._cityTexPool.length < 24) this._cityTexPool.push(key);
    else this.textures.remove(key);
  },

  // Nueva partida: otro reparto (las calles siguen en su sitio; cambian plazas, señales y detalles).
  reseedFloorDecals() {
    if (!this.floorChunks) return;
    this.floorChunks.forEach(list => list.forEach(o => this.destroyFloorObject(o)));
    this.floorChunks.clear();
    this._floorQueue = [];
    this._floorSyncFill = true;
    this._floorRangeKey = null;
    this._floorSeed = (Math.random() * 0xffffffff) >>> 0;
    this._factoryModules = new Map(); // distribución de la nave (depende de la semilla)
  },

  setFloorDecalsVisible(visible) {
    if (this.floorDecalLayer) this.floorDecalLayer.setVisible(visible);
  },

  // Destruye los trozos que salen de la vista y encola los que entran (cuando la cámara cambia de
  // trozo). Los encolados se construyen poco a poco, unos 3 ms por frame y empezando por los más
  // cercanos al centro: como hay medio trozo de margen, están listos antes de verse. Así no hay
  // tirones en el móvil cuando entran varios trozos a la vez.
  updateFloorDecals() {
    if (!this.floorDecalLayer || !this.floorDecalLayer.visible) return;
    const v = this.cameras.main.worldView;
    const S = FLOOR.chunkSize;
    const m = S * 0.5;
    const minX = Math.floor((v.x - m) / S);
    const maxX = Math.floor((v.right + m) / S);
    const minY = Math.floor((v.y - m) / S);
    const maxY = Math.floor((v.bottom + m) / S);
    const key = `${minX},${minY},${maxX},${maxY}`;
    if (key !== this._floorRangeKey) {
      this._floorRangeKey = key;
      this.floorChunks.forEach((list, k) => {
        const [cx, cy] = k.split(',').map(Number);
        if (cx < minX || cx > maxX || cy < minY || cy > maxY) {
          list.forEach(o => this.destroyFloorObject(o));
          this.floorChunks.delete(k);
        }
      });
      const ccx = (v.centerX) / S - 0.5;
      const ccy = (v.centerY) / S - 0.5;
      const queue = [];
      for (let cy = minY; cy <= maxY; cy++) {
        for (let cx = minX; cx <= maxX; cx++) {
          if (!this.floorChunks.has(`${cx},${cy}`)) queue.push({ cx, cy, d: (cx - ccx) ** 2 + (cy - ccy) ** 2 });
        }
      }
      this._floorQueue = queue.sort((a, b) => a.d - b.d);
    }

    const queue = this._floorQueue;
    if (!queue || !queue.length) return;
    const start = performance.now();
    while (queue.length) {
      const { cx, cy } = queue.shift();
      const k = `${cx},${cy}`;
      if (!this.floorChunks.has(k)) this.floorChunks.set(k, this.buildFloorChunk(cx, cy));
      if (!this._floorSyncFill && performance.now() - start > 3) break;
    }
    if (!queue.length) this._floorSyncFill = false;
  },

  // ---------------------------------------------------------------------------
  // CIUDAD
  // ---------------------------------------------------------------------------

  // ¿Qué hay en (x, y)? 'road' calzada · 'sidewalk' acera · y dentro de las manzanas:
  // 'plaza' zona peatonal · 'parking' aparcamiento · 'lot' solar de tierra.
  getFloorZone(x, y) {
    if (this.mapTheme === 'factory') return this.getFactoryZone(x, y);
    if (this.mapTheme === 'forest') return this.getForestZone(x, y);
    const C = FLOOR.city;
    if (!C || !C.enabled) return 'lot';
    const lx = mod(x - C.originX, C.block);
    const ly = mod(y - C.originY, C.block);
    const dx = Math.min(lx, C.block - lx);
    const dy = Math.min(ly, C.block - ly);
    if (dx <= C.roadHalf || dy <= C.roadHalf) return 'road';
    if (dx <= C.roadHalf + C.sidewalk || dy <= C.roadHalf + C.sidewalk) return 'sidewalk';
    const bx = Math.floor((x - C.originX) / C.block);
    const by = Math.floor((y - C.originY) / C.block);
    return this.getBlockKind(bx, by);
  },

  // Tipo de manzana (sorteado con la semilla de la partida): 'plaza', 'parking' o 'lot'.
  getBlockKind(bx, by) {
    const C = FLOOR.city;
    const r = hashFloat(this._floorSeed ^ 0x9e3779b9, bx, by);
    if (r < C.plazaChance) return 'plaza';
    if (r < C.plazaChance + (C.parkingChance || 0)) return 'parking';
    return 'lot';
  },

  // Qué hay al llegar a un cruce: 'stop', 'yield' o nada. `dir` distingue las 4 llegadas.
  getCityEndKind(a, b, dir) {
    const r = hashFloat(this._floorSeed ^ (0x51ed27 + dir * 0x1000193), a, b);
    const C = FLOOR.city;
    if (r < C.stopChance) return 'stop';
    if (r < C.stopChance + C.yieldChance) return 'yield';
    return null;
  },

  // Pinta la parte de ciudad del trozo en un lienzo. Devuelve la imagen, o null si no hay nada.
  buildCityChunkImage(cx, cy) {
    const C = FLOOR.city;
    if (!C || !C.enabled) return null;
    const S = FLOOR.chunkSize;
    const x0 = cx * S;
    const y0 = cy * S;
    const x1 = x0 + S;
    const y1 = y0 + S;
    const B = C.block;
    const RH = C.roadHalf;
    const SW = C.sidewalk;
    const reach = RH + SW;
    const kMin = Math.floor((x0 - C.originX - reach) / B) - 1;
    const kMax = Math.ceil((x1 - C.originX + reach) / B) + 1;
    const jMin = Math.floor((y0 - C.originY - reach) / B) - 1;
    const jMax = Math.ceil((y1 - C.originY + reach) / B) + 1;
    const RX = k => C.originX + k * B;
    const RY = j => C.originY + j * B;

    const art = getCityArt();
    let slot = null;
    let g = null;
    const ensure = () => {
      if (g) return;
      slot = this.acquireCityTexture();
      g = slot.g;
    };
    const overlaps = (ax0, ay0, ax1, ay1) => ax1 > x0 && ax0 < x1 && ay1 > y0 && ay0 < y1;

    // Franja con un dibujo que se repite. El patrón se ancla en (anchorX, anchorY) del mundo para
    // que continúe sin cortes de un trozo al siguiente.
    const strip = (img, ax0, ay0, ax1, ay1, anchorX, anchorY) => {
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
    // Imagen suelta centrada en (wx, wy), girada `deg` grados (múltiplos de 90).
    const stamp = (img, wx, wy, deg = 0) => {
      const r = Math.max(img.width, img.height) / 2 + 1;
      if (!overlaps(wx - r, wy - r, wx + r, wy + r)) return;
      ensure();
      g.save();
      g.translate(Math.round(wx - x0), Math.round(wy - y0));
      g.rotate((deg * Math.PI) / 180);
      g.drawImage(img, -Math.round(img.width / 2), -Math.round(img.height / 2));
      g.restore();
    };

    // 1. Interior de las manzanas: plaza (adoquines), solar (tierra) o aparcamiento (asfalto, que es
    //    la base, con filas de plazas pintadas).
    for (let j = jMin; j < jMax; j++) {
      for (let k = kMin; k < kMax; k++) {
        const bx0 = RX(k) + reach;
        const by0 = RY(j) + reach;
        const bx1 = RX(k + 1) - reach;
        const by1 = RY(j + 1) - reach;
        if (!overlaps(bx0, by0, bx1, by1)) continue;
        const kind = this.getBlockKind(k, j);
        if (kind === 'plaza') strip(art.plaza, bx0, by0, bx1, by1, 0, 0);
        else if (kind === 'lot') strip(art.dirt, bx0, by0, bx1, by1, 0, 0);
        else this.drawParkingBays(stamp, strip, art, bx0, by0, bx1, by1);
      }
    }

    // 2. Calles horizontales (una por cada j) y sus tramos entre cruces
    for (let j = jMin; j <= jMax; j++) {
      const Y = RY(j);
      if (Y + reach <= y0 || Y - reach >= y1) continue;
      for (let k = kMin; k < kMax; k++) {
        const sx0 = RX(k) + reach;
        const sx1 = RX(k + 1) - reach;
        if (sx1 + reach <= x0 || sx0 - reach >= x1) continue;
        strip(art.swN, sx0, Y - reach, sx1, Y - RH, 0, Y - reach);
        strip(art.swS, sx0, Y + RH, sx1, Y + reach, 0, Y + RH);
        strip(art.whiteH, RX(k) + RH, Y - RH + 5, RX(k + 1) - RH, Y - RH + 8, 0, Y - RH + 5);
        strip(art.whiteH, RX(k) + RH, Y + RH - 8, RX(k + 1) - RH, Y + RH - 5, 0, Y + RH - 8);
        strip(art.yellowH, sx0 + 4, Y - 3, sx1 - 4, Y + 3, 0, Y - 3);
        for (let x = sx0 + 60; x < sx1 - 40; x += C.studSpacing) stamp(art.stud, x, Y);
        // Pasos de cebra en los dos extremos del tramo
        stamp(art.crosswalk, RX(k) + RH + SW / 2, Y);
        stamp(art.crosswalk, RX(k + 1) - RH - SW / 2, Y);
        // Hacia el oeste (carril norte) se llega al cruce k; hacia el este (carril sur), al k+1.
        const laneN = Y - RH / 2 + 1;
        const laneS = Y + RH / 2 - 1;
        const west = this.getCityEndKind(k, j, 0);
        if (west === 'stop') { stamp(art.stopLine, sx0 + 8, laneN); stamp(art.stopText, sx0 + 34, laneN, -90); }
        else if (west === 'yield') stamp(art.yieldTeeth, sx0 + 12, laneN, -90);
        const east = this.getCityEndKind(k + 1, j, 1);
        if (east === 'stop') { stamp(art.stopLine, sx1 - 8, laneS); stamp(art.stopText, sx1 - 34, laneS, 90); }
        else if (east === 'yield') stamp(art.yieldTeeth, sx1 - 12, laneS, 90);
      }
    }

    // 3. Calles verticales
    for (let k = kMin; k <= kMax; k++) {
      const X = RX(k);
      if (X + reach <= x0 || X - reach >= x1) continue;
      for (let j = jMin; j < jMax; j++) {
        const sy0 = RY(j) + reach;
        const sy1 = RY(j + 1) - reach;
        if (sy1 + reach <= y0 || sy0 - reach >= y1) continue;
        strip(art.swW, X - reach, sy0, X - RH, sy1, X - reach, 0);
        strip(art.swE, X + RH, sy0, X + reach, sy1, X + RH, 0);
        strip(art.whiteV, X - RH + 5, RY(j) + RH, X - RH + 8, RY(j + 1) - RH, X - RH + 5, 0);
        strip(art.whiteV, X + RH - 8, RY(j) + RH, X + RH - 5, RY(j + 1) - RH, X + RH - 8, 0);
        strip(art.yellowV, X - 3, sy0 + 4, X + 3, sy1 - 4, X - 3, 0);
        for (let y = sy0 + 60; y < sy1 - 40; y += C.studSpacing) stamp(art.stud, X, y, 90);
        stamp(art.crosswalk, X, RY(j) + RH + SW / 2, 90);
        stamp(art.crosswalk, X, RY(j + 1) - RH - SW / 2, 90);
        // Hacia el norte (carril este) se llega al cruce j; hacia el sur (carril oeste), al j+1.
        const laneE = X + RH / 2 - 1;
        const laneW = X - RH / 2 + 1;
        const north = this.getCityEndKind(k, j, 2);
        if (north === 'stop') { stamp(art.stopLine, laneE, sy0 + 8, 90); stamp(art.stopText, laneE, sy0 + 34, 0); }
        else if (north === 'yield') stamp(art.yieldTeeth, laneE, sy0 + 12, 0);
        const south = this.getCityEndKind(k, j + 1, 3);
        // (En la realidad este STOP iría girado 180°; aquí va derecho para que se lea desde la cámara.)
        if (south === 'stop') { stamp(art.stopLine, laneW, sy1 - 8, 90); stamp(art.stopText, laneW, sy1 - 34, 0); }
        else if (south === 'yield') stamp(art.yieldTeeth, laneW, sy1 - 12, 180);
      }
    }

    // 4. Esquinas de acera en cada cruce
    for (let k = kMin; k <= kMax; k++) {
      for (let j = jMin; j <= jMax; j++) {
        const X = RX(k);
        const Y = RY(j);
        const o = RH + SW / 2;
        stamp(art.cornerNE, X + o, Y - o);
        stamp(art.cornerNW, X - o, Y - o);
        stamp(art.cornerSE, X + o, Y + o);
        stamp(art.cornerSW, X - o, Y + o);
      }
    }

    if (!g) return null;
    const texKey = slot.key;
    slot.tex.refresh(); // sube el dibujo a la GPU (reutilizando la textura)
    const img = this.add.image(x0, y0, texKey).setOrigin(0, 0);
    img.setData('floorTex', texKey);
    return img;
  },

  // Aparcamiento: dos filas de plazas junto a los bordes norte y sur, y una doble fila en el centro.
  // Cada fila: rayas cada parkingBayWidth px y una línea de fondo.
  drawParkingBays(stamp, strip, art, x0, y0, x1, y1) {
    const C = FLOOR.city;
    const W = C.parkingBayWidth || 44;
    const D = C.parkingBayDepth || 72;
    const margin = 24;
    const midY = Math.round((y0 + y1) / 2);
    // [y del borde de la fila, sentido de las plazas (+1 hacia abajo, -1 hacia arriba)]
    const rows = [[y0 + 8, 1], [y1 - 8, -1], [midY - 2, -1], [midY + 2, 1]];
    rows.forEach(([edgeY, dir]) => {
      const lineY = edgeY + dir * (D / 2);
      for (let x = x0 + margin; x <= x1 - margin; x += W) stamp(art.bayLine, x, lineY);
      // Línea de fondo de la fila (en el borde)
      const ly = dir > 0 ? edgeY : edgeY - 3;
      strip(art.bayEnd, x0 + margin, ly, x1 - margin + 3, ly + 3, 0, ly);
    });
  },

  // ---------------------------------------------------------------------------
  // DETALLES SUELTOS
  // ---------------------------------------------------------------------------

  // Elige un tipo de detalle por peso entre los que pueden ir en `zone` (y, si se indica, en `onlyTypes`).
  pickFloorDecalType(rng, zone, onlyTypes = null) {
    let total = 0;
    const list = [];
    for (const d of this._floorWeights) {
      if (onlyTypes && !onlyTypes.includes(d.type)) continue;
      if (d.zones && !d.zones.includes(zone)) continue;
      list.push(d);
      total += d.weight;
    }
    if (!list.length) return null;
    let r = rng() * total;
    for (const d of list) {
      r -= d.weight;
      if (r <= 0) return d;
    }
    return list[list.length - 1];
  },

  addFloorDecal(rng, def, x, y, out) {
    if (!def) return;
    const frame = def.frames[Math.floor(rng() * def.frames.length)];
    const img = this.add.image(Math.round(x), Math.round(y), def.tex, frame);
    if (rng() < 0.5) img.setFlipX(true);
    if (def.rotate) img.setAngle(Math.floor(rng() * 4) * 90);
    this.floorDecalLayer.add(img);
    img.setDepth(DECAL_DEPTH);
    out.push(img);
  },

  // Un trozo: su parte de ciudad y sus detalles (cuadrícula de huecos con desplazamiento al azar,
  // sin montones ni huecos grandes, y de vez en cuando un grupito con cosas alrededor).
  buildFloorChunk(cx, cy) {
    const out = [];
    const cityImg = this.mapTheme === 'factory' ? this.buildFactoryChunkImage(cx, cy, FLOOR.chunkSize)
      : this.mapTheme === 'forest' ? this.buildForestChunkImage(cx, cy, FLOOR.chunkSize)
        : this.buildCityChunkImage(cx, cy);
    if (cityImg) {
      this.floorDecalLayer.add(cityImg);
      cityImg.setDepth(CITY_DEPTH);
      out.push(cityImg);
    }

    const rng = makeRng(hash2(this._floorSeed, cx, cy));
    const S = FLOOR.chunkSize;
    const set = this._floorSet;
    const cell = S / set.grid;
    if (!this._floorWeights.length) return out;
    for (let gy = 0; gy < set.grid; gy++) {
      for (let gx = 0; gx < set.grid; gx++) {
        if (rng() > set.fillChance) continue;
        const x = cx * S + gx * cell + cell * (0.15 + rng() * 0.7);
        const y = cy * S + gy * cell + cell * (0.15 + rng() * 0.7);
        const zone = this.getFloorZone(x, y);
        if (rng() < set.clusterChance) {
          this.addFloorDecal(rng, this.pickFloorDecalType(rng, zone, set.centers), x, y, out);
          const n = 2 + Math.floor(rng() * 2);
          for (let i = 0; i < n; i++) {
            const a = rng() * Math.PI * 2;
            const d = 16 + rng() * 14;
            const sx = x + Math.cos(a) * d;
            const sy = y + Math.sin(a) * d * 0.7;
            this.addFloorDecal(rng, this.pickFloorDecalType(rng, this.getFloorZone(sx, sy), set.satellites), sx, sy, out);
          }
        } else {
          this.addFloorDecal(rng, this.pickFloorDecalType(rng, zone), x, y, out);
        }
      }
    }
    return out;
  }
};
