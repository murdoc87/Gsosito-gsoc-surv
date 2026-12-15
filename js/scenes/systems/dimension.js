// @ts-nocheck
// Portal dimensional y Sala CRA blanca.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=219';
import { AudioSys } from '../../audio.js?v=219';
import { getWorldEntityDepth, formatTime, getDpr } from '../../utils.js?v=219';
import { clearTurrets } from '../../weapons/turret.js?v=219';
import { clearSkeletons } from '../../weapons/skeletons.js?v=219';
import { clearPciFlames } from '../../weapons/pci.js?v=219';

// Sala CRA: 800x560 centrada en (0, 0).
const ROOM_HALF_W = 400;
const ROOM_HALF_H = 280;
// Suelo pisable de img/World/cra_white_floor.png, medido sobre la imagen (coordenadas de la imagen):
// la pared de arriba llega hasta y=124, la de abajo empieza en y=544, la izquierda llega hasta
// x=56 y la derecha empieza en x=744. Se pasa a coordenadas del mundo restando el centro (400, 280).
const CRA_FLOOR_IMG = { minX: 56 - ROOM_HALF_W, maxX: 744 - ROOM_HALF_W, minY: 124 - ROOM_HALF_H, maxY: 544 - ROOM_HALF_H };

// Muebles de img/World/cra_white_floor.png que no se pueden atravesar, medidos sobre la imagen
// [x0, y0, x1, y1] (coordenadas de la imagen; el jugador y los enemigos chocan con los pies).
// Si cambias el dibujo de la sala, ajusta estas cajas.
const CRA_OBSTACLES = [
  [211, 124, 375, 208], // mesa de la izquierda (monitores y torre)
  [266, 208, 318, 242], // su silla
  [424, 124, 588, 208], // mesa de la derecha
  [480, 208, 531, 242], // su silla
  [688, 124, 728, 184]  // máquina de agua
];

// Límites para el CENTRO del jugador dentro de unas paredes dadas. El jugador mide 32x48 y pisa
// con los pies (su círculo de colisión va 12 px por debajo del centro): arriba puede meter la
// cabeza delante de la pared, pero los pies se quedan siempre sobre el suelo.
function playerBoundsForWalls(w) {
  return { minX: w.minX + 12, maxX: w.maxX - 12, minY: w.minY - 6, maxY: w.maxY - 24 };
}

