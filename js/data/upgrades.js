// @ts-nocheck
// Mejoras de subida de nivel (ticket): pasivas, relleno y reglas de huecos y niveles.
// Las mejoras de cada ARMA están en su ficha (js/weapons/*.js); aquí se juntan en UPGRADES.
import { WEAPONS, WEAPON_BY_ID, isWeaponOwned, isWeaponMaxed, getWeaponLevel, getWeaponMaxLevel } from '../weapons/index.js?v=224';
import { isEvolved, isEvolutionReady } from './evolutions.js?v=224';
import { isShopWeapon } from './weaponShop.js?v=224';

// Tope de reducción de daño (pasiva + expendedora). Debe coincidir con getReducedDamage (js/utils.js).
export const MAX_DAMAGE_REDUCTION = 0.5;

export function applyVeterancyUpgrade(p) {
  p.veterancyLevel = (p.veterancyLevel || 0) + 1;
  // NV.1-5: +3 %, +4 %, +5 %, +6 %, +7 % = 25 % al máximo (antes 45 %; ver Vampire Survivors: la
  // Armadura quita 1 punto plano por nivel). Con la expendedora, 40 %.
  const stepGain = 0.03 + (p.veterancyLevel - 1) * 0.01;
  p.damageReduction = Math.min(MAX_DAMAGE_REDUCTION, Number(((p.damageReduction || 0) + stepGain).toFixed(4)));
}

// Pasivas que SUMAN por nivel (como en Vampire Survivors: Espinacas +10 % por nivel = +50 %), no
// que multiplican sobre lo anterior (×1,18 cinco veces eran +129 %). Cada nivel multiplica por el
// cociente entre el total nuevo y el anterior, así la pasiva aporta exactamente 1 + perLevel × nivel
// y se respetan los demás multiplicadores (expendedora, Operador Corrupto...).
// Se llama desde apply(): upgradeCounts ya lleva el nivel nuevo (applyUpgradePick lo cuenta antes).
function additiveStep(p, id, perLevel) {
  const n = Number(p.upgradeCounts?.[id]) || 1;
  return (1 + perLevel * n) / (1 + perLevel * (n - 1));
}

