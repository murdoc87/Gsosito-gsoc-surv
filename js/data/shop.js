// @ts-nocheck
// Mejoras permanentes de la tienda (máquina expendedora).
//   perLevel   lo que da cada nivel. Es el ÚNICO sitio con ese número: los textos de la tienda y las
//              estadísticas al empezar el turno (getDefaultStats en SurvivorScene.js) lo leen de aquí.
//   baseCost / stepCost   precio del nivel N = baseCost + N * stepCost.
// Las mejoras permanentes ayudan, pero no sustituyen a jugar bien (como los power-ups de Vampire
// Survivors): con todo al máximo el turno debe seguir pidiendo atención.

const pct = (v) => `${Math.round(v * 100)}%`;
const num = (v) => String(Number(v.toFixed(2))).replace('.', ',');

export const SHOP_UPGRADES = [
  {
    id: 'perm_hp',
    powerWeight: 1, // lo que pesa en la dificultad (getShopPower)
    icon: '❤️',
    name: 'Paciencia',
    desc: 'Aumenta tus puntos de salud máxima al iniciar cada turno.',
    perLevel: 10, // PS máximos
    effectLabel: (v) => `+${v} PS máximos por nivel`,
    getCurrentBonusLabel: (total) => `Bonificación actual: +${total} PS máximos`,
    baseCost: 25,
    stepCost: 20,
    maxLevel: 5
  },
  {
    id: 'perm_speed',
    powerWeight: 1, // lo que pesa en la dificultad (getShopPower)
    icon: '🥾',
    name: 'Zapatos de seguridad',
    desc: 'Incrementa tu velocidad base de desplazamiento por el perímetro.',
    perLevel: 0.03, // +3 % de velocidad (antes 5 %: +25 % al máximo; Vampire Survivors da +10 %)
    effectLabel: (v) => `+${pct(v)} velocidad inicial por nivel`,
    getCurrentBonusLabel: (total) => `Bonificación actual: +${pct(total)} velocidad inicial`,
    baseCost: 30,
    stepCost: 25,
    maxLevel: 5
  },
  {
    id: 'perm_dmg',
    powerWeight: 2, // lo que pesa en la dificultad (getShopPower)
    icon: '💥',
    name: 'SD Abierto',
    desc: 'Potencia el daño base de tu armamento desde el primer segundo.',
    perLevel: 0.05, // +5 % de daño (como Might en Vampire Survivors: +25 % al máximo)
    effectLabel: (v) => `+${pct(v)} daño inicial por nivel`,
    getCurrentBonusLabel: (total) => `Bonificación actual: +${pct(total)} daño inicial`,
    baseCost: 35,
    stepCost: 30,
    maxLevel: 5
  },
  {
    id: 'perm_dmg_red',
    powerWeight: 1.5, // lo que pesa en la dificultad (getShopPower)
    icon: '🛡️',
    name: 'Veteranía',
    desc: 'Reduce de forma permanente todo el daño recibido por impactos.',
    perLevel: 0.03, // -3 % de daño recibido
    effectLabel: (v) => `+${pct(v)} reducción de daño por nivel`,
    getCurrentBonusLabel: (total) => `Bonificación actual: -${pct(total)} daño recibido`,
    baseCost: 40,
    stepCost: 35,
    maxLevel: 5
  },
  {
    id: 'perm_xp',
    powerWeight: 0.5, // lo que pesa en la dificultad (getShopPower)
    icon: '⚡',
    name: 'Deberías de saberlo...',
    desc: 'Incrementa el valor base de cada cristal de experiencia recogido en partida.',
    perLevel: 0.03, // +3 % de XP (como Growth en Vampire Survivors: +15 % al máximo)
    effectLabel: (v) => `+${pct(v)} valor XP base por nivel`,
    getCurrentBonusLabel: (total) => `Bonificación actual: +${pct(total)} valor XP base`,
    baseCost: 35,
    stepCost: 30,
    maxLevel: 5
  },
  {
    id: 'perm_reroll',
    powerWeight: 0.5, // lo que pesa en la dificultad (getShopPower)
    icon: '🔄',
    name: 'Cambio de papel',
    desc: 'Permite reimprimir el ticket de mejoras para obtener opciones distintas.',
    perLevel: 1, // re-tiradas por partida
    effectLabel: (v) => `+${v} re-tirada de ticket por partida por nivel`,
    getCurrentBonusLabel: (total) => `Bonificación actual: ${total} re-tirada${total === 1 ? '' : 's'} por partida`,
    baseCost: 60,
    stepCost: 60,
    maxLevel: 3
  },
  {
    id: 'perm_regen',
    powerWeight: 1, // lo que pesa en la dificultad (getShopPower)
    icon: '🕒',
    name: 'Tiempo de Descanso',
    desc: 'Regenera tu salud poco a poco durante el turno.',
    perLevel: 0.12, // PS por segundo (antes 0,15; Vampire Survivors: 0,1)
    effectLabel: (v) => `+${num(v)} PS por segundo por nivel`,
    getCurrentBonusLabel: (total) => `Bonificación actual: +${num(total)} PS/s`,
    baseCost: 40,
    stepCost: 35,
    maxLevel: 5
  },
  {
    id: 'perm_magnet',
    powerWeight: 0.5, // lo que pesa en la dificultad (getShopPower)
    icon: '🧲',
    name: 'Manos Largas',
    desc: 'Amplía el radio desde el que atraes gemas, chatarra y objetos del suelo.',
    perLevel: 0.10, // +10 % de radio de recogida
    effectLabel: (v) => `+${pct(v)} radio de recogida por nivel`,
    getCurrentBonusLabel: (total) => `Bonificación actual: +${pct(total)} radio de recogida`,
    baseCost: 30,
    stepCost: 25,
    maxLevel: 5
  },
  // 12/12/2026: cuatro mejoras más (la máquina pasó a 5 huecos por fila: caben 15).
  {
    id: 'perm_firerate',
    powerWeight: 2, // lo que pesa en la dificultad (getShopPower)
    icon: '🍫',
    name: 'Chocolatito de máquina',
    desc: 'Todas tus armas disparan un poco más rápido desde el principio del turno.',
    perLevel: 0.03, // +3 % de cadencia (como Cooldown en Vampire Survivors: +15 % al máximo)
    effectLabel: (v) => `+${pct(v)} cadencia por nivel`,
    getCurrentBonusLabel: (total) => `Bonificación actual: +${pct(total)} cadencia`,
    baseCost: 35,
    stepCost: 30,
    maxLevel: 5
  },
  {
    id: 'perm_area',
    powerWeight: 1, // lo que pesa en la dificultad (getShopPower)
    icon: '🐟',
    name: 'Corrección de ojo de pez',
    desc: 'Aumenta el área de tus armas de área (Defensa, Voceo, órbita de los Drones...).',
    perLevel: 0.04, // +4 % de área (como Area en Vampire Survivors: +20 % al máximo)
    effectLabel: (v) => `+${pct(v)} área por nivel`,
    getCurrentBonusLabel: (total) => `Bonificación actual: +${pct(total)} área`,
    baseCost: 35,
    stepCost: 30,
    maxLevel: 5
  },
  {
    id: 'perm_luck',
    powerWeight: 1, // lo que pesa en la dificultad (getShopPower)
    icon: '🎫',
    name: 'Boleto de sorteo de Navidad',
    desc: 'Más golpes críticos y más suerte con las gemas raras y los objetos.',
    // perLevel: probabilidad de crítico (+2 %). La suerte sube LUCK_PER_CRIT veces eso (+5 % por nivel).
    perLevel: 0.02,
    effectLabel: (v) => `+${pct(v)} crítico y +${pct(v * LUCK_PER_CRIT)} suerte por nivel`,
    getCurrentBonusLabel: (total) => `Bonificación actual: +${pct(total)} crítico y +${pct(total * LUCK_PER_CRIT)} suerte`,
    baseCost: 40,
    stepCost: 35,
    maxLevel: 5
  },
  {
    id: 'perm_amount',
    powerWeight: 2, // lo que pesa en la dificultad (getShopPower)
    icon: '📦',
    name: 'Inventario',
    desc: 'Todas tus armas empiezan con un proyectil o unidad más (un disparo más del láser, un puño, una torreta, un esqueleto...). El Voceo no cambia.',
    perLevel: 1, // +1 (como Amount en Vampire Survivors). Se aplica al activarse cada arma (data/upgrades.js → applyAmountBonus).
    effectLabel: (v) => `+${v} proyectil o unidad por arma`,
    getCurrentBonusLabel: (total) => `Bonificación actual: +${total} por arma`,
    baseCost: 500,
    stepCost: 500,
    maxLevel: 1
  },
  {
    id: 'perm_revive',
    powerWeight: 1.5, // lo que pesa en la dificultad (getShopPower)
    // Corazón con halo de ángel: el halo se dibuja con CSS (.icon-halo-heart en style.css).
    icon: '<span class="icon-halo-heart">❤️</span>',
    name: 'Protocolo Lázaro',
    desc: 'Al caer en combate te reactivas con el 50% de la vida y una onda expansiva que aparta a los enemigos.',
    perLevel: 1, // resurrecciones por partida
    effectLabel: (v) => `+${v} resurrección por partida por nivel`,
    getCurrentBonusLabel: (total) => `Bonificación actual: ${total} ${total === 1 ? 'resurrección' : 'resurrecciones'} por partida`,
    // La mejora más cara de la tienda: 600. Solo 1 nivel (10/12/2026; antes 2, era demasiado): la
    // segunda resurrección es el regalo del Operador Corrupto, solo para ese turno (corruptOperator.js).
    // Quien ya había comprado el 2.º nivel recupera su chatarra al cargar (meta.js → loadMeta).
    baseCost: 600,
    stepCost: 600,
    maxLevel: 1
  }
];

