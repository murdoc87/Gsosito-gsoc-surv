// @ts-nocheck
// Escena principal del juego: creación del mundo y bucle update().
import Phaser from '../phaser.js?v=33';
import { SHOP_UPGRADES } from '../data/shop.js?v=33';
import { ENEMY_IMAGE_SPRITES } from '../data/enemies.js?v=33';
import { loadMeta } from '../meta.js?v=33';
import { isPortraitViewport, checkOrientation, setActiveScene } from '../orientation.js?v=33';
import { buildAllTextures } from '../textures.js?v=33';
import { installFrameLimiter } from '../frameLimiter.js?v=33';
import { HUD_BASE_DEPTH, getWorldEntityDepth, setDepthIfChanged } from '../utils.js?v=33';
import { RunMethods } from './systems/run.js?v=33';
import { UiMethods } from './systems/ui.js?v=33';
import { HudMethods } from './systems/hud.js?v=33';
import { InputMethods } from './systems/input.js?v=33';
import { LevelUpMethods } from './systems/levelup.js?v=33';
import { WeaponMethods } from './systems/weapons.js?v=33';
import { CombatMethods } from './systems/combat.js?v=33';
import { EnemyMethods } from './systems/enemies.js?v=33';
import { BossMethods } from './systems/bosses.js?v=33';
import { DimensionMethods } from './systems/dimension.js?v=33';
import { CrowdMethods } from './systems/crowd.js?v=33';
import { CorruptOperatorMethods } from './systems/corruptOperator.js?v=33';
import { DebugMethods } from './systems/debug.js?v=33';

export class SurvivorScene extends Phaser.Scene {
  constructor() {
    super({ key: 'SurvivorScene' });
    this._uiBound = false;
    this._pausedByPortrait = false;
    this._toastTimeout = null;
  }

  preload() {
    this.load.on('loaderror', () => {});

    this.load.image('custom_block', 'img/block.png');
    this.load.image('retrato_1', 'img/retrato_1.png');
    this.load.image('chapa', 'img/chapa.png');
    this.load.image('prop_barrel', 'img/prop_barrel.png');
    this.load.image('prop_barrel_2', 'img/prop_barrel_2.png');
    this.load.image('prop_car', 'img/prop_car.png');
    this.load.image('prop_car_2', 'img/prop_car_2.png');
    this.load.image('prop_car_3', 'img/prop_car_3.png');
    this.load.image('prop_crate', 'img/prop_crate.png');
    this.load.image('prop_crate_2', 'img/prop_crate_2.png');
    this.load.image('prop_barrier', 'img/prop_barrier.png');
    this.load.image('tolcrap_custom', 'img/tolcrap.png');
    this.load.image('tolcrap_side', 'img/tolcrap_side.png');
    this.load.image('tolcrap_up', 'img/tolcrap_up.png');
    this.load.image('tolcrap_down', 'img/tolcrap_down.png');
    this.load.image('dim_portal_img', 'img/dim_portal.png');
    this.load.image('corrupt_operator_img', 'img/corrupt_operator.png');
    this.load.image('cra_white_floor_img', 'img/cra_white_floor.png');

    this.load.image('gsosito_idle_front', 'img/gsosito/idle_front.png');
    this.load.image('gsosito_idle_back', 'img/gsosito/idle_back.png');
    this.load.image('gsosito_idle_side', 'img/gsosito/idle_side.png');

    this.load.spritesheet('gsosito_walk_down', 'img/gsosito/walk_down_sheet.png', {
      frameWidth: 32, frameHeight: 48
    });
    this.load.spritesheet('gsosito_walk_up', 'img/gsosito/walk_up_sheet.png', {
      frameWidth: 33, frameHeight: 48
    });
    this.load.spritesheet('gsosito_walk_side', 'img/gsosito/walk_side_sheet.png', {
      frameWidth: 31, frameHeight: 48
    });
    this.load.image('end_bg', 'img/end.jpg');

    // Hojas de sprites de enemigos con imagen propia (ver data/enemies.js).
    Object.values(ENEMY_IMAGE_SPRITES).forEach(img => {
      if (img.frameRects) {
        this.load.image(img.sheetKey, img.path); // los frames se recortan en registerEnemyImageFrames()
      } else {
        this.load.spritesheet(img.sheetKey, img.path, { frameWidth: img.frameWidth, frameHeight: img.frameHeight });
      }
    });
  }

