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

// LOS DORADOS SON LOS JEFECILLOS DE VAMPIRE SURVIVORS (15/12/2026): en VS sale uno casi cada minuto (~21 en
// los 30 min de Mad Forest), con vida = base × tu nivel, y siempre sueltan cofre.
//
// CUÁNDO (systems/enemies.js → shouldSpawnGolden), en fracción del turno (hasta el jefe final, shift.bossAt):
//   first   el primero hacia el 4 % (día ~0:30, tarde ~0:35, noche ~0:50; VS: minuto 1)
//   every   luego uno cada 6-8 % (día ~50 s, tarde ~60 s, noche ~85 s): unos 13 por turno
//   maxAlive  como mucho tantos vivos a la vez
export const GOLDEN_TIMING = { first: 0.04, every: [0.06, 0.08], maxAlive: 2 };

// VIDA: perLevel[tipo] × tu nivel al aparecer (no cambia después), y como poco minTypeMult × la de su
// tipo. Por papel (data/shifts/vsTemplate.js): carne de cañón ~20, voladores ~25, medios ~30-35, rápidos
// duros ~45, tanques ~55-65. Un tipo que no esté en la lista usa default.
// (Hasta el 15/12/2026: ×30 la vida de su tipo, con tope en el 30 % de un mini-jefe.)
export const GOLDEN_HP = {
  default: 30,
  minTypeMult: 4,
  perLevel: {
    cat: 20, mutantRat: 20, rat1: 20, rat2: 20, fox: 20, bat: 15, catStreet: 25, ratGray: 25,
    crow: 25, eagle: 25, vulture: 25,
    thief: 30, thiefNight: 30, cleaner: 30, shroom: 35, poop: 35, logistics: 35, boar: 35,
    forklift: 45, deer: 45,
    foreman: 55, tractor: 55, execSuit: 65, jeep: 65
  }
};

// COFRE DEL DORADO (systems/combat.js → dropGoldenEnemyLoot):
//   evoFrom  desde qué fracción del turno puede traer una evolución (VS: los cofres de antes del minuto 10,
//            un tercio del escenario, no evolucionan)
//   healPct  vida que cura (el de los jefes cura el 25 %; salen muchos más dorados)
export const GOLDEN_CHEST = { evoFrom: 1 / 3, healPct: 0.1 };
