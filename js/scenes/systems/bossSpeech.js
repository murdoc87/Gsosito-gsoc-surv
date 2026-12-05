// @ts-nocheck
// BOCADILLO DE CÓMIC de los jefes: cuando un jefe "dice" algo (frases y nombres de sus ataques),
// sale un bocadillo fijo en pantalla, justo encima de su barra de vida (abajo, en el centro). Así se
// lee aunque haya cientos de enemigos alrededor del jefe.
// Uso: this.bossSay(boss, '🐂 ¡EH, TORO!!', '#f87171'). Una frase nueva sustituye a la anterior.
// Los avisos que no dice el jefe (partes, multas, "¡PROTOCOLO CUMPLIDO!"...) siguen siendo textos
// flotantes normales.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=116';
import { HUD_BASE_DEPTH, getDpr } from '../../utils.js?v=116';

const SHOW_TIME = 2.2;   // segundos que se ve el bocadillo
const FADE_TIME = 0.3;   // segundos que tarda en desaparecer (dentro de SHOW_TIME)
const TAIL = 10;         // alto del pico que apunta a la barra de vida
const PAD_X = 12;
const PAD_Y = 6;
const BAR_GAP = 22;      // separación entre la punta del pico y la barra de vida (deja ver el nombre)

export const BossSpeechMethods = {
  buildBossSpeech() {
    const box = this.add.container(0, 0).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 5).setVisible(false);
    const g = this.add.graphics();
    const text = this.add.text(0, 0, '', {
      fontFamily: '"Chakra Petch", sans-serif',
      fontStyle: 'bold',
      fontSize: '15px',
      color: '#111827',
      align: 'center',
      resolution: getDpr()
    }).setOrigin(0.5, 1);
    box.add([g, text]);
    this._speech = { box, g, text, t: 0, accent: 0xfacc15 };
  },

  // El jefe dice algo: bocadillo sobre su barra de vida.
  bossSay(boss, text, color = '#facc15') {
    if (!this._speech) this.buildBossSpeech();
    const sp = this._speech;
    sp.boss = boss;
    sp.t = SHOW_TIME;
    try { sp.accent = Phaser.Display.Color.HexStringToColor(color).color; } catch (e) { sp.accent = 0xfacc15; }
    sp.text.setWordWrapWidth(Math.round(this.scale.width * 0.75), true).setText(text);
    this.drawBossSpeech();
    this.tweens.killTweensOf(sp.box);
    sp.box.setVisible(true).setAlpha(1).setScale(0.6);
    this.tweens.add({ targets: sp.box, scale: 1, duration: 220, ease: 'Back.easeOut' });
  },

  // Dibuja el globo alrededor del texto. El (0, 0) del contenedor es la punta del pico, así el
  // "pop" crece desde la barra de vida.
  drawBossSpeech() {
    const sp = this._speech;
    const g = sp.g;
    const w = Math.ceil(sp.text.width) + PAD_X * 2;
    const h = Math.ceil(sp.text.height) + PAD_Y * 2;
    const top = -TAIL - h;
    g.clear();
    // Sombra
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(-w / 2 + 3, top + 3, w, h, 9);
    // Globo blanco con borde negro y una línea interior del color de la frase
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(-w / 2, top, w, h, 9);
    g.lineStyle(3, 0x0b0f17, 1);
    g.strokeRoundedRect(-w / 2, top, w, h, 9);
    g.lineStyle(2, sp.accent, 0.9);
    g.strokeRoundedRect(-w / 2 + 4, top + 4, w - 8, h - 8, 6);
    // Pico hacia abajo
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(-9, -TAIL - 2, 9, -TAIL - 2, 0, 0);
    g.lineStyle(3, 0x0b0f17, 1);
    g.lineBetween(-9, -TAIL, 0, 0);
    g.lineBetween(9, -TAIL, 0, 0);
    sp.text.setPosition(0, -TAIL - PAD_Y + 1);
  },

  // Cada frame (desde updateBossHUD): sigue a la barra de vida y se desvanece al acabar su tiempo.
  // barY: altura de la barra; null si no hay jefe en el HUD (entonces se oculta).
  updateBossSpeech(barY) {
    const sp = this._speech;
    if (!sp || !sp.box.visible) return;
    if (barY == null || sp.t <= 0) { sp.box.setVisible(false); return; }
    sp.t -= Math.min(0.1, (this.game.loop.delta || 16) / 1000);
    sp.box.setPosition(Math.round(this.scale.width / 2), barY - BAR_GAP);
    if (sp.t < FADE_TIME) sp.box.setAlpha(Math.max(0, sp.t / FADE_TIME));
  },

  clearBossSpeech() {
    if (!this._speech) return;
    this.tweens.killTweensOf(this._speech.box);
    this._speech.box.setVisible(false);
    this._speech.t = 0;
  }
};
