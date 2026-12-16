// @ts-nocheck
// Escena principal del juego: creación del mundo y bucle update().
import Phaser from '../phaser.js?v=224';
import { AudioSys } from '../audio.js?v=224';
import { SHOP_UPGRADES, getShopBonus, LUCK_PER_CRIT } from '../data/shop.js?v=224';
import { ENEMY_IMAGE_SPRITES, ELITE } from '../data/enemies.js?v=224';
import { loadMeta, getActiveLevels } from '../meta.js?v=224';
import { isPortraitViewport, checkOrientation, setActiveScene } from '../orientation.js?v=224';
import { buildAllTextures } from '../textures.js?v=224';
import { buildFloorBaseTexture } from '../floorTextures.js?v=224';
import { buildInspectorTextures } from '../inspectorTextures.js?v=224';
import { buildShiftBossTextures } from '../shiftBossTextures.js?v=224';
import { getParteMult } from '../data/inspector.js?v=224';
import { FLOOR } from '../data/floor.js?v=224';
import { ZDRINK } from '../data/powerups.js?v=224';
import { installFrameLimiter } from '../frameLimiter.js?v=224';
import { HUD_BASE_DEPTH, getWorldEntityDepth, setDepthIfChanged } from '../utils.js?v=224';
import { RunMethods } from './systems/run.js?v=224';
import { UiMethods } from './systems/ui.js?v=224';
import { HudMethods } from './systems/hud.js?v=224';
import { InputMethods } from './systems/input.js?v=224';
import { LevelUpMethods } from './systems/levelup.js?v=224';
import { WeaponMethods } from './systems/weapons.js?v=224';
import { CombatMethods } from './systems/combat.js?v=224';
import { EnemyMethods } from './systems/enemies.js?v=224';
import { BossMethods } from './systems/bosses.js?v=224';
import { DimensionMethods } from './systems/dimension.js?v=224';
import { CrowdMethods } from './systems/crowd.js?v=224';
import { CorruptOperatorMethods } from './systems/corruptOperator.js?v=224';
import { DebugMethods } from './systems/debug.js?v=224';
import { FloorMethods } from './systems/floor.js?v=224';
import { FactoryFloorMethods } from './systems/factoryFloor.js?v=224';
import { FactoryPropMethods } from './systems/factoryProps.js?v=224';
import { FrenzyMethods } from './systems/frenzy.js?v=224';
import { StandStillMethods } from './systems/standStill.js?v=224';
import { RaiseDeadMethods } from './systems/raiseDead.js?v=224';
import { AssembleMethods } from './systems/assemble.js?v=224';
import { WaterTrailMethods } from './systems/waterTrail.js?v=224';
import { ShiftBossMethods } from './systems/shiftBosses.js?v=224';
import { buildFactoryBaseTexture, buildFactoryPropTextures } from '../factoryTextures.js?v=224';
import { buildForestBaseTexture, buildForestPropTextures } from '../forestTextures.js?v=224';
import { ForestFloorMethods } from './systems/forestFloor.js?v=224';
import { ForestPropMethods } from './systems/forestProps.js?v=224';
import { NightAmbienceMethods } from './systems/nightAmbience.js?v=224';
import { SporeMethods } from './systems/spores.js?v=224';
import { PressureMethods } from './systems/pressure.js?v=224';
import { buildNightTextures } from '../nightTextures.js?v=224';
import { PropMethods } from './systems/props.js?v=224';
import { PuppetMethods } from './systems/puppet.js?v=224';
import { InspectorMethods } from './systems/inspector.js?v=224';
import { MapEventMethods } from './systems/mapEvents.js?v=224';
import { EvacuationMethods } from './systems/eventEvacuation.js?v=224';
import { BlackoutMethods } from './systems/eventBlackout.js?v=224';
import { CallMethods } from './systems/eventCall.js?v=224';
import { MudMethods } from './systems/mud.js?v=224';
import { GoldenMethods } from './systems/goldenEnemies.js?v=224';
import { PopupEventMethods } from './systems/eventPopup.js?v=224';
import { BossSpeechMethods } from './systems/bossSpeech.js?v=224';
import { POPUP } from '../data/mapEvents.js?v=224';
import { AchievementMethods } from './systems/achievements.js?v=224';
import { BibleMethods } from './systems/bible.js?v=224';
import { RunReportMethods } from './systems/runReport.js?v=224';
import { DeathFxMethods } from './systems/deathFx.js?v=224';
import { ContactDrainMethods } from './systems/contactDrain.js?v=224';
import { DeodorantMethods } from './systems/deodorant.js?v=224';
import { BreakableMethods } from './systems/breakables.js?v=224';
import { createWeaponStats, WEAPONS } from '../weapons/index.js?v=224';
import { applyStartingWeapon } from '../data/upgrades.js?v=224';
import { CHARACTERS, getCharacterSpriteSets, CHARACTER_SHEET } from '../data/characters.js?v=224';
import { getSelectedCharacter } from '../achievements.js?v=224';

// Velocidad del juego durante la cámara lenta del parry (Sexto Sentido): startHitStop.
const HITSTOP_SCALE = 0.15;

export class SurvivorScene extends Phaser.Scene {
  constructor() {
    super({ key: 'SurvivorScene' });
    this._uiBound = false;
    this._pausedByPortrait = false;
    this._toastTimeout = null;
  }

