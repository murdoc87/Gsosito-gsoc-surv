// @ts-nocheck
// Evento ¡EVACUACIÓN!: estampidas en línea recta (parámetros en data/mapEvents.js → EVACUATION).
// Lo programa y lanza el organizador de eventos (systems/mapEvents.js).
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
//
// Son EVACUATION.lanes carriles, uno detrás de otro. Cada carril pasa por estas fases:
//   1. warning: sirena, banner y carril marcado en el suelo, que SIGUE al jugador; se fija donde
//      esté el jugador en el momento en que sale la estampida.
//   2. running: la estampida cruza el carril. El movimiento de cada enemigo lo hace updateEnemies()
//      (eData.isStampede) y él mismo los retira al salir por el otro lado.
//   El carril se queda marcado, más tenue, hasta que pasa el último.
// Cuando la 1ª estampida lleva EVACUATION.secondDelay s corriendo, se marca el siguiente carril,
// cruzado o en diagonal respecto al anterior: hay que volver a apartarse.
import Phaser from '../../phaser.js?v=183';
import { AudioSys } from '../../audio.js?v=183';
import { EVACUATION } from '../../data/mapEvents.js?v=183';
import { WORLD_BASE_DEPTH } from '../../utils.js?v=183';
import { track } from '../../achievements.js?v=183';

// 8 direcciones posibles de la estampida (horizontales, verticales y diagonales).
const DIRECTIONS = [0, 1, 2, 3, 4, 5, 6, 7].map(i => i * Math.PI / 4);
// Giro del carril siguiente respecto al anterior: en diagonal (±45°) o cruzado (±90°).
const NEXT_TURNS = [-2, -1, 1, 2].map(i => i * Math.PI / 4);

