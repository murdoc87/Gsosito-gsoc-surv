// @ts-nocheck
// Mejoras de subida de nivel y reglas de la fusión de armas.

export const DOMO_ICON = '🌐';

export const DRONE_ICON = '🤖';

export const TAMPER_ICON = '🌩️';

export const COMMLOSS_ICON = '📡';

export const VOCEO_ICON = '📢';

export function applyVeterancyUpgrade(p) {
  p.veterancyLevel = (p.veterancyLevel || 0) + 1;
  const stepGain = 0.06 + (p.veterancyLevel - 1) * 0.025;
  p.damageReduction = Math.min(0.75, Number(((p.damageReduction || 0) + stepGain).toFixed(4)));
}

export function activateDomoFish(p) {
  p.domoFish.enabled = true;
  p.domoFish.pickups = Math.max(1, Number(p.domoFish.pickups) || 0);
  p.domoFish.level = Math.max(1, Number(p.domoFish.level) || 1);
  p.domoFish.rays = Math.max(4, p.domoFish.rays || 4);
  p.domoFish.baseDamage = Math.max(16, p.domoFish.baseDamage || 16);
  p.domoFish.baseCooldown = Math.min(3.2, p.domoFish.baseCooldown || 3.2);
  p.domoFish.timer = 0.05;
}

export function registerDomoFishUpgradePickup(p) {
  p.domoFish.enabled = true;
  p.domoFish.pickups = (Number(p.domoFish.pickups) || 0) + 1;
  p.domoFish.level = p.domoFish.pickups;
}

export function activateDrones(p) {
  p.dronesEnabled = true;
  p.orbitals = Math.max(1, p.orbitals || 0);
}

export function upgradeTamperAttack(p) {
  const nextLvl = (p.tamper.level || 0) + 1;
  p.tamper.level = nextLvl;
  p.tamper.enabled = true;
  if (nextLvl === 1) {
    p.tamper.cooldown = 3.0;
    p.tamper.targets = 1;
    p.tamper.damage = 32;
    p.tamper.timer = 0.25;
  } else {
    p.tamper.damage = Math.round(p.tamper.damage * 1.24);
  }
}

export function activateCommLoss(p) {
  p.commLoss.enabled = true;
  p.commLoss.level = 1;
  p.commLoss.cooldown = 8;
  p.commLoss.minTargets = 1;
  p.commLoss.maxTargets = 2;
  p.commLoss.stunDuration = 2.4;
  p.commLoss.timer = 0.8;
}

export const ACTIVATOR_UPGRADE_IDS = new Set(['domofish360', 'tamper_attack', 'orbital', 'comm_loss_attack', 'voceo']);

export const BASIC_LASER_UPGRADE_IDS = new Set(['firerate', 'damage', 'multishot', 'pierce']);

export function getBasicLaserUpgradesCount(stats) {
  const counts = stats?.upgradeCounts || {};
  let total = 0;
  BASIC_LASER_UPGRADE_IDS.forEach(id => {
    total += Number(counts[id]) || 0;
  });
  return total;
}

export function canFuseWeapons(stats) {
  if (!stats || stats.fusionActive) return false;
  const domoPickups = Number(stats.domoFish?.pickups) || 0;
  const basicLaserUps = getBasicLaserUpgradesCount(stats);
  return Boolean(stats.domoFish?.enabled) && domoPickups >= 5 && basicLaserUps >= 5;
}

export function getUpgradeTagLabel(upg, stats) {
  // Arma o pasiva nueva: indica qué hueco va a ocupar (p. ej. "ARMA NUEVA 3/4").
  if (ACTIVATOR_UPGRADE_IDS.has(upg.id)) {
    return `ARMA NUEVA ${countOwnedWeapons(stats) + 1}/${MAX_WEAPON_SLOTS}`;
  }
  if (upg.isFallback) return 'EXTRA';
  const takenCount = Number(stats?.upgradeCounts?.[upg.id]) || 0;
  if (upg.passive && takenCount === 0) {
    return `PASIVA NUEVA ${countOwnedPassives(stats) + 1}/${MAX_PASSIVE_SLOTS}`;
  }
  return upg.maxLevel ? `NV.${takenCount + 1}/${upg.maxLevel}` : `NV.${takenCount + 1}`;
}