  hasValidTexture(key) {
    return Boolean(key && this.textures.exists(key) && this.textures.get(key).key !== '__MISSING');
  }

  resolveCustomOrFallbackTexture(customKey, fallbackKey) {
    return this.hasValidTexture(customKey) ? customKey : fallbackKey;
  }

  create() {
    setActiveScene(this);
    this.selectedShopUpgradeId = SHOP_UPGRADES[0].id;
    buildAllTextures(this);
    this.createAnimations();
    this.initFloatingLabels();
    this.setupDebugOverlay();
    // Máximo 60 actualizaciones por segundo (en pantallas de 90/120/144 Hz se ahorra trabajo),
    // pasando siempre al juego el tiempo real transcurrido.
    installFrameLimiter(this.sys.game, 60);

    this.gameState = 'MENU';
    this.resetRunState();

    this.fireworksParticles = [];
    this.fireworkSpawnTimer = 0;
    this._currentTicketHasFireworks = false;

    this.dimensionPortalSprite = null;
    this.dimensionPortalPos = null;
    this.dimensionPortalTimer = 0;
    this.dimensionPortalCountdownText = null;
    this.inCraDimension = false;
    this.dimensionReturnPos = null;
    this.dimensionSavedEnemies = [];
    this.dimensionSavedGems = [];
    this.dimensionRoomGraphics = null;
    this.dimensionRoomBounds = null;
    this.dimensionTransitionLock = false;

    this.exitDoorSprite = null;
    this.exitDoorPos = null;
    this.exitDoorLabel = null;

    this.lastDirection = 'down';
    this.isLookingLeft = false;

    const groundTex = this.hasValidTexture('custom_block') ? 'custom_block' : 'ground_proc';

    this.bgTile = this.add.tileSprite(0, 0, 1280, 720, groundTex)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-1000);
    this.bgTile.setTileScale(1, 1);