  preload() {
    this.load.on('loaderror', () => {});

    // Suelo: imagen propia solo si se indica en data/floor.js (si no, se genera en pixel art).
    if (FLOOR.baseImage) this.load.image('floor_base_img', FLOOR.baseImage);
    // Chatarra: engranaje plateado generado en js/textures.js ('chapa_fallback'; 15/12/2026). Ya no se carga
    // img/Items/chapa.png (sigue en el disco): para volver a usarla, descomenta esta línea.
    // this.load.image('chapa', 'img/Items/chapa.png');
    this.load.image('xp_pile_img', 'img/Items/pila.png'); // pila de XP (systems/combat.js)
    this.load.image('prop_barrel', 'img/Props/prop_barrel.png');
    this.load.image('prop_barrel_2', 'img/Props/prop_barrel_2.png');
    this.load.image('prop_car', 'img/Props/prop_car.png');
    this.load.image('prop_car_2', 'img/Props/prop_car_2.png');
    this.load.image('prop_car_3', 'img/Props/prop_car_3.png');
    this.load.image('prop_crate', 'img/Props/prop_crate.png');
    this.load.image('prop_crate_2', 'img/Props/prop_crate_2.png');
    this.load.image('prop_barrier', 'img/Props/prop_barrier.png');
    this.load.image('tolcrap_custom', 'img/Bosses/tolcrap.png');
    this.load.image('tolcrap_side', 'img/Bosses/tolcrap_side.png');
    this.load.image('tolcrap_up', 'img/Bosses/tolcrap_up.png');
    this.load.image('tolcrap_down', 'img/Bosses/tolcrap_down.png');
    this.load.image('dim_portal_img', 'img/World/dim_portal.png');
    this.load.image('dim_door_img', 'img/World/dim_door.png'); // puerta de salida al derrotar al jefe final
    this.load.image('corrupt_operator_img', 'img/Bosses/corrupt_operator.png');
    this.load.image('inspector_img', 'img/Bosses/inspector.png'); // Técnico Owlen (tarde)
    this.load.image('rrhh_img', 'img/Bosses/rrhh.png');           // Chicote (jefe final del día)
    this.load.image('union_img', 'img/Bosses/director_union.png'); // Director de UNION (noche)
    this.load.image('union_minion_img', 'img/Bosses/esbirro.png'); // Esbirro de UNION (noche)
    this.load.image('rabito_img', 'img/Bosses/rabito.png');
    this.load.image('limpiesa_img', 'img/Bosses/limpiesa.png');
    this.load.image('anaconda_img', 'img/Bosses/anaconda.png'); // El Anaconda (noche)
    this.load.image('ciervan_img', 'img/Bosses/deer.png');      // El Ciervan Gogh (noche)
    this.load.image('seta_img', 'img/Bosses/seta.png');         // La Seta Madre (noche)
    // Sin barrera en la mano: la barrera se dibuja aparte (la sujeta y es la misma que golpea).
    this.load.image('mantenimiento_img', 'img/Bosses/mantenimiento_sin_barrera.png');
    this.load.image('cra_white_floor_img', 'img/World/cra_white_floor.png');
    // Gráficos del pop-up GILI-VISION (sale uno al azar; si no hay ninguno, la ventana provisional).
    POPUP.images.forEach((src, i) => this.load.image(`pop_up_img_${i}`, src));

    // Personajes (data/characters.js): retrato para el HUD y la hoja de cada uno (<key>_sheet,
    // personaje.png: celdas iguales; ver CHARACTER_SHEET y registerCharacterSheets).
    CHARACTERS.forEach(c => { if (c.portrait) this.load.image(`portrait_${c.id}`, c.portrait); });
    getCharacterSpriteSets().forEach(sp => {
      this.load.spritesheet(`${sp.key}_sheet`, `${sp.folder}/${sp.file || 'personaje.png'}`, {
        frameWidth: CHARACTER_SHEET.cellW, frameHeight: CHARACTER_SHEET.cellH
      });
    });
    this.load.image('end_bg', 'img/Menu/end.jpg');
    // Iconos de imagen de las armas que no tienen emoji (para los huecos del HUD).
    WEAPONS.forEach(w => { if (w.iconImage) this.load.image(`icon_${w.id}`, w.iconImage); });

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
    buildInspectorTextures(this);
    buildShiftBossTextures(this); // jefes del turno de tarde (provisionales)
    buildNightTextures(this); // animales, esporas y jefes del turno de noche (provisionales)
    this.createAnimations();
    this.initFloatingLabels();
    this.setupDebugOverlay();
    // Máximo 60 actualizaciones por segundo (en pantallas de 90/120/144 Hz se ahorra trabajo),
    // pasando siempre al juego el tiempo real transcurrido.
    installFrameLimiter(this.sys.game, 60);

    this.gameState = 'MENU';
    this.resetRunState();
    // Música del menú principal (empieza al primer toque o tecla: los navegadores no dejan antes).
    AudioSys.playMenuMusic();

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

    // Suelo: base tranquila que se repite (data/floor.js) + detalles sueltos (systems/floor.js).
    buildFloorBaseTexture(this);
    const groundTex = this.hasValidTexture('floor_base_img') ? 'floor_base_img' : 'floor_base';
    this._cityGroundTex = groundTex;
    // Nave logística (turno de tarde): suelo y obstáculos generados (js/factoryTextures.js).
    buildFactoryBaseTexture(this);
    buildFactoryPropTextures(this);
    // Finca del VIP (turno de noche): suelo, obstáculos y caseta generados (js/forestTextures.js).
    buildForestBaseTexture(this);
    buildForestPropTextures(this);

    this.bgTile = this.add.tileSprite(0, 0, 1280, 720, groundTex)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-1000);
    this.bgTile.setTileScale(1, 1);

    this.initFloorDecals();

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

    this.player = this.physics.add.sprite(0, 0, 'gsosito_sheet', 0);
    this.player.setDepth(getWorldEntityDepth(this.player.y));
    // Colisión: círculo de radio 12 centrado en la celda (32 px de ancho) y a la altura de las
    // piernas. Todas las celdas de la hoja miden igual, así que no se mueve al cambiar de dibujo
    // (antes se medía desde la esquina de cada imagen, de anchos distintos, y quedaba descentrado).
    this.player.body.setCircle(12, CHARACTER_SHEET.cellW / 2 - 12, 24);
    this.player.setData('stats', this.getDefaultStats());

    // Cámara: sigue al jugador con un desplazamiento ENTERO, fijado justo después de la física
    // (POST_UPDATE, cuando el sprite ya tiene su posición final del frame). Con startFollow el
    // desplazamiento llevaba decimales y, con el redondeo de píxeles, los elementos del HUD centrados
    // (reloj, iconos de los huecos) bailaban 1 px al moverse en horizontal.
    this.events.on('postupdate', this.updateCameraFollow, this);
    this.updateCameraFollow();

    this.physics.add.collider(this.player, this.solidProps);
    // Enemigos ↔ obstáculos y enemigos ↔ enemigos: ver scenes/systems/crowd.js (más rápido que Arcade).
    this.physics.add.overlap(this.projectiles, this.enemies, this.onProjectileHit, null, this);
    this.physics.add.overlap(this.player, this.enemies, this.onPlayerHit, null, this);
    this.physics.add.overlap(this.player, this.enemyProjectiles, this.onEnemyProjectileHit, null, this);

    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys('W,A,S,D');
    this.input.keyboard.on('keydown-ESC', () => this.togglePause());
    this.input.keyboard.on('keydown-P', () => this.togglePause());
    // Ticket de mejoras: las teclas 1-4 eligen opción (systems/levelup.js → onTicketHotkey).
    this.input.keyboard.on('keydown', (e) => this.onTicketHotkey(e));
    this.setupTouchJoystick();

    this.createHUD();
    this.bindUIEvents();
    this.updatePauseButtonVisibility();
    checkOrientation();

    this.scale.on('resize', () => this.updateHUD());

