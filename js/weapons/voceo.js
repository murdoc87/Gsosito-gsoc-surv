// @ts-nocheck
// Voceo: ondas de sonido alrededor del jugador que dañan y ralentizan.
// Evolución: Megafonía de Intrusión (Voceo MAX + Veteranía): las ondas además empujan y curan.
import { AudioSys } from '../audio.js?v=224';
import { WORLD_BASE_DEPTH } from '../utils.js?v=224';
import { getWeaponDamageMult } from './damage.js?v=224';

const ICON = '📢';

// Megafonía de Intrusión: empujón por pulso (px, los jefes no se mueven) y curación por enemigo alcanzado.
// (Antes empujaba 12 px y curaba hasta 3 PS por pulso: los enemigos no llegaban nunca y el jugador
// se curaba todo el daño. Ahora empuja poco y siguen acercándose despacio.)
// Curación máxima: 0,25 PS por pulso (un pulso cada 0,5 s) = 0,5 PS/s (antes 1 PS/s).
const MEGAPHONE = { push: 4, healPerHit: 0.25, maxHealPerPulse: 0.25, radiusMult: 1.2 };

// Daña a todos los enemigos dentro del radio y los ralentiza un momento.
function fireVoceo(scene, st, enemies) {
  const vc = st.voceo;
  const evolved = Boolean(st.evolved?.voceo);
  const r = (vc.radius || 70) * (st.areaMult || 1); // Sentidos amplía el área
  const rSq = r * r;
  const px = scene.player.x;
  const py = scene.player.y;
  const dmg = Math.max(1, Math.round((vc.damage || 8) * getWeaponDamageMult(st, 'aura')));
  scene.breakBreakablesInRadius?.(px, py, r); // objetos rompibles (systems/breakables.js)
  let hits = 0;
  for (let i = 0; i < enemies.length; i++) {
    const enemy = enemies[i];
    if (!enemy.active) continue;
    const dx = enemy.x - px;
    if (dx >= r || dx <= -r) continue;
    const dy = enemy.y - py;
    if (dy >= r || dy <= -r) continue;
    const dsq = dx * dx + dy * dy;
    if (dsq >= rSq) continue;
    const eData = enemy.getData('enemy');
    if (!eData || eData.hp <= 0) continue;
    hits++;
    scene.damageEnemy(enemy, dmg);
    if (!enemy.active) continue;
    // Ralentización: 45 % (los jefes, ~25 %) durante un poco más que el intervalo entre pulsos.
    eData.slowMult = eData.isBoss ? 1 - (vc.slow || 0.45) * 0.55 : 1 - (vc.slow || 0.45);
    // Duración (pasiva Convenio colectivo: st.durationMult) y Afonía (vc.slowTime) alargan la ralentización.
    eData.slowTimer = (eData.isBoss ? 0.6 : 0.8 + (vc.slowTime || 0)) * (st.durationMult || 1);
    if (evolved && !eData.isBoss) {
      const dist = Math.sqrt(dsq) || 1;
      enemy.x += (dx / dist) * MEGAPHONE.push;
      enemy.y += (dy / dist) * MEGAPHONE.push;
    }
  }
  vc.pulse = 1;
  if (hits > 0) {
    AudioSys.voceoPulse();
    if (evolved && st.hp > 0 && st.hp < st.maxHp) {
      st.hp = Math.min(st.maxHp, st.hp + Math.min(MEGAPHONE.maxHealPerPulse, hits * MEGAPHONE.healPerHit));
    }
  }
}

// Ondas de sonido alrededor del jugador (se dibujan en cada frame, a ras de suelo).
// Con la Megafonía de Intrusión las ondas pasan a ser doradas.
function drawVoceoAura(scene, st) {
  if (!scene.voceoGraphics) {
    scene.voceoGraphics = scene.add.graphics().setDepth(WORLD_BASE_DEPTH - 10);
  }
  const g = scene.voceoGraphics;
  g.clear();
  const vc = st.voceo;
  const evolved = Boolean(st.evolved?.voceo);
  const fill = evolved ? 0xfde68a : 0x7dd3fc;
  const ring = evolved ? 0xfef3c7 : 0xe0f2fe;
  const edge = evolved ? 0xf59e0b : 0x38bdf8;
  const r = (vc.radius || 70) * (st.areaMult || 1); // Sentidos amplía el área
  const px = scene.player.x;
  const py = scene.player.y + 4;
  g.fillStyle(fill, 0.07 + (vc.pulse || 0) * 0.08);
  g.fillCircle(px, py, r);
  for (let i = 0; i < 3; i++) {
    // Reloj de la escena (no el del turno, que se para en la Sala CRA).
    const p = ((scene.time.now || 0) / 1000 * 0.9 + i / 3) % 1;
    g.lineStyle(2, ring, (1 - p) * 0.55);
    g.strokeCircle(px, py, r * (0.25 + 0.75 * p));
  }
  g.lineStyle(1.5, edge, 0.35 + (vc.pulse || 0) * 0.45);
  g.strokeCircle(px, py, r);
}

