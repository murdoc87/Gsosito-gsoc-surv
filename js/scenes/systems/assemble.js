// @ts-nocheck
// ¡ASSEMBLE! (el Responsable de Sala, el Nigromante; guiño a los Vengadores): barra que se llena con
// cada baja. Al llenarse sale "¡ASSEMBLE!" encima de él y se levantan `count` esqueletos lilas en
// círculo a su alrededor, que pelean `life` segundos. Cada vez cuesta `growPerUse` bajas más, hasta
// `max` (como el Frenesí del Vigilante). Solo lo tienen los personajes con `assemble` en
// data/characters.js.
//   La baja: scenes/systems/combat.js (damageEnemy) llama a addAssemble.
//   Barra del HUD: scenes/systems/hud.js (la misma que el Frenesí, en morado).
//   Los esqueletos van a la lista de "Alzar caídos" (_raisedSkeletons, systems/raiseDead.js), que los
//   mueve y los hace pelear con el código del arma (weapons/skeletons.js). Van marcados `assembled`.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { CHARACTERS } from '../../data/characters.js?v=204';
import { getSelectedCharacter } from '../../achievements.js?v=204';
import { AudioSys } from '../../audio.js?v=204';
import { getWorldEntityDepth } from '../../utils.js?v=204';
import { createSkeleton } from '../../weapons/skeletons.js?v=204';

const ASSEMBLE_TINT = 0xc4b5fd;   // lila
const ASSEMBLE_SMOKE = 0x7c3aed;  // humo morado
const RING_R = 55;                // radio del círculo en el que aparecen (px)
const STAGGER_MS = 80;            // uno cada STAGGER_MS ms, dando la vuelta
const LABEL_TIME = 1.5;           // segundos que se ve "¡ASSEMBLE!"

export const AssembleMethods = {
  // Al empezar cada partida (con el personaje ya elegido).
  resetAssemble() {
    const character = CHARACTERS.find(c => c.id === getSelectedCharacter());
    this.assembleCfg = character?.assemble || null;
    this.assemblePoints = 0;
    this.assembleUses = 0;
    this.assembleGoal = this.assembleCfg ? this.assembleCfg.base : 0;
    this.assembleFlashT = 0;
    this._assembleLabelT = 0;
    this._assembleQueue = [];
    if (this.assembleLabel) this.assembleLabel.setVisible(false);
  },

  // Suma puntos a la barra (cada baja).
  addAssemble(points) {
    const cfg = this.assembleCfg;
    if (!cfg || !(points > 0)) return;
    this.assemblePoints = Math.min(this.assembleGoal, (this.assemblePoints || 0) + points);
    if (this.assemblePoints >= this.assembleGoal) this.startAssemble();
  },

  startAssemble() {
    const cfg = this.assembleCfg;
    this.assembleUses++;
    this.assemblePoints = 0;
    this.assembleGoal = Math.min(cfg.max, cfg.base + this.assembleUses * cfg.growPerUse);
    this.assembleFlashT = 0.35; // la barra del HUD parpadea en blanco un momento
    AudioSys.frenzy();
    this.cameras.main.flash(180, 140, 90, 255, false);

    // Texto encima del jugador
    if (!this.assembleLabel) {
      this.assembleLabel = this.add.text(0, 0, '¡ASSEMBLE!', {
        fontFamily: '"Chakra Petch", "Press Start 2P", monospace',
        fontStyle: 'bold',
        fontSize: '15px',
        color: '#c4b5fd',
        stroke: '#1e1036',
        strokeThickness: 4,
        resolution: Math.max(1, window.devicePixelRatio || 1)
      }).setOrigin(0.5, 1);
    }
    this.assembleLabel.setVisible(true).setAlpha(1);
    this._assembleLabelT = LABEL_TIME;

    // Esqueletos en círculo alrededor del jugador, uno detrás de otro (los saca updateAssemble con
    // el reloj de la partida: si se abre el ticket mientras salen, esperan).
    const n = cfg.count || 5;
    const start = Math.random() * Math.PI * 2;
    this._assembleQueue = [];
    for (let i = 0; i < n; i++) this._assembleQueue.push({ t: (i * STAGGER_MS) / 1000, a: start + (i / n) * Math.PI * 2 });
  },

  spawnAssembleSkeleton(a) {
    const cfg = this.assembleCfg;
    let x = this.player.x + Math.cos(a) * RING_R;
    let y = this.player.y + Math.sin(a) * RING_R;
    if (this.findFreeSpot) ({ x, y } = this.findFreeSpot(x, y, 0, 30, 14, 8));
    const sk = createSkeleton(this, x, y, { hp: cfg.hp || 60, life: cfg.life || 10, tint: ASSEMBLE_TINT, smoke: ASSEMBLE_SMOKE });
    sk.assembled = true;
    sk.source = 'assemble';
    (this._raisedSkeletons || (this._raisedSkeletons = [])).push(sk);
  },

  // Cada frame: saca los esqueletos pendientes; el texto sigue al jugador y se desvanece.
  updateAssemble(dt) {
    const q = this._assembleQueue;
    if (q && q.length) {
      for (let i = q.length - 1; i >= 0; i--) {
        q[i].t -= dt;
        if (q[i].t <= 0) {
          this.spawnAssembleSkeleton(q[i].a);
          q.splice(i, 1);
        }
      }
    }
    if (this.assembleFlashT > 0) this.assembleFlashT = Math.max(0, this.assembleFlashT - dt);
    const label = this.assembleLabel;
    if (!label || !label.visible) return;
    this._assembleLabelT -= dt;
    if (this._assembleLabelT <= 0) {
      label.setVisible(false);
      return;
    }
    label.setPosition(Math.round(this.player.x), Math.round(this.player.y - 28 - (LABEL_TIME - this._assembleLabelT) * 8));
    label.setDepth(getWorldEntityDepth(this.player.y, 12500));
    label.setAlpha(Math.min(1, this._assembleLabelT / 0.4));
    label.setScale(1 + 0.25 * Math.max(0, this._assembleLabelT - (LABEL_TIME - 0.15)) / 0.15);
  },

  // Datos para la barra del HUD: null si el personaje no tiene ASSEMBLE.
  getAssembleHudState() {
    if (!this.assembleCfg) return null;
    return {
      kind: 'assemble',
      active: false,
      flash: this.assembleFlashT > 0,
      ratio: this.assembleGoal > 0 ? this.assemblePoints / this.assembleGoal : 0
    };
  }
};
