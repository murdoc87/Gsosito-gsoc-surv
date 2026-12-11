// @ts-nocheck
// Suelo de la FINCA DEL VIP (turno de noche): caminos de tierra que ondulan, con roderas de jeep y
// hierba pisada a los lados, y la explanada de grava delante de la caseta. El resto es la tierra
// con hierba del suelo base ('floor_base_forest') más los detalles sueltos (hierbajos, hojas,
// huellas...) que reparte systems/floor.js por zonas. Configuración en data/forest.js.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// Geometría (la usan también los obstáculos, systems/forestProps.js):
//   camino horizontal j: y = originY + j·block + onda(x)   ·   vertical k: x = originX + k·block + onda(y)
// La fase de la onda de cada camino sale de la semilla de la partida: cada partida cambia.
import { FOREST } from '../../data/forest.js?v=189';
import { FOREST_PROPS, getForestArt } from '../../forestTextures.js?v=189';
import { hashFloat } from './floor.js?v=189';

const TAU = Math.PI * 2;

export const ForestFloorMethods = {
  // Centro del camino horizontal j a la altura de x (y del camino).
  forestPathY(j, x) {
    const F = FOREST;
    const ph = hashFloat(this._floorSeed ^ 0x5eed1, j, 7) * TAU;
    return F.originY + j * F.block + Math.sin((x / F.waveLength) * TAU + ph) * F.waveAmp;
  },

  // Centro del camino vertical k a la altura de y (x del camino).
  forestPathX(k, y) {
    const F = FOREST;
    const ph = hashFloat(this._floorSeed ^ 0x5eed2, k, 3) * TAU;
    return F.originX + k * F.block + Math.sin((y / F.waveLength) * TAU + ph) * F.waveAmp;
  },

  // Distancia de (x, y) al camino más cercano.
  forestPathDist(x, y) {
    const F = FOREST;
    const j = Math.round((y - F.originY) / F.block);
    const k = Math.round((x - F.originX) / F.block);
    let d = Infinity;
    for (let jj = j - 1; jj <= j + 1; jj++) d = Math.min(d, Math.abs(y - this.forestPathY(jj, x)));
    for (let kk = k - 1; kk <= k + 1; kk++) d = Math.min(d, Math.abs(x - this.forestPathX(kk, y)));
    return d;
  },

  // Centros de los bosquecillos de una parcela de bosque (los usan los árboles, systems/forestProps.js,
  // y la hierba del suelo, aquí). Salen de la semilla de la partida: siempre los mismos para la parcela.
  getForestGroveCenters(k, j) {
    if (this.getForestParcelKind(k, j) !== 'woods') return [];
    const F = FOREST;
    const [gMin, gMax] = F.groves;
    const n = gMin + Math.floor(hashFloat(this._floorSeed ^ 0x6a0e, k, j) * (gMax - gMin + 1));
    const px0 = F.originX + k * F.block;
    const py0 = F.originY + j * F.block;
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push({
        x: px0 + 90 + hashFloat(this._floorSeed ^ (0x6a10 + i * 31), k, j) * (F.block - 180),
        y: py0 + 90 + hashFloat(this._floorSeed ^ (0x6b20 + i * 37), k, j) * (F.block - 180),
        seed: hashFloat(this._floorSeed ^ (0x6c30 + i), k, j) * 10
      });
    }
    return out;
  },

  // Tipo de parcela: 'woods' (bosque) o 'field' (claro). La del inicio siempre es claro.
  getForestParcelKind(k, j) {
    if (k === -1 && j === -1) return 'field';
    return hashFloat(this._floorSeed ^ 0xf0e5, k, j) < FOREST.woodsChance ? 'woods' : 'field';
  },

  // ¿Qué hay en (x, y)? 'path' camino · 'verge' borde del camino · 'woods' bosque · 'field' claro.
  getForestZone(x, y) {
    const F = FOREST;
    const d = this.forestPathDist(x, y);
    if (d <= F.pathHalf) return 'path';
    if (d <= F.pathHalf + F.vergeWidth) return 'verge';
    const shed = this.getForestShedLayout();
    if (x > shed.padX0 && x < shed.padX1 && y > shed.padY0 && y < shed.padY1) return 'path';
    return this.getForestParcelKind(Math.floor((x - F.originX) / F.block), Math.floor((y - F.originY) / F.block));
  },

  // Dónde va la caseta en esta partida (sobre el camino horizontal j = 0, en x = shedX) y su
  // explanada de grava. Se guarda en caché hasta la siguiente semilla.
  getForestShedLayout() {
    if (this._forestShed && this._forestShed.seed === this._floorSeed) return this._forestShed;
    const F = FOREST;
    const size = FOREST_PROPS.fo_shed;
    const x = F.shedX;
    // El camino ondula: la caseta se pone por encima de su punto más alto bajo la fachada.
    let top = Infinity;
    for (let sx = x - size.w / 2; sx <= x + size.w / 2; sx += 20) top = Math.min(top, this.forestPathY(0, sx) - F.pathHalf);
    const bottom = top - F.shedGap;           // fachada (y de la base del edificio)
    const y = bottom - size.h / 2;            // centro del dibujo
    this._forestShed = {
      seed: this._floorSeed,
      x, y, w: size.w, h: size.h,
      doorX: x, doorY: bottom + 18,           // delante de la puerta (de aquí sale el jefe final)
      padX0: x - 95, padX1: x + 95, padY0: bottom - 8, padY1: this.forestPathY(0, x) + 4
    };
    return this._forestShed;
  },

  // ---------------------------------------------------------------------------
  // PINTADO DE UN TROZO
  // ---------------------------------------------------------------------------
  buildForestChunkImage(cx, cy, S) {
    const F = FOREST;
    const x0 = cx * S;
    const y0 = cy * S;
    const x1 = x0 + S;
    const y1 = y0 + S;
    const art = getForestArt();
    const reach = F.waveAmp + F.pathHalf + F.vergeWidth + 2;

    let slot = null;
    let g = null;
    let pat = null;
    // Lienzo y patrones (anclados al mundo: el origen del lienzo es el punto x0, y0 del mundo).
    const ensure = () => {
      if (g) return;
      slot = this.acquireCityTexture();
      g = slot.g;
      g.save();
      g.translate(-x0, -y0);
      pat = {
        moss: g.createPattern(art.moss, 'repeat'),
        path: g.createPattern(art.path, 'repeat'),
        verge: g.createPattern(art.verge, 'repeat'),
        gravel: g.createPattern(art.gravel, 'repeat'),
        rut: g.createPattern(art.rut, 'repeat')
      };
    };
    const fill = (p, ax, ay, w, h) => {
      g.fillStyle = pat[p];
      g.fillRect(Math.round(ax), Math.round(ay), Math.round(w), Math.round(h));
    };
    const STEP = 4;

    // 0. Hierba bajo los bosquecillos: mancha irregular con el borde difuminado (debajo de todo).
    const R = F.groveRadius + F.mossPad;
    const gkMin = Math.floor((x0 - R - F.originX) / F.block);
    const gkMax = Math.floor((x1 + R - F.originX) / F.block);
    const gjMin = Math.floor((y0 - R - F.originY) / F.block);
    const gjMax = Math.floor((y1 + R - F.originY) / F.block);
    for (let gj = gjMin; gj <= gjMax; gj++) {
      for (let gk = gkMin; gk <= gkMax; gk++) {
        this.getForestGroveCenters(gk, gj).forEach(c => {
          if (c.x + R < x0 || c.x - R > x1 || c.y + R < y0 || c.y - R > y1) return;
          ensure();
          g.fillStyle = pat.moss;
          [[1, 0.3], [0.86, 0.55], [0.72, 1]].forEach(([k, a]) => {
            g.globalAlpha = a;
            g.beginPath();
            for (let i = 0; i <= 24; i++) {
              const ang = (i / 24) * Math.PI * 2;
              const r = R * k * (1 + 0.16 * Math.sin(3 * ang + c.seed) + 0.09 * Math.sin(5 * ang + c.seed * 2.1));
              const px = c.x + Math.cos(ang) * r;
              const py = c.y + Math.sin(ang) * r * 0.82;
              if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
            }
            g.closePath();
            g.fill();
          });
          g.globalAlpha = 1;
        });
      }
    }

    // 1. Explanada de grava delante de la caseta (debajo de los caminos).
    const shed = this.getForestShedLayout();
    if (shed.padX1 > x0 && shed.padX0 < x1 && shed.padY1 > y0 && shed.padY0 < y1) {
      ensure();
      fill('verge', shed.padX0 - 10, shed.padY0 - 6, shed.padX1 - shed.padX0 + 20, shed.padY1 - shed.padY0 + 12);
      fill('gravel', shed.padX0, shed.padY0, shed.padX1 - shed.padX0, shed.padY1 - shed.padY0);
      // Roderas del jeep que llega hasta la puerta
      fill('rut', shed.x - 26, shed.padY0, 6, shed.padY1 - shed.padY0);
      fill('rut', shed.x + 20, shed.padY0, 6, shed.padY1 - shed.padY0);
    }

    // 2. Caminos horizontales: por columnas de STEP px, siguiendo la onda.
    const jMin = Math.floor((y0 - F.originY - reach) / F.block);
    const jMax = Math.ceil((y1 - F.originY + reach) / F.block);
    for (let j = jMin; j <= jMax; j++) {
      const base = F.originY + j * F.block;
      if (base + reach < y0 || base - reach > y1) continue;
      ensure();
      for (let x = x0; x < x1; x += STEP) {
        const c = this.forestPathY(j, x + STEP / 2);
        fill('verge', x, c - F.pathHalf - F.vergeWidth, STEP, (F.pathHalf + F.vergeWidth) * 2);
      }
      for (let x = x0; x < x1; x += STEP) {
        const c = this.forestPathY(j, x + STEP / 2);
        fill('path', x, c - F.pathHalf, STEP, F.pathHalf * 2);
        fill('rut', x, c - 17, STEP, 6);
        fill('rut', x, c + 11, STEP, 6);
      }
    }

    // 3. Caminos verticales: por filas de STEP px.
    const kMin = Math.floor((x0 - F.originX - reach) / F.block);
    const kMax = Math.ceil((x1 - F.originX + reach) / F.block);
    for (let k = kMin; k <= kMax; k++) {
      const base = F.originX + k * F.block;
      if (base + reach < x0 || base - reach > x1) continue;
      ensure();
      for (let y = y0; y < y1; y += STEP) {
        const c = this.forestPathX(k, y + STEP / 2);
        fill('verge', c - F.pathHalf - F.vergeWidth, y, (F.pathHalf + F.vergeWidth) * 2, STEP);
      }
      for (let y = y0; y < y1; y += STEP) {
        const c = this.forestPathX(k, y + STEP / 2);
        fill('path', c - F.pathHalf, y, F.pathHalf * 2, STEP);
        fill('rut', c - 17, y, 6, STEP);
        fill('rut', c + 11, y, 6, STEP);
      }
    }

    if (!g) return null;
    g.restore();
    const texKey = slot.key;
    slot.tex.refresh();
    const img = this.add.image(x0, y0, texKey).setOrigin(0, 0);
    img.setData('floorTex', texKey);
    return img;
  }
};