    // El juego ya está preparado: el fichador (js/clockIn.js) deja de mostrar "Cargando..." y acepta el toque.
    window.__gsositoReady = true;
    window.dispatchEvent(new Event('gsosito-ready'));
  }

  // Cámara lenta un instante (el parry del Sexto Sentido): la física y los tweens también.
  startHitStop(secs) {
    this._hitStopT = Math.max(this._hitStopT || 0, secs);
    if (this.physics?.world) this.physics.world.timeScale = 1 / HITSTOP_SCALE;
    this.tweens.timeScale = HITSTOP_SCALE;
  }

  endHitStop() {
    this._hitStopT = 0;
    if (this.physics?.world) this.physics.world.timeScale = 1;
    this.tweens.timeScale = 1;
  }

  isInActiveRun() {
    return this.gameState === 'PLAYING' || this.gameState === 'PAUSED' || this.gameState === 'LEVELUP' || this.gameState === 'FUSION_MODAL' || this.gameState === 'REWARD_MODAL' || this.gameState === 'POPUP' || this.gameState === 'VICTORY';
  }

  getDefaultStats() {
    // Mejoras de la expendedora: lo que da cada nivel está en data/shop.js (perLevel).
    const meta = loadMeta();
    // Con la expendedora apagada ("Jugar sin mejoras") no se aplica ninguna.
    // Solo lo activo: sin el interruptor general en OFF ni la mejora desactivada (meta.js).
    const activeLevels = getActiveLevels(meta);
    const bonus = (id) => getShopBonus(activeLevels, id);
    const hpBonus = Math.round(bonus('perm_hp'));
    const speedMult = 1 + bonus('perm_speed');
    const dmgMult = 1 + bonus('perm_dmg');
    const baseDmgReduction = Math.min(0.5, bonus('perm_dmg_red'));
    const xpValueMult = 1 + bonus('perm_xp');
    const revives = Math.round(bonus('perm_revive'));
    const rerolls = Math.round(bonus('perm_reroll'));
    const hpRegen = bonus('perm_regen');
    const pickupMult = 1 + bonus('perm_magnet');
    const firerateMult = 1 + bonus('perm_firerate');
    const areaMult = 1 + bonus('perm_area');
    const critBonus = bonus('perm_luck');
    const amountBonus = Math.round(bonus('perm_amount'));

    const stats = {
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
      // Cambio de cuadrante (comprado en Armas Chang Choo Yo, data/weaponShop.js): vetos que quedan en
      // la partida y mejoras vetadas (ya no salen en el ticket: data/upgrades.js → isUpgradeAvailable).
      vetoes: meta.weapons?.veto ? 2 : 0,
      vetoed: {},
      hpRegen,      // PS por segundo (Nanobots Médicos)
      critChance: Number((0.05 + critBonus).toFixed(3)), // probabilidad de golpe crítico (sube con Suerte y el Boleto)
      critMult: 2,      // multiplicador de daño del crítico
      luck: Number((1 + critBonus * LUCK_PER_CRIT).toFixed(3)), // gemas raras y objetos (Suerte y el Boleto)
      amountBonus,      // +proyectiles/unidades de cada arma (Inventario; data/upgrades.js → applyAmountBonus)
      veterancyLevel: 0,
      upgradeCounts: {},
      durationMult: 1,  // duración de los efectos de las armas (pasiva Convenio colectivo)
      areaMult,         // tamaño de las armas de área (Corrección de ojo de pez y la pasiva Sentidos)
      // Huecos de armas y pasivas en el orden en que se consiguieron (ver data/upgrades.js).
      weaponOrder: [],
      passiveOrder: [],
      evolved: {},   // armas evolucionadas: { idArma: idEvolución } (ver data/evolutions.js)
      consumed: {},  // armas consumidas por una evolución (liberan su hueco)
      globalDamageMult: dmgMult,
      globalFirerateMult: firerateMult, // Chocolatito de máquina (y la pasiva Cafeína)
      // Campos de cada arma (st.weapon, st.domoFish, st.tamper...): los declara su ficha en js/weapons/.
      ...createWeaponStats()
    };
    // Arma inicial del personaje elegido (Gsosito: láser · Vigilante: Defensa).
    const character = CHARACTERS.find(c => c.id === getSelectedCharacter());
    applyStartingWeapon(stats, character?.startingWeapon || 'laser');
    // Ajustes del personaje (data/characters.js → mods): daño cuerpo a cuerpo y a distancia.
    const mods = character?.mods || {};
    stats.meleeDamageMult = mods.meleeDamageMult || 1;
    stats.rangedDamageMult = mods.rangedDamageMult || 1;
    if (mods.pickupRangeMult) stats.pickupRange = Math.round(stats.pickupRange * mods.pickupRangeMult);
    // Torretas extra desde el principio (el Técnico). El máximo sigue en 3 (weapons/turret.js).
    if (mods.turretBonus && stats.turret?.enabled) stats.turret.count = (stats.turret.count || 1) + mods.turretBonus;
    // Esqueletos extra desde el principio (el Responsable de Sala). Máximo 4 (weapons/skeletons.js).
    if (mods.summonBonus && stats.skeletons?.enabled) stats.skeletons.count = Math.min(4, (stats.skeletons.count || 1) + mods.summonBonus);
    // Vida de más (el Vigilante: +20), velocidad (Vigilante −5 %, Técnico −10 %) y experiencia (Gsosito +10 %).
    if (mods.maxHpAdd) { stats.maxHp += mods.maxHpAdd; stats.hp += mods.maxHpAdd; }
    if (mods.speedMult) stats.speed = Math.round(stats.speed * mods.speedMult);
    // Láser que atraviesa más enemigos (Gsosito).
    if (mods.pierceBonus && stats.weapon?.enabled) stats.weapon.pierce = (stats.weapon.pierce || 1) + mods.pierceBonus;
    if (mods.xpMult) stats.xpValueMult = Number((stats.xpValueMult * mods.xpMult).toFixed(4));
    // Bono que crece con el nivel (data/characters.js → growth; systems/levelup.js → applyCharacterGrowth).
    stats.characterGrowth = character?.growth || null;
    stats.growthGiven = 0;
    // Vida máxima del personaje (el Responsable de Sala: −15 %).
    if (mods.maxHpMult) {
      stats.maxHp = Math.round(stats.maxHp * mods.maxHpMult);
      stats.hp = Math.min(stats.hp, stats.maxHp);
    }
    stats.standStillActive = false;
    stats.frenzyTimer = 0;
    stats.frenzyDamageMult = 1;
    // Armas compradas en Armas Chang Choo Yo (data/weaponShop.js): pueden salir en el ticket. Siguen
    // valiendo con la expendedora apagada (son contenido desbloqueado, no mejoras).
    stats.shopWeapons = { ...(meta.weapons || {}) };
    return stats;
  }

  // img/World/dim_portal.png mide 112x60 y lleva 2 frames: el remolino ocupa x 0-50 en el primero y
  // x 62-110 en el segundo (no están a la misma distancia). Se recortan de 52x60 desde x 0 y x 60
  // para que el remolino quede en el mismo sitio en los dos y no "salte" al animarse.
  registerPortalFrames() {
    // img/World/dim_door.png mide 131x65 y lleva 2 frames de 65x65 (x 0 y x 66): la puerta de salida.
    if (this.hasValidTexture('dim_door_img')) {
      const door = this.textures.get('dim_door_img');
      if (!door.has(0)) door.add(0, 0, 0, 0, 65, 65);
      if (!door.has(1)) door.add(1, 0, 66, 0, 65, 65);
      if (!this.anims.exists('dim_door_spin')) {
        this.anims.create({
          key: 'dim_door_spin',
          frames: [{ key: 'dim_door_img', frame: 0 }, { key: 'dim_door_img', frame: 1 }],
          frameRate: 5,
          repeat: -1
        });
      }
    }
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

  // Tiras con 3 poses en orden frente, lado y espaldas (img/Bosses/corrupt_operator.png, inspector.png,
  // rabito.png, limpiesa.png). Los dibujos se localizan solos, así que no hace falta que estén a la
  // misma distancia:
  //   1. Por columnas: grupos de columnas con píxeles separados por columnas transparentes.
  //   2. Si eso no da 3 dibujos (p. ej. las fregonas de limpiesa.png se meten en la pose de al lado),
  //      por manchas: las 3 manchas de píxeles conectados más grandes son las poses (cada trocito
  //      suelto va con la pose más cercana) y cada una se copia SOLA, sin píxeles de las vecinas.
  //      Se centran por el cuerpo (cabeza y tronco), no por el dibujo entero, para que no "salte"
  //      al cambiar de pose aunque la fregona sobresalga por un lado.
  //   3. Si tampoco, se reparte la imagen en tercios.
  // Cada pose se recorta con el mismo ancho y todo el alto de la imagen (los pies, siempre a la misma altura).
  registerThreePoseFrames(texKey, opts = {}) {
    if (!this.hasValidTexture(texKey)) return;
    const tex = this.textures.get(texKey);
    if (tex.has('front')) return;
    const src = tex.getSourceImage();
    const W = src.width;
    const H = src.height;

    // poses: { img (lienzo de donde se copia), a, b (columnas), cx (centro) }
    let poses = null;
    try {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      g.drawImage(src, 0, 0);
      const data = g.getImageData(0, 0, W, H).data;
      const groups = [];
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
      if (groups.length === 3) {
        poses = groups.map(([a, b]) => ({ img: src, a, b, cx: (a + b) / 2 }));
      } else {
        poses = this.splitPosesByComponents(data, W, H);
      }
    } catch (e) {
      poses = null;
    }
    if (!poses) {
      const third = W / 3;
      poses = [0, 1, 2].map(i => {
        const a = Math.round(i * third);
        const b = Math.round((i + 1) * third) - 1;
        return { img: src, a, b, cx: (a + b) / 2 };
      });
    }

    // Cada pose se copia a su propio hueco, con su centro en el centro del hueco y todo el alto:
    // así no se cuelan trozos de las poses vecinas aunque estén muy juntas en la imagen.
    const half = Math.max(...poses.map(p => Math.max(p.cx - p.a, p.b - p.cx)));
    const frameW = Math.ceil(half * 2) + 3;
    const sheet = document.createElement('canvas');
    sheet.width = frameW * 3;
    sheet.height = H;
    const sg = sheet.getContext('2d');
    sg.imageSmoothingEnabled = false;
    const rects = poses.map((p, i) => {
      const gw = p.b - p.a + 1;
      const dx = i * frameW + Math.round(frameW / 2 - (p.cx - p.a));
      sg.drawImage(p.img, p.a, 0, gw, H, dx, 0, gw, H);
      return [i * frameW, 0, frameW, H];
    });
    // opts.tint: el dibujo entero teñido de ese color (p. ej. el Director de UNION, el dibujo de
    // Chicote en morado). Se tiñe el lienzo, así se ve igual con WebGL y con Canvas.
    if (opts.tint) {
      const tg = sheet.getContext('2d');
      const orig = document.createElement('canvas');
      orig.width = sheet.width;
      orig.height = sheet.height;
      orig.getContext('2d').drawImage(sheet, 0, 0);
      // 'color': conserva las luces y sombras del dibujo y le pone el tono y la saturación del tinte.
      tg.globalCompositeOperation = 'color';
      tg.globalAlpha = opts.tintStrength ?? 0.75;
      tg.fillStyle = opts.tint;
      tg.fillRect(0, 0, sheet.width, sheet.height);
      tg.globalAlpha = 1;
      tg.globalCompositeOperation = 'destination-in';
      tg.drawImage(orig, 0, 0);
      tg.globalCompositeOperation = 'source-over';
    }
    this.textures.remove(texKey);
    const sheetTex = this.textures.addCanvas(texKey, sheet);
    ['front', 'side', 'back'].forEach((name, i) => sheetTex.add(name, 0, ...rects[i]));
    if (new URLSearchParams(window.location.search).has('debug')) {
      console.info(`[${texKey}] frames frente/lado/espaldas:`, JSON.stringify(rects));
    }
    if (opts.walk) this.buildWalkFrames(texKey, sheet, rects);
  }

  // Hojas de los personajes (personaje.png, data/characters.js → CHARACTER_SHEET): por cada fila
  // (de frente, de espaldas, de lado) la columna 0 es "quieto" y las siguientes con dibujo son los
  // fotogramas de andar. Se cuentan mirando qué celdas tienen píxeles, así no hay que configurar
  // nada. Guarda en this.characterFrames[key] = { idle: { down, up, side } } (nº de fotograma).
  registerCharacterSheets() {
    const S = CHARACTER_SHEET;
    this.characterFrames = {};
    getCharacterSpriteSets().forEach(sp => {
      const texKey = `${sp.key}_sheet`;
      if (!this.hasValidTexture(texKey)) return;
      const src = this.textures.get(texKey).getSourceImage();
      let data = null;
      try {
        const c = document.createElement('canvas');
        c.width = src.width;
        c.height = src.height;
        const g = c.getContext('2d');
        g.drawImage(src, 0, 0);
        data = g.getImageData(0, 0, src.width, src.height).data;
      } catch (e) {
        data = null;
      }
      const cellHasPixels = (col, row) => {
        if (!data) return col <= 2; // sin lienzo: quieto + 2 fotogramas
        for (let y = row * S.cellH; y < (row + 1) * S.cellH; y++) {
          for (let x = col * S.cellW; x < (col + 1) * S.cellW; x++) {
            if (data[(y * src.width + x) * 4 + 3] > 20) return true;
          }
        }
        return false;
      };
      const idle = {};
      Object.entries(S.rows).forEach(([dir, row]) => {
        idle[dir] = row * S.cols;
        const walk = [];
        for (let col = 1; col < S.cols; col++) if (cellHasPixels(col, row)) walk.push(row * S.cols + col);
        if (!walk.length) walk.push(idle[dir]); // sin fotogramas de andar: se queda en "quieto"
        const key = `${sp.key}_${dir}`;
        if (this.anims.exists(key)) this.anims.remove(key);
        this.anims.create({
          key,
          frames: walk.map(frame => ({ key: texKey, frame })),
          frameRate: sp.rate?.[dir] ?? S.rate[dir],
          repeat: -1
        });
      });
      this.characterFrames[sp.key] = { idle };
    });
  }

  // Separa 3 poses por manchas de píxeles conectados (ver registerThreePoseFrames). Devuelve las
  // poses ordenadas de izquierda a derecha, cada una en su propio lienzo, o null si no hay 3 claras.
  splitPosesByComponents(data, W, H) {
    const label = new Int32Array(W * H).fill(-1);
    const comps = [];
    const stack = [];
    for (let i = 0; i < W * H; i++) {
      if (label[i] >= 0 || data[i * 4 + 3] <= 20) continue;
      const id = comps.length;
      const comp = { id, n: 0, minX: W, maxX: 0, sx: 0, pixels: [] };
      comps.push(comp);
      label[i] = id;
      stack.push(i);
      while (stack.length) {
        const k = stack.pop();
        const x = k % W;
        const y = (k - x) / W;
        comp.n++;
        comp.sx += x;
        comp.pixels.push(k);
        if (x < comp.minX) comp.minX = x;
        if (x > comp.maxX) comp.maxX = x;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nx = x + ox;
            const ny = y + oy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const nk = ny * W + nx;
            if (label[nk] >= 0 || data[nk * 4 + 3] <= 20) continue;
            label[nk] = id;
            stack.push(nk);
          }
        }
      }
    }
    const total = comps.reduce((a, c) => a + c.n, 0);
    const main = comps.slice().sort((a, b) => b.n - a.n).slice(0, 3);
    if (main.length < 3 || main[2].n < total * 0.12) return null;
    main.sort((a, b) => a.sx / a.n - b.sx / b.n);
    // Trocitos sueltos: con la pose cuyo centro esté más cerca.
    comps.forEach(c => {
      if (main.includes(c)) return;
      const cx = c.sx / c.n;
      const near = main.reduce((best, m) => (Math.abs(m.sx / m.n - cx) < Math.abs(best.sx / best.n - cx) ? m : best));
      near.pixels.push(...c.pixels);
      near.minX = Math.min(near.minX, c.minX);
      near.maxX = Math.max(near.maxX, c.maxX);
    });
    return main.map(m => {
      const out = document.createElement('canvas');
      out.width = W;
      out.height = H;
      const og = out.getContext('2d');
      const img = og.createImageData(W, H);
      // Centro del cuerpo: media de las columnas de la parte de arriba (cabeza y tronco).
      let sum = 0;
      let cnt = 0;
      const topLimit = H * 0.6;
      m.pixels.forEach(k => {
        img.data.set(data.subarray(k * 4, k * 4 + 4), k * 4);
        if (k / W < topLimit) { sum += k % W; cnt++; }
      });
      og.putImageData(img, 0, 0);
      return { img: out, a: m.minX, b: m.maxX, cx: cnt ? sum / cnt : (m.minX + m.maxX) / 2 };
    });
  }

  // Pasos de andar a partir de las 3 poses estáticas, moviendo solo la zona de las piernas (el 38 %
  // de abajo del dibujo). Se guardan en la textura `${texKey}_walk` como frames "pose_w1" y "pose_w2":
  //   · Frente y espaldas: w1 levanta la pierna izquierda 3 px y w2, la derecha.
  //   · Lado: las piernas se tuercen hacia delante (w1) o hacia atrás (w2) desde la cadera, como
  //     una zancada (cuanto más abajo, más se desplaza: los pies hasta 3 px).
  // La marioneta (systems/puppet.js) alterna pose_w1, pose, pose_w2, pose mientras camina.
  buildWalkFrames(texKey, src, rects) {
    const walkKey = `${texKey}_walk`;
    if (this.textures.exists(walkKey)) return;
    const [, , fw, fh] = rects[0];
    const out = document.createElement('canvas');
    out.width = fw * 6;
    out.height = fh;
    const og = out.getContext('2d');
    const poses = ['front', 'side', 'back'];
    poses.forEach((pose, i) => {
      const [rx, ry] = rects[i];
      const c = document.createElement('canvas');
      c.width = fw;
      c.height = fh;
      const g = c.getContext('2d');
      g.drawImage(src, rx, ry, fw, fh, 0, 0, fw, fh);
      const base = g.getImageData(0, 0, fw, fh);
      // Alto real del dibujo y centro de las piernas
      let top = fh;
      let bottom = 0;
      let minX = fw;
      let maxX = 0;
      for (let y = 0; y < fh; y++) {
        for (let x = 0; x < fw; x++) {
          if (base.data[(y * fw + x) * 4 + 3] > 20) {
            if (y < top) top = y;
            if (y > bottom) bottom = y;
          }
        }
      }
      const legTop = Math.round(bottom - (bottom - top) * 0.38);
      for (let y = legTop; y <= bottom; y++) {
        for (let x = 0; x < fw; x++) {
          if (base.data[(y * fw + x) * 4 + 3] > 20) { if (x < minX) minX = x; if (x > maxX) maxX = x; }
        }
      }
      const midX = Math.round((minX + maxX) / 2);
      [1, 2].forEach(step => {
        const dst = g.createImageData(fw, fh);
        const copy = (sx, sy, dx, dy) => {
          if (dx < 0 || dy < 0 || dx >= fw || dy >= fh) return;
          const s = (sy * fw + sx) * 4;
          if (base.data[s + 3] <= 20) return;
          const d = (dy * fw + dx) * 4;
          dst.data[d] = base.data[s]; dst.data[d + 1] = base.data[s + 1];
          dst.data[d + 2] = base.data[s + 2]; dst.data[d + 3] = base.data[s + 3];
        };
        for (let y = 0; y < fh; y++) {
          for (let x = 0; x < fw; x++) {
            if (y < legTop) { copy(x, y, x, y); continue; }
            if (pose === 'side') {
              const k = (y - legTop) / Math.max(1, bottom - legTop);
              const shift = Math.round(k * 3) * (step === 1 ? 1 : -1);
              copy(x, y, x + shift, y);
            } else {
              const lifted = step === 1 ? x < midX : x >= midX;
              copy(x, y, x, lifted ? y - 3 : y);
            }
          }
        }
        g.putImageData(dst, 0, 0);
        og.drawImage(c, (i * 2 + step - 1) * fw, 0);
      });
    });
    const tex = this.textures.addCanvas(walkKey, out);
    poses.forEach((pose, i) => {
      tex.add(`${pose}_w1`, 0, i * 2 * fw, 0, fw, fh);
      tex.add(`${pose}_w2`, 0, (i * 2 + 1) * fw, 0, fw, fh);
    });
  }

  // Recorta los frames 0, 1… de las hojas de enemigos definidas con frameRects.
  registerEnemyImageFrames() {
    Object.values(ENEMY_IMAGE_SPRITES).forEach(img => {
      if (!img.frameRects || !this.hasValidTexture(img.sheetKey)) return;
      if (img.recolor) this.recolorSheet(img); // tipos recoloreados (jeep, murciélago...: data/enemies.js)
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

  // Prepara las poses (frente, lado, espaldas y pasos) de los jefes que queden en la cola: como mucho max.
  processBossArtQueue(max = 1) {
    const q = this._bossArtQueue;
    for (let i = 0; i < max && q && q.length; i++) this.registerThreePoseFrames(q.shift(), { walk: true });
  }

  // Todas las que falten, ya (al empezar un turno: ningún jefe puede salir sin sus poses).
  flushBossArt() {
    this.processBossArtQueue(Infinity);
  }

  // ÉLITES MORADOS (data/enemies.js → ELITE): animación `${key}_elite_walk` con el mismo dibujo que
  // `${key}_walk` pero con un contorno morado neón de 2 px (exterior) y 1 px rosa (interior). Se genera la
  // primera vez que sale un élite de ese tipo: por cada textura de la animación, una copia con 2 px de margen
  // y sus mismos frames (2 px más grandes por lado). Devuelve la clave de la animación, o null si no se puede.
  ensureEliteAnim(key) {
    const eliteKey = `${key}_elite_walk`;
    if (this.anims.exists(eliteKey)) return eliteKey;
    const base = this.anims.get(`${key}_walk`);
    if (!base || !base.frames?.length) return null;
    const M = 2; // margen (grosor del contorno)
    const made = new Set();
    const frames = [];
    for (const f of base.frames) {
      const texKey = f.textureKey;
      const outKey = `${texKey}__elite`;
      if (!made.has(texKey) && !this.textures.exists(outKey)) {
        const tex = this.textures.get(texKey);
        const src = tex.getSourceImage();
        const w = src.width;
        const h = src.height;
        const sil = (color) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const g = c.getContext('2d');
          g.drawImage(src, 0, 0);
          g.globalCompositeOperation = 'source-in';
          g.fillStyle = color;
          g.fillRect(0, 0, w, h);
          return c;
        };
        const outer = sil(ELITE.outline);
        const inner = sil(ELITE.outlineInner);
        const out = document.createElement('canvas');
        out.width = w + M * 2;
        out.height = h + M * 2;
        const og = out.getContext('2d');
        og.imageSmoothingEnabled = false;
        for (let dx = -M; dx <= M; dx++) {
          for (let dy = -M; dy <= M; dy++) {
            if ((dx || dy) && Math.abs(dx) + Math.abs(dy) <= M + 1) og.drawImage(outer, M + dx, M + dy);
          }
        }
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => og.drawImage(inner, M + dx, M + dy));
        og.drawImage(src, M, M);
        const newTex = this.textures.addCanvas(outKey, out);
        // Los mismos frames con nombre (hojas de sprites), 2·M px más grandes.
        Object.values(tex.frames).forEach(fr => {
          if (fr.name === '__BASE') return;
          newTex.add(fr.name, 0, fr.cutX, fr.cutY, fr.cutWidth + M * 2, fr.cutHeight + M * 2);
        });
        made.add(texKey);
      }
      const named = f.frame && f.frame.name !== '__BASE';
      frames.push(named ? { key: outKey, frame: f.textureFrame } : { key: outKey });
    }
    this.anims.create({ key: eliteKey, frames, frameRate: base.frameRate, repeat: -1 });
    return eliteKey;
  }

  // Sustituye la hoja por una copia recoloreada (img.recolor: { hue, sat, light }): gira el tono `hue`
  // grados y multiplica la saturación y la luminosidad. Una sola vez (se queda en la caché entre partidas).
  recolorSheet(img) {
    if (this.textures.get(img.sheetKey).customData?.recolored) return;
    const src = this.textures.get(img.sheetKey).getSourceImage();
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    const { hue = 0, sat = 1, light = 1 } = img.recolor;
    const data = g.getImageData(0, 0, c.width, c.height);
    const p = data.data;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 3] === 0) continue;
      // RGB → HSL
      const r = p[i] / 255, gg = p[i + 1] / 255, b = p[i + 2] / 255;
      const max = Math.max(r, gg, b), min = Math.min(r, gg, b);
      let h = 0, s = 0;
      let l = (max + min) / 2;
      if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === r) h = (gg - b) / d + (gg < b ? 6 : 0);
        else if (max === gg) h = (b - r) / d + 2;
        else h = (r - gg) / d + 4;
        h /= 6;
      }
      h = (h + hue / 360) % 1;
      s = Math.min(1, s * sat);
      l = Math.min(1, l * light);
      // HSL → RGB
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const pp = 2 * l - q;
      const hue2rgb = (t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return pp + (q - pp) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return pp + (q - pp) * (2 / 3 - t) * 6;
        return pp;
      };
      p[i] = Math.round((s === 0 ? l : hue2rgb(h + 1 / 3)) * 255);
      p[i + 1] = Math.round((s === 0 ? l : hue2rgb(h)) * 255);
      p[i + 2] = Math.round((s === 0 ? l : hue2rgb(h - 1 / 3)) * 255);
    }
    g.putImageData(data, 0, 0);
    this.textures.remove(img.sheetKey);
    const tex = this.textures.addCanvas(img.sheetKey, c);
    if (tex) tex.customData = { ...(tex.customData || {}), recolored: true };
  }

  createAnimations() {
    this.registerEnemyImageFrames();
    this.registerPortalFrames();
    // Jefes con 3 poses (frente, lado, espaldas): Operador Corrupto e Inspector.
    // Los recortes de las poses son caros (miran el dibujo píxel a píxel: ~2 s en total). Antes se hacían
    // aquí y el navegador se quedaba bloqueado al arrancar: tocar "Fichar entrada" tardaba segundos en
    // responder. Ahora se preparan de uno en uno después de fichar, mientras estás en el menú
    // (processBossArtQueue), y al empezar un turno se termina lo que falte (flushBossArt).
    this._bossArtQueue = [
      'corrupt_operator_img', // anda entre ataques (corruptOperator.js)
      'inspector_img',
      'rrhh_img', // Chicote
      'union_img', // Director de UNION (noche)
      'union_minion_img', // Esbirro de UNION (noche)
      'rabito_img', // Rabito (mini-jefe de la tarde)
      'limpiesa_img', // Técnico de limpieza (mini-jefe de la tarde)
      'anaconda_img', // El Anaconda (mini-jefe de la noche)
      'ciervan_img', // El Ciervan Gogh (mini-jefe de la noche)
      'seta_img', // La Seta Madre (3er mini-jefe de la noche)
      'mantenimiento_img' // Jefe de mantenimiento (final de la tarde)
    ];
    // Personajes: animaciones de andar <key>_down/_up/_side y fotogramas de "quieto".
    this.registerCharacterSheets();

    const animsList = [
      { key: 'catOrange_walk', prefix: 'catOrange', rate: 10 },
      { key: 'catGray_walk', prefix: 'catGray', rate: 10 },
      { key: 'mutantRat_walk', prefix: 'mutantRat', rate: 11 },
      { key: 'rat2_walk', prefix: 'rat2', rate: 11 },
      { key: 'rat1_walk', prefix: 'rat1', rate: 11 },
      { key: 'thief_walk', prefix: 'thief', rate: 7 },
      { key: 'thiefNight_walk', prefix: 'thiefNight', rate: 7 },
      { key: 'logistics_walk', prefix: 'logistics', rate: 6 },
      { key: 'foreman_walk', prefix: 'foreman', rate: 5 },
      { key: 'crow_walk', prefix: 'crow', rate: 11 },
      { key: 'eagle_walk', prefix: 'eagle', rate: 11 },
      { key: 'execSuit_walk', prefix: 'execSuit', rate: 5 },
      { key: 'forklift_walk', prefix: 'forklift', rate: 12 },
      { key: 'cleaner_walk', prefix: 'cleaner', rate: 5 },
      { key: 'poop_walk', prefix: 'poop', rate: 7 }, // caquitas (tarde)
      { key: 'barrier_walk', prefix: 'barrier', rate: 3 }, // barrera de obra (muro: data/shifts/vsTemplate.js)
      { key: 'catStreet_walk', prefix: 'catStreet', rate: 10 }, // gato callejero (día)
      { key: 'ratGray_walk', prefix: 'ratGray', rate: 11 },     // rata gris gorda (tarde)
      { key: 'bat_walk', prefix: 'bat', rate: 12 },             // murciélago (noche)
      { key: 'jeep_walk', prefix: 'jeep', rate: 8 },            // jeep (noche)
      // Turno de noche (js/nightTextures.js)
      { key: 'fox_walk', prefix: 'fox', rate: 11 },
      { key: 'boar_walk', prefix: 'boar', rate: 9 },
      { key: 'deer_walk', prefix: 'deer', rate: 9 },
      { key: 'vulture_walk', prefix: 'vulture', rate: 8 },
      { key: 'shroom_walk', prefix: 'shroom', rate: 6 },
      { key: 'tractor_walk', prefix: 'tractor', rate: 8 },
      { key: 'snake_walk', prefix: 'snake', rate: 12 } // serpientes de El Anaconda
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

  // generateWastelandProps(): ver scenes/systems/props.js (obstáculos según la ciudad).

  // Centra la cámara en el jugador con valores enteros y mueve el suelo con ella (en el mismo
  // momento, así el suelo no va un frame por detrás del mundo).
  updateCameraFollow() {
    const cam = this.cameras.main;
    if (!this.player) return;
    cam.setScroll(Math.round(this.player.x - cam.width * 0.5), Math.round(this.player.y - cam.height * 0.5));
    if (this.bgTile) {
      this.bgTile.tilePositionX = cam.scrollX;
      this.bgTile.tilePositionY = cam.scrollY;
    }
  }

  // Bucle principal (~60 veces por segundo). Cada paso está en su propio método, en el archivo
  // del sistema al que pertenece; el orden es el mismo que tenía el update() original.
  update(time, delta) {
    let dt = delta / 1000;
    // Poses de los jefes pendientes: una por frame, cuando ya se ha fichado (createAnimations).
    if (this._bossArtQueue?.length && !document.getElementById('clock-in-screen')) this.processBossArtQueue(1);
    // Cámara lenta del parry (Sexto Sentido, weapons/baton.js → startHitStop): se descuenta con el
    // tiempo real y, mientras dura, todo el juego va a HITSTOP_SCALE.
    if (this._hitStopT > 0) {
      this._hitStopT -= dt;
      if (this._hitStopT > 0) dt *= HITSTOP_SCALE;
      else this.endHitStop();
    }
    this.updateFloorDecals();
    // Penumbra de la finca (turno de noche): systems/nightAmbience.js.
    this.updateNightAmbience();
    this.updateFireworks(dt);
    this.syncWorldClock();
    // Los textos flotantes siguen animándose en tickets y modales (como hacían sus tweens), no en pausa.
    if (this.gameState !== 'PAUSED') this.updateFloatingLabels(dt);

    if (isPortraitViewport()) {
      checkOrientation();
    }
    // Pop-up GILI-VISION abierto: todo congelado, pero el jugador pierde vida (systems/eventPopup.js).
    if (this.gameState === 'POPUP') this.updateGiliPopup(dt);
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
    // Eventos del mapa (¡EVACUACIÓN!).
    this.updateMapEvents(dt);
    // Logros: tiempo sin daño, nivel y comprobación cada segundo (systems/achievements.js).
    this.updateAchievements(dt);
    // Informe del turno (?debug=1): daño recibido y curado.
    this.updateRunReport(dt);
    if (!this.updatePlayer(st, dt)) return this.updateHUD();
    this.updateFrenzy(st, dt);
    // ¡Se están cabreando! (campear) y dificultad según tu equipo: systems/pressure.js.
    this.updatePressure(dt);
    this.updateCallBuff(dt); // premio de la llamada de Alfonsillo (systems/eventCall.js)
    this.updateMudBlind(dt); // mancha de barro de las caquitas (systems/mud.js)
    this.updateAssemble(dt); // ¡ASSEMBLE! del Responsable de Sala (systems/assemble.js)
    this.updateEnemySpawning(dt);
    this.relocateStragglers(dt); // los que se quedan muy atrás vuelven a salir por delante

    const enemies = this.collectActiveEnemies();
    this.updateCrowdCollisions(enemies);
    this.updatePlayerWeapons(st, dt, enemies);
    this.updateRaiseDead(st, dt, enemies); // esqueletos levantados (Responsable de Sala: systems/raiseDead.js)
    this.updateEnemies(time, dt, enemies);
    // Contacto con enemigos: drena la vida mientras te tocan (systems/contactDrain.js). Puede acabar la partida.
    this.updateContactDrain(st, dt);
    if (this.gameState !== 'PLAYING') return this.updateHUD();
    this.updateDeodorant(st, dt); // burbuja del Desodorante (systems/deodorant.js)
    // Charcos del personal de limpieza (ralentizan al jugador): systems/waterTrail.js.
    this.updateWaterTrails(dt);
    // Nubes de esporas de las setas (ralentizan y hacen daño): systems/spores.js.
    this.updateSpores(dt);
    // Sala CRA: avisos, runas y efectos del Operador Corrupto, y su cofre (puede expulsar al jugador).
    this.updateCorruptRoom(dt);
    // Inspector de EULEN (jefe final): sellos, zonas de protocolo, marcas y efectos.
    this.updateInspector(dt);
    // Jefes del turno de tarde: avisos del suelo, rayos, barrera, esqueleto (systems/shiftBosses.js).
    this.updateShiftBossFx(dt);
    // Vida de los proyectiles del pool (jugador y enemigos).
    this.updateProjectileLifetimes(dt);
    this.updateGems(st, dt);
    this.updateDeathFx(dt); // muertes que se desintegran y sangre del jugador (systems/deathFx.js)
    this.updateBreakables(dt); // papeleras, extintores y farolillos que sueltan objetos (systems/breakables.js)
    this.drawGoldenStarFx(dt); // brillo y estela de las estrellas de los enemigos dorados (systems/goldenEnemies.js)

    this.updateHUD();
  }

  // Invulnerabilidad, movimiento, límites de la sala CRA, portal, puerta de salida y animación.
  // Devuelve false si el jugador ha entrado en el portal o cruzado la puerta.
  updatePlayer(st, dt) {
    // Regeneración pasiva (solo corre en PLAYING: update() sale antes en pausa y tickets).
    if (st.hpRegen > 0 && st.hp > 0 && st.hp < st.maxHp) {
      st.hp = Math.min(st.maxHp, st.hp + st.hpRegen * dt);
    }

    // Parpadeo de transparencia solo con invulnerabilidades largas (resurrección, salida de la sala CRA); los
    // golpes normales (0,5 s) y el contacto hacen un destello blanco (st.hurtFlashT, 15/12/2026).
    if (st.invulnTimer > 0) {
      st.invulnTimer -= dt;
      this.player.setAlpha(st.invulnTimer > 0.55 && Math.floor(st.invulnTimer * 18) % 2 === 1 ? 0.4 : 1);
    } else {
      this.player.setAlpha(1);
    }
    if (st.hurtFlashT > 0) {
      st.hurtFlashT -= dt;
      if (!this._playerFlashing) {
        this._playerFlashing = true;
        if (typeof this.player.setTintMode === 'function' && Phaser.TintModes && Phaser.TintModes.FILL !== undefined) {
          this.player.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
        } else {
          this.player.setTint(0xffffff);
        }
      }
    } else if (this._playerFlashing) {
      this._playerFlashing = false;
      this.player.clearTint();
      if (typeof this.player.setTintMode === 'function' && Phaser.TintModes) this.player.setTintMode(Phaser.TintModes.MULTIPLY);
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

    // ZDRINK: más velocidad mientras dura (st.speed no se toca).
    // y los partes del Inspector y sus marcas DENEGADO la reducen.
    this.updatePartes(st, dt);
    const speed = st.speed * (st.zdrinkTimer > 0 ? ZDRINK.speedMult : 1) * this.getCallBuffMult('speedMult') *
      getParteMult(st, 'speedMult') * (this._inspectorSlowMult || 1) * Math.min(this._waterSlowMult || 1, this._sporeSlowMult || 1, this._peeSlowMult || 1, this._layoffSlowMult || 1, this._poisonSlowMult || 1);
    // Paralizado (Técnico Owlen, "Asistencia técnica Nivel 3"): no se mueve ni dispara, pero recibe daño.
    if (st.paralyzeTimer > 0) {
      st.paralyzeTimer = Math.max(0, st.paralyzeTimer - dt);
      mx = 0;
      my = 0;
      if (st.paralyzeTimer > 0) this.player.setTint(Math.floor(st.paralyzeTimer * 10) % 2 ? 0xfde047 : 0xfffbeb);
      else this.player.clearTint();
    }
    let vx = mx * speed;
    let vy = my * speed;
    // Empujón (Técnico Owlen, "Prueba de megafonía"): durante st.knockback.t manda su velocidad; la
    // física sigue chocando con obstáculos y paredes.
    if (st.knockback && st.knockback.t > 0) {
      st.knockback.t -= dt;
      vx = st.knockback.vx;
      vy = st.knockback.vy;
    }
    this.player.setVelocity(vx, vy);
    this.updateZdrink(st, dt, mx !== 0 || my !== 0);
    // Puesto fijo (el Técnico): quieto un momento, menos daño y más cadencia (systems/standStill.js).
    this.updateStandStill(st, dt, vx !== 0 || vy !== 0);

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
    const sk = this.playerSpriteKey || 'gsosito'; // gráficos del personaje elegido
    // Ángulo exacto hacia el que mira (última dirección de movimiento): lo usa la Defensa.
    if (isMoving) this.facingAngle = Math.atan2(my, mx);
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
        this.playWalkAnimation(`${sk}_side`);
      } else if (my < 0) {
        this.lastDirection = 'up';
        this.player.setFlipX(false);
        this.playWalkAnimation(`${sk}_up`);
      } else {
        this.lastDirection = 'down';
        this.player.setFlipX(false);
        this.playWalkAnimation(`${sk}_down`);
      }
    } else {
      if (this.player.anims.isPlaying) this.player.anims.stop();
      // Fotograma de "quieto" de la dirección en la que mira (columna 1 de su fila de la hoja).
      const idleFrame = this.characterFrames?.[sk]?.idle?.[this.lastDirection] ?? 0;
      const sheetKey = `${sk}_sheet`;
      // Solo se cambia si hace falta (antes se reasignaba en cada frame).
      if (this.player.texture.key !== sheetKey || this.player.frame.name != idleFrame) this.player.setTexture(sheetKey, idleFrame);
      this.player.setFlipX(this.lastDirection === 'side' ? this.isLookingLeft : false);
    }
    return true;
  }

  // Pone los gráficos y el retrato del HUD del personaje elegido (al empezar cada partida).
  applySelectedCharacterLook() {
    const character = CHARACTERS.find(c => c.id === getSelectedCharacter());
    const sp = character?.sprites;
    this.playerSpriteKey = sp && this.characterFrames?.[sp.key] ? sp.key : 'gsosito';
    if (this.player.anims.isPlaying) this.player.anims.stop();
    this.lastDirection = 'down';
    this.player.setFlipX(false);
    this.player.setTexture(`${this.playerSpriteKey}_sheet`, this.characterFrames?.[this.playerSpriteKey]?.idle?.down ?? 0);
    const portraitKey = `portrait_${character?.id}`;
    if (this.hudPortrait && this.hasValidTexture(portraitKey)) this.hudPortrait.setTexture(portraitKey);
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
  DebugMethods,
  FloorMethods,
  FactoryFloorMethods,
  PropMethods,
  FactoryPropMethods,
  ForestFloorMethods,
  ForestPropMethods,
  NightAmbienceMethods,
  SporeMethods,
  PressureMethods,
  FrenzyMethods,
  StandStillMethods,
  RaiseDeadMethods,
  AssembleMethods,
  WaterTrailMethods,
  ShiftBossMethods,
  PuppetMethods,
  InspectorMethods,
  MapEventMethods,
  EvacuationMethods,
  BlackoutMethods,
  CallMethods,
  MudMethods,
  GoldenMethods,
  PopupEventMethods,
  BossSpeechMethods,
  AchievementMethods,
  BibleMethods,
  RunReportMethods,
  DeathFxMethods,
  ContactDrainMethods,
  DeodorantMethods,
  BreakableMethods
);
