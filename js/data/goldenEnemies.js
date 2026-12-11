// @ts-nocheck
// ATAQUES DE LOS ENEMIGOS DORADOS (código: scenes/systems/goldenEnemies.js). 11/12/2026: antes todos
// tiraban el mismo abanico de 3 monedas lentas, sin aviso. Ahora cada dorado ataca según su FAMILIA
// y siempre avisa antes (brilla y marca el suelo), para que se pueda leer y esquivar. Siguen
// persiguiéndote como los demás; solo se paran un momento para atacar.
//
// Qué familia tiene cada tipo de enemigo (data/enemies.js). Un tipo que no esté aquí usa 'rain'.
//   dash    RÁPIDOS: se para, marca una línea hacia ti y embiste por ella (daño de contacto)
//   rain    MEDIANOS: lanza chapas doradas que caen en círculos marcados alrededor de ti
//   stomp   TANQUES: pisotón (círculo a su alrededor, daño y empujón) y anillo de monedas con un
//           hueco por donde escapar
//   spores  LA SETA: círculos que sueltan esporas doradas (veneno, como las de la Seta Madre)
export const GOLDEN_FAMILY = {
  mutantRat: 'dash', rat1: 'dash', rat2: 'dash', crow: 'dash', eagle: 'dash', fox: 'dash', vulture: 'dash', deer: 'dash',
  cat: 'rain', thief: 'rain', thiefNight: 'rain', cleaner: 'rain', poop: 'rain',
  logistics: 'stomp', forklift: 'stomp', foreman: 'stomp', execSuit: 'stomp', boar: 'stomp', tractor: 'stomp',
  shroom: 'spores'
};

// every: [mín, máx] s entre un ataque y el siguiente · first: [mín, máx] s hasta el primero
// range: solo ataca si está en pantalla y a esta distancia (px) de ti o menos
// Los damageMult multiplican el daño de contacto del dorado (que ya lleva su +40 %).
export const GOLDEN_ATTACKS = {
  every: [3.0, 4.0],
  first: [1.6, 2.4],
  range: 430,
  // Embestida: se para y tiembla `windup` s, marca la línea (largo `length`, ancho `width`) durante
  // `warn` s con siluetas suyas y embiste a `speed` px/s hasta el final de la línea.
  dash: { windup: 0.25, warn: 0.75, length: 300, width: 44, speed: 560 },
  // Lluvia de chapas: se para `windup` s y lanza `count` chapas: una cae donde estás y las demás a
  // `spread` px alrededor. Cada círculo (radio `radius`) avisa `warn` s (escalonados `stagger` s).
  rain: { windup: 0.35, count: [3, 4], spread: [50, 120], radius: 34, warn: 1.1, stagger: 0.15, damageMult: 0.8 },
  // Pisotón: círculo de radio `radius` a su alrededor que avisa `warn` s; al golpear, daño y empujón
  // (push) y sale un anillo de `coins` monedas (speed px/s) al que le faltan `gap` seguidas.
  stomp: { warn: 0.9, radius: 90, damageMult: 1.0, push: { speed: 420, time: 0.22 }, coins: 14, gap: 3, coinSpeed: 150, coinDamageMult: 0.5 },
  // Esporas doradas: `count` círculos (uno debajo de ti) que avisan `warn` s; daño, veneno y
  // `clouds` nubes de esporas de tamaño `size`.
  spores: { windup: 0.35, count: 3, spread: [60, 130], radius: 46, warn: 1.1, stagger: 0.2, damageMult: 0.5, clouds: 2, size: 1.2 }
};

// VIDA: ×30 la de su tipo (más dura que la normal), pero nunca más de `maxBossFrac` de la vida de un
// mini-jefe a tu nivel (bossRef × getBossHpScale(nivel), como El Ciervan Gogh: 2150 × 2). Antes, un
// trajeado o un tractor dorado tenían más vida que un mini-jefe.
export const GOLDEN_HP = { mult: 30, maxBossFrac: 0.3, bossRef: 4300 };