export const EvacuationMethods = {
  // Empieza el aviso del primer carril y devuelve el estado del evento.
  startEvacuation() {
    const angle = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
    AudioSys.evacuationSiren();
    this.cameras.main.shake(180, 0.006);
    // El turno puede cambiar el texto (shift.evacuationBanner: en la finca es una estampida de animales).
    this.showHordeBanner(this.shift?.evacuationBanner || '🚨 ¡EVACUACIÓN! ¡APÁRTATE DEL CARRIL! 🚨', '#f59e0b');
    track('evacuation_start');
    return { lanes: [this.makeEvacuationLane(angle, EVACUATION.warningTime)], total: Math.max(1, EVACUATION.lanes || 1) };
  },

  // Un carril en dirección `angle`, con `warnTime` segundos de aviso.
  makeEvacuationLane(angle, warnTime) {
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    // Medio largo del carril: media diagonal de la pantalla + margen (empieza y acaba fuera de ella).
    const halfLen = Math.hypot(this.scale.width / 2, this.scale.height / 2) + EVACUATION.laneMargin;
    const progress = Phaser.Math.Clamp(this.elapsedTime / 600, 0, 1);
    const perRow = Math.round(Phaser.Math.Linear(EVACUATION.perRowStart, EVACUATION.perRowEnd, progress));
    const columnLen = (perRow - 1) * EVACUATION.spacing;
    // Distancia a la que salen los primeros: justo fuera del borde de la pantalla en esa dirección.
    const edge = Math.min(
      Math.abs(dirX) > 0.01 ? (this.scale.width / 2) / Math.abs(dirX) : Infinity,
      Math.abs(dirY) > 0.01 ? (this.scale.height / 2) / Math.abs(dirY) : Infinity
    );
    const startDist = Math.max(EVACUATION.minLead, edge + EVACUATION.spawnMargin);
    return {
      phase: 'warning',
      t: 0,
      warnTime,
      angle,
      cx: this.player.x,
      cy: this.player.y,
      dirX,
      dirY,
      halfLen,
      startDist,
      perRow,
      // Lo que tarda el último enemigo en cruzar el carril entero.
      runTime: (startDist + halfLen + columnLen) / EVACUATION.speed + 0.5
    };
  },

  // Cada frame mientras dura. Devuelve false cuando ha terminado.
  updateEvacuation(ev, dt) {
    ev.lanes.forEach(lane => {
      if (lane.phase === 'done') return;
      lane.t += dt;
      // Mientras avisa, el carril apunta al jugador: se fija donde esté cuando sale la estampida.
      if (lane.phase === 'warning') {
        lane.cx = this.player.x;
        lane.cy = this.player.y;
        if (lane.t >= lane.warnTime) {
          lane.phase = 'running';
          lane.t = 0;
          this.spawnStampede(lane);
        }
      } else if (lane.phase === 'running' && lane.t >= lane.runTime) {
        lane.phase = 'done';
      }
    });

    // Siguiente carril: cuando la última estampida lleva secondDelay s corriendo.
    const last = ev.lanes[ev.lanes.length - 1];
    if (ev.lanes.length < ev.total && last.phase !== 'warning' && (last.phase === 'done' || last.t >= EVACUATION.secondDelay)) {
      const turn = NEXT_TURNS[Math.floor(Math.random() * NEXT_TURNS.length)];
      ev.lanes.push(this.makeEvacuationLane(last.angle + turn, EVACUATION.secondWarning));
      AudioSys.evacuationSiren();
      this.showHordeBanner('🚨 ¡OTRA ESTAMPIDA! ¡APÁRTATE! 🚨', '#f59e0b');
    }

    if (ev.lanes.length >= ev.total && ev.lanes.every(l => l.phase === 'done')) {
      this.clearEvacuation();
      track('evacuation_done');
      return false;
    }
    this.drawEvacuationLanes(ev);
    return true;
  },

  clearEvacuation() {
    if (this.mapEventGraphics) this.mapEventGraphics.clear();
  },

  // Columna de enemigos detrás del borde del carril, en EVACUATION.rows filas paralelas.
  spawnStampede(ev) {
    const { rows, spacing, laneWidth, speed, hpMult, damageMult } = EVACUATION;
    const px = -ev.dirY;
    const py = ev.dirX;
    const rowGap = laneWidth / rows;
    for (let r = 0; r < rows; r++) {
      const side = (r - (rows - 1) / 2) * rowGap;
      // Las filas van un poco desfasadas para que no parezca una cuadrícula.
      const stagger = (r % 2) * spacing * 0.5;
      for (let k = 0; k < ev.perRow; k++) {
        const back = ev.startDist + k * spacing + stagger + Phaser.Math.Between(-6, 6);
        const x = ev.cx - ev.dirX * back + px * side;
        const y = ev.cy - ev.dirY * back + py * side;
        const enemy = this.spawnEnemy(false, false, x, y, hpMult, { dmgMult: damageMult, noGolden: true });
        if (!enemy) continue;
        const eData = enemy.getData('enemy');
        eData.isStampede = true;
        eData.speed = speed;
        eData.stampede = { cx: ev.cx, cy: ev.cy, dirX: ev.dirX, dirY: ev.dirY, end: ev.halfLen + 40 };
        // La estampida no choca con la multitud ni con los obstáculos (ver crowd.js).
        enemy._noCrowd = true;
      }
    }
    AudioSys.hordeAlert();
    this.cameras.main.shake(Math.min(3000, Math.round(ev.runTime * 700)), 0.007);
  },

  // Movimiento de un enemigo de la estampida (desde updateEnemies). Devuelve false si ya ha salido
  // del carril por el otro lado y se ha retirado (sin contar como baja ni soltar botín).
  updateStampedeEnemy(enemy, eData, speed) {
    const s = eData.stampede;
    enemy.setVelocity(s.dirX * speed, s.dirY * speed);
    const along = (enemy.x - s.cx) * s.dirX + (enemy.y - s.cy) * s.dirY;
    if (along > s.end) {
      enemy.destroy();
      return false;
    }
    return true;
  },

  // Dibuja todos los carriles que aún no han terminado.
  drawEvacuationLanes(ev) {
    if (!this.mapEventGraphics) {
      this.mapEventGraphics = this.add.graphics().setDepth(WORLD_BASE_DEPTH - 9);
    }
    this.mapEventGraphics.clear();
    ev.lanes.forEach(lane => { if (lane.phase !== 'done') this.drawEvacuationLane(lane); });
  },

  // Carril en el suelo: franja roja que late, bordes a rayas amarillas y negras y flechas que
  // avanzan en el sentido de la estampida. Durante la estampida se queda más tenue.
  drawEvacuationLane(ev) {
    const g = this.mapEventGraphics;
    const { cx, cy, dirX, dirY, halfLen } = ev;
    const hw = EVACUATION.laneWidth / 2 + 10;
    const px = -dirY;
    const py = dirX;
    const warning = ev.phase === 'warning';
    const now = (this.time.now || 0) / 1000;
    const blink = warning ? 0.5 + 0.5 * Math.sin(now * 14) : 0;
    const fade = warning ? 1 : Math.max(0, 1 - ev.t / ev.runTime);

    // Franja
    const ax = cx - dirX * halfLen, ay = cy - dirY * halfLen;
    const bx = cx + dirX * halfLen, by = cy + dirY * halfLen;
    g.fillStyle(0xef4444, (warning ? 0.12 + 0.14 * blink : 0.1) * fade);
    g.fillPoints([
      { x: ax + px * hw, y: ay + py * hw },
      { x: bx + px * hw, y: by + py * hw },
      { x: bx - px * hw, y: by - py * hw },
      { x: ax - px * hw, y: ay - py * hw }
    ], true);

    // Bordes a rayas (tramos de 14 px alternando amarillo y negro, que se desplazan)
    const dash = 14;
    const offset = (now * 60) % (dash * 2);
    for (const sideSign of [1, -1]) {
      const ox = px * hw * sideSign;
      const oy = py * hw * sideSign;
      for (let d = -halfLen - offset; d < halfLen; d += dash) {
        const d0 = Math.max(-halfLen, d);
        const d1 = Math.min(halfLen, d + dash);
        if (d1 <= d0) continue;
        const yellow = Math.round((d + halfLen + offset) / dash) % 2 === 0;
        g.lineStyle(3, yellow ? 0xfacc15 : 0x111827, 0.9 * fade);
        g.lineBetween(cx + dirX * d0 + ox, cy + dirY * d0 + oy, cx + dirX * d1 + ox, cy + dirY * d1 + oy);
      }
    }

    // Flechas (chevrons) avanzando en el sentido de la estampida
    if (warning) {
      const step = 64;
      const shift = (now * 140) % step;
      const arm = 16;
      g.lineStyle(4, 0xfef3c7, 0.55 + 0.4 * blink);
      for (let d = -halfLen + shift; d < halfLen; d += step) {
        const tipX = cx + dirX * d;
        const tipY = cy + dirY * d;
        const backX = tipX - dirX * arm;
        const backY = tipY - dirY * arm;
        g.lineBetween(backX + px * arm, backY + py * arm, tipX, tipY);
        g.lineBetween(backX - px * arm, backY - py * arm, tipX, tipY);
      }
    }
  }
};
