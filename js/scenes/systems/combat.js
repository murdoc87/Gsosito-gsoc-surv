// @ts-nocheck
// Daño a enemigos y jugador, botín y recogida de objetos.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=224';
import { AudioSys } from '../../audio.js?v=224';
import { getXpValueByTier, ELITE } from '../../data/enemies.js?v=224';
import { GOLDEN_CHEST } from '../../data/goldenEnemies.js?v=224';
import { CLOVER_LUCK } from '../../data/breakables.js?v=224';
import { ZDRINK } from '../../data/powerups.js?v=224';
import { getParteMult } from '../../data/inspector.js?v=224';
import { getWorldEntityDepth, getReducedDamage, setDepthIfChanged, WORLD_BASE_DEPTH } from '../../utils.js?v=224';
import { getReadyEvolutions } from '../../data/evolutions.js?v=224';
import { track } from '../../achievements.js?v=224';
import { TOLCRAP_PUSH } from './bosses.js?v=224';
import { spreadPciFire } from '../../weapons/pci.js?v=224';

// Pila de XP: cada GEM_MERGE_INTERVAL segundos,
//  · si hay al menos GEM_MERGE_MIN gemas de XP fuera de la pantalla (con margen), se juntan en una
//    pila fuera de la pantalla con la suma de su XP;
//  · si a la vista hay más de GEM_SCREEN_MAX sueltas, las que sobran (las más lejanas al jugador)
//    vuelan a una pila visible (como mucho GEM_FLY_MAX con animación; el resto desaparece sin más).
// 10/12/2026: antes solo se juntaban las de fuera (y con 30 como mínimo): en pantalla había cientos.
const GEM_MERGE_INTERVAL = 1;
// Gemas de XP (estilo «Chispa de energía»): tamaño sobre el dibujo (10x12) y color de su halo.
const XP_GEM_SCALE = 1.35;
// Invulnerabilidad tras un golpe (damagePlayer). El contacto con enemigos no da: drena (contactDrain.js).
// 0,5 s (con 0,3, como en VS, las estampidas y las ráfagas de proyectiles golpeaban varias veces seguidas).
const HIT_INVULN = 0.5;
// Gemas de XP de los enemigos normales (rollXpTierDrop): azules desde blueFrom de XP base (data/enemies.js),
// y su valor × mult (calibrado con el simulador para mantener el ritmo de niveles).
const XP_GEM = { blueFrom: 8, mult: 1.8 };
// Píxeles de la muerte de los élites morados (systems/deathFx.js).
const ELITE_DEATH_COLORS = [0xc026d3, 0xf0abfc, 0x7e22ce, 0xffffff];
const XP_GEM_GLOW = { yellow: 0xfacc15, blue: 0x38bdf8, red: 0xef4444, scrap: 0xcbd5e1 }; // scrap: chatarra (engranaje plateado)
// Rayo de los cofres ([exterior, medio, núcleo]) y su alto (px): llega por encima de la pantalla.
const CHEST_BEAM = { white: [0xcbd5e1, 0xf1f5f9, 0xffffff], gold: [0xf59e0b, 0xfacc15, 0xfef9c3], height: 620 };
const CHEST_REFRESH = 0.25; // cada cuánto se mira si un cofre pasa a ser dorado (refreshChestKinds)
const GEM_MERGE_MIN = 5;
const GEM_MERGE_VIEW_PAD = 80;
const GEM_SCREEN_MAX = 40;
const GEM_FLY_MAX = 25;

// Probabilidad de que un enemigo normal suelte chatarra (2 de valor). Va en su propia franja,
// detrás de la gema de XP (que sigue saliendo el 77 % de las veces): el resto de las veces, nada.
// Antes era un 22,8 % y se ganaban más de 1.500 por turno; la expendedora entera cuesta 5.335.
const XP_DROP_UNTIL = 0.772;
// 0,02 (antes 0,09, 7/12/2026): con las oleadas nuevas hay ~10 veces más bajas y una noche completa
// llegó a dar 4.446 de chatarra.
// 0,012 (15/12/2026, antes 0,02): en Vampire Survivors los enemigos casi no sueltan monedas (salen de las
// fuentes de luz y los cofres).
const SCRAP_DROP_CHANCE = 0.012;

// Objetos que sueltan los enemigos normales: probabilidad por baja (× Suerte) y espera mínima (s de
// turno) entre dos del mismo tipo. La espera es lo que evita la lluvia de objetos al final (~19 bajas/s
// en la noche: caía uno cada 1,7 s con la Suerte al máximo). La probabilidad es la de siempre: bajarla
// (÷4) dejaba el principio sin bombas, imanes ni botiquines y sin mejoras se moría mucho antes (7/12/2026).
const ITEM_DROPS = [
  // VACÍO desde el 15/12/2026: como en Vampire Survivors, los objetos (botiquín, ZDRINK, imán, bomba, trébol)
  // salen de los objetos rompibles del mapa (data/breakables.js), no de los enemigos. Se deja la lista por si
  // se quiere volver a dar alguno: { type, tex, chance (× Suerte), every (s entre dos del mismo tipo) }.
  // (Lo último que tuvo: botiquín 1 % cada 10 s, imán 0,3 % cada 45 s, ZDRINK la mitad cada 45 s y bomba
  // 0,06 % cada 45 s.)
];

