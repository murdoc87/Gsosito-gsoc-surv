// @ts-nocheck
// Obstáculos de la NAVE LOGÍSTICA (turno de tarde). La distribución de cada módulo la decide
// getFactoryModule() (systems/factoryFloor.js), la misma que usa el suelo, así cada estantería cae
// sobre su huella pintada y cada palé sobre su hueco. Aquí solo se crean los cuerpos.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { FACTORY } from '../../data/factory.js?v=104';
import { FACTORY_PROPS } from '../../factoryTextures.js?v=104';
import { getWorldEntityDepth } from '../../utils.js?v=104';

export const FactoryPropMethods = {
  generateFactoryProps() {
    const F = FACTORY;
    const M = F.mapSize;
    const kMin = Math.floor((-M - F.originX) / F.block) - 1;
    const kMax = Math.ceil((M - F.originX) / F.block) + 1;
    const jMin = Math.floor((-M - F.originY) / F.block) - 1;
    const jMax = Math.ceil((M - F.originY) / F.block) + 1;
    for (let j = jMin; j <= jMax; j++) {
      for (let k = kMin; k <= kMax; k++) {
        const m = this.getFactoryModule(k, j);
        for (const p of m.props) {
          const size = FACTORY_PROPS[p.key];
          if (!size || !this.hasValidTexture(p.key)) continue;
          if (Math.abs(p.x) > M || Math.abs(p.y) > M) continue;
          // Zona libre alrededor del punto de inicio
          if (Math.hypot(p.x, p.y) < F.startClearRadius + Math.max(size.w, size.h) / 2) continue;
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
        }
      }
    }
  }
};