// Pasivas: mejoran al jugador (no son armas). Varias son ingrediente de una evolución.
export const PASSIVE_UPGRADES = [
  {
    id: 'global_damage',
    maxLevel: 5,
    icon: '☢️',
    title: 'Operativa',
    desc: '+12 % de daño en TODOS tus ataques y drones',
    apply: (p) => { p.globalDamageMult = Number((p.globalDamageMult * additiveStep(p, 'global_damage', 0.12)).toFixed(4)); }
  },
  {
    id: 'global_firerate',
    maxLevel: 5,
    icon: '☕',
    title: 'Cafeína',
    desc: '+12 % de cadencia en TODOS tus ataques',
    apply: (p) => { p.globalFirerateMult = Number((p.globalFirerateMult * additiveStep(p, 'global_firerate', 0.12)).toFixed(4)); }
  },
  {
    id: 'speed',
    maxLevel: 4,
    icon: '🥾',
    title: 'Botas de seguridad',
    desc: '+10 % de velocidad de movimiento',
    apply: (p) => { p.speed *= additiveStep(p, 'speed', 0.1); }
  },
  {
    id: 'maxhp',
    maxLevel: 5,
    // Cruz roja: no hay emoji, así que es el símbolo ✚ en rojo (estilo .icon-red-cross en
    // style.css). En el HUD (texto del juego, no HTML) se usa hudIcon con el color hudColor.
    icon: '<span class="icon-red-cross">✚</span>',
    hudIcon: '✚',
    hudColor: '#ef4444',
    title: 'Restauración',
    desc: '+25 salud máxima y recupera 25 de salud',
    // Antes curaba por completo: con 5 niveles eran 5 botiquines gratis.
    // También cura el veneno de las setas (systems/spores.js).
    apply: (p, scene) => { p.maxHp += 25; p.hp = Math.min(p.maxHp, p.hp + 25); scene?.curePoison?.(); }
  },
  {
    id: 'veterancy',
    maxLevel: 5,
    icon: '🛡️',
    title: 'Veteranía',
    desc: 'Aumenta la reducción de daño recibido (cada nivel aporta más)',
    requires: (p) => (p.damageReduction || 0) < MAX_DAMAGE_REDUCTION,
    apply: (p) => { applyVeterancyUpgrade(p); }
  },
  {
    id: 'magnet',
    maxLevel: 4,
    icon: '🧲',
    title: 'Imán de Suministros',
    desc: 'Aumenta tu radio de recolección (+30%)',
    apply: (p) => { p.pickupRange *= 1.3; }
  },
  {
    id: 'senses',
    maxLevel: 5,
    icon: '👁️',
    title: 'Sentidos',
    desc: 'Aumenta un 10% el área de tus armas de área (Defensa, Voceo, órbita de los Drones y descarga del Ataque estático)',
    apply: (p) => { p.areaMult = Number(((p.areaMult || 1) * 1.1).toFixed(3)); }
  },
  {
    id: 'luck',
    maxLevel: 5,
    icon: '🍀',
    title: 'Suerte',
    // +3 % de crítico por nivel (15/12/2026; antes +5 %: con la tienda se llegaba al 40-48 % de críticos ×2).
    // La Suerte: más objetos rompibles y mejores (systems/breakables.js) y más tickets de 4 opciones (levelup.js).
    desc: '+3% de golpe crítico (x2 daño) y más Suerte: más objetos y más tickets de 4 opciones',
    apply: (p) => {
      p.critChance = Number(((p.critChance || 0) + 0.03).toFixed(3));
      p.luck = Number(((p.luck || 1) + 0.1).toFixed(2));
    }
  },
  {
    // DESODORANTE (15/12/2026; como Laurel en Vampire Survivors): una burbuja te rodea y bloquea el siguiente
    // golpe (nivel 2: los 2 siguientes). Al romperse del todo se regenera entera a los DEODORANT.recharge s
    // (systems/deodorant.js). Solo 2 niveles y sale poco en el ticket (rarity: peso en el sorteo; el resto, 1).
    id: 'deodorant',
    maxLevel: 2,
    rarity: 0.35,
    icon: '🧴',
    title: 'Desodorante',
    desc: 'Una burbuja te protege y bloquea el siguiente golpe (nivel 2: los 2 siguientes). Se regenera a los 16 s',
    apply: (p) => {
      p.deodorant = p.deodorant || { charges: 0, max: 0, t: 0 };
      p.deodorant.max += 1;
      p.deodorant.charges = p.deodorant.max;
      p.deodorant.t = 0;
    }
  },
  {
    // CONVENIO COLECTIVO (16/12/2026; como el Spellbinder de Vampire Survivors): lo pactado dura más.
    // +10 % de duración por nivel (st.durationMult) en: tiempo fuera de los Drones, llamas y quemadura de
    // la PCI, vida de los esqueletos, batería de las torretas, aturdimiento de la Pérdida de comunicación
    // y ralentización del Voceo.
    id: 'duration',
    maxLevel: 5,
    icon: '📜',
    title: 'Convenio colectivo',
    desc: '+10 % de duración: drones, llamas, esqueletos, torretas, aturdimientos y ralentizaciones',
    apply: (p) => { p.durationMult = Number(((p.durationMult || 1) + 0.1).toFixed(3)); }
  }
];

// Todas las mejoras del ticket: las de cada arma (con weapon: id del arma) + las pasivas (passive: true).
export const UPGRADES = [
  ...WEAPONS.flatMap(w => w.upgrades.map(u => ({ ...u, weapon: w.id }))),
  ...PASSIVE_UPGRADES.map(u => ({ ...u, passive: true }))
];

const UPGRADE_BY_ID = new Map(UPGRADES.map(u => [u.id, u]));

export function getUpgradeTagLabel(upg, stats) {
  // Arma o pasiva nueva: indica qué hueco va a ocupar (p. ej. "ARMA NUEVA 3/4").
  if (upg.activator) {
    return `ARMA NUEVA ${countOwnedWeapons(stats) + 1}/${MAX_WEAPON_SLOTS}`;
  }
  if (upg.isFallback) return 'EXTRA';
  const takenCount = Number(stats?.upgradeCounts?.[upg.id]) || 0;
  if (upg.passive && takenCount === 0) {
    return `PASIVA NUEVA ${countOwnedPassives(stats) + 1}/${MAX_PASSIVE_SLOTS}`;
  }
  // Mejora de arma: nivel del arma al que la lleva (p. ej. "ARMA NV.5/8").
  if (upg.weapon) {
    const next = getWeaponLevel(upg.weapon, stats) + 1;
    const max = getWeaponMaxLevel(upg.weapon);
    return next >= max ? 'ARMA → MAX' : `ARMA NV.${next}/${max}`;
  }
  return upg.maxLevel ? `NV.${takenCount + 1}/${upg.maxLevel}` : `NV.${takenCount + 1}`;
}