export const CombatMethods = {
  // opts.noCrit: daño que nunca es crítico (bomba, onda de Revivir).
  // opts.source: quién hace el daño, para el informe del turno (id del arma, 'bomb', 'revive'...).
  //   Sin él, el arma que se está actualizando (this._dmgSource, ver updatePlayerWeapons).
  damageEnemy(enemy, dmg, opts = {}) {
    if (!enemy.active) return;
    const eData = enemy.getData('enemy');
    if (!eData) return;
    // Objeto rompible del mapa (systems/breakables.js): cualquier golpe lo rompe.
    if (eData.isBreakable) { this.breakBreakable(enemy); return; }
    // Jefe saliendo por la puerta roja (systems/shiftBosses.js): aún no se le puede dañar.
    if (eData.entranceT > 0) return;
    // La Seta Madre enterrada (systems/shiftBosses.js, 'burrow'): tampoco.
    if (eData.burrowT > 0) return;
    // Golpe crítico: un único sitio para todas las armas.
    let isCrit = false;
    if (!opts.noCrit) {
      const st = this.player.getData('stats');
      if (st && st.critChance > 0 && Math.random() < st.critChance) {
        dmg = Math.round(dmg * (st.critMult || 2));
        isCrit = true;
      }
    }
    // Escudo temporal (p. ej. la sobrecarga del Operador Corrupto).
    if (eData.damageTakenMult != null) dmg = Math.max(1, Math.round(dmg * eData.damageTakenMult));
    // Desconectado por el Apagón General (weapons/commLoss.js): recibe más daño mientras dura.
    if (eData.vulnT > 0 && eData.vulnMult) dmg = Math.round(dmg * eData.vulnMult);
    // 🎯 Especialista (solo con el arma inicial al máximo, systems/pressure.js).
    if (this._specialistMult > 1) dmg = Math.round(dmg * this._specialistMult);
    // 📞 Premio de la llamada de Alfonsillo (systems/eventCall.js).
    if (this._callBuff) dmg = Math.round(dmg * this.getCallBuffMult('damageMult'));
    const source = opts.source || this._dmgSource || 'other';
    this.reportDamageDealt(source, dmg, eData.hp, isCrit, eData);
    eData.hp -= dmg;

    if (eData.isBoss) {
      this.lastHitBossSprite = enemy;
    }

    // Parpadeo blanco de 70 ms. El fin lo gestiona updateEnemies() con eData.hitFlashTimer
    // (antes se creaba un temporizador nuevo por cada golpe).
    if (!(eData.hitFlashTimer > 0)) {
      if (typeof enemy.setTintMode === 'function' && Phaser.TintModes && Phaser.TintModes.FILL !== undefined) {
        enemy.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      } else {
        enemy.setTint(0xffffff);
      }
    }
    eData.hitFlashTimer = 0.07;

    AudioSys.hit();
    if (isCrit) {
      this.addDamageNumber(enemy.x, enemy.y - 20, `${dmg}!`, '#facc15'); // crítico: amarillo con contorno negro
    } else {
      this.addDamageNumber(enemy.x, enemy.y - 16, `${dmg}`, '#ffffff'); // normal: blanco con contorno negro
    }

    if (eData.hp <= 0) {
      const wasCorruptOperator = Boolean(eData.isCorruptOperator);
      // Dúo final (Director de UNION y su esbirro): ¿queda el otro?
      const duoLeft = Boolean(eData.isSupremeBoss) && this.isDuoPartnerAlive(eData);
      if (this.lastHitBossSprite === enemy) {
        this.lastHitBossSprite = null;
      }

      this.kills++;
      this.reportKill(source, eData);
      // Frenesí (solo personajes que lo tienen): cada baja llena la barra.
      if (this.frenzyCfg) this.addFrenzy(this.frenzyCfg.perKill);
      // Alzar caídos (el Responsable de Sala): la baja puede levantarse como esqueleto aliado.
      if (this.raiseDeadCfg) this.tryRaiseDead(enemy, eData);
      // ¡ASSEMBLE! (el Responsable de Sala): cada baja llena su barra.
      if (this.assembleCfg) this.addAssemble(this.assembleCfg.perKill);
      // Contagio (PCI): si moría ardiendo, el fuego salta a los de al lado (weapons/pci.js).
      if (eData.burnT > 0) spreadPciFire(this, enemy);
      // Setilla azul: al morir deja su nube violeta (frena).
      if (eData.kamikaze) this.spawnSporeCloud?.(enemy.x, enemy.y + 6, eData.kamikaze.cloud, 'blue');
      track('kill', {
        type: eData.type,
        golden: eData.isGolden,
        boss: eData.isBoss,
        tolcrapFast: Boolean(eData.isTolcrap) && this.elapsedTime - (eData.spawnedAt || 0) <= 40,
        corrupt: wasCorruptOperator,
        // Logros ocultos: El Anaconda sin que te toque la Meadita y jefe final sin recibir daño.
        anacondaClean: eData.shiftBoss === 'anaconda' && !eData.peeHit,
        bossNoHit: Boolean(eData.isSupremeBoss) && !duoLeft && this._finalBossClean === true
      });
      if (eData.isBoss) this.bossKills++;
      this.score += eData.xp * 20;
      AudioSys.kill();

      // El Operador no te devuelve al mapa: deja un cofre en la sala (ver corruptOperator.js).
      if (wasCorruptOperator && this.inCraDimension) {
        const { x, y, flipX } = enemy;
        const texKey = enemy.texture.key;
        const frameName = enemy.frame.name;
        enemy.destroy();
        this.onCorruptOperatorDefeated(x, y, texKey, frameName, flipX);
        return;
      }

      if (eData.isInspector) {
        const bx = enemy.x;
        const by = enemy.y;
        const bh = enemy.displayHeight;
        enemy.destroy();
        this.onInspectorDefeated(bx, by, bh);
        return;
      }

      // El primero del dúo que cae: sin cofre ni victoria; el otro se empodera.
      if (duoLeft) {
        const bx = enemy.x;
        const by = enemy.y;
        enemy.destroy();
        this.onDuoBossDefeated(bx, by, eData);
        return;
      }

      if (eData.isSupremeBoss) {
        const bx = enemy.x;
        const by = enemy.y;
        const text = eData.victoryText;
        enemy.destroy();
        this.onSupremeBossDefeated(bx, by, text);
        return;
      }

      if (eData.isBoss) {
        // (El Coloso Supremo ya ha salido arriba con onSupremeBossDefeated.)
        const chestScrap = Phaser.Math.Between(12, 18);
        this.spawnBossLootChest(enemy.x, enemy.y, chestScrap);

        const xpDrop = this.rollXpTierDrop(eData);
        this.spawnXpGem(enemy.x - 22, enemy.y + 8, xpDrop);
      } else if (eData.isGolden) {
        this.dropGoldenEnemyLoot(enemy, eData);
      } else if (eData.isElite) {
        // Élite morado: siempre su gema ROJA (data/enemies.js → ELITE.xpMult).
        this.spawnXpGem(enemy.x, enemy.y, this.rollXpTierDrop(eData));
      } else {
        // Objetos (ITEM_DROPS): la Suerte amplía su probabilidad (la de chatarra no cambia). Si al
        // tipo que toca aún le queda espera, suelta una gema de XP en su lugar.
        const luck = this.player.getData('stats')?.luck || 1;
        const r = Math.random();
        let item = null;
        let acc = 0;
        for (const it of ITEM_DROPS) {
          acc += it.chance * luck;
          if (r < acc) { item = it; break; }
        }
        const lastAt = this._itemDropAt || (this._itemDropAt = {});
        if (item && this.elapsedTime - (lastAt[item.type] ?? -999) >= item.every) {
          lastAt[item.type] = this.elapsedTime;
          const drop = this.gems.create(enemy.x, enemy.y, item.tex).setDepth(getWorldEntityDepth(enemy.y, -5));
          drop.setData('gem', { type: item.type, value: 0 });
        } else if (r < XP_DROP_UNTIL) {
          this.spawnXpGem(enemy.x, enemy.y, this.rollXpTierDrop(eData));
        } else if (r < XP_DROP_UNTIL + SCRAP_DROP_CHANCE) {
          const chapaTex = this.resolveCustomOrFallbackTexture('chapa', 'chapa_fallback');
          const scrap = this.gems.create(enemy.x, enemy.y, chapaTex)
            .setDepth(getWorldEntityDepth(enemy.y, -5))
            .setDisplaySize(16, 16);
          scrap.setData('gem', {
            type: 'scrap_chapa',
            value: 2,
            source: 'enemies'
          });
        }
      }

      // Se desintegra en píxeles (systems/deathFx.js). Los jefes no: su dibujo es una marioneta aparte.
      if (!eData.isBoss) this.spawnDeathFx(enemy, eData.isElite ? { colors: ELITE_DEATH_COLORS } : undefined);
      enemy.destroy();
    }
  },

  // Setilla azul que revienta contra ti: nube violeta, píxeles y desaparece SIN dar nada (ni baja ni XP).
  popKamikaze(enemy, eData) {
    if (!enemy || !enemy.active) return;
    this.spawnSporeCloud?.(enemy.x, enemy.y + 6, eData.kamikaze?.cloud || 1, 'blue');
    this.burstPixels?.(enemy.x, enemy.y, [0xa855f7, 0x818cf8, 0xe9d5ff], { speed: [60, 140], up: 40, life: [0.3, 0.55], size: [2, 3] }, 12);
    AudioSys.voceoPulse();
    eData.hp = 0;
    enemy.destroy();
  },

  // Cofres de jefe que hay en el suelo (también los de evolución).
  countChestsOnGround() {
    let n = 0;
    const gems = this.gems.getChildren();
    for (let i = 0; i < gems.length; i++) {
      const gd = gems[i].active && gems[i].getData('gem');
      if (gd && gd.type === 'boss_chest' && !gd.noEvo) n++; // los que pueden traer evolución
    }
    return n;
  },

  // Botín del enemigo dorado: una gema roja de XP y 3 chapas (6 de chatarra), con un estallido dorado.
  // Siempre suelta además un cofre (11/12/2026, como los élites de Vampire Survivors): de evolución si
  // hay una lista (y no hay ya un cofre esperando para ella); si no, uno normal (chatarra y vida).
  dropGoldenEnemyLoot(enemy, eData) {
    const x = enemy.x;
    const y = enemy.y;
    const st = this.player.getData('stats');
    // Como los jefecillos de VS (15/12/2026): en el primer tercio del turno el cofre no trae evolución, y
    // cura menos que el de un jefe (salen muchos más dorados: data/goldenEnemies.js → GOLDEN_CHEST).
    const early = this.elapsedTime < (this.shift?.bossAt || 720) * GOLDEN_CHEST.evoFrom;
    if (!early && getReadyEvolutions(st).length > this.countChestsOnGround()) {
      this.spawnBossLootChest(x + 20, y - 6, 6, { healPct: GOLDEN_CHEST.healPct });
      this.addFloatingText(x, y - 46, '🧬 ¡COFRE DE EVOLUCIÓN!', '#e879f9');
    } else {
      this.spawnBossLootChest(x + 20, y - 6, 10, { healPct: GOLDEN_CHEST.healPct, noEvo: early });
      this.addFloatingText(x, y - 46, '🎁 ¡COFRE!', '#facc15');
    }
    this.spawnXpGem(x, y, { tier: 'red', scale: 1.35, value: getXpValueByTier('red', eData.xp) });

    const chapaTex = this.resolveCustomOrFallbackTexture('chapa', 'chapa_fallback');
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + Math.random() * 0.6;
      const sx = x + Math.cos(a) * 18;
      const sy = y + Math.sin(a) * 14;
      const scrap = this.gems.create(sx, sy, chapaTex)
        .setDepth(getWorldEntityDepth(sy, -5))
        .setDisplaySize(16, 16);
      scrap.setData('gem', { type: 'scrap_chapa', value: 2, source: 'golden' });
    }

    const ring = this.add.circle(x, y, 10, 0xfacc15, 0.35)
      .setStrokeStyle(3, 0xfef08a, 0.95)
      .setDepth(getWorldEntityDepth(y, 20));
    this.tweens.add({
      targets: ring,
      scale: 5,
      alpha: 0,
      duration: 420,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy()
    });
    AudioSys.chestPickup();
  },

  // Quita el parpadeo blanco y vuelve al tinte propio del enemigo (p. ej. élite rojo de la 3ª horda).
  // QUEMADURA (Señal PCI, weapons/pci.js): el enemigo recibe `dmg` cada PCI.burnEvery s durante
  // `seconds` s (los tics los hace updateEnemies). Si ya ardía, se renueva el tiempo y se queda el
  // daño mayor: no se acumula.
  igniteEnemy(enemy, dmg, seconds) {
    const eData = enemy?.getData('enemy');
    if (!eData || eData.hp <= 0) return;
    if (!(eData.burnT > 0)) eData.burnTick = 0.5;
    eData.burnT = Math.max(eData.burnT || 0, seconds);
    eData.burnDmg = Math.max(eData.burnDmg || 0, dmg); // burnDmg vuelve a 0 al apagarse
  },

  restoreEnemyTint(enemy) {
    if (!enemy || !enemy.active) return;
    enemy.clearTint();
    const eData = enemy.getData('enemy');
    if (eData && eData.baseTint != null) enemy.setTint(eData.baseTint);
  },

  // Punto único para todo el daño que recibe el jugador: invulnerabilidad, reducción de daño,
  // feedback (temblor, sonido, texto) y muerte / expulsión de la sala CRA.
  damagePlayer(rawDamage, opts = {}) {
    if (this.gameState !== 'PLAYING') return false;
    if (this._debugGod) return false; // menú de pruebas (?debug=1, tecla M): invulnerable
    const st = this.player.getData('stats');
    if (!st || st.invulnTimer > 0) return false;
    // Desodorante (pasiva, systems/deodorant.js): la burbuja para el golpe si le queda carga.
    if (this.tryDeodorantBlock(st, opts)) return false;
    // opts.dot: daño continuo (veneno de las setas, systems/spores.js): no da invulnerabilidad, ni
    // tiembla la cámara, ni suena el golpe, ni llena el Frenesí.
    const dot = Boolean(opts.dot);

    // Parte "Fichaje pendiente" del Inspector: +25 % de daño recibido.
    // Puesto fijo (el Técnico, quieto): menos daño recibido (systems/standStill.js).
    // Dificultad según la tienda: más daño cuanto más tienes comprado (systems/pressure.js → getShopMult).
    const dmg = Math.round(getReducedDamage(st, rawDamage * this.getShopMult('damage')) * getParteMult(st, 'damageTakenMult') * this.getStandStillMult(st, 'damageTakenMult'));
    st.hp -= dmg;
    if (dmg > 0) this._finalBossClean = false; // logro oculto "Jefe sin rasguños"
    // HIT_INVULN s sin recibir otro golpe. No para el drenaje del contacto (systems/contactDrain.js).
    if (!dot) st.invulnTimer = HIT_INVULN;
    // Frenesí: cada golpe recibido llena la barra.
    if (this.frenzyCfg && !dot) this.addFrenzy(this.frenzyCfg.perHit);
    track('hit'); // el veneno también cuenta como daño recibido (logros sin daño)
    // Informe del turno: daño por origen (opts.source; sin él, ataques especiales de los jefes).
    this.addReportDamage(opts.source || 'Ataques de jefes', dmg);
    if (!dot) {
      this.cameras.main.shake(150, opts.shakeIntensity ?? 0.01);
      AudioSys.hurt();
      st.hurtFlashT = 0.09; // destello blanco del personaje (SurvivorScene.updatePlayer)
      this.spawnBloodFx(this.player.x, this.player.y, true);
    }
    this.addFloatingText(this.player.x, this.player.y - 22, `-${dmg}`, opts.color || '#ef4444');

    if (st.hp <= 0) this.handlePlayerDeath(st);
    return dmg; // daño aplicado (>= 1): sirve como true y para el informe del turno
  },

  // Vida a 0 (golpe o contacto): expulsión de la sala CRA, Protocolo Lázaro o fin de la partida.
  handlePlayerDeath(st) {
    if (st.hp <= 0) {
      if (this.inCraDimension) {
        // Recién entrado (dimensionTransitionLock, 250 ms) no se puede salir todavía: se queda con 1 PS
        // en vez de seguir jugando con la vida a 0. El siguiente golpe ya le expulsa.
        if (this.dimensionTransitionLock) st.hp = 1;
        else this.exitCraDimension(false);
      } else if ((st.revives || 0) > 0) {
        this.revivePlayer(st);
      } else {
        st.hp = 0;
        this.endGame();
      }
    }
  },

  // Protocolo Lázaro: vuelve con el 50 % de la vida, 2 s de invulnerabilidad y una onda expansiva
  // que daña y aparta a los enemigos cercanos y destruye los proyectiles enemigos de la zona.
  revivePlayer(st) {
    st.revives = Math.max(0, (st.revives || 0) - 1);
    track('revive');
    st.hp = Math.max(1, Math.round(st.maxHp * 0.5));
    st.invulnTimer = 2;

    const px = this.player.x;
    const py = this.player.y;
    const radius = 150;
    const radiusSq = radius * radius;
    const push = 70;
    const waveDamage = Math.round(120 * (1 + this.elapsedTime / 240));

    [...this.enemies.getChildren()].forEach(enemy => {
      if (!enemy || !enemy.active) return;
      const eData = enemy.getData('enemy');
      if (!eData) return;
      const dx = enemy.x - px;
      const dy = enemy.y - py;
      const dsq = dx * dx + dy * dy;
      if (dsq > radiusSq) return;
      const dist = Math.sqrt(dsq) || 1;
      enemy.x += (dx / dist) * push;
      enemy.y += (dy / dist) * push;
      this.damageEnemy(enemy, eData.isBoss ? Math.round(waveDamage * 0.55) : waveDamage, { noCrit: true, source: 'revive' });
    });
    // damageEnemy puede haber terminado el nivel (Coloso) y vaciado los grupos: se recorre una copia.
    [...this.enemyProjectiles.getChildren()].forEach(p => {
      if (p && p.active && (p.x - px) ** 2 + (p.y - py) ** 2 <= radiusSq) this.releaseProjectile(p);
    });

    // Efectos: destello, temblor, anillo que se expande y texto.
    this.cameras.main.flash(320, 244, 114, 182, false);
    this.cameras.main.shake(220, 0.014);
    AudioSys.fusionUnlock();
    const ring = this.add.graphics().setDepth(getWorldEntityDepth(py, 11500));
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 480,
      ease: 'Cubic.easeOut',
      onUpdate: (tw) => {
        if (!ring || !ring.scene) return;
        const t = tw.getValue();
        ring.clear();
        ring.fillStyle(0xf472b6, 0.18 * (1 - t));
        ring.fillCircle(px, py, radius * t);
        ring.lineStyle(4 * (1 - t * 0.6), 0xf472b6, 1 - t);
        ring.strokeCircle(px, py, radius * t);
        ring.lineStyle(2, 0xfce7f3, (1 - t) * 0.85);
        ring.strokeCircle(px, py, radius * t * 0.65);
      },
      onComplete: () => { if (ring) ring.destroy(); }
    });
    this.addFloatingText(px, py - 30, `💖 ¡REVIVIDO! (quedan ${st.revives})`, '#f472b6');
  },

  onPlayerHit(player, enemy) {
    const eData = enemy.getData('enemy');
    if (!eData) return;
    if (eData.burrowT > 0) return; // La Seta Madre enterrada no te toca
    // Tolcrap girando de eje (o recién girado): no quita vida, te aparta (ver TOLCRAP_TURN en bosses.js).
    if (eData.isTolcrap && eData.turnGrace > 0) {
      const st = player.getData('stats');
      if (st && !(st.knockback && st.knockback.t > 0)) {
        const dx = player.x - enemy.x;
        const dy = player.y - enemy.y;
        const len = Math.hypot(dx, dy) || 1;
        st.knockback = { vx: (dx / len) * TOLCRAP_PUSH.speed, vy: (dy / len) * TOLCRAP_PUSH.speed, t: TOLCRAP_PUSH.time };
      }
      return;
    }
    const damage = eData.damage;
    const source = this.getDamageSourceLabel(eData);
    // La estampida de ¡EVACUACIÓN! y las serpientes del Anaconda te arrollan: golpe entero (hay que esquivarlas).
    if (eData.isStampede || eData.anacondaSnake) {
      const hit = this.damagePlayer(damage, { source, from: { x: enemy.x, y: enemy.y } });
      // Logro "Simulacro superado": la estampida de ¡EVACUACIÓN! te ha tocado.
      if (hit && eData.isStampede && !eData.anacondaSnake) track('stampede_hit');
      return;
    }
    // El resto: mientras te toca, te va drenando la vida (systems/contactDrain.js).
    if (this.gameState === 'PLAYING') this.registerContact(enemy, eData, damage, source);
  },

  onEnemyProjectileHit(player, saw) {
    if (this.gameState !== 'PLAYING' || !saw || !saw.active) return;
    const st = player.getData('stats');
    const pData = saw.getData('enemyProj');
    if (!st || !pData) return;

    // De dónde venía (para el contragolpe del Sexto Sentido): hacia atrás en su trayectoria.
    const from = saw.body ? { x: saw.x - saw.body.velocity.x, y: saw.y - saw.body.velocity.y } : null;
    this.releaseProjectile(saw);
    const hit = this.damagePlayer(pData.damage || 18, { shakeIntensity: 0.012, source: pData.parte ? 'Partes de Chicote' : (pData.source || 'Proyectiles'), from });
    // Hojas del Inspector: además del daño, te ponen un parte.
    if (hit && pData.parte && this.gameState === 'PLAYING') this.applyRandomParte(st);
    // Cartas del Despido masivo: además, te dejan muy lento un rato.
    if (hit && pData.slow && this.gameState === 'PLAYING') this.applyLayoffSlow(pData.slow);
    // Barro de las caquitas: te tapa la vista un momento (systems/mud.js).
    if (hit && pData.mud && this.gameState === 'PLAYING') this.applyMudBlind(pData.mud);
  },

  // Gema de XP en (x, y): drop = { tier: 'yellow'|'blue'|'red', scale, value } (rollXpTierDrop).
  // Textura de su color (js/textures.js → xp_gem_*), algo más grande que el dibujo (XP_GEM_SCALE).
  // phase: desfase de su bote y su halo (drawGemFx), para que no latan todas a la vez.
  spawnXpGem(x, y, drop) {
    const gem = this.gems.create(x, y, `xp_gem_${drop.tier}`)
      .setDepth(getWorldEntityDepth(y, -5))
      .setScale((drop.scale || 1) * XP_GEM_SCALE);
    gem.setData('gem', { type: 'xp_tier', tier: drop.tier, value: drop.value, phase: Math.random() * Math.PI * 2 });
    return gem;
  },

  // Halo que late bajo cada gema de XP, bote suave y alguna chispita (solo las que se ven). Una sola
  // capa de dibujo para todas (puede haber cientos), y el bote mueve el dibujo, no la gema (setOrigin).
  drawGemFx(gem, gData, now, view) {
    if (gem.x < view.x - 20 || gem.x > view.right + 20 || gem.y < view.y - 20 || gem.y > view.bottom + 20) return;
    const g = this._gemFxGfx;
    // La chatarra no guarda desfase: se saca de su posición (siempre el mismo para cada pieza).
    const ph = gData.phase ?? ((gem.x * 0.37 + gem.y * 0.11) % (Math.PI * 2));
    const s = Math.sin(now * 3.2 + ph);
    gem.setOrigin(0.5, 0.5 + s * 0.09);
    const isScrap = gData.type === 'scrap_chapa';
    const col = isScrap ? XP_GEM_GLOW.scrap : (XP_GEM_GLOW[gData.tier] || XP_GEM_GLOW.yellow);
    const w = gem.displayWidth * (1.15 + 0.25 * (0.5 + 0.5 * Math.sin(now * 4.4 + ph)));
    g.fillStyle(col, 0.22 + 0.16 * (0.5 + 0.5 * s));
    g.fillEllipse(gem.x, gem.y + gem.displayHeight * 0.48, w, w * 0.34);
    // Chispita de vez en cuando (más a menudo cuanto más vale la gema)
    const every = isScrap ? 1.6 : (gData.tier === 'red' ? 0.9 : (gData.tier === 'blue' ? 1.3 : 2));
    const k = ((now + ph) % every) / every;
    if (k < 0.16) {
      const a = ph * 7 + Math.floor((now + ph) / every);
      const r = gem.displayWidth * 0.6 + k * 30;
      g.fillStyle(0xffffff, 1 - k / 0.16);
      g.fillRect(gem.x + Math.cos(a) * r - 1, gem.y - 4 + Math.sin(a) * r * 0.6 - 1, 2, 2);
    }
  },

  rollXpTierDrop(eData) {
    const t = this.elapsedTime || 0;
    const st = this.player ? this.player.getData('stats') : null;
    const lvl = st ? (Number(st.level) || 1) : 1;

    if (eData.isBoss) {
      const bossTier = t < 120 ? 'yellow' : ((lvl >= 8 || t >= 240) ? 'red' : 'blue');
      const bossTint = bossTier === 'red' ? 0xef4444 : (bossTier === 'blue' ? 0x38bdf8 : 0xfacc15);
      return { tier: bossTier, tint: bossTint, scale: 1.35, value: getXpValueByTier(bossTier, eData.xp) };
    }

    // Como en Vampire Survivors (15/12/2026): el color lo decide el enemigo, sin azar ni Suerte.
    //   amarilla: los débiles (XP base < XP_GEM.blueFrom) · azul: los duros · roja: élites morados (aquí),
    //   dorados, jefes y pilas de gemas juntadas fuera de pantalla.
    // Valor = el de su tipo (getXpValueByTier) × XP_GEM.mult, para que la XP de un turno quede como antes
    // (cuando cualquier enemigo podía soltar azul ×2 o roja ×4,2 al azar).
    const value = Math.max(1, Math.round(getXpValueByTier('yellow', eData.xp) * XP_GEM.mult));
    if (eData.isElite) return { tier: 'red', tint: 0xef4444, scale: 1.25, value: value * ELITE.xpMult };
    if ((eData.xp || 0) >= XP_GEM.blueFrom) return { tier: 'blue', tint: 0x38bdf8, scale: 1.1, value };
    return { tier: 'yellow', tint: 0xfacc15, scale: 1, value };
  },

  onCollectGem(player, gem) {
    if (this.gameState !== 'PLAYING' || !gem.active) return;
    const st = player.getData('stats');
    const gData = gem.getData('gem');
    if (!st || !gData) return;

    // Cofre del Operador Corrupto: no se puede coger mientras cae.
    if (gData.type === 'corrupt_chest') {
      if (!gData.ready) return;
      gem.destroy();
      this.openCorruptRewardChest(gem.x, gem.y);
      return;
    }

    gem.destroy();

    if (gData.type === 'boss_chest') {
      if (gData.beamTween) gData.beamTween.stop();
      if (gData.beamGfx) gData.beamGfx.destroy();
      const amount = Math.max(1, Number(gData.value) || 10);
      const healAmount = Math.max(10, Math.round(st.maxHp * (gData.healPct ?? 0.25)));
      st.hp = Math.min(st.maxHp, st.hp + healAmount);
      this.addRunChapas(amount, 'chests');
      this.score += amount * 35;
      AudioSys.chestPickup();
      this.cameras.main.flash(240, 250, 204, 21, false);
      this.cameras.main.shake(140, 0.008);
      this.playChestRewardCelebration(gem.x, gem.y, amount, healAmount);
      // Momento cofre: el cofre dorado entrega una evolución lista (una por cofre).
      if (gData.gold) this.grantReadyEvolution();
    } else if (gData.type === 'scrap_chapa') {
      const amount = Math.max(1, Number(gData.value) || 1);
      this.addRunChapas(amount, gData.source || 'enemies');
      this.score += amount * 25;
      AudioSys.scrapPickup();
      this.addFloatingText(player.x, player.y - 18, `+${amount} CHATARRA`, '#fde047');
    } else if (gData.type === 'zdrink') {
      this.activateZdrink(st);
    } else if (gData.type === 'bomb_drop') {
      this.detonateBombDrop();
    } else if (gData.type === 'clover') {
      // Trébol (objetos rompibles, data/breakables.js): +Suerte para el resto de la partida.
      st.luck = Number(((st.luck || 1) + CLOVER_LUCK).toFixed(2));
      AudioSys.pickup();
      this.addFloatingText(player.x, player.y - 22, `🍀 +${Math.round(CLOVER_LUCK * 100)} % SUERTE`, '#4ade80');
    } else if (gData.type === 'magnet_drop') {
      this.gems.getChildren().forEach(otherGem => {
        if (!otherGem || !otherGem.active) return;
        const ogData = otherGem.getData('gem');
        if (!ogData || ogData.isChest) return;
        ogData.magnetPulled = true;
      });
      AudioSys.magnetPickup();
      this.addFloatingText(player.x, player.y - 20, '¡IMÁN ACTIVADO!', '#38bdf8');
    } else if (gData.type === 'xp_pile') {
      // La XP de la pila ya lleva aplicado el multiplicador de XP (se calculó al juntarla).
      AudioSys.pickup();
      const gainedXp = Math.max(1, Math.round((gData.value || 0) * getParteMult(st, 'xpMult') * this.getCallBuffMult('xpMult')));
      this.score += gainedXp * 10;
      this.addFloatingText(player.x, player.y - 20, `+${gainedXp} XP (PILA x${gData.count || 0})`, '#facc15');
      this.addXp(gainedXp);
    } else if (gData.type === 'medkit') {
      this.clearPartes(st); // el botiquín anula los partes del Inspector
      this.curePoison(); // y el veneno de las setas (systems/spores.js)
      AudioSys.pickup();
      st.hp = Math.min(st.maxHp, st.hp + 30); // 30 (antes 25; como el pollo de VS), que salen menos
      this.addFloatingText(player.x, player.y - 18, '+25 PS', '#4ade80');
    } else {
      AudioSys.pickup();
      const gainedXp = Math.max(1, Math.round((gData.value || 5) * (st.xpValueMult || 1) * getParteMult(st, 'xpMult') * this.getCallBuffMult('xpMult')));
      this.score += gainedXp * 10;
      if (gData.tier === 'red') {
        this.addFloatingText(player.x, player.y - 20, `+${gainedXp} XP ROJA!`, '#f87171');
      } else if (gData.tier === 'blue') {
        this.addFloatingText(player.x, player.y - 16, `+${gainedXp} XP`, '#38bdf8');
      }
      this.addXp(gainedXp);
    }
  },

  // ZDRINK: más velocidad y cadencia durante ZDRINK.duration s (otro bote reinicia el tiempo).
  activateZdrink(st) {
    st.zdrinkTimer = ZDRINK.duration;
    AudioSys.zdrink();
    const px = this.player.x;
    const py = this.player.y;
    this.addFloatingText(px, py - 30, '⚡ ZDRINK! ⚡', '#e879f9');
    this.addFloatingText(px, py - 16, `+VELOCIDAD +CADENCIA (${ZDRINK.duration}s)`, '#22d3ee');
    // Anillos de colores
    const ring = this.add.graphics().setDepth(getWorldEntityDepth(py, 11500));
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 480,
      ease: 'Cubic.easeOut',
      onUpdate: (tw) => {
        if (!ring || !ring.scene) return;
        const t = tw.getValue();
        ring.clear();
        ring.lineStyle(4 * (1 - t * 0.6), 0xe879f9, 1 - t);
        ring.strokeCircle(this.player.x, this.player.y, 12 + t * 70);
        ring.lineStyle(3 * (1 - t * 0.6), 0x22d3ee, 1 - t);
        ring.strokeCircle(this.player.x, this.player.y, 6 + t * 50);
        ring.lineStyle(2, 0xa3e635, (1 - t) * 0.9);
        ring.strokeCircle(this.player.x, this.player.y, 2 + t * 32);
      },
      onComplete: () => ring.destroy()
    });
  },

  // Cuenta atrás de ZDRINK y estela de colores del jugador mientras dura (desde updatePlayer).
  updateZdrink(st, dt, isMoving) {
    if (!(st.zdrinkTimer > 0)) return;
    st.zdrinkTimer -= dt;
    if (st.zdrinkTimer <= 0) {
      st.zdrinkTimer = 0;
      AudioSys.zdrinkEnd();
      this.addFloatingText(this.player.x, this.player.y - 22, 'ZDRINK agotado', '#94a3b8');
      return;
    }
    if (!isMoving) return;
    this._zdrinkTrailT = (this._zdrinkTrailT || 0) - dt;
    if (this._zdrinkTrailT > 0) return;
    this._zdrinkTrailT = 0.05;
    const colors = [0xe879f9, 0x22d3ee, 0xa3e635];
    this._zdrinkTrailIdx = ((this._zdrinkTrailIdx || 0) + 1) % colors.length;
    const p = this.player;
    const ghost = this.add.image(p.x, p.y, p.texture.key, p.frame.name)
      .setFlipX(p.flipX)
      .setAlpha(0.45)
      .setDepth(p.depth - 1)
      .setTint(colors[this._zdrinkTrailIdx]);
    if (typeof ghost.setTintMode === 'function' && Phaser.TintModes && Phaser.TintModes.FILL !== undefined) {
      ghost.setTintMode(Phaser.TintModes.FILL);
    }
    this.tweens.add({ targets: ghost, alpha: 0, duration: 260, onComplete: () => ghost.destroy() });
  },

  // opts.noEvo: cofre que nunca trae evolución (dorados del primer tercio del turno, como los cofres de
  // bronce de VS antes del minuto 10) · opts.healPct: vida que cura (por defecto, el 25 %).
  spawnBossLootChest(x, y, scrapAmount, opts = {}) {
    const chest = this.gems.create(x, y, 'chest_wood')
      .setDepth(getWorldEntityDepth(y, 5))
      .setScale(1.15);

    this._chestSeq = (this._chestSeq || 0) + 1;
    chest.setData('gem', {
      type: 'boss_chest',
      isChest: true,
      value: scrapAmount,
      order: this._chestSeq, // los más antiguos se vuelven dorados primero
      gold: null,            // true: trae una evolución (refreshChestKinds)
      noEvo: Boolean(opts.noEvo),
      healPct: opts.healPct ?? 0.25,
      beamGfx: null,
      beamTween: null
    });
    this.refreshChestKinds();
  },

  // Cofres de MADERA (recompensa normal, rayo blanco) o DORADOS (traen una evolución, rayo dorado).
  // Con N evoluciones listas, los N cofres más antiguos del suelo son dorados; al cogerlo, solo el
  // dorado entrega la evolución. Se recalcula al soltar uno y cada 0,25 s (updateGems), por si una
  // evolución se pone lista con el cofre ya en el suelo.
  refreshChestKinds() {
    const st = this.player?.getData('stats');
    let left = st ? getReadyEvolutions(st).length : 0;
    const chests = this.gems.getChildren()
      .filter(g => g.active && g.getData('gem')?.type === 'boss_chest' && !g.getData('gem').noEvo)
      .sort((a, b) => (a.getData('gem').order || 0) - (b.getData('gem').order || 0));
    for (const chest of chests) {
      const gd = chest.getData('gem');
      const gold = left > 0;
      if (gold) left--;
      if (gd.gold === gold) continue;
      gd.gold = gold;
      chest.setTexture(gold ? 'chest_gold' : 'chest_wood');
      this.attachChestBeam(chest);
    }
  },

  // Para el tween y destruye el haz de luz de un cofre (si lo tiene).
  destroyChestBeam(gem) {
    const gd = gem && gem.getData ? gem.getData('gem') : null;
    if (!gd) return;
    if (gd.beamTween) gd.beamTween.stop();
    if (gd.beamGfx) gd.beamGfx.destroy();
    gd.beamTween = null;
    gd.beamGfx = null;
  },

  // Crea (o recrea) el haz de luz pulsante de un cofre de jefe.
  attachChestBeam(chest) {
    const gd = chest.getData('gem');
    if (!gd) return;
    this.destroyChestBeam(chest);

    const beamGfx = this.add.graphics().setDepth(getWorldEntityDepth(chest.y, 4));
    const drawBeam = (pulse) => {
      if (!beamGfx || !beamGfx.scene) return;
      beamGfx.clear();
      const cx = chest.x;
      const cy = chest.y;
      // Rayo hasta el cielo: dorado si trae evolución, blanco si es normal.
      const [outer, mid, core] = gd.gold ? CHEST_BEAM.gold : CHEST_BEAM.white;
      const H = CHEST_BEAM.height;
      beamGfx.fillStyle(outer, 0.24 + pulse * 0.14);
      beamGfx.fillEllipse(cx, cy + 8, 42 + pulse * 8, 16 + pulse * 4);
      beamGfx.lineStyle(2, mid, 0.85);
      beamGfx.strokeEllipse(cx, cy + 8, 38 + pulse * 6, 14 + pulse * 3);

      beamGfx.fillStyle(outer, 0.2 + pulse * 0.1);
      beamGfx.fillRect(cx - 11, cy - H, 22, H + 8);
      beamGfx.fillStyle(mid, 0.32 + pulse * 0.14);
      beamGfx.fillRect(cx - 5, cy - H, 10, H + 8);
      beamGfx.fillStyle(core, 0.65 + pulse * 0.2);
      beamGfx.fillRect(cx - 2, cy - H, 4, H + 8);
    };
    drawBeam(0.5);

    const beamTween = this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 650,
      yoyo: true,
      repeat: -1,
      onUpdate: (tw) => {
        if (!chest.active) {
          beamGfx.destroy();
          tw.stop();
          return;
        }
        drawBeam(tw.getValue());
      }
    });

    gd.beamGfx = beamGfx;
    gd.beamTween = beamTween;
  },

  playChestRewardCelebration(cx, cy, scrapAmount, healAmount) {
    const chapaTex = this.resolveCustomOrFallbackTexture('chapa', 'chapa_fallback');
    const visualCount = Math.min(14, Math.max(8, Math.round(scrapAmount / 2)));

    // Onda expansiva dorada
    const ring = this.add.graphics().setDepth(getWorldEntityDepth(cy, 11500));
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 520,
      ease: 'Cubic.easeOut',
      onUpdate: (tw) => {
        if (!ring || !ring.scene) return;
        const t = tw.getValue();
        ring.clear();
        ring.lineStyle(3.5 * (1 - t * 0.6), 0xfacc15, 1 - t);
        ring.strokeCircle(this.player.x, this.player.y, 16 + t * 88);
        ring.lineStyle(2, 0xfef08a, (1 - t) * 0.85);
        ring.strokeCircle(this.player.x, this.player.y, 8 + t * 56);
      },
      onComplete: () => {
        if (ring) ring.destroy();
      }
    });

    // Fuente de chapas voladoras que salen del cofre y van hacia el jugador
    for (let i = 0; i < visualCount; i++) {
      const spreadAngle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const popDist = Phaser.Math.Between(36, 78);
      const peakX = cx + Math.cos(spreadAngle) * popDist;
      const peakY = cy + Math.sin(spreadAngle) * popDist - 18;

      const coin = this.add.image(cx, cy, chapaTex)
        .setDisplaySize(18, 18)
        .setDepth(getWorldEntityDepth(cy, 11600));

      this.tweens.add({
        targets: coin,
        x: peakX,
        y: peakY,
        scale: { from: 0.7, to: 1.25 },
        duration: 240 + i * 18,
        ease: 'Back.easeOut',
        onComplete: () => {
          if (!coin || !coin.scene) return;
          this.tweens.add({
            targets: coin,
            x: this.player.x,
            y: this.player.y - 10,
            alpha: { from: 1, to: 0.2 },
            scale: 0.75,
            duration: 240,
            ease: 'Cubic.easeIn',
            onComplete: () => {
              if (coin) coin.destroy();
            }
          });
        }
      });
    }

    // Carteles escalonados de recompensa
    this.addFloatingText(this.player.x, this.player.y - 34, `🧰 ¡BOTÍN DEL COFRE! +${scrapAmount} CHATARRA`, '#facc15');
    const runId = this.runId; // si se reinicia la partida enseguida, no salen en la nueva
    this.time.delayedCall(220, () => {
      if (this.runId === runId && this.player && this.player.active) {
        this.addFloatingText(this.player.x, this.player.y - 50, `❤️ +${healAmount} PS RESTAURADOS`, '#4ade80');
      }
    });
    this.time.delayedCall(420, () => {
      if (this.runId === runId && this.player && this.player.active) {
        this.addFloatingText(this.player.x, this.player.y - 66, `⭐ +${scrapAmount * 35} PTS`, '#38bdf8');
      }
    });
  },

  // Gemas y objetos del suelo: atracción hacia el jugador (radio de recogida o imán) y recogida.
  // Sustituye a la física de Arcade con el mismo comportamiento:
  //  · Se mueven a 230 px/s (410 con imán) hacia el jugador, igual que con setVelocity.
  //  · Se recogen cuando el círculo de colisión del jugador (radio 12) toca la caja de la gema,
  //    la misma prueba que hacía Arcade (punto más cercano de la caja dentro del círculo).
  updateGems(st, dt) {
    this._chestRefreshT = (this._chestRefreshT ?? 0) - dt;
    if (this._chestRefreshT <= 0) {
      this._chestRefreshT = CHEST_REFRESH;
      this.refreshChestKinds();
    }
    this._gemMergeTimer = (this._gemMergeTimer ?? GEM_MERGE_INTERVAL) - dt;
    if (this._gemMergeTimer <= 0) {
      this._gemMergeTimer = GEM_MERGE_INTERVAL;
      this.mergeOffscreenGems(st);
    }

    const player = this.player;
    const pb = player.body;
    // Centro y radio del círculo de colisión del jugador, calculados desde el sprite.
    const pcx = player.x + player.scaleX * (pb.offset.x - player.displayOriginX) + pb.halfWidth;
    const pcy = player.y + player.scaleY * (pb.offset.y - player.displayOriginY) + pb.halfHeight;
    const pr = pb.halfWidth;
    const prSq = pr * pr;

    const px = player.x;
    const py = player.y;
    // 🧲 Premio de la llamada de Alfonsillo: el imán llega más lejos.
    const range = st.pickupRange * this.getCallBuffMult('magnetMult');
    const rangeSq = range * range;
    const gems = this.gems.getChildren();
    const touched = this._touchedGems || (this._touchedGems = []);
    touched.length = 0;
    // Halos y chispitas de las gemas de XP (drawGemFx): capa del suelo, bajo las gemas.
    if (!this._gemFxGfx || !this._gemFxGfx.scene) this._gemFxGfx = this.add.graphics().setDepth(WORLD_BASE_DEPTH - 2);
    this._gemFxGfx.clear().setVisible(!this.inCraDimension);
    const gemNow = this.time.now / 1000;
    const gemView = this.cameras.main.worldView;

    for (let i = 0; i < gems.length; i++) {
      const gem = gems[i];
      if (!gem.active) continue;
      const gData = gem.getData('gem');
      // Los cofres no se atraen hacia el jugador: hay que ir a por ellos.
      if (gData && gData.isChest) {
        setDepthIfChanged(gem, getWorldEntityDepth(gem.y, 5));
        if (gData.beamGfx) setDepthIfChanged(gData.beamGfx, getWorldEntityDepth(gem.y, 4));
      } else {
        const dx = px - gem.x;
        const dy = py - gem.y;
        const distSq = dx * dx + dy * dy;
        // Una gema que entra en el radio queda enganchada: ya no se escapa aunque el jugador se aleje,
        // y acelera (de 260 a 950 px/s) hasta alcanzarle. Con el imán recogido sale más rápido.
        if (gData && !gData.attracted && distSq < rangeSq) gData.attracted = true;
        if (gData && (gData.magnetPulled || gData.attracted) && distSq > 1) {
          const start = gData.magnetPulled ? 420 : 260;
          gData.pullSpeed = Math.min(950, (gData.pullSpeed || start) + 1100 * dt);
          const dist = Math.sqrt(distSq);
          const move = Math.min(dist, gData.pullSpeed * dt);
          gem.x += (dx / dist) * move;
          gem.y += (dy / dist) * move;
        }
        setDepthIfChanged(gem, getWorldEntityDepth(gem.y, -5));
        if (gData && (gData.type === 'xp_tier' || gData.type === 'scrap_chapa')) this.drawGemFx(gem, gData, gemNow, gemView);
      }

      // ¿Toca al jugador? (caja de la gema según su tamaño en pantalla, centrada en su posición)
      const hw = gem.displayWidth * 0.5;
      const hh = gem.displayHeight * 0.5;
      const qx = pcx < gem.x - hw ? gem.x - hw : (pcx > gem.x + hw ? gem.x + hw : pcx);
      const qy = pcy < gem.y - hh ? gem.y - hh : (pcy > gem.y + hh ? gem.y + hh : pcy);
      const ox = pcx - qx;
      const oy = pcy - qy;
      if (ox * ox + oy * oy <= prSq) touched.push(gem);
    }

    // Se recogen después del recorrido: recoger puede destruir gemas o crear otras (bomba).
    for (let i = 0; i < touched.length; i++) {
      if (touched[i].active) this.onCollectGem(player, touched[i]);
    }
    touched.length = 0;
  },

  // Junta gemas de XP en pilas (menos objetos que mover, comprobar y dibujar): las de fuera de la
  // pantalla en una pila de fuera, y las que sobran a la vista (más de GEM_SCREEN_MAX) en una pila
  // visible. La XP se suma al momento con el mismo redondeo que al recoger cada gema: no se pierde ni
  // se gana nada. No se tocan las gemas atraídas por el imán ni las que ya vienen hacia ti.
  mergeOffscreenGems(st) {
    const view = this.cameras.main.worldView;
    const minX = view.x - GEM_MERGE_VIEW_PAD, maxX = view.right + GEM_MERGE_VIEW_PAD;
    const minY = view.y - GEM_MERGE_VIEW_PAD, maxY = view.bottom + GEM_MERGE_VIEW_PAD;
    const gems = this.gems.getChildren();
    const offscreen = [];
    const onscreen = [];
    let pileOff = null;
    let pileOn = null;
    const inView = (o) => o.x >= view.x && o.x <= view.right && o.y >= view.y && o.y <= view.bottom;

    for (let i = 0; i < gems.length; i++) {
      const gem = gems[i];
      if (!gem.active) continue;
      const gd = gem.getData('gem');
      if (!gd) continue;
      if (gd.type === 'xp_pile') {
        if (inView(gem)) { if (!pileOn) pileOn = gem; } else if (!pileOff) pileOff = gem;
        continue;
      }
      if (gd.type !== 'xp_tier' || gd.magnetPulled || gd.attracted) continue;
      if (gem.x >= minX && gem.x <= maxX && gem.y >= minY && gem.y <= maxY) onscreen.push(gem);
      else offscreen.push(gem);
    }

    const mult = st?.xpValueMult || 1;
    const px = this.player.x;
    const py = this.player.y;
    const valueOf = (gem) => Math.max(1, Math.round((gem.getData('gem').value || 5) * mult));
    const distSq = (gem) => (gem.x - px) * (gem.x - px) + (gem.y - py) * (gem.y - py);
    const makePile = (x, y) => {
      // Gráfico: img/Items/pila.png (si no carga, el dibujo de gemas amarillas de textures.js).
      const pile = this.gems.create(x, y, this.resolveCustomOrFallbackTexture('xp_pile_img', 'xp_pile')).setDepth(getWorldEntityDepth(y, -5));
      pile.setData('gem', { type: 'xp_pile', value: 0, count: 0 });
      return pile;
    };

    // Fuera de la pantalla.
    if (offscreen.length >= GEM_MERGE_MIN) {
      let total = 0;
      let nearest = null;
      let nearestSq = Infinity;
      for (const gem of offscreen) {
        total += valueOf(gem);
        const dsq = distSq(gem);
        if (dsq < nearestSq) { nearestSq = dsq; nearest = gem; }
      }
      if (!pileOff) pileOff = makePile(nearest.x, nearest.y);
      const pd = pileOff.getData('gem');
      pd.value += total;
      pd.count += offscreen.length;
      for (const gem of offscreen) gem.destroy();
    }

    // A la vista: las que sobran, de la más lejana a la más cercana, vuelan a la pila visible.
    if (onscreen.length > GEM_SCREEN_MAX) {
      onscreen.sort((a, b) => distSq(b) - distSq(a));
      const extra = onscreen.slice(0, onscreen.length - GEM_SCREEN_MAX);
      if (!pileOn) {
        // Donde se amontonan: en la sobrante más cercana al jugador (la última de la lista).
        const at = extra[extra.length - 1];
        pileOn = makePile(at.x, at.y);
      }
      const pd = pileOn.getData('gem');
      let flown = 0;
      for (const gem of extra) {
        pd.value += valueOf(gem);
        pd.count++;
        if (flown < GEM_FLY_MAX) {
          // Ya no cuenta como gema (no se puede recoger ni se vuelve a juntar): solo la animación.
          flown++;
          gem.setData('gem', null);
          this.gems.remove(gem);
          this.tweens.add({ targets: gem, x: pileOn.x, y: pileOn.y, scale: 0.4, duration: 200, ease: 'Quad.easeIn', onComplete: () => gem.destroy() });
        } else {
          gem.destroy();
        }
      }
      // Saltito de la pila al recibir.
      if (!pileOn._bounce) {
        pileOn._bounce = true;
        const sy = pileOn.scaleY;
        this.tweens.add({ targets: pileOn, scaleY: sy * 1.25, duration: 110, yoyo: true, delay: 200, onComplete: () => { pileOn._bounce = false; } });
      }
    }
  }
};
