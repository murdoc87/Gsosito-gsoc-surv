// @ts-nocheck
// ATAQUES DE LOS ENEMIGOS DORADOS por familias (ajustes y qué familia tiene cada tipo en
// data/goldenEnemies.js). Cada dorado te persigue como los demás y, cada GOLDEN_ATTACKS.every s, si
// está en pantalla y cerca, se para, brilla y ataca con aviso en el suelo (los avisos son los de los
// jefes: addShiftTelegraph en systems/shiftBosses.js; si el dorado muere antes, se cancelan).
// El ataque en curso vive en eData.goldenAct = { type, t, step, aim }. Mientras dura, su movimiento lo
// lleva moveGoldenEnemy (desde updateEnemies, enemies.js). Aturdirlo cancela el ataque.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=204';
import { AudioSys } from '../../audio.js?v=204';
import { GOLDEN_FAMILY, GOLDEN_ATTACKS } from '../../data/goldenEnemies.js?v=204';
import { getWorldEntityDepth } from '../../utils.js?v=204';

const TAU = Math.PI * 2;
const GOLD = 0xfacc15;
const AIR_DEPTH = getWorldEntityDepth(0, 10500); // chapas en el aire: sobre los personajes (como en shiftBosses.js)
const rand = ([a, b]) => Phaser.Math.FloatBetween(a, b);
const randInt = ([a, b]) => Phaser.Math.Between(a, b);