// ---------------------------------------------------------------------------
// HUECOS DE ARMAS Y PASIVAS (como en Vampire Survivors)
// Como mucho MAX_WEAPON_SLOTS armas y MAX_PASSIVE_SLOTS pasivas por partida. Con los huecos
// llenos, el ticket ya no ofrece armas o pasivas NUEVAS, solo mejorar las que tienes: así cada
// partida obliga a elegir build.
// Cada mejora de UPGRADES lleva `weapon: '<id del arma>'` o `passive: true`.
// La fusión (Rayo Omega Solar) junta el láser y el Domo-Fish en UN solo hueco: deja uno libre.
// ---------------------------------------------------------------------------
export const MAX_WEAPON_SLOTS = 4;
export const MAX_PASSIVE_SLOTS = 4;

// Armas posibles. isOwned dice si la llevas ahora mismo.
export const WEAPON_SLOTS = [
  { id: 'laser', icon: '🔴', name: 'Láser Táctico', isOwned: (p) => !p.fusionActive },
  { id: 'fusion', icon: '☀️', name: 'Rayo Omega Solar', isOwned: (p) => Boolean(p.fusionActive) },
  { id: 'domofish', icon: DOMO_ICON, name: 'Domo-Fish 360', isOwned: (p) => Boolean(p.domoFish?.enabled) && !p.fusionActive },
  { id: 'tamper', icon: TAMPER_ICON, name: 'Ataque Tamper', isOwned: (p) => Boolean(p.tamper?.enabled) },
  { id: 'comm_loss', icon: COMMLOSS_ICON, name: 'Pérdida de comunicación', isOwned: (p) => Boolean(p.commLoss?.enabled) },
  { id: 'drones', icon: DRONE_ICON, name: 'Drones', isOwned: (p) => Boolean(p.dronesEnabled) },
  { id: 'voceo', icon: VOCEO_ICON, name: 'Voceo', isOwned: (p) => Boolean(p.voceo?.enabled) }
];

const WEAPON_SLOT_BY_ID = new Map(WEAPON_SLOTS.map(w => [w.id, w]));

export function isWeaponOwned(weaponId, stats) {
  const w = WEAPON_SLOT_BY_ID.get(weaponId);
  return Boolean(w && stats && w.isOwned(stats));
}

export function countOwnedWeapons(stats) {
  let n = 0;
  for (const w of WEAPON_SLOTS) if (w.isOwned(stats)) n++;
  return n;
}

export function isPassiveOwned(upgId, stats) {
  return (Number(stats?.upgradeCounts?.[upgId]) || 0) > 0;
}

export function countOwnedPassives(stats) {
  let n = 0;
  for (const u of UPGRADES) if (u.passive && isPassiveOwned(u.id, stats)) n++;
  return n;
}

// Mantiene stats.weaponOrder / stats.passiveOrder en el orden en que se consiguieron (para el
// HUD). Al fusionar, el Rayo Omega ocupa el hueco del láser y el del Domo-Fish queda libre.
export function syncSlotOrder(p) {
  let weapons = Array.isArray(p.weaponOrder) ? p.weaponOrder.slice() : ['laser'];
  if (p.fusionActive && !weapons.includes('fusion')) {
    const i = weapons.indexOf('laser');
    if (i >= 0) weapons[i] = 'fusion';
  }
  weapons = weapons.filter(id => isWeaponOwned(id, p));
  WEAPON_SLOTS.forEach(w => { if (w.isOwned(p) && !weapons.includes(w.id)) weapons.push(w.id); });
  p.weaponOrder = weapons;

  const passives = (Array.isArray(p.passiveOrder) ? p.passiveOrder : []).filter(id => isPassiveOwned(id, p));
  UPGRADES.forEach(u => { if (u.passive && isPassiveOwned(u.id, p) && !passives.includes(u.id)) passives.push(u.id); });
  p.passiveOrder = passives;
  // El HUD solo redibuja los huecos cuando cambia este número.
  p.slotVersion = (p.slotVersion || 0) + 1;
}