export const VOCEO = {
  kind: 'aura',
  id: 'voceo',
  name: 'Voceo',
  icon: ICON,

  initStats: () => ({
    voceo: { enabled: false, damage: 8, radius: 70, tick: 0.5, slow: 0.45, slowTime: 0, timer: 0, pulse: 0 } // slow: antes 0.6
  }),
  isActive: (p) => Boolean(p.voceo?.enabled),

  upgrades: [
    {
      id: 'voceo',
      activator: true,
      maxLevel: 1,
      icon: ICON,
      title: 'Voceo',
      desc: 'Ondas de sonido a tu alrededor que dañan y ralentizan a los enemigos',
      requires: (p) => !p.voceo?.enabled,
      apply: (p) => {
        p.voceo.enabled = true;
        p.voceo.timer = 0.3;
      }
    },
    {
      id: 'voceo_dmg',
      maxLevel: 5,
      icon: ICON,
      title: 'Volumen',
      desc: '+3 de daño a las ondas de Voceo',
      requires: (p) => Boolean(p.voceo?.enabled),
      apply: (p) => { p.voceo.damage = (p.voceo.damage || 8) + 3; }
    },
    {
      id: 'voceo_area',
      maxLevel: 5,
      icon: ICON,
      title: 'Megáfono',
      desc: '+11 de alcance a las ondas de Voceo',
      requires: (p) => Boolean(p.voceo?.enabled),
      apply: (p) => { p.voceo.radius = (p.voceo.radius || 70) + 11; }
    },
    {
      // 16/12/2026: más mejoras entre las que elegir (al menos el doble de las 7 que hacen falta para el NV.8).
      id: 'voceo_tick',
      maxLevel: 3,
      icon: ICON,
      title: 'Eco',
      desc: 'Las ondas de Voceo salen más seguidas (−0,05 s entre ondas)',
      requires: (p) => Boolean(p.voceo?.enabled),
      apply: (p) => { p.voceo.tick = Number(((p.voceo.tick || 0.5) - 0.05).toFixed(3)); }
    },
    {
      id: 'voceo_slow',
      maxLevel: 2,
      icon: ICON,
      title: 'Afonía',
      desc: 'Las ondas frenan más (+7 %) y durante más tiempo (+0,2 s)',
      requires: (p) => Boolean(p.voceo?.enabled),
      apply: (p) => {
        p.voceo.slow = Number(((p.voceo.slow || 0.45) + 0.07).toFixed(3));
        p.voceo.slowTime = Number(((p.voceo.slowTime || 0) + 0.2).toFixed(3));
      }
    }
  ],

  update(scene, st, dt, rate, enemies) {
    const vc = st.voceo;
    vc.timer = (vc.timer ?? 0) - dt * rate;
    if (vc.timer <= 0) {
      vc.timer = vc.tick || 0.5;
      fireVoceo(scene, st, enemies);
    }
    vc.pulse = Math.max(0, (vc.pulse || 0) - dt * 4);
    drawVoceoAura(scene, st);
  },

  evolution: {
    id: 'megafonia',
    name: 'Megafonía de Intrusión',
    icon: '📯',
    desc: `Ondas un ${Math.round((MEGAPHONE.radiusMult - 1) * 100)} % más amplias que <strong>frenan y empujan a los enemigos</strong> y te <strong>curan mientras alcancen a alguien</strong> (hasta ${String(MEGAPHONE.maxHealPerPulse * 2).replace('.', ',')} PS/s).`,
    passive: 'veterancy', // Veteranía
    apply: (p) => { p.voceo.radius = Math.round(p.voceo.radius * MEGAPHONE.radiusMult); }
  }
};