// ---------------------------------------------------------------------------
// HUECOS DE ARMAS Y PASIVAS (como en Vampire Survivors)
// Como mucho MAX_WEAPON_SLOTS armas y MAX_PASSIVE_SLOTS pasivas por partida. Con los huecos
// llenos, el ticket ya no ofrece armas o pasivas NUEVAS, solo mejorar las que tienes: así cada
// partida obliga a elegir build.
// Las evoluciones que consumen un arma (Rayo Omega Solar ← Domo-Fish) liberan su hueco.
// ---------------------------------------------------------------------------
// 5 y 5 (antes 4 y 4): con más huecos se tarda más en tenerlo todo al máximo y el ticket deja
// de ofrecer solo Serranitos y Horas Extra a mitad de turno. El HUD se adapta solo.
export const MAX_WEAPON_SLOTS = 5;
export const MAX_PASSIVE_SLOTS = 5;

export { isWeaponOwned };

export function countOwnedWeapons(stats) {
  let n = 0;
  for (const w of WEAPONS) if (isWeaponOwned(w.id, stats)) n++;
  return n;
}

export function isPassiveOwned(upgId, stats) {
  return (Number(stats?.upgradeCounts?.[upgId]) || 0) > 0;
}

export function countOwnedPassives(stats) {
  let n = 0;
  for (const u of PASSIVE_UPGRADES) if (isPassiveOwned(u.id, stats)) n++;
  return n;
}

// Arma inicial del personaje (data/characters.js → startingWeapon): se activa con su propia mejora
// "activadora" (sin contarla en el ticket) y ocupa el primer hueco. Si no existe, el láser.
export function applyStartingWeapon(stats, weaponId) {
  const w = WEAPON_BY_ID.get(weaponId) || WEAPON_BY_ID.get('laser');
  const activator = w.upgrades.find(u => u.activator);
  if (activator) activator.apply(stats);
  applyAmountBonus(stats, w.id);
  stats.weaponOrder = [w.id];
}

// Inventario (mejora de la tienda perm_amount; stats.amountBonus): al activarse un arma, +n a su
// "cuántos" (disparos, puños, torretas...) con su ficha `amount(p, n)` (js/weapons/). Las que no la
// tienen (el Voceo, un aura) no cambian. Los topes de sus mejoras del ticket se respetan.
export function applyAmountBonus(stats, weaponId) {
  const n = stats.amountBonus || 0;
  const w = WEAPON_BY_ID.get(weaponId);
  if (n > 0 && w && typeof w.amount === 'function') w.amount(stats, n);
}

// Orden de huecos por defecto (si se pierde): las armas que se llevan, en el orden del registro.
export function getStartingWeaponOrder() {
  return [];
}

// Mantiene stats.weaponOrder / stats.passiveOrder en el orden en que se consiguieron (para el
// HUD). Un arma consumida por una evolución desaparece y su hueco queda libre.
export function syncSlotOrder(p) {
  const weapons = (Array.isArray(p.weaponOrder) ? p.weaponOrder : getStartingWeaponOrder()).filter(id => isWeaponOwned(id, p));
  WEAPONS.forEach(w => { if (isWeaponOwned(w.id, p) && !weapons.includes(w.id)) weapons.push(w.id); });
  p.weaponOrder = weapons;

  const passives = (Array.isArray(p.passiveOrder) ? p.passiveOrder : []).filter(id => isPassiveOwned(id, p));
  PASSIVE_UPGRADES.forEach(u => { if (isPassiveOwned(u.id, p) && !passives.includes(u.id)) passives.push(u.id); });
  p.passiveOrder = passives;
  // El HUD solo redibuja los huecos cuando cambia este número.
  p.slotVersion = (p.slotVersion || 0) + 1;
}

// Datos de un hueco de arma para el HUD. Si ya ha evolucionado se muestra la evolución.
export function getWeaponSlotInfo(weaponId, stats) {
  const w = WEAPON_BY_ID.get(weaponId);
  const evolved = isEvolved(stats, weaponId);
  return {
    id: weaponId,
    icon: evolved ? w.evolution.icon : w.icon,
    // Imagen para el HUD (armas sin emoji, p. ej. la Defensa); se carga en SurvivorScene.preload().
    iconKey: !evolved && w.iconImage ? `icon_${w.id}` : null,
    name: evolved ? w.evolution.name : w.name,
    level: getWeaponLevel(weaponId, stats),
    maxed: isWeaponMaxed(weaponId, stats),
    evolved,
    ready: isEvolutionReady(w, stats)
  };
}

