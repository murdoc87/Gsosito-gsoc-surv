// @ts-nocheck
// Obstáculos de la FINCA DEL VIP (turno de noche): bosquecillos de árboles en las parcelas de
// bosque, cosas sueltas (troncos, tocones, rocas, pacas, leña) y LA CASETA de la puerta roja.
// Configuración en data/forest.js; gráficos y cajas de colisión en js/forestTextures.js.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// Reparto: los enemigos van en línea recta hacia el jugador y se atascan en los pasos estrechos,
// así que entre las cajas de colisión de dos obstáculos siempre queda al menos FOREST.minPassage px
// (los árboles solo chocan por el tronco, así que el bosque puede verse tupido y aun así se pasa).
// Nada en los caminos (más FOREST.pathClear de margen), ni en la explanada de la caseta, ni cerca
// del inicio.
import { FOREST } from '../../data/forest.js?v=175';
import { FOREST_PROPS } from '../../forestTextures.js?v=175';
import { makeRng } from '../../floorTextures.js?v=175';
import { getWorldEntityDepth } from '../../utils.js?v=175';
import { hash2 } from './floor.js?v=175';

const between = (rng, [a, b]) => a + Math.floor(rng() * (b - a + 1));

function pickWeighted(rng, weights) {
  const keys = Object.keys(weights);
  let r = rng() * keys.reduce((s, k) => s + weights[k], 0);
  for (const k of keys) {
    r -= weights[k];
    if (r <= 0) return k;
  }
  return keys[keys.length - 1];
}

// Caja de colisión en el mundo de un obstáculo dibujado con centro en (x, y).
function boxOf(key, x, y) {
  const s = FOREST_PROPS[key];
  const b = s.box || { ox: 0, oy: 0, w: s.w, h: s.h };
  const left = x - s.w / 2 + b.ox;
  const top = y - s.h / 2 + b.oy;
  return { x0: left, y0: top, x1: left + b.w, y1: top + b.h };
}