export const GoldenMethods = {
  goldenFamily(eData) {
    return GOLDEN_FAMILY[eData.type] || 'rain';
  },

  // Cada frame (desde updateEnemies) para cada dorado vivo y no aturdido.
  updateGoldenAttack(enemy, eData, dt, onScreen, depth) {
    const A = GOLDEN_ATTACKS;
    const act = eData.goldenAct;
    if (!act) {
      eData.goldenShotTimer -= dt;
      if (eData.goldenShotTimer > 0) return;
      eData.goldenShotTimer = rand(A.every);
      const dx = this.player.x - enemy.x;
      const dy = this.player.y - enemy.y;
      if (!onScreen || this.inCraDimension || dx * dx + dy * dy > A.range * A.range) return;
      this.ensureShiftBossFx();
      eData.goldenAct = { type: this.goldenFamily(eData), t: 0, step: 0, aim: Math.atan2(dy, dx) };
      return;
    }
    act.t += dt;
    const src = this.getDamageSourceLabel(eData);
    // Mientras se prepara, parpadea en blanco.
    const flicker = (on) => {
      if (eData.hitFlashTimer > 0) return;
      if (on) enemy.setTint(Math.floor(act.t * 14) % 2 ? 0xffffff : GOLD);
      else this.restoreEnemyTint(enemy);
    };
    const end = () => { flicker(false); eData.goldenAct = null; };

    switch (act.type) {
      // RÁPIDOS: línea hacia ti con siluetas suyas y embestida.
      case 'dash': {
        const c = A.dash;
        if (act.step === 0) {
          flicker(true);
          if (act.t < c.windup) return;
          act.step = 1;
          act.aim = Math.atan2(this.player.y - enemy.y, this.player.x - enemy.x);
          act.sx = enemy.x;
          act.sy = enemy.y;
          this.addShiftTelegraph({ kind: 'line', x: enemy.x, y: enemy.y, aim: act.aim, length: c.length, width: c.width, warn: c.warn, color: GOLD, owner: enemy, damage: 0, visualOnly: true, ghostOf: enemy, ghostCount: 3 });
          return;
        }
        if (act.step === 1) {
          flicker(true);
          if (act.t < c.windup + c.warn) return;
          act.step = 2;
          act.dashT = c.length / c.speed;
          flicker(false);
          AudioSys.corruptDash();
          return;
        }
        act.dashT -= dt;
        if (act.dashT <= 0) end();
        return;
      }
      // MEDIANOS: chapas que caen en círculos marcados (una donde estás).
      case 'rain': {
        const c = A.rain;
        flicker(true);
        if (act.t < c.windup) return;
        const n = randInt(c.count);
        const dmg = Math.round(eData.damage * c.damageMult);
        for (let i = 0; i < n; i++) {
          const ang = Math.random() * TAU;
          const d = i === 0 ? 0 : rand(c.spread);
          const x = this.player.x + Math.cos(ang) * d;
          const y = this.player.y + 12 + Math.sin(ang) * d * 0.8;
          const img = this.add.image(x, y, 'golden_shot').setScale(2).setVisible(false).setDepth(AIR_DEPTH);
          this.addShiftTelegraph({ kind: 'circle', x, y, radius: c.radius, warn: c.warn + i * c.stagger, color: GOLD, owner: enemy, damage: dmg, source: src, blink: true, bomb: { img, fall: 0.35, rings: [GOLD, 0xfef08a] } });
        }
        AudioSys.paperThrow();
        return end();
      }
      // TANQUES: pisotón a su alrededor y anillo de monedas con un hueco.
      case 'stomp': {
        const c = A.stomp;
        if (act.step === 0) {
          act.step = 1;
          this.addShiftTelegraph({ kind: 'circle', x: enemy.x, y: enemy.y + 10, radius: Math.max(c.radius, enemy.displayWidth * 0.6), warn: c.warn, color: GOLD, owner: enemy, damage: Math.round(eData.damage * c.damageMult), source: src, push: c.push });
        }
        flicker(true);
        if (act.t < c.warn) return;
        const coinDmg = Math.max(6, Math.round(eData.damage * c.coinDamageMult));
        const gapAt = Math.floor(Math.random() * c.coins);
        for (let k = 0; k < c.coins; k++) {
          if ((k - gapAt + c.coins) % c.coins < c.gap) continue;
          this.spawnEnemyProjectile(enemy.x, enemy.y, 'golden_shot', (k / c.coins) * TAU, c.coinSpeed, coinDmg, 3600, {
            depth: depth + 2, bodyCircle: [6, 3, 3], angularVelocity: 600
          });
        }
        this.cameras.main.shake(120, 0.006);
        return end();
      }
      // LA SETA: círculos de esporas doradas (veneno).
      case 'spores': {
        const c = A.spores;
        flicker(true);
        if (act.t < c.windup) return;
        const dmg = Math.round(eData.damage * c.damageMult);
        for (let i = 0; i < c.count; i++) {
          const ang = Math.random() * TAU;
          const d = i === 0 ? 0 : rand(c.spread);
          this.addShiftTelegraph({ kind: 'circle', x: this.player.x + Math.cos(ang) * d, y: this.player.y + 12 + Math.sin(ang) * d * 0.8, radius: c.radius, warn: c.warn + i * c.stagger, color: 0xbef264, owner: enemy, damage: dmg, source: src, spore: { clouds: c.clouds, size: c.size } });
        }
        AudioSys.bossOrbShoot();
        return end();
      }
      default:
        return end();
    }
  },

  // Movimiento mientras ataca: quieto al prepararse y, en la embestida, en línea recta.
  moveGoldenEnemy(enemy, eData) {
    const act = eData.goldenAct;
    if (act.type === 'dash' && act.step === 2) {
      const sp = GOLDEN_ATTACKS.dash.speed;
      enemy.setVelocity(Math.cos(act.aim) * sp, Math.sin(act.aim) * sp);
      return;
    }
    enemy.setVelocity(0, 0);
  },

  // Aturdido (o la partida se limpia): pierde el ataque que preparaba. Sus avisos ya puestos siguen.
  cancelGoldenAttack(enemy, eData) {
    if (!eData.goldenAct) return;
    eData.goldenAct = null;
    if (!(eData.hitFlashTimer > 0)) this.restoreEnemyTint(enemy);
  }
};
