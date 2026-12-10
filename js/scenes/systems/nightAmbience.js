// @ts-nocheck
// PENUMBRA DE LA NOCHE (finca del turno de noche): toda la partida, la pantalla queda algo oscura y
// azulada salvo un círculo de visión grande alrededor del jugador. Molesta menos que el "Corte de
// luz" (systems/eventBlackout.js), que usa la misma técnica: una imagen oscura con un agujero
// difuminado en el centro que sigue al jugador, por encima del mundo y por debajo del HUD.
// Parámetros en data/forest.js → night. Solo con el mapa 'forest' y fuera de la Sala CRA.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { FOREST } from '../../data/forest.js?v=177';
import { HUD_BASE_DEPTH } from '../../utils.js?v=177';

const MASK_KEY = 'night_mask';
const NIGHT_DEPTH = HUD_BASE_DEPTH - 40; // por debajo del Corte de luz, del pop-up y del HUD

export const NightAmbienceMethods = {
  // Cada frame (también en el menú: allí se esconde).
  updateNightAmbience() {
    const on = this.mapTheme === 'forest' && !this.inCraDimension && this.gameState !== 'MENU';
    if (!on) {
      if (this._nightImg) this._nightImg.setVisible(false);
      return;
    }
    if (!this._nightImg || !this._nightImg.active) {
      this._nightImg = this.add.image(0, 0, this.buildNightMask()).setDepth(NIGHT_DEPTH);
    }
    this._nightImg.setVisible(true).setPosition(this.player.x, this.player.y);
  },

  // Textura oscura con el círculo de visión: el doble de la diagonal de la pantalla, para taparla
  // entera aunque el jugador no esté en el centro.
  buildNightMask() {
    const N = FOREST.night;
    const size = Math.ceil(Math.hypot(this.scale.width, this.scale.height) * 2 + 64);
    if (this.textures.exists(MASK_KEY)) {
      if (this.textures.get(MASK_KEY).getSourceImage().width === size) return MASK_KEY;
      this.textures.remove(MASK_KEY);
    }
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const half = size / 2;
    const [r, gg, b] = N.color;
    const grad = g.createRadialGradient(half, half, N.radius, half, half, N.softRadius);
    grad.addColorStop(0, `rgba(${r}, ${gg}, ${b}, ${N.inner ?? 0})`);
    grad.addColorStop(1, `rgba(${r}, ${gg}, ${b}, ${N.alpha})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    this.textures.addCanvas(MASK_KEY, c);
    return MASK_KEY;
  }
};