// Nivel de un arma para el HUD: 1 al activarla + cada mejora suya. Con la fusión se suman las
// del láser y las del Domo-Fish. maxed = todas sus mejoras están al máximo.
export function getWeaponSlotInfo(weaponId, stats) {
  const counts = stats?.upgradeCounts || {};
  const families = weaponId === 'fusion' ? ['laser', 'domofish'] : [weaponId];
  let level = 1;
  let maxed = true;
  for (const u of UPGRADES) {
    if (!families.includes(u.weapon) || ACTIVATOR_UPGRADE_IDS.has(u.id)) continue;
    const c = Number(counts[u.id]) || 0;
    level += c;
    if (u.maxLevel && c < u.maxLevel) maxed = false;
  }
  // La fusión ya no admite mejoras del láser ni del Domo: se muestra como evolución.
  if (weaponId === 'fusion') maxed = true;
  return { ...WEAPON_SLOT_BY_ID.get(weaponId), level, maxed };
}

export function getPassiveSlotInfo(upgId, stats) {
  const upg = UPGRADES.find(u => u.id === upgId);
  const level = Number(stats?.upgradeCounts?.[upgId]) || 0;
  return { id: upgId, icon: upg?.icon || '?', name: upg?.title || upgId, level, maxed: Boolean(upg?.maxLevel && level >= upg.maxLevel) };
}

// ¿Se puede ofrecer esta mejora? Cumple sus requisitos, no ha llegado a su nivel máximo y, si es
// un arma o pasiva nueva, queda un hueco libre.
export function isUpgradeAvailable(upg, stats) {
  if (upg.requires && !upg.requires(stats)) return false;
  const taken = Number(stats?.upgradeCounts?.[upg.id]) || 0;
  if (upg.maxLevel && taken >= upg.maxLevel) return false;
  if (upg.weapon && !isWeaponOwned(upg.weapon, stats) && countOwnedWeapons(stats) >= MAX_WEAPON_SLOTS) return false;
  if (upg.passive && taken === 0 && countOwnedPassives(stats) >= MAX_PASSIVE_SLOTS) return false;
  return true;
}

export function activateVoceo(p) {
  p.voceo.enabled = true;
  p.voceo.timer = 0.3;
}