export const ForestPropMethods = {
  generateForestProps() {
    const F = FOREST;
    const M = F.mapSize;
    const rng = makeRng(hash2(this._floorSeed ^ 0x7ee5, 11, 13));
    const placed = []; // cajas de colisión ya colocadas
    const shed = this.getForestShedLayout();
    const shedBox = boxOf('fo_shed', shed.x, shed.y);

    const tooClose = (A, B) => {
      const gx = Math.max(A.x0, B.x0) - Math.min(A.x1, B.x1);
      const gy = Math.max(A.y0, B.y0) - Math.min(A.y1, B.y1);
      if (gx >= F.minPassage || gy >= F.minPassage) return false;
      if (gx > 0 && gy > 0 && Math.hypot(gx, gy) >= F.minPassage) return false;
      return true;
    };
    // ¿Cabe aquí? Dentro del mapa, fuera de caminos, explanada, caseta e inicio, y con paso libre.
    const canPlace = (key, x, y) => {
      const s = FOREST_PROPS[key];
      if (Math.abs(x) > M || Math.abs(y) > M) return false;
      if (Math.hypot(x, y) < F.startClearRadius + Math.max(s.w, s.h) / 2) return false;
      const box = boxOf(key, x, y);
      // Camino: se mira la caja de colisión y, en los árboles, también el dibujo entero (la copa no
      // debe tapar el camino).
      const cxB = (box.x0 + box.x1) / 2;
      const cyB = (box.y0 + box.y1) / 2;
      const half = Math.max(box.x1 - box.x0, box.y1 - box.y0) / 2;
      if (this.forestPathDist(cxB, cyB) < F.pathHalf + F.pathClear + half) return false;
      if (this.forestPathDist(x, y) < F.pathHalf + Math.min(s.w, s.h) / 2) return false;
      if (x + s.w / 2 > shed.padX0 - 60 && x - s.w / 2 < shed.padX1 + 60 && y + s.h / 2 > shedBox.y0 - 60 && y - s.h / 2 < shed.padY1 + 20) return false;
      if (placed.some(p => tooClose(box, p))) return false;
      return true;
    };
    const place = (key, x, y) => {
      if (!this.hasValidTexture(key)) return;
      const s = FOREST_PROPS[key];
      const obj = this.solidProps.create(Math.round(x), Math.round(y), key);
      // Igual que en la fábrica: (x, y) es el centro del dibujo sin sombra; la caja va sobre el dibujo.
      obj.refreshBody();
      obj.setOrigin(s.w / 2 / obj.width, s.h / 2 / obj.height);
      obj.refreshBody();
      const b = s.box || { ox: 0, oy: 0, w: s.w, h: s.h };
      obj.body.setSize(b.w, b.h, false);
      obj.body.setOffset(b.ox, b.oy);
      // Profundidad por el MEDIO de la caja de colisión: el jugador (que se ordena por su centro) no
      // puede meterse en la caja, así que delante siempre queda por encima y detrás, por debajo.
      obj.setDepth(getWorldEntityDepth(y - s.h / 2 + b.oy + b.h / 2));
      placed.push(boxOf(key, x, y));
      return obj;
    };

    // La caseta (siempre, y la primera).
    placed.push(shedBox);
    const shedObj = this.solidProps.create(shed.x, shed.y, 'fo_shed');
    shedObj.refreshBody();
    const ss = FOREST_PROPS.fo_shed;
    shedObj.setOrigin(ss.w / 2 / shedObj.width, ss.h / 2 / shedObj.height);
    shedObj.refreshBody();
    shedObj.body.setSize(ss.box.w, ss.box.h, false);
    shedObj.body.setOffset(ss.box.ox, ss.box.oy);
    // Igual que los demás: por el medio de su colisión (antes, por el borde de abajo, la caseta se
    // dibujaba encima del jugador cuando estaba justo delante de la fachada).
    shedObj.setDepth(getWorldEntityDepth(shed.y - ss.h / 2 + ss.box.oy + ss.box.h / 2));
    this.forestShed = { ...shed, sprite: shedObj, open: false };

    // Parcelas
    const kMin = Math.floor((-M - F.originX) / F.block) - 1;
    const kMax = Math.ceil((M - F.originX) / F.block) + 1;
    const jMin = Math.floor((-M - F.originY) / F.block) - 1;
    const jMax = Math.ceil((M - F.originY) / F.block) + 1;
    for (let j = jMin; j <= jMax; j++) {
      for (let k = kMin; k <= kMax; k++) {
        const kind = this.getForestParcelKind(k, j);
        const px0 = F.originX + k * F.block;
        const py0 = F.originY + j * F.block;
        const inParcel = () => ({ x: px0 + 90 + rng() * (F.block - 180), y: py0 + 90 + rng() * (F.block - 180) });
        if (kind === 'woods') {
          // Bosquecillos: grupos de árboles alrededor de un centro (los mismos centros que la hierba del
          // suelo: getForestGroveCenters, systems/forestFloor.js).
          for (const c of this.getForestGroveCenters(k, j)) {
            const n = between(rng, F.treesPerGrove);
            for (let t = 0; t < n; t++) {
              for (let tries = 0; tries < 4; tries++) {
                const a = rng() * Math.PI * 2;
                const d = rng() * F.groveRadius;
                const key = rng() < 0.55 ? 'fo_tree' : 'fo_tree_2';
                const x = c.x + Math.cos(a) * d;
                const y = c.y + Math.sin(a) * d * 0.8;
                if (canPlace(key, x, y)) { place(key, x, y); break; }
              }
            }
          }
        } else {
          // Claro: algún árbol suelto.
          for (let t = 0; t < 2; t++) {
            const p = inParcel();
            const key = rng() < 0.5 ? 'fo_tree' : 'fo_tree_2';
            if (rng() < 0.6 && canPlace(key, p.x, p.y)) place(key, p.x, p.y);
          }
        }
        // Sueltos
        const tries = F.scatterTries[kind] || 4;
        for (let i = 0; i < tries; i++) {
          const p = inParcel();
          let key = pickWeighted(rng, F.scatter[kind]);
          if (key === 'fo_trunk' && rng() < 0.5) key = 'fo_trunk_v';
          if (canPlace(key, p.x, p.y)) place(key, p.x, p.y);
        }
      }
    }
  },

  // La puerta roja se abre (sale el jefe final). Devuelve el punto de la puerta, o null si no hay caseta.
  openForestShed() {
    const sh = this.forestShed;
    if (!sh || !sh.sprite || !sh.sprite.active) return null;
    if (!sh.open && this.hasValidTexture('fo_shed_open')) {
      sh.sprite.setTexture('fo_shed_open');
      sh.open = true;
      this.cameras.main.shake(400, 0.01);
      // Polvo al abrirse
      for (let i = 0; i < 14; i++) {
        const p = this.add.circle(sh.doorX + (Math.random() - 0.5) * 80, sh.doorY - 10 + Math.random() * 10, 4 + Math.random() * 6, 0xa8a29e, 0.6)
          .setDepth(getWorldEntityDepth(sh.doorY, 50));
        this.tweens.add({ targets: p, y: p.y - 20 - Math.random() * 30, x: p.x + (Math.random() - 0.5) * 60, alpha: 0, scale: 2, duration: 900 + Math.random() * 500, onComplete: () => p.destroy() });
      }
    }
    return { x: sh.doorX, y: sh.doorY };
  }
};