export function getPassiveSlotInfo(upgId, stats) {
  const upg = UPGRADE_BY_ID.get(upgId);
  const level = Number(stats?.upgradeCounts?.[upgId]) || 0;
  // hudIcon / hudColor: para iconos que en HTML llevan estilo (p. ej. la cruz roja de Restauración).
  return {
    id: upgId, icon: upg?.hudIcon || upg?.icon || '?', iconColor: upg?.hudColor || null,
    name: upg?.title || upgId, level, maxed: Boolean(upg?.maxLevel && level >= upg.maxLevel)
  };
}

// ¿Se puede ofrecer esta mejora en el ticket?
//  · cumple sus requisitos y no ha llegado a su propio máximo;
//  · si es de un arma: el arma no ha llegado a su nivel máximo ni ha sido consumida, y si es
//    nueva queda un hueco de arma libre;
//  · si es una pasiva nueva, queda un hueco de pasiva libre.
export function isUpgradeAvailable(upg, stats) {
  if (stats?.vetoed?.[upg.id]) return false; // vetada con Cambio de cuadrante (systems/levelup.js)
  if (upg.requires && !upg.requires(stats)) return false;
  const taken = Number(stats?.upgradeCounts?.[upg.id]) || 0;
  if (upg.maxLevel && taken >= upg.maxLevel) return false;
  if (upg.weapon) {
    if (stats?.consumed?.[upg.weapon]) return false;
    const owned = isWeaponOwned(upg.weapon, stats);
    // Armas de la tienda (Armas Chang Choo Yo): solo salen si las has comprado o empiezas con ella.
    if (!owned && isShopWeapon(upg.weapon) && !stats?.shopWeapons?.[upg.weapon]) return false;
    if (!owned && countOwnedWeapons(stats) >= MAX_WEAPON_SLOTS) return false;
    if (owned && !upg.activator && isWeaponMaxed(upg.weapon, stats)) return false;
  }
  if (upg.passive && taken === 0 && countOwnedPassives(stats) >= MAX_PASSIVE_SLOTS) return false;
  return true;
}

// Coge una mejora (desde el ticket o la tecla de prueba V): cuenta, aplica y actualiza los huecos.
export function applyUpgradePick(upg, stats, scene) {
  stats.upgradeCounts = stats.upgradeCounts || {};
  stats.upgradeCounts[upg.id] = (Number(stats.upgradeCounts[upg.id]) || 0) + 1;
  upg.apply(stats, scene);
  // Arma nueva cogida en el ticket: también recibe el Inventario.
  if (upg.activator && upg.weapon) applyAmountBonus(stats, upg.weapon);
  syncSlotOrder(stats);
}

// Opciones de relleno: solo aparecen cuando no quedan suficientes mejoras disponibles
// (todas al nivel máximo). Reciben la escena para poder dar chatarra.
export const FALLBACK_UPGRADES = [
  {
    id: 'fallback_heal',
    isFallback: true,
    icon: '🥪',
    title: 'Serranito',
    desc: 'Recupera el 30% de tu salud máxima',
    apply: (p, scene) => { p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.3)); scene?.curePoison?.(); }
  },
  {
    id: 'fallback_scrap',
    isFallback: true,
    // Símbolo del euro en amarillo (estilo .icon-euro en style.css)
    icon: '<span class="icon-euro">€</span>',
    title: 'Plus de Puesto', // (antes 'Horas Extra': se confundía con el modo Horas extra de los turnos)
    desc: '+10 de chatarra para la tienda',
    apply: (p, scene) => { if (scene) scene.addRunChapas(10, 'extra'); }
  }
];

// BOMBA EN EL TICKET (15/12/2026): muy de vez en cuando (TICKET_BOMB_CHANCE por ticket) sustituye a una de las
// opciones. Al elegirla, al volver a la partida explota como la bomba del suelo (systems/weapons.js →
// detonateBombDrop: daño a todos los enemigos). No ocupa hueco ni sube de nivel.
export const TICKET_BOMB_CHANCE = 0.015;
export const TICKET_BOMB = {
  id: 'ticket_bomb',
  isFallback: true, // no se puede vetar ni repetir al re-tirar
  isTicketBomb: true,
  icon: '💣',
  title: 'Bomba de mantenimiento',
  desc: '¡BOOM! Al volver a la partida, daña a todos los enemigos de la pantalla',
  apply: (p, scene) => { if (scene) scene._pendingTicketBomb = true; }
};
