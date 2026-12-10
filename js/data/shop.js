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
  {
    id: 'perm_revive',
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

// Bonificación total de una mejora con los niveles comprados (levels: meta.levels).
export function getShopBonus(levels, id) {
  const upg = SHOP_UPGRADES.find(u => u.id === id);
  if (!upg) return 0;
  return Number(((levels?.[id] || 0) * upg.perLevel).toFixed(4));
}
