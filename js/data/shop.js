// @ts-nocheck
// Mejoras permanentes de la tienda (máquina expendedora).

export const SHOP_UPGRADES = [
  {
    id: 'perm_hp',
    icon: '❤️',
    name: 'Paciencia',
    desc: 'Aumenta tus puntos de salud máxima al iniciar cada turno.',
    effectLabel: '+15 PS máximos por nivel',
    getCurrentBonusLabel: (lvl) => `Bonificación actual: +${lvl * 15} PS máximos`,
    baseCost: 25,
    stepCost: 20,
    maxLevel: 5
  },
  {
    id: 'perm_speed',
    icon: '🥾',
    name: 'Zapatos de seguridad',
    desc: 'Incrementa tu velocidad base de desplazamiento por el perímetro.',
    effectLabel: '+8% velocidad inicial por nivel',
    getCurrentBonusLabel: (lvl) => `Bonificación actual: +${lvl * 8}% velocidad inicial`,
    baseCost: 30,
    stepCost: 25,
    maxLevel: 5
  },
  {
    id: 'perm_dmg',
    icon: '💥',
    name: 'SD Abierto',
    desc: 'Potencia el daño base de tu armamento desde el primer segundo.',
    effectLabel: '+15% daño inicial por nivel',
    getCurrentBonusLabel: (lvl) => `Bonificación actual: +${lvl * 15}% daño inicial`,
    baseCost: 35,
    stepCost: 30,
    maxLevel: 5
  },
  {
    id: 'perm_dmg_red',
    icon: '🛡️',
    name: 'Veteranía',
    desc: 'Reduce de forma permanente todo el daño recibido por impactos.',
    effectLabel: '+5% reducción de daño por nivel',
    getCurrentBonusLabel: (lvl) => `Bonificación actual: -${lvl * 5}% daño recibido`,
    baseCost: 40,
    stepCost: 35,
    maxLevel: 5
  },
  {
    id: 'perm_xp',
    icon: '⚡',
    name: 'Deberías de saberlo...',
    desc: 'Incrementa el valor base de cada cristal de experiencia recogido en partida.',
    effectLabel: '+15% valor XP base por nivel',
    getCurrentBonusLabel: (lvl) => `Bonificación actual: +${lvl * 15}% valor XP base`,
    baseCost: 35,
    stepCost: 30,
    maxLevel: 5
  },
  {
    id: 'perm_reroll',
    icon: '🔄',
    name: 'Cambio de papel',
    desc: 'Permite reimprimir el ticket de mejoras para obtener opciones distintas.',
    effectLabel: '+1 re-tirada de ticket por partida por nivel',
    getCurrentBonusLabel: (lvl) => `Bonificación actual: ${lvl} re-tirada${lvl === 1 ? '' : 's'} por partida`,
    baseCost: 60,
    stepCost: 60,
    maxLevel: 3
  },
  {
    id: 'perm_regen',
    icon: '💉',
    name: 'Tiempo de Descanso',
    desc: 'Regenera tu salud poco a poco durante el turno.',
    effectLabel: '+0,3 PS por segundo por nivel',
    getCurrentBonusLabel: (lvl) => `Bonificación actual: +${(lvl * 0.3).toFixed(1).replace('.', ',')} PS/s`,
    baseCost: 40,
    stepCost: 35,
    maxLevel: 5
  },
  {
    id: 'perm_magnet',
    icon: '🧲',
    name: 'Carretilla Imantada',
    desc: 'Amplía el radio desde el que atraes gemas, chatarra y objetos del suelo.',
    effectLabel: '+15% radio de recogida por nivel',
    getCurrentBonusLabel: (lvl) => `Bonificación actual: +${lvl * 15}% radio de recogida`,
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
    effectLabel: '+1 resurrección por partida por nivel',
    getCurrentBonusLabel: (lvl) => `Bonificación actual: ${lvl} resurrección${lvl === 1 ? '' : 'es'} por partida`,
    // La mejora más cara de la tienda: 600 el primer nivel y 1200 el segundo (1800 en total).
    baseCost: 600,
    stepCost: 600,
    maxLevel: 2
  }
];
