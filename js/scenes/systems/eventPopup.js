// @ts-nocheck
// Evento POP-UP GILI-VISION (parámetros en data/mapEvents.js → POPUP).
// Una ventana tapa casi toda la pantalla. Mientras está abierta todo se congela (estado 'POPUP':
// reloj del turno, enemigos, proyectiles y armas), pero el jugador pierde un % de su vida máxima
// por segundo hasta que pulsa el botón rojo.
// Se dibuja DENTRO del juego (no en HTML), justo por debajo del HUD: así la barra de vida real
// queda encima del pop-up y se ve bajar.
// Lo programa y lanza el organizador de eventos (systems/mapEvents.js).
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=182';
import { AudioSys } from '../../audio.js?v=182';
import { POPUP } from '../../data/mapEvents.js?v=182';
import { checkOrientation, isPortraitViewport } from '../../orientation.js?v=182';
import { track } from '../../achievements.js?v=182';
import { HUD_BASE_DEPTH, getDpr } from '../../utils.js?v=182';

const POPUP_DEPTH = HUD_BASE_DEPTH - 20; // por debajo de todo el HUD
const PLACEHOLDER_KEY = 'pop_up_placeholder';

export const PopupEventMethods = {
  openGiliPopup() {
    this._pausedByPortrait = false;
    this.gameState = 'POPUP';
    this.physics.pause();
    this.resetJoystick();
    this.updatePauseButtonVisibility();
    AudioSys.popupDing();

    this.clearGiliPopup();
    const state = { t: 0, enabled: false, objects: [], button: null, label: null };
    this._giliPopup = state;
    this.buildGiliPopup(state);
    return state;
  },

  // Fondo oscurecido, gráfico del pop-up (o la ventana provisional) y botón sobre el cuadrado rojo.
  buildGiliPopup(state) {
    const W = this.scale.width;
    const H = this.scale.height;
    // Zona realmente visible (con el modo ENVELOP, en pantallas de otra forma se recortan los bordes).
    let visW = W;
    let visH = H;
    try {
      const k = this.scale.displaySize.width / W;
      if (k > 0) {
        visW = Math.min(W, this.scale.parentSize.width / k);
        visH = Math.min(H, this.scale.parentSize.height / k);
      }
    } catch (e) {}
    const custom = this.pickGiliPopupTexture();
    const key = custom || this.buildGiliPlaceholderTexture();
    const frame = this.textures.get(key).getSourceImage();
    const imgW = frame.width;
    const imgH = frame.height;
    // Tamaño: casi toda la pantalla, sin deformar el gráfico.
    const s = Math.min((visW * POPUP.maxWidth) / imgW, (visH * POPUP.maxHeight) / imgH);
    const cx = Math.round(W / 2);
    const cy = Math.round(H / 2);
    const add = (obj) => {
      obj.setScrollFactor(0).setDepth(POPUP_DEPTH + state.objects.length * 0.01);
      state.objects.push(obj);
      return obj;
    };

    add(this.add.rectangle(cx, cy, W + 4, H + 4, 0x020617, 0.45));
    if (custom) {
      // El gráfico no es pixel art: se escala suavizado.
      try { this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR); } catch (e) {}
    }
    const img = add(this.add.image(cx, cy, key).setScale(0.85 * s));
    this.tweens.add({ targets: img, scale: s, duration: 180, ease: 'Back.easeOut' });

    // Botón: el cuadrado rojo del gráfico (POPUP.button, en proporción a la imagen).
    const b = POPUP.button;
    const left = cx - (imgW * s) / 2;
    const top = cy - (imgH * s) / 2;
    const bw = b.w * imgW * s;
    const bh = b.h * imgH * s;
    const bx = left + b.x * imgW * s + bw / 2;
    const by = top + b.y * imgH * s + bh / 2;
    const button = add(this.add.rectangle(bx, by, bw, bh, 0xdc2626, 1).setStrokeStyle(1, 0x7f1d1d, 1));
    const label = add(this.add.text(bx, by, 'RECONOCER', {
      fontFamily: '"Chakra Petch", sans-serif',
      fontStyle: 'bold',
      fontSize: `${Math.max(7, Math.round(bh * POPUP.labelMaxHeight))}px`,
      color: '#ffffff',
      resolution: getDpr()
    }).setOrigin(0.5));
    // Que el texto quepa holgado dentro del botón: si es más ancho de lo permitido, se reduce.
    const maxLabelW = bw * POPUP.labelMaxWidth;
    if (label.width > maxLabelW) {
      const size = Math.max(7, Math.floor(Math.round(bh * POPUP.labelMaxHeight) * (maxLabelW / label.width)));
      label.setFontSize(size);
    }
    // Desactivado hasta POPUP.enableDelay (un toque del joystick no lo cierra sin querer).
    button.setFillStyle(0x7f7f7f, 1);
    label.setAlpha(0.6);
    // Zona táctil: el botón se ve del tamaño del cuadrado rojo, pero responde en un área invisible
    // de al menos POPUP.minTouchPx (alto) x 2 (ancho) píxeles de pantalla: en móvil el cuadrado mide
    // unos 24 px de alto y un dedo necesita ~48 px (si no, fallar el toque sería una muerte injusta).
    let pxPerUnit = 1;
    try { pxPerUnit = this.scale.displaySize.width / W || 1; } catch (e) {}
    const hitW = Math.max(bw, (POPUP.minTouchPx * 2) / pxPerUnit);
    const hitH = Math.max(bh, POPUP.minTouchPx / pxPerUnit);
    button.setInteractive({
      hitArea: new Phaser.Geom.Rectangle((bw - hitW) / 2, (bh - hitH) / 2, hitW, hitH),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true
    });
    state.hitSize = { w: hitW, h: hitH };
    button.on('pointerdown', (pointer, lx, ly, event) => {
      if (event && event.stopPropagation) event.stopPropagation();
      if (!state.enabled || this._giliPopup !== state) return;
      AudioSys.pickup();
      track('popup_closed', { seconds: state.t });
      this.closeGiliPopup();
      this.checkAndNotifyAchievements();
    });
    state.button = button;
    state.label = label;
  },

  // Uno de los gráficos de POPUP.images al azar (sin repetir el anterior si hay más de uno), o null
  // si no ha cargado ninguno.
  pickGiliPopupTexture() {
    const keys = POPUP.images.map((_, i) => `pop_up_img_${i}`).filter(k => this.hasValidTexture(k));
    if (keys.length === 0) return null;
    const pool = keys.length > 1 ? keys.filter(k => k !== this._lastPopupKey) : keys;
    const key = pool[Math.floor(Math.random() * pool.length)];
    this._lastPopupKey = key;
    return key;
  },

  // Ventana provisional (hasta que exista algún gráfico de POPUP.images), con la misma distribución que el
  // gráfico de referencia (POPUP.refSize): barra de título, gatito del juego y el cuadrado rojo.
  buildGiliPlaceholderTexture() {
    if (this.textures.exists(PLACEHOLDER_KEY)) return PLACEHOLDER_KEY;
    const [W, H] = POPUP.refSize;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#ffffff';
    g.fillRect(4, 4, W - 8, H - 8);
    g.fillStyle = '#2a2a2a';
    g.fillRect(10, 8, W - 20, 24);
    g.fillStyle = '#ffffff';
    g.font = 'bold 12px sans-serif';
    g.fillText('GILI-VISION — ¡FELICIDADES, ERES EL VISITANTE 1.000.000!', 20, 25);
    try {
      const cat = this.textures.get('catOrange_0').getSourceImage();
      g.drawImage(cat, 170, 60, cat.width * 5, cat.height * 5);
    } catch (e) {}
    g.fillStyle = '#334155';
    g.font = '12px sans-serif';
    g.fillText('Este gatito quiere que lo mires.', 30, 240);
    const b = POPUP.button;
    g.fillStyle = '#dc2626';
    g.fillRect(Math.round(b.x * W), Math.round(b.y * H), Math.round(b.w * W), Math.round(b.h * H));
    this.textures.addCanvas(PLACEHOLDER_KEY, c);
    return PLACEHOLDER_KEY;
  },

  // Cada frame mientras está abierto (desde update(), con la partida congelada): resta vida y
  // activa el botón pasado POPUP.enableDelay. La vida se ve bajar en el HUD, que va por encima.
  updateGiliPopup(dt) {
    const state = this._giliPopup;
    if (!state) return;
    state.t += dt;
    if (!state.enabled && state.t >= POPUP.enableDelay) {
      state.enabled = true;
      if (state.button) state.button.setFillStyle(0xdc2626, 1);
      if (state.label) {
        state.label.setAlpha(1);
        // El botón "late" para llamar la atención.
        this.tweens.add({ targets: state.label, alpha: 0.55, duration: 420, yoyo: true, repeat: -1 });
      }
    }
    // Con el móvil en vertical (pantalla de "gira tu dispositivo") no se puede cerrar: no hace daño.
    if (isPortraitViewport()) return;

    const st = this.player.getData('stats');
    if (!st) return;
    const drain = st.maxHp * POPUP.damagePctPerSec * dt;
    st.hp -= drain;
    this.addReportDamage('Pop-up GILI-VISION', drain);
    if (st.hp <= 0) this.closeGiliPopup({ died: true });
  },

  // Cierra el pop-up y sigue la partida. Si se ha cerrado porque la vida llegó a 0, se aplica lo
  // de siempre: Protocolo Lázaro si queda alguna resurrección y, si no, fin del turno.
  closeGiliPopup(opts = {}) {
    this.clearGiliPopup();
    this.finishMapEvent('popup');
    if (this.gameState !== 'POPUP') return;
    this._pausedByPortrait = false;
    this.gameState = 'PLAYING';
    this.physics.resume();
    this.resetJoystick();
    this.updatePauseButtonVisibility();
    checkOrientation();

    if (opts.died) {
      const st = this.player.getData('stats');
      if ((st.revives || 0) > 0) {
        this.revivePlayer(st);
      } else {
        st.hp = 0;
        this.endGame();
      }
    }
  },

  // Quita la ventana sin tocar el estado de la partida (fin de partida, volver al menú...).
  clearGiliPopup() {
    const state = this._giliPopup;
    if (state) {
      state.objects.forEach(o => {
        this.tweens.killTweensOf(o);
        o.destroy();
      });
      state.objects.length = 0;
    }
    this._giliPopup = null;
  }
};
