// @ts-nocheck
// Evento ¡CORTE DE LUZ! (parámetros en data/mapEvents.js → BLACKOUT).
// Se va la luz unos segundos: la pantalla se oscurece (sin llegar a negro) salvo un círculo de
// visión alrededor del jugador. Las luces parpadean al irse y al volver.
// Lo programa y lanza el organizador de eventos (systems/mapEvents.js); de momento solo sale en el
// turno de tarde (mapEvents de js/data/shifts/afternoon.js).
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// Cómo se dibuja: una sola imagen (textura de lienzo 'blackout_mask') oscura con un agujero
// difuminado en el centro, que sigue al jugador. Va por encima del mundo y por debajo del HUD.
import { AudioSys } from '../../audio.js?v=177';
import { BLACKOUT } from '../../data/mapEvents.js?v=177';
import { HUD_BASE_DEPTH } from '../../utils.js?v=177';

const MASK_KEY = 'blackout_mask';
const BLACKOUT_DEPTH = HUD_BASE_DEPTH - 30; // por debajo del HUD y del pop-up GILI-VISION

export const BlackoutMethods = {
  startBlackout() {
    this.clearBlackout();
    const img = this.add.image(this.player.x, this.player.y, this.buildBlackoutMask()).setDepth(BLACKOUT_DEPTH).setAlpha(0);
    this._blackoutImg = img;
    AudioSys.powerCut();
    this.cameras.main.shake(140, 0.004);
    this.showHordeBanner('💡 ¡CORTE DE LUZ! 💡', '#94a3b8');
    return { t: 0 };
  },

  // Cada frame mientras dura. Devuelve false cuando vuelve la luz.
  updateBlackout(st, dt) {
    st.t += dt;
    const { duration, flicker } = BLACKOUT;
    if (st.t >= duration) {
      this.clearBlackout();
      return false;
    }
    const img = this._blackoutImg;
    if (!img || !img.active) return false;
    // Parpadeo al irse (al principio) y al volver (al final); en medio, oscuro.
    let a = 1;
    const fromEnd = duration - st.t;
    if (st.t < flicker) a = Math.floor(st.t * 12) % 2 ? 0.35 : 1;
    else if (fromEnd < flicker) a = Math.floor(fromEnd * 12) % 2 ? 0.35 : 1;
    // El último parpadeo acaba sin oscurecer: vuelve la luz.
    if (fromEnd < flicker * 0.25) a = 0;
    img.setVisible(true).setAlpha(a).setPosition(this.player.x, this.player.y);
    return true;
  },

  // Sala CRA: se esconde (al volver, updateBlackout la enseña otra vez).
  hideBlackout() {
    if (this._blackoutImg) this._blackoutImg.setVisible(false);
  },

  clearBlackout() {
    if (this._blackoutImg) this._blackoutImg.destroy();
    this._blackoutImg = null;
  },

  // Textura oscura con el agujero de visión en el centro. Su tamaño es el doble de la diagonal de la
  // pantalla, así tapa toda la pantalla aunque el jugador no esté en el centro. Se rehace si cambia
  // el tamaño del juego.
  buildBlackoutMask() {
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
    const dark = `rgba(2, 6, 23, ${BLACKOUT.alpha})`;
    const grad = g.createRadialGradient(half, half, BLACKOUT.radius, half, half, BLACKOUT.softRadius);
    grad.addColorStop(0, 'rgba(2, 6, 23, 0)');
    grad.addColorStop(1, dark);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    this.textures.addCanvas(MASK_KEY, c);
    return MASK_KEY;
  }
};