export const DimensionMethods = {
  // Paredes de la sala (lo que frena proyectiles y láseres). Con la imagen, son las de la imagen.
  getCraRoomWalls() {
    return this.hasValidTexture('cra_white_floor_img')
      ? { ...CRA_FLOOR_IMG }
      : { minX: -ROOM_HALF_W, maxX: ROOM_HALF_W, minY: -ROOM_HALF_H, maxY: ROOM_HALF_H };
  },

  // Colisiones de los muebles de la sala (CRA_OBSTACLES): cajas invisibles con cuerpo estático, contra
  // el jugador y los enemigos. Se crean al entrar en la sala y se quitan al salir.
  buildCraObstacles() {
    if (!this.craSolids) {
      this.craSolids = this.physics.add.staticGroup();
      this.physics.add.collider(this.player, this.craSolids);
      this.physics.add.collider(this.enemies, this.craSolids);
    }
    this.craSolids.clear(true, true);
    CRA_OBSTACLES.forEach(([x0, y0, x1, y1]) => {
      const w = x1 - x0;
      const h = y1 - y0;
      const zone = this.add.zone(x0 - ROOM_HALF_W + w / 2, y0 - ROOM_HALF_H + h / 2, w, h);
      this.physics.add.existing(zone, true);
      this.craSolids.add(zone);
    });
  },

  // Al entrar y al salir de la sala: quita torretas, esqueletos y llamas de la PCI (los de dentro no
  // salen fuera, ni los de fuera se quedan en la sala). Las armas los vuelven a sacar enseguida.
  clearCraCarryovers() {
    clearTurrets(this);
    clearSkeletons(this);
    clearPciFlames(this);
  },

  // ¿Están los pies del jugador sobre el remolino del portal? (elipse del 90 % del dibujo)
  isPlayerInPortal() {
    const s = this.dimensionPortalSprite;
    if (!s || !s.active) return false;
    const rx = s.displayWidth * 0.45;
    const ry = s.displayHeight * 0.45;
    const dx = (this.player.x - s.x) / rx;
    const dy = (this.player.y + 12 - s.y) / ry;
    return dx * dx + dy * dy <= 1;
  },

  clearPortalVisuals() {
    if (this.dimensionPortalSprite) {
      this.tweens.killTweensOf(this.dimensionPortalSprite);
      this.dimensionPortalSprite.destroy();
      this.dimensionPortalSprite = null;
    }
    if (this.dimensionPortalCountdownText) {
      this.dimensionPortalCountdownText.destroy();
      this.dimensionPortalCountdownText = null;
    }
    this.dimensionPortalPos = null;
    this.dimensionPortalTimer = 0;
    if (this.portalArrowGraphics) {
      this.portalArrowGraphics.clear();
    }
  },

  clearDimensionRoomVisuals() {
    this.clearCorruptBossEffects();
    if (this.dimensionRoomFloorTile) {
      this.dimensionRoomFloorTile.destroy();
      this.dimensionRoomFloorTile = null;
    }
    if (this.dimensionRoomGraphics) {
      this.dimensionRoomGraphics.destroy();
      this.dimensionRoomGraphics = null;
    }
    this.dimensionRoomBounds = null;
    this.dimensionRoomWalls = null;
    if (this.craSolids) this.craSolids.clear(true, true);
  },

  tryRollDimensionPortal(dt) {
    if (this.dimensionEventChecked || this.dimensionPortalSpawned || this.inCraDimension) return;

    if (!this.runPortalRollDone) {
      this.runPortalRollDone = true;
      // Probabilidad y segundo mínimo: portal en el guion del turno (js/data/shifts/).
      this.runHasDimensionPortal = Math.random() < this.shift.portal.chance;
      // Momento al azar entre `from` y `until` (así no se sabe cuándo puede salir).
      const { from, until } = this.shift.portal;
      this.runPortalAt = from + Math.random() * Math.max(0, (until ?? from) - from);
    }

    if (!this.runHasDimensionPortal) {
      this.dimensionEventChecked = true;
      return;
    }

    if (this.elapsedTime < (this.runPortalAt ?? this.shift.portal.from)) return;

    this.portalCheckTimer -= dt;
    if (this.portalCheckTimer > 0) return;
    this.portalCheckTimer = 4;

    this.dimensionEventChecked = true;
    this.spawnDimensionPortal();
  },

  spawnDimensionPortal() {
    if (this.dimensionPortalSpawned) return;
    this.dimensionPortalSpawned = true;
    this.dimensionPortalTimer = 60;

    // A 360-560 px del jugador, en un sitio sin obstáculos (antes podía caer dentro de un coche
    // o una estantería y no se podía entrar).
    const { x: px, y: py } = this.findFreeSpot(this.player.x, this.player.y, 360, 560, 40);

    this.dimensionPortalPos = { x: px, y: py };
    const hasPortalImg = this.hasValidTexture('dim_portal_img') && this.anims.exists('dim_portal_spin');
    // La imagen propia (52x60 por frame) va a tamaño real y animada; el gráfico generado, a 1,1.
    const baseScale = hasPortalImg ? 1 : 1.1;
    this.dimensionPortalSprite = hasPortalImg
      ? this.add.sprite(px, py, 'dim_portal_img', 0).play('dim_portal_spin')
      : this.add.sprite(px, py, 'dim_portal');
    this.dimensionPortalSprite
      .setDepth(getWorldEntityDepth(py, -2))
      .setScale(baseScale);

    const dpr = getDpr();
    this.dimensionPortalCountdownText = this.add.text(px, py - 44, '01:00', {
      fontFamily: '"Chakra Petch", monospace',
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#e0f2fe',
      backgroundColor: 'rgba(9, 13, 20, 0.85)',
      padding: { x: 6, y: 2 },
      stroke: '#0284c7',
      strokeThickness: 2,
      resolution: dpr
    }).setOrigin(0.5).setDepth(getWorldEntityDepth(py, 15));

    this.tweens.add({
      targets: this.dimensionPortalSprite,
      scale: { from: baseScale * 0.96, to: baseScale * 1.06 },
      alpha: { from: 0.88, to: 1 },
      duration: 650,
      yoyo: true,
      repeat: -1
    });

    AudioSys.portalOpen();
    this.addFloatingText(this.player.x, this.player.y - 36, '🌀 ¡PORTAL ABIERTO! (1:00 PARA ENTRAR)', '#38bdf8');
  },

  updateDimensionPortalTimer(dt) {
    if (
      this.inCraDimension ||
      !this.dimensionPortalSpawned ||
      !this.dimensionPortalSprite ||
      !this.dimensionPortalSprite.active
    ) {
      return;
    }

    this.dimensionPortalTimer = Math.max(0, (this.dimensionPortalTimer || 0) - dt);

    if (this.dimensionPortalCountdownText && this.dimensionPortalCountdownText.active && this.dimensionPortalPos) {
      const rem = Math.ceil(this.dimensionPortalTimer);
      this.dimensionPortalCountdownText
        .setPosition(this.dimensionPortalPos.x, this.dimensionPortalPos.y - 44)
        .setText(formatTime(rem))
        .setColor(rem <= 10 ? '#fca5a5' : '#e0f2fe');
    }

    if (this.dimensionPortalTimer <= 0) {
      const px = this.dimensionPortalPos ? this.dimensionPortalPos.x : this.player.x;
      const py = this.dimensionPortalPos ? this.dimensionPortalPos.y : this.player.y;
      this.clearPortalVisuals();
      this.addFloatingText(px, py - 24, '💨 EL PORTAL SE HA CERRADO', '#94a3b8');
    }
  },

  enterCraWhiteDimension() {
    if (this.inCraDimension || this.dimensionTransitionLock) return;
    this.dimensionTransitionLock = true;

    this.dimensionReturnPos = { x: this.player.x, y: this.player.y };

    this.dimensionSavedEnemies = [];
    this.enemies.getChildren().forEach(e => {
      if (!e.active) return;
      this.dimensionSavedEnemies.push({
        sprite: e,
        x: e.x,
        y: e.y,
        vx: e.body ? e.body.velocity.x : 0,
        vy: e.body ? e.body.velocity.y : 0
      });
      e.setActive(false).setVisible(false);
      if (e.body) e.body.enable = false;
    });

    this.dimensionSavedGems = [];
    this.gems.getChildren().forEach(gm => {
      if (!gm.active) return;
      this.dimensionSavedGems.push({ sprite: gm });
      this.destroyChestBeam(gm);
      gm.setActive(false).setVisible(false);
    });

    this.projectiles.clear(true, true);
    this.enemyProjectiles.clear(true, true);
    if (this.tamperFxGraphics) this.tamperFxGraphics.clear();
    if (this.enemyHpBarsGraphics) this.enemyHpBarsGraphics.clear();
    if (this.goldenGlowGraphics) this.goldenGlowGraphics.clear();

    if (this.dimensionPortalSprite) {
      this.dimensionPortalSprite.setVisible(false);
    }
    if (this.dimensionPortalCountdownText) {
      this.dimensionPortalCountdownText.setVisible(false);
    }
    if (this.portalArrowGraphics) {
      this.portalArrowGraphics.clear();
    }

    const roomHalfW = ROOM_HALF_W;
    const roomHalfH = ROOM_HALF_H;
    const walls = this.getCraRoomWalls();
    this.clearDimensionRoomVisuals();
    const rg = this.add.graphics().setDepth(-500);

    rg.fillStyle(0x090d14, 1);
    rg.fillRect(-roomHalfW - 600, -roomHalfH - 600, (roomHalfW + 600) * 2, (roomHalfH + 600) * 2);

    if (this.hasValidTexture('cra_white_floor_img')) {
      // Imagen fija de 800x560 (no se repite): ya trae dibujadas las paredes.
      const floorTile = this.add.image(0, 0, 'cra_white_floor_img')
        .setOrigin(0.5, 0.5)
        .setDepth(-499);
      this.dimensionRoomFloorTile = floorTile;
      this.buildCraObstacles();
    } else {
      const tileSize = 80;
      for (let tx = -roomHalfW; tx < roomHalfW; tx += tileSize) {
        for (let ty = -roomHalfH; ty < roomHalfH; ty += tileSize) {
          const ix = Math.round((tx + roomHalfW) / tileSize);
          const iy = Math.round((ty + roomHalfH) / tileSize);
          const isAlt = ((ix + iy) % 2) === 0;
          rg.fillStyle(isAlt ? 0xffffff : 0xf1f5f9, 1);
          rg.fillRect(tx, ty, tileSize, tileSize);
          rg.lineStyle(1, 0xcbd5e1, 1);
          rg.strokeRect(tx, ty, tileSize, tileSize);
        }
      }
    }

    rg.lineStyle(2, 0x94a3b8, 0.65);
    rg.strokeCircle(0, 0, 95);
    rg.lineStyle(4, 0x0f172a, 1);
    rg.strokeRect(-roomHalfW, -roomHalfH, roomHalfW * 2, roomHalfH * 2);
    rg.lineStyle(2, 0x38bdf8, 0.85);
    rg.strokeRect(-roomHalfW + 4, -roomHalfH + 4, roomHalfW * 2 - 8, roomHalfH * 2 - 8);

    this.dimensionRoomGraphics = rg;
    // Después de clearDimensionRoomVisuals(), que los borra.
    this.dimensionRoomWalls = walls;
    this.dimensionRoomBounds = playerBoundsForWalls(walls);
    this.bgTile.setVisible(false);
    // Ocultar Y desactivar colisiones: si no, los props del mapa exterior serían muros invisibles en la sala.
    this.setOverworldPropsActive(false);

    this.inCraDimension = true;
    this.lastHitBossSprite = null;
    // Torretas, esqueletos y llamas de la PCI: los del mapa no entran en la sala; dentro se vuelven a
    // colocar solos (y al salir, igual: exitCraDimension).
    this.clearCraCarryovers();
    this.clearDeathFx(); // píxeles de las muertes y sangre (systems/deathFx.js)
    this.clearBreakables(); // objetos rompibles del mapa (systems/breakables.js)
    this.resetCorruptBossState();
    this.player.setPosition(0, 150);
    this.player.setVelocity(0, 0);

    AudioSys.dimensionShift();
    this.cameras.main.flash(260, 240, 249, 255, false);

    this.spawnCorruptOperatorBoss(0, -40);

    this.time.delayedCall(250, () => {
      this.dimensionTransitionLock = false;
    });
  },

  exitCraDimension(defeatedBoss) {
    if (!this.inCraDimension || this.dimensionTransitionLock) return;
    this.dimensionTransitionLock = true;

    // Solo se destruye lo ACTIVO (el jefe y lo creado dentro de la sala). Los enemigos y gemas
    // del mapa exterior están desactivados dentro de los mismos grupos y se restauran abajo.
    [...this.enemies.getChildren()].forEach(e => {
      if (e && e.active) e.destroy();
    });
    [...this.gems.getChildren()].forEach(gm => {
      if (!gm || !gm.active) return;
      this.destroyChestBeam(gm);
      gm.destroy();
    });
    this.projectiles.clear(true, true);
    this.enemyProjectiles.clear(true, true);
    if (this.tamperFxGraphics) this.tamperFxGraphics.clear();
    if (this.enemyHpBarsGraphics) this.enemyHpBarsGraphics.clear();
    if (this.goldenGlowGraphics) this.goldenGlowGraphics.clear();
    if (this.stunFxGraphics) this.stunFxGraphics.clear();

    this.clearDimensionRoomVisuals();
    this.bgTile.setVisible(true);
    this.setOverworldPropsActive(true);

    if (Array.isArray(this.dimensionSavedEnemies)) {
      this.dimensionSavedEnemies.forEach(item => {
        const sp = item.sprite;
        if (!sp || !sp.scene) return;
        sp.setActive(true).setVisible(true);
        sp.setPosition(item.x, item.y);
        if (sp.body) {
          sp.body.enable = true;
          sp.setVelocity(item.vx, item.vy);
        }
      });
    }
    this.dimensionSavedEnemies = [];

    if (Array.isArray(this.dimensionSavedGems)) {
      this.dimensionSavedGems.forEach(item => {
        const gm = item.sprite;
        if (!gm || !gm.scene) return;
        gm.setActive(true).setVisible(true);
        const gd = gm.getData('gem');
        if (gd && gd.type === 'boss_chest') this.attachChestBeam(gm);
      });
    }
    this.dimensionSavedGems = [];

    const retPos = this.dimensionReturnPos || { x: 0, y: 0 };
    this.clearCraCarryovers();
    this.clearDeathFx(); // píxeles de las muertes y sangre (systems/deathFx.js)
    this.clearBreakables(); // objetos rompibles del mapa (systems/breakables.js)
    this.inCraDimension = false;
    this.dimensionReturnPos = null;
    this.lastHitBossSprite = null;

    this.clearPortalVisuals();

    this.player.setPosition(retPos.x, retPos.y);
    this.player.setVelocity(0, 0);

    const st = this.player.getData('stats');
    st.invulnTimer = Math.max(st.invulnTimer || 0, 1.4);

    if (defeatedBoss) {
      // El botín ya se ha dado en la sala (cofre del Operador Corrupto: corruptOperator.js).
      AudioSys.levelUp();
      this.cameras.main.flash(260, 216, 180, 254, false);
      this.addFloatingText(
        retPos.x,
        retPos.y - 38,
        '🏆 ¡SALA CRA SUPERADA! DE VUELTA AL PERÍMETRO',
        '#4ade80'
      );
    } else {
      st.hp = Math.max(30, Math.round(st.maxHp * 0.35));
      AudioSys.dimensionShift();
      this.addFloatingText(
        retPos.x,
        retPos.y - 34,
        '⚡ ¡EXPULSADO DE LA SALA CRA CON VIDA DE EMERGENCIA!',
        '#facc15'
      );
    }

    this.time.delayedCall(250, () => {
      this.dimensionTransitionLock = false;
    });
  }
};
