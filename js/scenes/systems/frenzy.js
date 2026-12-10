// @ts-nocheck
// FRENESÍ: barra que se llena con cada baja y cada golpe recibido. Al llenarse, el personaje se
// tiñe de rojo, sale "¡FRENESÍ!" encima de él y durante unos segundos pega más fuerte y más rápido.
// Solo lo tienen los personajes con `frenzy` en data/characters.js (de momento, el Vigilante).
//   Daño extra: js/weapons/damage.js (st.frenzyDamageMult mientras st.frenzyTimer > 0).
//   Cadencia extra: scenes/systems/weapons.js (updatePlayerWeapons).
//   Barra del HUD: scenes/systems/hud.js.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { CHARACTERS } from '../../data/characters.js?v=173';
import { getSelectedCharacter, track } from '../../achievements.js?v=173';
import { AudioSys } from '../../audio.js?v=173';
import { getWorldEntityDepth } from '../../utils.js?v=173';

const FRENZY_TINT = 0xff3b3b;

export const FrenzyMethods = {
  // Al empezar cada partida (con el personaje ya elegido).
  resetFrenzy() {
    const character = CHARACTERS.find(c => c.id === getSelectedCharacter());
    this.frenzyCfg = character?.frenzy || null;
    this.frenzyPoints = 0;
    this.frenzyUses = 0;
    this.frenzyGoal = this.frenzyCfg ? this.frenzyCfg.base : 0;
    this.clearFrenzyVisuals();
  },

  // Suma puntos a la barra (bajas y golpes recibidos). Mientras dura el Frenesí no se suma.
  addFrenzy(points) {
    const cfg = this.frenzyCfg;
    if (!cfg || !(points > 0)) return;
    const st = this.player.getData('stats');
    if (!st || st.frenzyTimer > 0) return;
    this.frenzyPoints = Math.min(this.frenzyGoal, (this.frenzyPoints || 0) + points);
    if (this.frenzyPoints >= this.frenzyGoal) this.startFrenzy(st);
  },

  startFrenzy(st) {
    const cfg = this.frenzyCfg;
    st.frenzyTimer = cfg.duration;
    st.frenzyDamageMult = cfg.damageMult;
    this.frenzyUses++;
    track('frenzy'); // logro oculto "Fuera de sí"
    this.frenzyPoints = 0;
    // Cada vez cuesta un poco más (a final de turno caen muchas bajas por segundo).
    this.frenzyGoal = Math.min(cfg.max, cfg.base + this.frenzyUses * cfg.growPerUse);
    AudioSys.frenzy();
    this.cameras.main.flash(160, 255, 60, 60, false);
    if (!this.frenzyLabel) {
      this.frenzyLabel = this.add.text(0, 0, '¡FRENESÍ!', {
        fontFamily: '"Chakra Petch", "Press Start 2P", monospace',
        fontStyle: 'bold',
        fontSize: '14px',
        color: '#ff4d4d',
        stroke: '#2a0000',
        strokeThickness: 4,
        resolution: Math.max(1, window.devicePixelRatio || 1)
      }).setOrigin(0.5, 1);
    }
    this.frenzyLabel.setVisible(true).setAlpha(1);
  },

  // Cada frame: cuenta atrás, tinte rojo y texto encima del jugador.
  updateFrenzy(st, dt) {
    if (!(st.frenzyTimer > 0)) return;
    st.frenzyTimer = Math.max(0, st.frenzyTimer - dt);
    if (st.frenzyTimer <= 0) {
      this.clearFrenzyVisuals();
      return;
    }
    // El tinte se reaplica por si otro efecto lo ha quitado.
    if (!this.player.isTinted || this.player.tintTopLeft !== FRENZY_TINT) this.player.setTint(FRENZY_TINT);
    const t = this.time.now / 1000;
    // Aura roja que late a los pies (el tinte solo se nota poco en los sprites oscuros).
    if (!this.frenzyAura) this.frenzyAura = this.add.graphics();
    const aura = this.frenzyAura;
    const k = 0.5 + 0.5 * Math.sin(t * 9);
    aura.clear().setVisible(true).setDepth(getWorldEntityDepth(this.player.y, -2));
    aura.fillStyle(0xff2020, 0.18 + 0.14 * k);
    aura.fillEllipse(this.player.x, this.player.y + 20, 44 + 8 * k, 16 + 3 * k);
    aura.fillStyle(0xff6060, 0.25 + 0.15 * k);
    aura.fillEllipse(this.player.x, this.player.y + 20, 26, 9);
    const label = this.frenzyLabel;
    if (label) {
      label.setPosition(Math.round(this.player.x), Math.round(this.player.y - 28));
      label.setDepth(getWorldEntityDepth(this.player.y, 12500));
      label.setScale(1 + 0.08 * Math.sin(t * 10));
      // Parpadea los últimos 3 segundos
      const blink = st.frenzyTimer < 3 && Math.floor(st.frenzyTimer * 6) % 2 === 0;
      label.setAlpha(blink ? 0.35 : 1);
    }
  },

  // Quita el tinte y el texto (al acabar el Frenesí, al empezar otra partida o al volver al menú).
  clearFrenzyVisuals() {
    if (this.player) this.player.clearTint();
    if (this.frenzyLabel) this.frenzyLabel.setVisible(false);
    if (this.frenzyAura) this.frenzyAura.clear().setVisible(false);
    const st = this.player && this.player.getData('stats');
    if (st) st.frenzyTimer = 0;
  },

  // Datos para la barra del HUD: null si el personaje no tiene Frenesí.
  getFrenzyHudState(st) {
    if (!this.frenzyCfg) return null;
    if (st.frenzyTimer > 0) return { active: true, ratio: st.frenzyTimer / this.frenzyCfg.duration };
    return { active: false, ratio: this.frenzyGoal > 0 ? this.frenzyPoints / this.frenzyGoal : 0 };
  }
};
