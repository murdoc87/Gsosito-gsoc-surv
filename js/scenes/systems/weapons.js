// @ts-nocheck
// Armas del jugador: pool de proyectiles, bucle de disparo y utilidades compartidas (bomba, drones).
// El comportamiento de cada arma está en su ficha: js/weapons/*.js (registro en js/weapons/index.js).
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { AudioSys } from '../../audio.js?v=204';
import { ZDRINK } from '../../data/powerups.js?v=204';
import { getParteMult } from '../../data/inspector.js?v=204';
import { getWorldEntityDepth } from '../../utils.js?v=204';
import { WEAPONS, isWeaponOwned } from '../../weapons/index.js?v=204';

export const WeaponMethods = {
  // ---------------------------------------------------------------------------
  // POOL DE PROYECTILES (jugador y enemigos)
  // Antes cada disparo creaba un sprite con cuerpo de física nuevo y un temporizador para
  // destruirlo: con Domo-Fish a 36 rayos, la fusión y los jefes disparando, en móvil eso generaba
  // mucha basura para el recolector. Ahora un proyectil "muerto" se desactiva (sin cuerpo, oculto)
  // y el siguiente disparo lo reutiliza. El tiempo de vida se descuenta en updateProjectileLifetimes()
  // (desde update(), así que se para en pausa y en los tickets, igual que antes el temporizador).
  // ---------------------------------------------------------------------------
  acquireProjectile(group, x, y, texKey) {
    const children = group.getChildren();
    let proj = null;
    for (let i = 0; i < children.length; i++) {
      if (!children[i].active) { proj = children[i]; break; }
    }
    if (!proj) return group.create(x, y, texKey);
    proj.setTexture(texKey);
    proj.setScale(1).setRotation(0).setAlpha(1).clearTint();
    // Caja de colisión del tamaño de la textura nueva (quita también el círculo si lo tenía).
    proj.body.setSize();
    proj.body.setAngularVelocity(0);
    proj.enableBody(true, x, y, true, true);
    return proj;
  },

  // Devuelve el proyectil al pool (en lugar de destroy()).
  releaseProjectile(proj) {
    if (!proj || !proj.active) return;
    proj.disableBody(true, true);
  },

  // Proyectil del jugador. Reutiliza el objeto de datos para no crear basura en cada disparo.
  // opts: x/y (por defecto, desde el jugador), scale, tint, isFusion.
  spawnPlayerProjectile(texKey, angle, speed, depth, damage, pierce, lifeMs, opts = {}) {
    const proj = this.acquireProjectile(this.projectiles, opts.x ?? this.player.x, opts.y ?? this.player.y - 8, texKey);
    proj.setDepth(depth);
    if (opts.scale != null) proj.setScale(opts.scale);
    if (opts.tint != null) proj.setTint(opts.tint);
    proj.setRotation(angle);
    proj.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    let d = proj.getData('proj');
    if (!d) {
      d = { hitList: [] };
      proj.setData('proj', d);
    }
    d.damage = damage;
    d.pierce = pierce;
    d.isFusion = Boolean(opts.isFusion);
    d.source = opts.source || this._dmgSource || 'other'; // arma que lo dispara (informe del turno)
    d.life = lifeMs / 1000;
    d.hitList.length = 0;
    return proj;
  },

  // Cuenta atrás de la vida de los proyectiles de los dos grupos.
  updateProjectileLifetimes(dt) {
    this.tickProjectileGroup(this.projectiles, 'proj', dt);
    this.tickProjectileGroup(this.enemyProjectiles, 'enemyProj', dt);
  },

  tickProjectileGroup(group, dataKey, dt) {
    const list = group.getChildren();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p.active) continue;
      const d = p.getData(dataKey);
      if (!d || d.life == null) continue;
      d.life -= dt;
      if (d.life <= 0) this.releaseProjectile(p);
    }
  },

  syncDrones(count) {
    while (this.drones.length < count) {
      const drone = this.add.sprite(this.player.x, this.player.y, 'drone').setDepth(getWorldEntityDepth(this.player.y, 7000));
      this.drones.push(drone);
    }
  },

  detonateBombDrop() {
    AudioSys.bombExplosion();
    this.cameras.main.shake(260, 0.018);
    this.cameras.main.flash(180, 255, 210, 120, false);
    this.addFloatingText(this.player.x, this.player.y - 26, '💥 ¡BOMBA DETONADA!', '#fb923c');

    const bombDamage = Math.round(165 * (1 + this.elapsedTime / 240));
    const snapshot = [...this.enemies.getChildren()];
    snapshot.forEach(enemy => {
      if (!enemy || !enemy.active) return;
      const eData = enemy.getData('enemy');
      if (!eData) return;
      const dmg = eData.isBoss ? Math.round(bombDamage * 0.55) : bombDamage;
      this.damageEnemy(enemy, dmg, { noCrit: true, source: 'bomb' });
    });
  },

  onProjectileHit(proj, enemy) {
    if (!proj.active || !enemy.active) return;
    const pData = proj.getData('proj');
    if (!pData || pData.hitList.includes(enemy)) return;
    pData.hitList.push(enemy);

    this.damageEnemy(enemy, pData.damage, { source: pData.source });
    pData.pierce--;
    if (pData.pierce <= 0) this.releaseProjectile(proj);
  },

  // Temporizadores y disparo de todas las armas del jugador: cada arma del registro (js/weapons/)
  // que llevas hace su update(). Así un arma nueva solo necesita su ficha.
  updatePlayerWeapons(st, dt, enemies) {
    // Paralizado (Técnico Owlen): no ataca hasta que se le pase.
    if (st.paralyzeTimer > 0) return;
    // ZDRINK multiplica la cadencia de todas las armas mientras dura.
    // y el parte "Retraso en el puesto" del Inspector la reduce.
    // El Frenesí (personajes con frenzy en data/characters.js) también la sube mientras dura.
    const frenzyRate = st.frenzyTimer > 0 && this.frenzyCfg ? this.frenzyCfg.fireRateMult : 1;
    const globalRate = (st.globalFirerateMult || 1) * (st.zdrinkTimer > 0 ? ZDRINK.fireRateMult : 1) * getParteMult(st, 'fireRateMult') * frenzyRate *
      this.getStandStillMult(st, 'fireRateMult'); // Puesto fijo (el Técnico, quieto: systems/standStill.js)
    for (let i = 0; i < WEAPONS.length; i++) {
      const w = WEAPONS[i];
      if (!isWeaponOwned(w.id, st)) continue;
      // Todo el daño que haga el arma en su update (y sus proyectiles) se apunta a su nombre.
      this._dmgSource = w.id;
      w.update(this, st, dt, globalRate, enemies);
    }
    this._dmgSource = null;
  }
};