export const UPGRADES = [
  {
    id: 'firerate',
    weapon: 'laser',
    maxLevel: 5,
    icon: '🔴',
    title: 'Overclocking',
    desc: 'Aumenta cadencia de disparo del láser básico',
    requires: (p) => !p.fusionActive,
    apply: (p) => { p.weapon.cooldown *= 0.78; }
  },
  {
    id: 'damage',
    weapon: 'laser',
    maxLevel: 5,
    icon: '🔴',
    title: 'Alta Potencia',
    desc: 'Aumenta daño base del láser básico',
    requires: (p) => !p.fusionActive,
    apply: (p) => { p.weapon.damage = Math.round(p.weapon.damage * 1.32); }
  },
  {
    id: 'multishot',
    weapon: 'laser',
    maxLevel: 4,
    icon: '🔴',
    title: 'Bi-Spectrum',
    desc: '+1 disparo láser simultáneo',
    requires: (p) => !p.fusionActive,
    apply: (p) => { p.weapon.projectileCount += 1; }
  },
  {
    id: 'pierce',
    weapon: 'laser',
    maxLevel: 4,
    icon: '🔴',
    title: 'Láser Perforante',
    desc: 'Cada láser básico atraviesa +1 enemigo',
    requires: (p) => !p.fusionActive,
    apply: (p) => { p.weapon.pierce += 1; }
  },
  {
    id: 'domofish360',
    weapon: 'domofish',
    maxLevel: 1,
    icon: DOMO_ICON,
    title: 'Domo-Fish 360',
    desc: 'Activa un anillo circular de 4 láseres alrededor de ti',
    requires: (p) => !p.domoFish?.enabled && !p.fusionActive,
    apply: (p) => { activateDomoFish(p); }
  },
  {
    id: 'domofish_rays',
    weapon: 'domofish',
    maxLevel: 5,
    icon: DOMO_ICON,
    title: 'Ráfaga Domo',
    desc: '+2 proyectiles por anillo de Domo-Fish 360',
    requires: (p) => Boolean(p.domoFish?.enabled) && !p.fusionActive && (p.domoFish.rays || 4) < 36,
    apply: (p) => {
      p.domoFish.rays = Math.min(36, (p.domoFish.rays || 4) + 2);
      registerDomoFishUpgradePickup(p);
    }
  },
  {
    id: 'domofish_firerate',
    weapon: 'domofish',
    maxLevel: 5,
    icon: DOMO_ICON,
    title: 'Cadencia Domo',
    desc: 'Aumenta la velocidad de disparo de Domo-Fish',
    requires: (p) => Boolean(p.domoFish?.enabled) && !p.fusionActive && (p.domoFish.baseCooldown || 3.2) > 1.1,
    apply: (p) => {
      p.domoFish.baseCooldown = Math.max(1.1, Number((p.domoFish.baseCooldown / 1.2).toFixed(3)));
      registerDomoFishUpgradePickup(p);
    }
  },
  {
    id: 'domofish_damage',
    weapon: 'domofish',
    maxLevel: 5,
    icon: DOMO_ICON,
    title: 'Potencia Domo',
    desc: 'Aumenta el daño de los láseres de Domo-Fish',
    requires: (p) => Boolean(p.domoFish?.enabled) && !p.fusionActive,
    apply: (p) => {
      p.domoFish.baseDamage = Math.round(p.domoFish.baseDamage * 1.3);
      registerDomoFishUpgradePickup(p);
    }
  },
  {
    id: 'tamper_attack',
    weapon: 'tamper',
    maxLevel: 1,
    icon: TAMPER_ICON,
    title: 'Ataque Tamper',
    desc: 'Cada 3s cae un rayo del cielo sobre 1 enemigo aleatorio',
    requires: (p) => !p.tamper?.enabled,
    apply: (p) => { upgradeTamperAttack(p); }
  },
  {
    id: 'tamper_cd',
    weapon: 'tamper',
    maxLevel: 5,
    icon: TAMPER_ICON,
    title: 'Pulso Tamper',
    desc: 'Reduce el tiempo entre rayos de Ataque Tamper',
    requires: (p) => Boolean(p.tamper?.enabled) && (p.tamper.cooldown || 3.0) > 1.0,
    apply: (p) => { p.tamper.cooldown = Math.max(1.0, Number((p.tamper.cooldown * 0.82).toFixed(3))); }
  },
  {
    id: 'tamper_targets',
    weapon: 'tamper',
    maxLevel: 5,
    icon: TAMPER_ICON,
    title: 'Arco Tamper',
    desc: '+1 enemigo aleatorio golpeado por Ataque Tamper',
    requires: (p) => Boolean(p.tamper?.enabled) && (p.tamper.targets || 1) < 8,
    apply: (p) => { p.tamper.targets = Math.min(8, (p.tamper.targets || 1) + 1); }
  },
  {
    id: 'tamper_dmg',
    weapon: 'tamper',
    maxLevel: 5,
    icon: TAMPER_ICON,
    title: 'Voltaje Tamper',
    desc: 'Aumenta el daño de los rayos de Ataque Tamper',
    requires: (p) => Boolean(p.tamper?.enabled),
    apply: (p) => { p.tamper.damage = Math.round(p.tamper.damage * 1.3); }
  },
  {
    id: 'comm_loss_attack',
    weapon: 'comm_loss',
    maxLevel: 1,
    icon: COMMLOSS_ICON,
    title: 'Pérdida de comunicación parcial',
    desc: 'Cada 8s desconecta y aturde en el sitio a 1-2 enemigos aleatorios',
    requires: (p) => !p.commLoss?.enabled,
    apply: (p) => { activateCommLoss(p); }
  },
  {
    id: 'comm_loss_cd',
    weapon: 'comm_loss',
    maxLevel: 5,
    icon: COMMLOSS_ICON,
    title: 'Interferencia Continua',
    desc: 'Reduce el tiempo de recarga de Pérdida de comunicación parcial',
    requires: (p) => Boolean(p.commLoss?.enabled) && (p.commLoss.cooldown || 8) > 3.2,
    apply: (p) => { p.commLoss.cooldown = Math.max(3.2, Number((p.commLoss.cooldown * 0.82).toFixed(2))); }
  },
  {
    id: 'comm_loss_targets',
    weapon: 'comm_loss',
    maxLevel: 5,
    icon: COMMLOSS_ICON,
    title: 'Caída de Red Masiva',
    desc: 'Aumenta el número aleatorio de enemigos stuneados por pulso (+1/+2)',
    requires: (p) => Boolean(p.commLoss?.enabled) && (p.commLoss.maxTargets || 2) < 12,
    apply: (p) => {
      p.commLoss.minTargets = Math.min(8, (p.commLoss.minTargets || 1) + 1);
      p.commLoss.maxTargets = Math.min(12, (p.commLoss.maxTargets || 2) + 2);
    }
  },
  {
    id: 'comm_loss_duration',
    weapon: 'comm_loss',
    maxLevel: 5,
    icon: COMMLOSS_ICON,
    title: 'Reconexión Lenta',
    desc: 'Aumenta la duración del aturdimiento por pérdida de señal (+0.7s)',
    requires: (p) => Boolean(p.commLoss?.enabled) && (p.commLoss.stunDuration || 2.4) < 6.0,
    apply: (p) => { p.commLoss.stunDuration = Math.min(6.0, Number(((p.commLoss.stunDuration || 2.4) + 0.7).toFixed(2))); }
  },
  {
    id: 'orbital',
    weapon: 'drones',
    maxLevel: 1,
    icon: DRONE_ICON,
    title: 'Dron de Vigilancia',
    desc: 'Activa un dron orbital que daña a los enemigos cercanos',
    requires: (p) => !p.dronesEnabled,
    apply: (p) => { activateDrones(p); }
  },
  {
    id: 'drone_count',
    weapon: 'drones',
    maxLevel: 5,
    icon: DRONE_ICON,
    title: 'Enjambre de Drones',
    desc: '+1 dron defensor orbital girando a tu alrededor',
    requires: (p) => Boolean(p.dronesEnabled) && (p.orbitals || 1) < 8,
    apply: (p) => { p.orbitals = Math.min(8, (p.orbitals || 1) + 1); }
  },
  {
    id: 'drone_speed',
    weapon: 'drones',
    maxLevel: 4,
    icon: DRONE_ICON,
    title: 'Propulsores de Dron',
    desc: 'Aumenta la velocidad de giro de los drones orbitales',
    requires: (p) => Boolean(p.dronesEnabled),
    apply: (p) => { p.droneOrbitSpeed = Number((p.droneOrbitSpeed * 1.35).toFixed(3)); }
  },
  {
    id: 'drone_area',
    weapon: 'drones',
    maxLevel: 5,
    icon: DRONE_ICON,
    title: 'Alcance de Dron',
    desc: 'Aumenta el radio de órbita y mayor área de patrulla de los drones',
    requires: (p) => Boolean(p.dronesEnabled) && (p.droneOrbitRadius || 68) < 145,
    apply: (p) => { p.droneOrbitRadius = Math.min(145, p.droneOrbitRadius + 12); }
  },
  {
    id: 'global_damage',
    passive: true,
    maxLevel: 5,
    icon: '☢️',
    title: 'Operativa',
    desc: 'Aumenta el daño de TODOS tus ataques y drones',
    apply: (p) => { p.globalDamageMult = Number((p.globalDamageMult * 1.18).toFixed(3)); }
  },
  {
    id: 'global_firerate',
    passive: true,
    maxLevel: 5,
    icon: '☕',
    title: 'Cafeína',
    desc: 'Aumenta la cadencia de TODOS tus ataques',
    apply: (p) => { p.globalFirerateMult = Number((p.globalFirerateMult * 1.15).toFixed(3)); }
  },
  {
    id: 'speed',
    passive: true,
    maxLevel: 4,
    icon: '🥾',
    title: 'Botas de seguridad',
    desc: 'Aumenta tu velocidad de movimiento',
    apply: (p) => { p.speed *= 1.16; }
  },
  {
    id: 'maxhp',
    passive: true,
    maxLevel: 5,
    icon: '❤️',
    title: 'Blindaje Reforzado',
    desc: '+30 salud máxima y curación total',
    // Cura por completo: pensada como salvavidas en situaciones críticas.
    apply: (p) => { p.maxHp += 30; p.hp = p.maxHp; }
  },
  {
    id: 'veterancy',
    passive: true,
    maxLevel: 5,
    icon: '🛡️',
    title: 'Veteranía',
    desc: 'Aumenta la reducción de daño recibido (cada nivel aporta más)',
    requires: (p) => (p.damageReduction || 0) < 0.75,
    apply: (p) => { applyVeterancyUpgrade(p); }
  },
  {
    id: 'magnet',
    passive: true,
    maxLevel: 4,
    icon: '🧲',
    title: 'Imán de Suministros',
    desc: 'Aumenta tu radio de recolección (+50%)',
    apply: (p) => { p.pickupRange *= 1.5; }
  },
  {
    id: 'voceo',
    weapon: 'voceo',
    maxLevel: 1,
    icon: VOCEO_ICON,
    title: 'Voceo',
    desc: 'Ondas de sonido a tu alrededor que dañan y ralentizan a los enemigos',
    requires: (p) => !p.voceo?.enabled,
    apply: (p) => { activateVoceo(p); }
  },
  {
    id: 'voceo_dmg',
    weapon: 'voceo',
    maxLevel: 5,
    icon: VOCEO_ICON,
    title: 'Volumen',
    desc: 'Aumenta el daño de las ondas de Voceo',
    requires: (p) => Boolean(p.voceo?.enabled),
    apply: (p) => { p.voceo.damage = Math.round(p.voceo.damage * 1.3); }
  },
  {
    id: 'voceo_area',
    weapon: 'voceo',
    maxLevel: 5,
    icon: VOCEO_ICON,
    title: 'Megáfono',
    desc: 'Aumenta el alcance de las ondas de Voceo (+15%)',
    requires: (p) => Boolean(p.voceo?.enabled),
    apply: (p) => { p.voceo.radius = Math.round(p.voceo.radius * 1.15); }
  },
  {
    id: 'luck',
    passive: true,
    maxLevel: 5,
    icon: '🍀',
    title: 'Suerte',
    desc: '+6% de golpe crítico (x2 daño) y más gemas raras y objetos',
    apply: (p) => {
      p.critChance = Number(((p.critChance || 0) + 0.06).toFixed(3));
      p.luck = Number(((p.luck || 1) + 0.1).toFixed(2));
    }
  }
];

// Opciones de relleno: solo aparecen cuando no quedan suficientes mejoras disponibles
// (todas al nivel máximo). Reciben la escena para poder dar chatarra.
export const FALLBACK_UPGRADES = [
  {
    id: 'fallback_heal',
    isFallback: true,
    icon: '🥪',
    title: 'Serranito',
    desc: 'Recupera el 30% de tu salud máxima',
    apply: (p) => { p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.3)); }
  },
  {
    id: 'fallback_scrap',
    isFallback: true,
    // Símbolo del euro en amarillo (estilo .icon-euro en style.css)
    icon: '<span class="icon-euro">€</span>',
    title: 'Horas Extra',
    desc: '+10 de chatarra para la tienda',
    apply: (p, scene) => { if (scene) scene.runChapasCollected = (scene.runChapasCollected || 0) + 10; }
  }
];