    this.solidProps = this.physics.add.staticGroup();
    this.enemies = this.physics.add.group();
    this.projectiles = this.physics.add.group();
    this.enemyProjectiles = this.physics.add.group();
    // Gemas, chatarra, botiquines, imanes, bombas y cofres. No usan el motor de física: se mueven
    // y se recogen en updateGems() (con cientos de gemas en el suelo, la física era muy costosa).
    this.gems = this.add.group();
    this.drones = [];
    this.enemyHpBarsGraphics = this.add.graphics().setDepth(getWorldEntityDepth(0, 11850));
    this.tamperFxGraphics = this.add.graphics().setDepth(getWorldEntityDepth(0, 12000));
    this.stunFxGraphics = this.add.graphics().setDepth(getWorldEntityDepth(0, 11900));
    this.portalArrowGraphics = this.add.graphics().setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 4);
    this.fireworksGraphics = this.add.graphics().setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 800);

    this.generateWastelandProps();
    this.buildPropGrid();

    this.player = this.physics.add.sprite(0, 0, 'gsosito_idle_front');
    this.player.setDepth(getWorldEntityDepth(this.player.y));
    this.player.body.setCircle(12, 10, 24);
    this.player.setData('stats', this.getDefaultStats());

    this.cameras.main.startFollow(this.player, true, 1, 1);

    this.physics.add.collider(this.player, this.solidProps);
    // Enemigos ↔ obstáculos y enemigos ↔ enemigos: ver scenes/systems/crowd.js (más rápido que Arcade).
    this.physics.add.overlap(this.projectiles, this.enemies, this.onProjectileHit, null, this);
    this.physics.add.overlap(this.player, this.enemies, this.onPlayerHit, null, this);
    this.physics.add.overlap(this.player, this.enemyProjectiles, this.onEnemyProjectileHit, null, this);

    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys('W,A,S,D');
    this.input.keyboard.on('keydown-ESC', () => this.togglePause());
    this.input.keyboard.on('keydown-P', () => this.togglePause());
    this.setupTouchJoystick();

    this.createHUD();
    this.bindUIEvents();
    this.updatePauseButtonVisibility();
    checkOrientation();

    this.scale.on('resize', () => this.updateHUD());
  }

  isInActiveRun() {
    return this.gameState === 'PLAYING' || this.gameState === 'PAUSED' || this.gameState === 'LEVELUP' || this.gameState === 'FUSION_MODAL' || this.gameState === 'REWARD_MODAL' || this.gameState === 'VICTORY';
  }

  getDefaultStats() {
    const meta = loadMeta();
    const hpBonus = (meta.levels.perm_hp || 0) * 15;
    const speedMult = 1 + (meta.levels.perm_speed || 0) * 0.08;
    const dmgMult = 1 + (meta.levels.perm_dmg || 0) * 0.15;
    const baseDmgReduction = Math.min(0.5, (meta.levels.perm_dmg_red || 0) * 0.05);
    const xpValueMult = 1 + (meta.levels.perm_xp || 0) * 0.15;
    const revives = meta.levels.perm_revive || 0;
    const rerolls = meta.levels.perm_reroll || 0;
    const hpRegen = (meta.levels.perm_regen || 0) * 0.3;
    const pickupMult = 1 + (meta.levels.perm_magnet || 0) * 0.15;

    return {
      hp: 100 + hpBonus,
      maxHp: 100 + hpBonus,
      xp: 0,
      xpToNext: 15,
      level: 1,
      speed: Math.round(100 * speedMult),
      pickupRange: Math.round(80 * pickupMult),
      invulnTimer: 0,
      damageReduction: baseDmgReduction,
      xpValueMult: xpValueMult,
      revives,      // resurrecciones restantes (Protocolo Lázaro)
      rerolls,      // re-tiradas de ticket restantes (Reimpresora)
      hpRegen,      // PS por segundo (Nanobots Médicos)
      critChance: 0.05, // probabilidad de golpe crítico (sube con la mejora Suerte)
      critMult: 2,      // multiplicador de daño del crítico
      luck: 1,          // multiplica la probabilidad de gemas raras y objetos (Suerte)
      veterancyLevel: 0,
      upgradeCounts: {},
      dronesEnabled: false,
      orbitals: 0,
      orbitalAngle: 0,
      droneOrbitRadius: 68,
      droneOrbitSpeed: 2.1,
      globalDamageMult: dmgMult,
      globalFirerateMult: 1,
      fusionActive: false,
      fusionTimer: 0,
      fusionCooldown: 1.28,
      fusionRingOffset: 0,
      weapon: {
        damage: 18,
        cooldown: 1,
        timer: 0,
        projectileSpeed: 350,
        projectileCount: 1,
        pierce: 1
      },
      domoFish: {
        enabled: false,
        level: 0,
        pickups: 0,
        rays: 4,
        baseDamage: 16,
        baseCooldown: 3.2,
        timer: 0,
        ringOffset: 0,
        projectileSpeed: 290,
        pierce: 2
      },
      tamper: {
        enabled: false,
        level: 0,
        cooldown: 3.0,
        targets: 1,
        damage: 32,
        timer: 0
      },
      voceo: {
        enabled: false,
        damage: 8,
        radius: 70,
        tick: 0.5,
        slow: 0.6,
        timer: 0,
        pulse: 0
      },
      commLoss: {
        enabled: false,
        level: 0,
        cooldown: 8,
        minTargets: 1,
        maxTargets: 2,
        stunDuration: 2.4,
        timer: 0
      }
    };
  }

  // img/dim_portal.png mide 112x60 y lleva 2 frames: el remolino ocupa x 0-50 en el primero y
  // x 62-110 en el segundo (no están a la misma distancia). Se recortan de 52x60 desde x 0 y x 60
  // para que el remolino quede en el mismo sitio en los dos y no "salte" al animarse.
  registerPortalFrames() {
    if (!this.hasValidTexture('dim_portal_img')) return;
    const tex = this.textures.get('dim_portal_img');
    if (!tex.has(0)) tex.add(0, 0, 0, 0, 52, 60);
    if (!tex.has(1)) tex.add(1, 0, 60, 0, 52, 60);
    if (!this.anims.exists('dim_portal_spin')) {
      this.anims.create({
        key: 'dim_portal_spin',
        frames: [{ key: 'dim_portal_img', frame: 0 }, { key: 'dim_portal_img', frame: 1 }],
        frameRate: 6,
        repeat: -1
      });
    }
  }

  // img/corrupt_operator.png: tira con 3 poses en orden frente, lado y espaldas. Los dibujos se
  // localizan solos (grupos de columnas con píxeles, separados por columnas transparentes), así que
  // no hace falta que estén a la misma distancia. Cada pose se recorta con el mismo ancho, centrada
  // en su dibujo y con todo el alto de la imagen, para que los pies queden siempre en el mismo sitio.
  // Si no hay exactamente 3 dibujos, se reparte la imagen en tercios.
  registerCorruptOperatorFrames() {
    if (!this.hasValidTexture('corrupt_operator_img')) return;
    const tex = this.textures.get('corrupt_operator_img');
    if (tex.has('front')) return;
    const src = tex.getSourceImage();
    const W = src.width;
    const H = src.height;

    let groups = [];
    try {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      g.drawImage(src, 0, 0);
      const data = g.getImageData(0, 0, W, H).data;
      let start = -1;
      for (let x = 0; x <= W; x++) {
        let filled = false;
        if (x < W) {
          for (let y = 0; y < H; y++) {
            if (data[(y * W + x) * 4 + 3] > 20) { filled = true; break; }
          }
        }
        if (filled && start < 0) start = x;
        if (!filled && start >= 0) { groups.push([start, x - 1]); start = -1; }
      }
    } catch (e) {
      groups = [];
    }
    if (groups.length !== 3) {
      const third = W / 3;
      groups = [0, 1, 2].map(i => [Math.round(i * third), Math.round((i + 1) * third) - 1]);
    }

    const frameW = Math.min(W, Math.max(...groups.map(([a, b]) => b - a + 1)) + 2);
    const rects = groups.map(([a, b]) => {
      const x = Math.max(0, Math.min(W - frameW, Math.round((a + b + 1) / 2 - frameW / 2)));
      return [x, 0, frameW, H];
    });
    ['front', 'side', 'back'].forEach((name, i) => tex.add(name, 0, ...rects[i]));
    if (new URLSearchParams(window.location.search).has('debug')) {
      console.info('[Operador Corrupto] frames frente/lado/espaldas:', JSON.stringify(rects));
    }
  }

  // Recorta los frames 0, 1… de las hojas de enemigos definidas con frameRects.
  registerEnemyImageFrames() {
    Object.values(ENEMY_IMAGE_SPRITES).forEach(img => {
      if (!img.frameRects || !this.hasValidTexture(img.sheetKey)) return;
      if (img.outline) this.addOutlineToSheet(img);
      // Con reborde, la hoja crece 1 px por cada lado: cada frame se amplía 2 px para incluirlo.
      const pad = img.outline ? 1 : 0;
      const tex = this.textures.get(img.sheetKey);
      img.frameRects.forEach(([x, y, w, h], i) => {
        if (!tex.has(i)) tex.add(i, 0, x, y, w + pad * 2, h + pad * 2);
      });
    });
  }

  // Sustituye la hoja por una copia con un reborde de 1 px del color img.outline alrededor del dibujo
  // (se hace una sola vez: la textura nueva se queda en la caché de Phaser entre partidas).
  addOutlineToSheet(img) {
    if (this.textures.get(img.sheetKey).customData?.outlined) return;
    const src = this.textures.get(img.sheetKey).getSourceImage();
    const w = src.width;
    const h = src.height;

    // Silueta del dibujo en el color del reborde
    const sil = document.createElement('canvas');
    sil.width = w;
    sil.height = h;
    const sg = sil.getContext('2d');
    sg.drawImage(src, 0, 0);
    sg.globalCompositeOperation = 'source-in';
    sg.fillStyle = img.outline;
    sg.fillRect(0, 0, w, h);

    // Silueta desplazada 1 px en las 4 direcciones y, encima, el dibujo original
    const out = document.createElement('canvas');
    out.width = w + 2;
    out.height = h + 2;
    const og = out.getContext('2d');
    og.imageSmoothingEnabled = false;
    [[0, 1], [2, 1], [1, 0], [1, 2]].forEach(([dx, dy]) => og.drawImage(sil, dx, dy));
    og.drawImage(src, 1, 1);

    this.textures.remove(img.sheetKey);
    const tex = this.textures.addCanvas(img.sheetKey, out);
    if (tex) tex.customData = { ...(tex.customData || {}), outlined: true };
  }

  createAnimations() {
    this.registerEnemyImageFrames();
    this.registerPortalFrames();
    this.registerCorruptOperatorFrames();
    this.anims.create({
      key: 'gsosito_down',
      frames: this.anims.generateFrameNumbers('gsosito_walk_down', { start: 0, end: 1 }),
      frameRate: 4,
      repeat: -1
    });

    this.anims.create({
      key: 'gsosito_up',
      frames: this.anims.generateFrameNumbers('gsosito_walk_up', { start: 0, end: 1 }),
      frameRate: 4,
      repeat: -1
    });

    this.anims.create({
      key: 'gsosito_side',
      frames: this.anims.generateFrameNumbers('gsosito_walk_side', { start: 0, end: 3 }),
      frameRate: 6,
      repeat: -1
    });

    const animsList = [
      { key: 'catOrange_walk', prefix: 'catOrange', rate: 10 },
      { key: 'catGray_walk', prefix: 'catGray', rate: 10 },
      { key: 'mutantRat_walk', prefix: 'mutantRat', rate: 11 },
      { key: 'thief_walk', prefix: 'thief', rate: 7 },
      { key: 'logistics_walk', prefix: 'logistics', rate: 6 },
      { key: 'foreman_walk', prefix: 'foreman', rate: 5 },
      { key: 'crow_walk', prefix: 'crow', rate: 11 },
      { key: 'execSuit_walk', prefix: 'execSuit', rate: 5 },
      { key: 'forklift_walk', prefix: 'forklift', rate: 12 }
    ];

    animsList.forEach(a => {
      // Enemigo con imagen propia cargada: la animación usa los frames de su hoja de sprites.
      const img = ENEMY_IMAGE_SPRITES[a.prefix];
      if (img && this.hasValidTexture(img.sheetKey) && !this.anims.exists(a.key)) {
        this.anims.create({
          key: a.key,
          frames: Array.from({ length: img.frames }, (_, i) => ({ key: img.sheetKey, frame: i })),
          frameRate: img.frameRate || a.rate,
          repeat: -1
        });
        return;
      }
      if (!this.anims.exists(a.key)) {
        this.anims.create({
          key: a.key,
          frames: [{ key: `${a.prefix}_0` }, { key: `${a.prefix}_1` }],
          frameRate: a.rate,
          repeat: -1
        });
      }
    });
  }

  generateWastelandProps() {
    this.solidProps.clear(true, true);
    const propTypes = [
      { key: 'prop_car', solid: true, w: 181, h: 83, weight: 2 },
      { key: 'prop_car_2', solid: true, w: 192, h: 72, weight: 2 },
      { key: 'prop_car_3', solid: true, w: 82, h: 193, weight: 2 },
      { key: 'prop_barrier', solid: true, w: 28, h: 12, weight: 3 },
      { key: 'prop_barrel', solid: true, w: 27, h: 32, weight: 3 },
      { key: 'prop_barrel_2', solid: true, w: 27, h: 32, weight: 3 },
      { key: 'prop_crate', solid: true, w: 48, h: 32, weight: 3 },
      { key: 'prop_crate_2', solid: true, w: 48, h: 32, weight: 3 }
    ].filter(t => this.hasValidTexture(t.key));

    if (propTypes.length === 0) return;

    const placed = [];
    const minSpacing = 125;
    const sameTypeRadius = 380;
    const mapMin = -2200;
    const mapMax = 2200;
    const cellSize = 420;

    const cells = [];
    for (let gx = mapMin; gx < mapMax; gx += cellSize) {
      for (let gy = mapMin; gy < mapMax; gy += cellSize) {
        cells.push({ gx, gy });
      }
    }
    Phaser.Utils.Array.Shuffle(cells);

    for (const cell of cells) {
      const margin = 45;
      const px = Phaser.Math.Between(cell.gx + margin, Math.min(mapMax, cell.gx + cellSize - margin));
      const py = Phaser.Math.Between(cell.gy + margin, Math.min(mapMax, cell.gy + cellSize - margin));

      if (Math.hypot(px, py) < 185) continue;

      if (placed.some(p => Math.hypot(p.x - px, p.y - py) < minSpacing)) continue;

      const nearbyKeys = new Set(
        placed
          .filter(p => Math.hypot(p.x - px, p.y - py) < sameTypeRadius)
          .map(p => p.key)
      );

      let candidates = propTypes.filter(t => !nearbyKeys.has(t.key));
      if (candidates.length === 0) candidates = propTypes;

      const totalWeight = candidates.reduce((acc, t) => acc + t.weight, 0);
      let r = Math.random() * totalWeight;
      let chosen = candidates[0];
      for (const item of candidates) {
        r -= item.weight;
        if (r <= 0) {
          chosen = item;
          break;
        }
      }

      placed.push({ x: px, y: py, key: chosen.key });

      if (chosen.solid) {
        const obj = this.solidProps.create(px, py, chosen.key);
        obj.setDepth(getWorldEntityDepth(py));
        obj.body.setSize(chosen.w, chosen.h);
        obj.refreshBody();
      } else {
        this.add.image(px, py, chosen.key).setDepth(-5);
      }
    }
  }

  // Bucle principal (~60 veces por segundo). Cada paso está en su propio método, en el archivo
  // del sistema al que pertenece; el orden es el mismo que tenía el update() original.
  update(time, delta) {
    const dt = delta / 1000;
    this.bgTile.tilePositionX = this.cameras.main.scrollX;
    this.bgTile.tilePositionY = this.cameras.main.scrollY;
    this.updateFireworks(dt);
    this.syncWorldClock();
    // Los textos flotantes siguen animándose en tickets y modales (como hacían sus tweens), no en pausa.
    if (this.gameState !== 'PAUSED') this.updateFloatingLabels(dt);

    if (isPortraitViewport()) {
      checkOrientation();
    }
    if (this.gameState !== 'PLAYING') {
      this.updateHUD();
      return;
    }

    // El reloj del turno se para dentro de la Sala CRA: el combate con el Operador Corrupto no
    // cuenta para hordas, jefes ni dificultad, y al salir el turno sigue donde lo dejaste.
    if (!this.inCraDimension) this.elapsedTime += dt;
    const st = this.player.getData('stats');

    // Cada uno de estos pasos puede abrir un ticket, entrar en la sala CRA o terminar el nivel:
    // en ese caso se corta el frame aquí, igual que antes.
    if (!this.updateLevelUpQueue(dt)) return this.updateHUD();
    this.updateRunEvents(dt);
    if (!this.updatePlayer(st, dt)) return this.updateHUD();
    this.updateEnemySpawning(dt);

    const enemies = this.collectActiveEnemies();
    this.updateCrowdCollisions(enemies);
    this.updatePlayerWeapons(st, dt, enemies);
    this.updateEnemies(time, dt, enemies);
    // Sala CRA: avisos, runas y efectos del Operador Corrupto, y su cofre (puede expulsar al jugador).
    this.updateCorruptRoom(dt);
    this.updateDrones(st, dt, enemies);
    this.updateGems(st, dt);

    this.updateHUD();
  }

  // Invulnerabilidad, movimiento, límites de la sala CRA, portal, puerta de salida y animación.
  // Devuelve false si el jugador ha entrado en el portal o cruzado la puerta.
  updatePlayer(st, dt) {
    // Regeneración pasiva (solo corre en PLAYING: update() sale antes en pausa y tickets).
    if (st.hpRegen > 0 && st.hp > 0 && st.hp < st.maxHp) {
      st.hp = Math.min(st.maxHp, st.hp + st.hpRegen * dt);
    }

    if (st.invulnTimer > 0) {
      st.invulnTimer -= dt;
      this.player.setAlpha(Math.floor(st.invulnTimer * 18) % 2 === 0 ? 1 : 0.4);
    } else {
      this.player.setAlpha(1);
    }

    let mx = 0, my = 0;
    if (this.cursors.left.isDown || this.wasd.A.isDown) mx -= 1;
    if (this.cursors.right.isDown || this.wasd.D.isDown) mx += 1;
    if (this.cursors.up.isDown || this.wasd.W.isDown) my -= 1;
    if (this.cursors.down.isDown || this.wasd.S.isDown) my += 1;

    if (this.joystick.active) {
      mx = this.joystick.dx;
      my = this.joystick.dy;
    } else if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
    }

    this.player.setVelocity(mx * st.speed, my * st.speed);

    if (this.inCraDimension && this.dimensionRoomBounds) {
      const b = this.dimensionRoomBounds;
      this.player.x = Phaser.Math.Clamp(this.player.x, b.minX, b.maxX);
      this.player.y = Phaser.Math.Clamp(this.player.y, b.minY, b.maxY);
      if ((this.player.x <= b.minX && this.player.body.velocity.x < 0) || (this.player.x >= b.maxX && this.player.body.velocity.x > 0)) {
        this.player.setVelocityX(0);
      }
      if ((this.player.y <= b.minY && this.player.body.velocity.y < 0) || (this.player.y >= b.maxY && this.player.body.velocity.y > 0)) {
        this.player.setVelocityY(0);
      }
    }

    setDepthIfChanged(this.player, getWorldEntityDepth(this.player.y));

    if (
      !this.inCraDimension &&
      !this.dimensionTransitionLock &&
      this.dimensionPortalSpawned &&
      this.dimensionPortalPos &&
      this.dimensionPortalSprite &&
      this.dimensionPortalSprite.active
    ) {
      // Se entra al pisar el remolino (ver isPlayerInPortal en dimension.js).
      if (this.isPlayerInPortal()) {
        this.enterCraWhiteDimension();
        return false;
      }
    }

    if (
      !this.inCraDimension &&
      this.levelCleared &&
      this.exitDoorPos &&
      this.exitDoorSprite &&
      this.exitDoorSprite.active
    ) {
      const distDoor = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        this.exitDoorPos.x,
        this.exitDoorPos.y
      );
      if (distDoor <= 36) {
        this.completeLevelVictory();
        return false;
      }
    }

    const isMoving = Math.abs(mx) > 0.05 || Math.abs(my) > 0.05;
    if (isMoving) {
      // Elección de dirección con un pequeño margen: en diagonales (joystick a ~45°) se mantiene
      // la dirección actual en vez de alternar entre "de lado" y "de frente" en cada frame.
      const ax = Math.abs(mx);
      const ay = Math.abs(my);
      const AXIS_MARGIN = 1.2;
      const goSide = this.lastDirection === 'side' ? !(ay > ax * AXIS_MARGIN) : ax > ay * AXIS_MARGIN;
      if (goSide) {
        this.lastDirection = 'side';
        this.isLookingLeft = mx < 0;
        this.player.setFlipX(this.isLookingLeft);
        this.playWalkAnimation('gsosito_side');
      } else if (my < 0) {
        this.lastDirection = 'up';
        this.player.setFlipX(false);
        this.playWalkAnimation('gsosito_up');
      } else {
        this.lastDirection = 'down';
        this.player.setFlipX(false);
        this.playWalkAnimation('gsosito_down');
      }
    } else {
      if (this.player.anims.isPlaying) this.player.anims.stop();
      const idleKey = this.lastDirection === 'side'
        ? 'gsosito_idle_side'
        : (this.lastDirection === 'up' ? 'gsosito_idle_back' : 'gsosito_idle_front');
      // Solo se cambia la textura si hace falta (antes se reasignaba en cada frame).
      if (this.player.texture.key !== idleKey) this.player.setTexture(idleKey);
      this.player.setFlipX(this.lastDirection === 'side' ? this.isLookingLeft : false);
    }
    return true;
  }

  // Lanza la animación de caminar si no se está reproduciendo ya.
  // (Antes se comprobaba solo currentAnim.key: tras pararse, Phaser sigue recordando la última
  // animación aunque esté detenida, así que al volver a andar en el mismo eje no se relanzaba
  // y el personaje se deslizaba con el sprite de reposo congelado.)
  playWalkAnimation(key) {
    const anims = this.player.anims;
    if (!anims.isPlaying || anims.currentAnim?.key !== key) {
      this.player.play(key);
    }
  }
}

// Cada sistema vive en su propio archivo; sus métodos se copian al prototipo de la escena,
// así todo el código sigue llamándolos como this.metodo().
Object.assign(
  SurvivorScene.prototype,
  RunMethods,
  UiMethods,
  HudMethods,
  InputMethods,
  LevelUpMethods,
  WeaponMethods,
  CombatMethods,
  EnemyMethods,
  BossMethods,
  CorruptOperatorMethods,
  DimensionMethods,
  CrowdMethods,
  DebugMethods
);
