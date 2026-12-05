// @ts-nocheck
// Obstáculos de la NAVE LOGÍSTICA (turno de tarde). La distribución de cada módulo la decide
// getFactoryModule() (systems/factoryFloor.js), la misma que usa el suelo, así cada estantería cae
// sobre su huella pintada y cada palé sobre su hueco. Aquí solo se crean los cuerpos.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// HUECOS ESTRECHOS: los enemigos van en línea recta hacia el jugador y, al chocar, se les saca del
// obstáculo por el lado más corto (systems/crowd.js). Si dos obstáculos dejan un hueco más estrecho
// que el enemigo, este se mete y queda encajado. Por eso, en cada módulo, los huecos de menos de
// FACTORY.minPassage px entre dos obstáculos se tapan con un bloque invisible (y los bloques de palés
// chocan enteros: layout.blockers).
import { FACTORY } from '../../data/factory.js?v=123';
import { FACTORY_PROPS } from '../../factoryTextures.js?v=123';
import { getWorldEntityDepth } from '../../utils.js?v=123';

export const FactoryPropMethods = {
  generateFactoryProps() {
    const F = FACTORY;
    this.decorProps = this.decorProps || [];
    const M = F.mapSize;
    const kMin = Math.floor((-M - F.originX) / F.block) - 1;
    const kMax = Math.ceil((M - F.originX) / F.block) + 1;
    const jMin = Math.floor((-M - F.originY) / F.block) - 1;
    const jMax = Math.ceil((M - F.originY) / F.block) + 1;
    for (let j = jMin; j <= jMax; j++) {
      for (let k = kMin; k <= kMax; k++) {
        const m = this.getFactoryModule(k, j);
        const boxes = []; // cajas de colisión creadas en este módulo (para tapar los huecos)
        for (const p of m.props) {
          const size = FACTORY_PROPS[p.key];
          if (!size || !this.hasValidTexture(p.key)) continue;
          if (Math.abs(p.x) > M || Math.abs(p.y) > M) continue;
          // Zona libre alrededor del punto de inicio
          if (Math.hypot(p.x, p.y) < F.startClearRadius + Math.max(size.w, size.h) / 2) continue;
          // Solo dibujo, sin colisión (FACTORY.decorProps): ni chocan ni cuentan para tapar huecos.
          if ((F.decorProps || []).includes(p.key)) {
            const img = this.add.image(p.x, p.y, p.key).setDepth(getWorldEntityDepth(p.y));
            img.setOrigin(size.w / 2 / img.width, size.h / 2 / img.height);
            this.decorProps.push(img);
            continue;
          }
          const obj = this.solidProps.create(p.x, p.y, p.key);
          obj.setDepth(getWorldEntityDepth(p.y));
          // Ojo: refreshBody() devuelve la caja al tamaño de la imagen entera, así que va PRIMERO y
          // después se ajustan el tamaño y la posición de la caja.
          obj.refreshBody();
          if (p.key.startsWith('f_')) {
            // Las texturas de la nave llevan la sombra a la derecha y abajo: (p.x, p.y) es el centro
            // del dibujo (sin sombra) y la caja de colisión va justo encima del dibujo.
            obj.setOrigin(size.w / 2 / obj.width, size.h / 2 / obj.height);
            obj.refreshBody();
            // box: colisión solo en una parte del dibujo (la base de los brazos robóticos).
            const box = size.box || { ox: 0, oy: 0, w: size.w, h: size.h };
            obj.body.setSize(box.w, box.h, false);
            obj.body.setOffset(box.ox, box.oy);
          } else {
            obj.body.setSize(size.w, size.h, true);
          }
          const b = obj.body;
          boxes.push({ x0: b.position.x, y0: b.position.y, x1: b.position.x + b.width, y1: b.position.y + b.height });
        }
        // Bloques de palés: macizos (salvo los que caigan en la zona libre del inicio).
        for (const r of m.blockers || []) {
          if (Math.abs(r.x0) > M || Math.abs(r.x1) > M || Math.abs(r.y0) > M || Math.abs(r.y1) > M) continue;
          if (rectNearOrigin(r, F.startClearRadius)) continue;
          this.addFactoryBlocker(r);
          boxes.push(r);
        }
        this.sealFactoryGaps(boxes, F.minPassage || 64);
      }
    }
  },

  // Tapa con bloques invisibles los huecos de menos de `minGap` px entre dos cajas del módulo.
  sealFactoryGaps(boxes, minGap) {
    for (let a = 0; a < boxes.length; a++) {
      const A = boxes[a];
      for (let c = a + 1; c < boxes.length; c++) {
        const B = boxes[c];
        // Hueco en cada eje (negativo = se solapan en ese eje)
        const gx = Math.max(A.x0, B.x0) - Math.min(A.x1, B.x1);
        const gy = Math.max(A.y0, B.y0) - Math.min(A.y1, B.y1);
        if (gx <= 0 && gy <= 0) continue;                 // se tocan o se solapan
        if (gx >= minGap || gy >= minGap) continue;       // se pasa de sobra por algún lado
        if (gx > 0 && gy > 0 && Math.hypot(gx, gy) >= minGap) continue; // en diagonal y lejos
        // El bloque cubre el hueco: entre las dos cajas en el eje que las separa y, en el otro, la
        // franja que comparten (o la esquina entre ellas si están en diagonal).
        const x0 = gx > 0 ? Math.min(A.x1, B.x1) : Math.max(A.x0, B.x0);
        const x1 = gx > 0 ? Math.max(A.x0, B.x0) : Math.min(A.x1, B.x1);
        const y0 = gy > 0 ? Math.min(A.y1, B.y1) : Math.max(A.y0, B.y0);
        const y1 = gy > 0 ? Math.max(A.y0, B.y0) : Math.min(A.y1, B.y1);
        if (x1 - x0 < 1 || y1 - y0 < 1) continue;
        this.addFactoryBlocker({ x0, y0, x1, y1 });
      }
    }
  },

  // Obstáculo invisible (solo colisión). Es una zona con cuerpo estático dentro de solidProps, así
  // lo tratan igual que a los demás: el jugador choca, la rejilla de la multitud lo incluye
  // (buildPropGrid) y se apaga con el resto en la Sala CRA (setOverworldPropsActive).
  addFactoryBlocker(r) {
    const w = r.x1 - r.x0;
    const h = r.y1 - r.y0;
    const zone = this.add.zone(r.x0 + w / 2, r.y0 + h / 2, w, h);
    this.physics.add.existing(zone, true);
    this.solidProps.add(zone);
    return zone;
  }
};

// ¿Toca el rectángulo el círculo libre del punto de inicio?
function rectNearOrigin(r, radius) {
  const qx = Math.max(r.x0, Math.min(0, r.x1));
  const qy = Math.max(r.y0, Math.min(0, r.y1));
  return Math.hypot(qx, qy) < radius;
}
