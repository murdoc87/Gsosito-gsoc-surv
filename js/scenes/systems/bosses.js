// @ts-nocheck
// Jefes: Tolcrap; final del nivel (cofre y puerta de salida). El Operador Corrupto está en
// corruptOperator.js y el jefe final (Inspector de EULEN), en inspector.js.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=34';
import { AudioSys } from '../../audio.js?v=34';
import { getWorldEntityDepth, getEnemyDepth, getDpr } from '../../utils.js?v=34';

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
    this.addFloatingText(this.player.x, this.player.y - 44, '🏆 ¡INSPECCIÓN SUPERADA! RECOGE EL COFRE Y CRUZA LA PUERTA', '#facc15');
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