// Suerte del Boleto de sorteo de Navidad (perm_luck): +LUCK_PER_CRIT × el crítico que da.
export const LUCK_PER_CRIT = 2.5;

// DIFICULTAD SEGÚN LA TIENDA (12/12/2026): cuanto más tienes comprado (y activo), más duros son los
// enemigos y los jefes, desde el principio del turno (se suma a la dureza del turno y a la de tu
// equipo de la partida: data/shifts/index.js → getShiftToughness).
//   getShopPower(levels): 0-1 = Σ (nivel / máx. × powerWeight) / Σ powerWeight. levels: los ACTIVOS
//     (meta.js → getActiveLevels: con MEJORAS: OFF o la mejora desactivada, no cuentan).
//   SHOP_TOUGHNESS: con la tienda entera, vida ×(1 + hp) y daño que recibes ×(1 + damage); entra poco
//     a poco en los primeros `ramp` segundos del turno. Se aplica en systems/pressure.js → getShopMult.
export const SHOP_TOUGHNESS = { hp: 0.4, damage: 0.15, ramp: 120 };

export function getShopPower(levels) {
  let got = 0;
  let total = 0;
  SHOP_UPGRADES.forEach(u => {
    const w = u.powerWeight ?? 1;
    total += w;
    got += w * Math.min(1, (Number(levels?.[u.id]) || 0) / (u.maxLevel || 1));
  });
  return total > 0 ? Number((got / total).toFixed(4)) : 0;
}

// Multiplicadores { hp, damage } de la tienda en el segundo t del turno.
export function getShopToughness(shopPower, t) {
  const k = Math.min(1, Math.max(0, t || 0) / SHOP_TOUGHNESS.ramp);
  const sp = Math.max(0, Math.min(1, shopPower || 0)) * k;
  return { hp: 1 + SHOP_TOUGHNESS.hp * sp, damage: 1 + SHOP_TOUGHNESS.damage * sp };
}

// Bonificación total de una mejora con los niveles comprados (levels: meta.levels).
export function getShopBonus(levels, id) {
  const upg = SHOP_UPGRADES.find(u => u.id === id);
  if (!upg) return 0;
  return Number(((levels?.[id] || 0) * upg.perLevel).toFixed(4));
}
