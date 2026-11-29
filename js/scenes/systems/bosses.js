// @ts-nocheck
// Jefes: Tolcrap y Coloso Supremo; puerta de salida. (El Operador Corrupto está en corruptOperator.js.)
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=33';
import { AudioSys } from '../../audio.js?v=33';
import { getWorldEntityDepth, getEnemyDepth, getDpr } from '../../utils.js?v=33';

export const BossMethods = {
  getTolcrapBaseTexture() {
    if (this.hasValidTexture('tolcrap_side')) return 'tolcrap_side';
    if (this.hasValidTexture('tolcrap_custom')) return 'tolcrap_custom';
    return 'tolcrap_boss';
  },

  syncTolcrapHitbox(boss, mode = 'side') {
    if (!boss || !boss.body) return;
    const w = boss.width || 112;
    const h = boss.height || 64;

    if (mode === 'vertical') {
      const bw = Math.max(24, Math.round(w * 0.55));
      const bh = Math.max(24, Math.round(h * 0.72));
      const ox = Math.round((w - bw) / 2);
      const oy = Math.round((h - bh) / 2) + 4;
      boss.body.setSize(bw, bh);
      boss.body.setOffset(ox, oy);
    } else {
      const bw = Math.max(24, Math.round(w * 0.82));
      const bh = Math.max(24, Math.round(h * 0.65));
      const ox = Math.round((w - bw) / 2);
      const oy = Math.round((h - bh) / 2) + 4;
      boss.body.setSize(bw, bh);
      boss.body.setOffset(ox, oy);
    }
  },

  applyTolcrapDirectionSprite(boss, vx, vy) {
    const rightKey = this.hasValidTexture('tolcrap_side')
      ? 'tolcrap_side'
      : this.getTolcrapBaseTexture();
    const leftKey = this.hasValidTexture('tolcrap_custom')
      ? 'tolcrap_custom'
      : rightKey;
    const upKey = this.hasValidTexture('tolcrap_up') ? 'tolcrap_up' : rightKey;
    const downKey = this.hasValidTexture('tolcrap_down') ? 'tolcrap_down' : rightKey;

    if (Math.abs(vy) > Math.abs(vx)) {
      const nextKey = vy < 0 ? upKey : downKey;
      if (boss.texture.key !== nextKey) boss.setTexture(nextKey);
      boss.setFlipX(false);
      this.syncTolcrapHitbox(boss, 'vertical');
    } else if (vx < 0) {
      if (boss.texture.key !== leftKey) boss.setTexture(leftKey);
      boss.setFlipX(!this.hasValidTexture('tolcrap_custom'));
      this.syncTolcrapHitbox(boss, 'side');
    } else {
      if (boss.texture.key !== rightKey) boss.setTexture(rightKey);
      boss.setFlipX(false);
      this.syncTolcrapHitbox(boss, 'side');
    }
  },

  fireTolcrapSaw(boss) {
    if (!boss || !boss.active || !this.player || !this.player.active) return;
    const eData = boss.getData('enemy');
    const sawDmg = Math.max(12, Math.round((eData?.damage || 30) * 0.65));
    const speed = 245;
    const count = 3;
    const spread = 0.22;
    const baseAngle = Phaser.Math.Angle.Between(boss.x, boss.y, this.player.x, this.player.y);

    for (let i = 0; i < count; i++) {
      const angle = baseAngle + (i - (count - 1) / 2) * spread;
      const spawnX = boss.x + Math.cos(angle) * 24;
      const spawnY = boss.y + Math.sin(angle) * 24;

      this.spawnEnemyProjectile(spawnX, spawnY, 'tolcrap_saw', angle, speed, sawDmg, 3400, {
        depth: getEnemyDepth(boss, true) + 2,
        bodyCircle: [9, 2, 2],
        angularVelocity: 580
      });
    }

    AudioSys.sawShoot();
  },

  fireTolcrapGiantSaw(boss) {
    if (!boss || !boss.active || !this.player || !this.player.active) return;
    const eData = boss.getData('enemy');
    const giantDmg = Math.max(20, Math.round((eData?.damage || 32) * 1.05));
    const speed = Phaser.Math.Between(185, 225);
    const toPlayer = Phaser.Math.Angle.Between(boss.x, boss.y, this.player.x, this.player.y);
    const randomOffset = (Math.random() - 0.5) * 0.75;
    const angle = toPlayer + randomOffset;
    const spawnX = boss.x + Math.cos(angle) * 28;
    const spawnY = boss.y + Math.sin(angle) * 28;

    this.spawnEnemyProjectile(spawnX, spawnY, 'tolcrap_saw', angle, speed, giantDmg, 4200, {
      depth: getEnemyDepth(boss, true) + 3,
      scale: 2.15,
      tint: 0xfca5a5,
      bodyCircle: [10, 1, 1],
      angularVelocity: 420
    });

    AudioSys.sawShoot();
  },

  fireWastelandBossPurpleOrbs(boss) {
    if (!boss || !boss.active || !this.player || !this.player.active) return;
    const eData = boss.getData('enemy');
    const orbDmg = Math.max(15, Math.round((eData?.damage || 38) * 0.68));
    const pattern = (eData.supremePatternIdx || 0) % 4;
    eData.supremePatternIdx = (eData.supremePatternIdx || 0) + 1;

    // Pulso visual morado en el boss al ejecutar un patrón
    boss.setTint(0xd8b4fe);
    this.time.delayedCall(150, () => { if (boss && boss.active) boss.clearTint(); });

    if (pattern === 0) {
      // Patrón 1: Nova radial morada de 360° (14 orbes)
      const count = 14;
      const offset = (eData.supremeSpiralAngle || 0);
      eData.supremeSpiralAngle = offset + 0.22;
      for (let i = 0; i < count; i++) {
        const a = offset + (Math.PI * 2 * i) / count;
        this.spawnEnemyProjectile(boss.x + Math.cos(a) * 28, boss.y + Math.sin(a) * 28, 'purple_orb', a, 185, orbDmg, 4000, {
          depth: getEnemyDepth(boss, true) + 2,
          scale: 1.12,
          bodyCircle: [6, 2, 2]
        });
      }
      this.addFloatingText(boss.x, boss.y - 44, '🔮 ¡NOVA DEL VACÍO!', '#d8b4fe');
      AudioSys.bossOrbShoot();
    } else if (pattern === 1) {
      // Patrón 2: Doble ráfaga dirigida en abanico morado
      const baseAngle = Phaser.Math.Angle.Between(boss.x, boss.y, this.player.x, this.player.y);
      [0, 1].forEach((wave) => {
        this.time.delayedCall(wave * 240, () => {
          if (!boss || !boss.active || this.gameState !== 'PLAYING') return;
          const count = wave === 0 ? 5 : 6;
          const spread = 0.21;
          for (let i = 0; i < count; i++) {
            const a = baseAngle + (i - (count - 1) / 2) * spread;
            this.spawnEnemyProjectile(boss.x + Math.cos(a) * 28, boss.y + Math.sin(a) * 28, 'purple_orb', a, 225, orbDmg, 3800, {
              depth: getEnemyDepth(boss, true) + 2,
              tint: 0xe879f9,
              scale: 1.18,
              bodyCircle: [6, 2, 2]
            });
          }
          AudioSys.bossOrbShoot();
        });
      });
      this.addFloatingText(boss.x, boss.y - 44, '⚡ ¡ANDANADA ABISAL!', '#c084fc');
    } else if (pattern === 2) {
      // Patrón 3: Espiral morada giratoria en 3 brazos
      const arms = 3;
      const steps = 5;
      for (let s = 0; s < steps; s++) {
        this.time.delayedCall(s * 110, () => {
          if (!boss || !boss.active || this.gameState !== 'PLAYING') return;
          eData.supremeSpiralAngle = (eData.supremeSpiralAngle || 0) + 0.34;
          for (let arm = 0; arm < arms; arm++) {
            const a = eData.supremeSpiralAngle + (arm * Math.PI * 2) / arms;
            this.spawnEnemyProjectile(boss.x + Math.cos(a) * 26, boss.y + Math.sin(a) * 26, 'purple_orb', a, 195, Math.max(12, Math.round(orbDmg * 0.85)), 3900, {
              depth: getEnemyDepth(boss, true) + 2,
              tint: 0xa855f7,
              scale: 1.08,
              bodyCircle: [6, 2, 2]
            });
          }
          AudioSys.bossOrbShoot();
        });
      }
      this.addFloatingText(boss.x, boss.y - 44, '🌀 ¡VÓRTICE MORADO!', '#e879f9');
    } else {
      // Patrón 4: Cargas gravitatorias moradas telegrafiadas sobre la zona del jugador
      const targets = [
        { x: this.player.x, y: this.player.y },
        { x: this.player.x + Phaser.Math.Between(-95, 95), y: this.player.y + Phaser.Math.Between(-95, 95) },
        { x: this.player.x + Phaser.Math.Between(-110, 110), y: this.player.y + Phaser.Math.Between(-110, 110) }
      ];
      targets.forEach((pt) => {
        const warnGfx = this.add.graphics().setDepth(getWorldEntityDepth(pt.y, -10));
        const radius = 56;
        this.tweens.addCounter({
          from: 0,
          to: 1,
          duration: 950,
          onUpdate: (tw) => {
            if (!warnGfx || !warnGfx.scene) return;
            const p = tw.getValue();
            warnGfx.clear();
            warnGfx.fillStyle(0x7e22ce, 0.14 + p * 0.24);
            warnGfx.fillCircle(pt.x, pt.y, radius);
            warnGfx.lineStyle(2.5, 0xc084fc, 0.9);
            warnGfx.strokeCircle(pt.x, pt.y, radius);
            warnGfx.lineStyle(2, 0xf3e8ff, 0.85);
            warnGfx.strokeCircle(pt.x, pt.y, radius * p);
          },
          onComplete: () => this.detonateSingularity(pt, radius, orbDmg, warnGfx)
        });
      });
      this.addFloatingText(boss.x, boss.y - 44, '☄️ ¡SINGULARIDAD MORADA!', '#c084fc');
    }
  },

  // Detonación de una carga de la Singularidad. Si coincide con un ticket o el modal de fusión,
  // se aplaza con this.time (que está pausado en esos estados) en vez de perderse.
  detonateSingularity(pt, radius, orbDmg, warnGfx) {
    if (this.levelCleared || !this.isInActiveRun() || this.gameState === 'VICTORY') {
      if (warnGfx) warnGfx.destroy();
      return;
    }
    if (this.gameState !== 'PLAYING') {
      this.time.delayedCall(1, () => this.detonateSingularity(pt, radius, orbDmg, warnGfx));
      return;
    }
    if (warnGfx) warnGfx.destroy();

    AudioSys.bossOrbShoot();
    this.cameras.main.shake(110, 0.008);

    // Detonación morada visual + fragmentos
    const blast = this.add.graphics().setDepth(getWorldEntityDepth(pt.y, 100));
    blast.fillStyle(0xa855f7, 0.55);
    blast.fillCircle(pt.x, pt.y, radius);
    blast.lineStyle(3, 0xf3e8ff, 0.95);
    blast.strokeCircle(pt.x, pt.y, radius);
    this.tweens.add({
      targets: blast,
      alpha: 0,
      duration: 260,
      onComplete: () => blast.destroy()
    });

    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, pt.x, pt.y) <= radius + 8) {
      this.damagePlayer(Math.round(orbDmg * 1.15), { color: '#c084fc' });
    }
  },

  onSupremeBossDefeated(bossX, bossY) {
    if (this.levelCleared) return;
    this.levelCleared = true;
    this.hordeActiveTimer = 0;
    this.hordeTier = 0;

    this.enemies.getChildren().forEach(e => {
      if (!e || !e.active) return;
      this.addFloatingText(e.x, e.y - 10, '💥', '#facc15');
    });
    this.enemies.clear(true, true);
    this.enemyProjectiles.clear(true, true);
    this.lastHitBossSprite = null;

    this.victoryFireworksActive = true;
    this.victoryFireworksTimer = 18;
    for (let i = 0; i < 4; i++) {
      this.time.delayedCall(i * 220, () => {
        if (this.gameState === 'PLAYING' || this.gameState === 'VICTORY') {
          this.spawnFireworkBurst();
        }
      });
    }

    const chestX = bossX - 28;
    const chestY = bossY + 12;
    this.spawnBossLootChest(chestX, chestY, Phaser.Math.Between(45, 65));

    const doorX = bossX + 44;
    const doorY = bossY - 6;
    this.exitDoorPos = { x: doorX, y: doorY };
    this.exitDoorSprite = this.add.sprite(doorX, doorY, 'exit_door')
      .setDepth(getWorldEntityDepth(doorY, 6))
      .setScale(1.18);

    this.tweens.add({
      targets: this.exitDoorSprite,
      scale: { from: 1.12, to: 1.26 },
      duration: 580,
      yoyo: true,
      repeat: -1
    });

    const dpr = getDpr();
    this.exitDoorLabel = this.add.text(doorX, doorY - 46, '🚪 SALIDA DEL NIVEL', {
      fontFamily: '"Chakra Petch", monospace',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#fef08a',
      backgroundColor: 'rgba(9, 13, 20, 0.88)',
      padding: { x: 7, y: 3 },
      stroke: '#ca8a04',
      strokeThickness: 2,
      resolution: dpr
    }).setOrigin(0.5).setDepth(getWorldEntityDepth(doorY, 20));

    this.tweens.add({
      targets: this.exitDoorLabel,
      y: doorY - 52,
      duration: 650,
      yoyo: true,
      repeat: -1
    });

    AudioSys.portalOpen();
    this.cameras.main.flash(320, 250, 204, 21, false);
    this.addFloatingText(this.player.x, this.player.y - 44, '🏆 ¡JEFE SUPREMO DERROTADO! RECOGE EL COFRE Y CRUZA LA PUERTA', '#facc15');
  },

  clearExitDoorVisuals() {
    if (this.exitDoorSprite) {
      this.tweens.killTweensOf(this.exitDoorSprite);
      this.exitDoorSprite.destroy();
      this.exitDoorSprite = null;
    }
    if (this.exitDoorLabel) {
      this.tweens.killTweensOf(this.exitDoorLabel);
      this.exitDoorLabel.destroy();
      this.exitDoorLabel = null;
    }
    this.exitDoorPos = null;
  }
};
