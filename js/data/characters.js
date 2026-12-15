// @ts-nocheck
// PERSONAJES (editables)
// Cada personaje:
//   id          identificador único (no cambiarlo una vez publicado: se guarda el elegido y los contratados).
//   name, title nombre y cargo que se ven en el menú Personajes.
//   portrait    imagen del retrato (48x48). Si no se pone y tiene sprites: <folder>/retrato.png.
//   desc        descripción (arma inicial, estilo de juego...).
//   unlockedBy  id del logro que lo desbloquea (data/achievements.js); null = disponible desde el principio.
//   cost        chatarra para contratarlo una vez desbloqueado (0 = gratis al desbloquearlo).
//   startingWeapon  id del arma con la que empieza (js/weapons/: 'laser', 'baton', 'turret'...). Las demás
//               armas, incluida la de los otros personajes, se consiguen en el ticket.
//   playable    false = aún no se puede jugar con él (le falta el arte): sale como "Próximamente" y
//               no se puede contratar todavía. Para probar el contrato, ponlo a true.
//   mods        ajustes de estadísticas (opcional; lo que falte vale 1):
//                 meleeDamageMult   daño de las armas cuerpo a cuerpo (Defensa)
//                 rangedDamageMult  daño de las armas a distancia (Láser, Domo-Fish, Tamper)
//                 pickupRangeMult   radio de recogida de XP, chatarra y objetos (el Técnico: sus
//                                   torretas matan lejos de él y así le llega la experiencia)
//                 turretBonus       torretas de más al empezar (si empieza con la Torreta; máximo 4)
//                 summonBonus       esqueletos de más al empezar (si empieza con los Esqueletos; máximo 4)
//                 maxHpMult         vida máxima al empezar (0.85 = −15 %)
//                 maxHpAdd          vida máxima de más al empezar (+20...)
//                 speedMult         velocidad de movimiento (0.9 = −10 %)
//                 xpMult            experiencia de las gemas (1.1 = +10 %)
//                 pierceBonus       enemigos de más que atraviesa el láser inicial (Gsosito: +1)
//   growth      bono que CRECE CON EL NIVEL (15/12/2026; como Antonio o Imelda en Vampire Survivors):
//               { every, stat, amount, max } → cada `every` niveles, +amount de `stat`, hasta `max` en total.
//               stat: 'damage' (todo el daño), 'firerate' (cadencia), 'armor' (reducción de daño), 'xp'
//               (experiencia) o 'skeletonLife' (segundos de vida de sus esqueletos). Se aplica en
//               scenes/systems/levelup.js → applyCharacterGrowth, con un aviso «⭐ +5 % DAÑO».
//               (el tipo de cada arma es su `kind` en js/weapons/; Drones y Voceo no cambian)
//   frenzy      barra de Frenesí (opcional; scenes/systems/frenzy.js). Al llenarse: tinte rojo,
//               "¡FRENESÍ!" encima y más daño y cadencia durante `duration` segundos.
//                 perKill / perHit   puntos por cada baja / cada golpe recibido
//                 base               puntos para llenarla la primera vez
//                 growPerUse, max    cada vez cuesta growPerUse puntos más, hasta max
//                 damageMult, fireRateMult   daño y cadencia mientras dura
//   standStill  Puesto fijo (opcional; scenes/systems/standStill.js): quieto `delay` segundos, recibe
//               damageTakenMult del daño hasta que se mueve. fireRateMult: sus armas disparan más rápido;
//               turretRateMult: solo sus torretas a menos de turretRange px (weapons/turret.js).
//   raiseDead   Alzar caídos (opcional; scenes/systems/raiseDead.js): cada baja que no sea un jefe se
//               levanta como esqueleto aliado con probabilidad `chance`, `max` a la vez, durante `life` s.
//   assemble    ¡ASSEMBLE! (opcional; scenes/systems/assemble.js): cada baja suma perKill puntos; al llegar
//               a base (+growPerUse cada vez, hasta max) se levantan `count` esqueletos a su alrededor
//               con `hp` de vida durante `life` segundos. Barra en el HUD, como el Frenesí.
//   sprites     gráficos del personaje en partida (sin sprites usa los de Gsosito):
//                 folder  carpeta con personaje.png (la hoja, ver abajo) y retrato.png
//                 rate    opcional: fotogramas por segundo al andar { down, up, side } (por defecto
//                         4, 4 y 6)
//
// HOJA DEL PERSONAJE (personaje.png): 160x144, celdas de 32x48 (CHARACTER_SHEET).
//   Fila 1: de frente · fila 2: de espaldas · fila 3: de lado, mirando a la DERECHA (la izquierda
//   se hace volteándolo). Columna 1: quieto · columnas 2 a 5: andar (de 1 a 4 fotogramas; las celdas
//   vacías no cuentan). En cada celda, el dibujo centrado y con los pies en la última fila de píxeles.
//   No hay que medir nada: el juego cuenta solo los fotogramas de cada fila.
//
// CÓMO AÑADIR UN PERSONAJE
//   1. node tools/personajes/plantilla.mjs → pon tools/personajes/plantilla.png como capa de fondo
//      en tu programa de dibujo, dibuja encima en una capa nueva y guárdala (sin la plantilla) como
//      img/Player/<carpeta>/personaje.png.
//   2. Dibuja su retrato de 48x48 en img/Player/<carpeta>/retrato.png.
//   3. Añade su ficha aquí abajo con sprites: { folder: 'img/Player/<carpeta>' } y playable: true.
//   4. npm run bump.
//   (Si te pasan un personaje en el formato antiguo de 6 PNG: node tools/personajes/convertir.mjs.)
//
// Los nombres de los personajes bloqueados son provisionales: cámbialos a tu gusto.

// Formato de la hoja (las herramientas de tools/personajes/formato.mjs usan los mismos números).
export const CHARACTER_SHEET = { cellW: 32, cellH: 48, cols: 5, rows: { down: 0, up: 1, side: 2 }, rate: { down: 4, up: 4, side: 6 } };

export const DEFAULT_CHARACTER_ID = 'gsosito';

// Retrato de los personajes que aún no tienes (bloqueados o sin contratar) en el menú Personajes.
export const LOCKED_PORTRAIT = 'img/Player/blocked.png';

export const CHARACTERS = [
  {
    id: 'gsosito',
    name: 'Gsosito',
    title: 'Operador CRA',
    desc: 'Arma inicial: Láser Táctico · Equilibrio entre velocidad y daño.',
    startingWeapon: 'laser',
    unlockedBy: null,
    cost: 0,
    playable: true,
    // El estándar, como Antonio en VS (15/12/2026): su láser atraviesa uno más y su daño crece con el nivel.
    mods: { pierceBonus: 1 }, // el láser atraviesa 1 enemigo más (15/12/2026; antes +10 % de XP)
    growth: { every: 10, stat: 'damage', amount: 0.05, max: 0.25 },
    sprites: { folder: 'img/Player/gsosito' }
  },
  {
    id: 'vigilante',
    name: 'Vigilante',
    title: 'Vigilante de seguridad',
    desc: 'Arma inicial: Defensa · Daño cuerpo a cuerpo +50 % · armas a distancia −15 % · Frenesí: las bajas y los golpes llenan su barra.',
    startingWeapon: 'baton',
    unlockedBy: 'inspeccion',
    cost: 600,
    playable: true,
    // El tanque (15/12/2026): +10 de vida, algo más lento y su defensa crece con el nivel. (Sin mejoras ya era
    // el que más ganaba: por eso +10 y no +20.)
    mods: { meleeDamageMult: 1.5, rangedDamageMult: 0.85, maxHpAdd: 10, speedMult: 0.95 },
    growth: { every: 10, stat: 'armor', amount: 0.02, max: 0.1 },
    // duration 12 (antes 15), growPerUse 30 (antes 20), max 300 (antes 160): a final de turno se
    // recargaba casi al instante y estaba activo casi siempre; con la tienda al máximo arrasaba
    // (simulaciones 7/12/2026: ~12.000 bajas de noche frente a ~1.500 de Gsosito).
    frenzy: { perKill: 1, perHit: 5, base: 60, growPerUse: 30, max: 300, duration: 12, damageMult: 1.35, fireRateMult: 1.4 },
    sprites: { folder: 'img/Player/vs' }
  },
  {
    id: 'tecnico',
    name: 'Técnico',
    title: 'Laboratorio CRA',
    desc: 'Arma inicial: Torreta automática (empieza con 2) · Puesto fijo: quieto 1 s, −25 % de daño recibido y tus torretas a menos de 200 px disparan +25 % más rápido · Radio de recogida +50 %.',
    startingWeapon: 'turret',
    // El ingeniero (16/12/2026): bueno con los cacharros, no con la fuerza: −20 % de daño cuerpo a cuerpo (antes
    // −5 % de velocidad: sin mejoras no podía huir de las ratas). Su cadencia crece con el nivel.
    mods: { pickupRangeMult: 1.3, turretBonus: 1, meleeDamageMult: 0.8 }, // recogida: +30 % (antes +50 %: sin mejoras subía mucho más de nivel que los demás)
    growth: { every: 10, stat: 'firerate', amount: 0.04, max: 0.2 },
    // 12/12/2026: el +cadencia era +15 % a todas sus armas; ahora +25 % solo a sus torretas cercanas.
    standStill: { delay: 1, damageTakenMult: 0.75, turretRateMult: 1.25, turretRange: 200 },
    unlockedBy: 'laboratorio',
    // 800 (antes 1200): ya pide un logro difícil (5 evoluciones) y es un personaje de nicho.
    cost: 800,
    playable: true,
    // personaje.png: hoja del usuario (164x145) recolocada al formato del juego (160x144, celdas de 32x48).
    sprites: { folder: 'img/Player/tecnico' }
  },
  {
    // Personaje SECRETO: logro oculto "Navaja Suiza Táctica" (cada turno solo con el arma inicial).
    // El NIGROMANTE: invoca operadores esqueleto (weapons/skeletons.js) y algunas bajas se levantan
    // como esqueletos aliados (raiseDead, scenes/systems/raiseDead.js).
    id: 'responsable_sala',
    name: 'Responsable Sala',
    title: 'Responsable de la Sala CRA',
    desc: 'Arma inicial: Esqueletos (empieza con 2) · ¡ASSEMBLE!: las bajas llenan su barra y, al llenarse, se levantan 5 esqueletos a su alrededor · Alzar caídos: algunas bajas se levantan como esqueletos aliados · Vida máxima −15 %.',
    startingWeapon: 'skeletons',
    unlockedBy: 'especialista',
    cost: 0, // premio completo de un logro muy difícil
    playable: true,
    mods: { summonBonus: 1, maxHpMult: 0.85 },
    // El nigromante (15/12/2026): sus esqueletos duran más cuanto más nivel tiene.
    growth: { every: 10, stat: 'skeletonLife', amount: 1, max: 5 },
    // chance: probabilidad por baja (no jefes) · max: levantados a la vez · life: segundos que duran
    raiseDead: { chance: 0.06, max: 4, life: 6 },
    // ¡ASSEMBLE!: bajas para llenar la barra (base, +growPerUse cada vez, hasta max) y esqueletos que salen
    assemble: { perKill: 1, base: 70, growPerUse: 25, max: 220, count: 5, life: 10, hp: 60 },
    sprites: { folder: 'img/Player/responsable' }
  },
  {
    id: 'reponedora',
    name: 'Reponedora',
    title: 'Técnica de máquinas expendedoras',
    portrait: 'img/Player/gsosito/retrato.png',
    desc: 'Conoce cada tornillo de la CRA-VEND 3000.',
    // Personaje SECRETO: logro oculto "Cliente VIP" (expendedora al máximo + los 4 turnos completados).
    unlockedBy: 'cliente_vip',
    cost: 800,
    playable: false
  }
];

// Datos que salen solos de la carpeta: clave de los gráficos (el nombre de la carpeta) y retrato.
CHARACTERS.forEach(c => {
  if (!c.sprites) return;
  c.sprites.key = c.sprites.key || c.sprites.folder.split('/').filter(Boolean).pop();
  if (!c.portrait) c.portrait = `${c.sprites.folder}/retrato.png`;
});

// Otras hojas con el mismo formato que la de un personaje (CHARACTER_SHEET) que no son personajes:
// se cargan y animan igual (<key>_sheet y animaciones <key>_down / _up / _side).
//   file: nombre del PNG dentro de folder (por defecto personaje.png).
export const EXTRA_SPRITE_SETS = [
  // Operador esqueleto que invoca el Responsable de Sala (weapons/skeletons.js).
  { key: 'esqueleto', folder: 'img/Player/responsable', file: 'esqueleto.png' }
];

// FICHA DEL MENÚ DE PERSONAJES (systems/achievements.js → renderCharacterDetail): barras de 1 a 5 (3 = como
// Gsosito) sacadas de mods.
export function getCharacterStatBars(c) {
  const m = c.mods || {};
  const bar = (ratio) => Math.max(1, Math.min(5, Math.round(3 + (ratio - 1) * 6)));
  return [
    { label: 'Vida', bars: bar(((100 + (m.maxHpAdd || 0)) * (m.maxHpMult || 1)) / 100) },
    { label: 'Velocidad', bars: bar(m.speedMult || 1) },
    { label: 'Cuerpo a cuerpo', bars: bar(m.meleeDamageMult || 1) },
    { label: 'A distancia', bars: bar(m.rangedDamageMult || 1) },
    { label: 'Recogida', bars: bar(m.pickupRangeMult || 1) }
  ];
}

const GROWTH_TEXT = {
  damage: (a) => `+${Math.round(a * 100)} % de daño`,
  firerate: (a) => `+${Math.round(a * 100)} % de cadencia`,
  armor: (a) => `+${Math.round(a * 100)} % de defensa`,
  xp: (a) => `+${Math.round(a * 100)} % de experiencia`,
  skeletonLife: (a) => `+${a} s de vida de sus esqueletos`
};
export function describeGrowth(stat, amount) {
  return (GROWTH_TEXT[stat] || ((a) => `+${a} ${stat}`))(amount);
}

// Rasgos de la ficha: ⭐ crece con el nivel, ✨ habilidades y ➕/➖ bonos fijos. Salen de los datos.
export function getCharacterTraits(c) {
  const out = [];
  const g = c.growth;
  if (g) {
    const total = g.stat === 'skeletonLife' ? `+${g.max} s` : `+${Math.round(g.max * 100)} %`;
    out.push({ icon: '⭐', text: `<strong>Crece con el nivel:</strong> ${describeGrowth(g.stat, g.amount)} cada ${g.every} niveles (hasta ${total})` });
  }
  if (c.frenzy) out.push({ icon: '✨', text: '<strong class="char-kw-frenzy">Frenesí:</strong> las bajas y los golpes llenan su barra; al llenarse, más daño y cadencia' });
  if (c.standStill) out.push({ icon: '✨', text: `<strong class="char-kw-stand">Puesto fijo:</strong> quieto ${c.standStill.delay} s, −${Math.round((1 - c.standStill.damageTakenMult) * 100)} % de daño recibido y sus torretas cercanas disparan más rápido` });
  if (c.raiseDead) out.push({ icon: '✨', text: '<strong>Alzar caídos:</strong> algunas bajas se levantan como esqueletos aliados' });
  if (c.assemble) out.push({ icon: '✨', text: `<strong>¡ASSEMBLE!:</strong> las bajas llenan su barra; al llenarse, se levantan ${c.assemble.count} esqueletos` });
  const m = c.mods || {};
  const pct = (v) => Math.round(Math.abs(v - 1) * 100);
  if (m.pierceBonus > 0) out.push({ icon: '➕', text: `El láser atraviesa ${m.pierceBonus} enemigo${m.pierceBonus > 1 ? 's' : ''} más` });
  if (m.xpMult > 1) out.push({ icon: '➕', text: `+${pct(m.xpMult)} % de experiencia` });
  if (m.maxHpAdd > 0) out.push({ icon: '➕', text: `+${m.maxHpAdd} de vida máxima` });
  if (m.meleeDamageMult > 1) out.push({ icon: '➕', text: `+${pct(m.meleeDamageMult)} % de daño cuerpo a cuerpo` });
  if (m.pickupRangeMult > 1) out.push({ icon: '➕', text: `+${pct(m.pickupRangeMult)} % de radio de recogida` });
  if (m.turretBonus > 0) out.push({ icon: '➕', text: `Empieza con ${1 + m.turretBonus} torretas` });
  if (m.summonBonus > 0) out.push({ icon: '➕', text: `Empieza con ${1 + m.summonBonus} esqueletos` });
  if (m.meleeDamageMult < 1) out.push({ icon: '➖', text: `−${pct(m.meleeDamageMult)} % de daño cuerpo a cuerpo` });
  if (m.rangedDamageMult < 1) out.push({ icon: '➖', text: `−${pct(m.rangedDamageMult)} % de daño a distancia` });
  if (m.maxHpMult < 1) out.push({ icon: '➖', text: `−${pct(m.maxHpMult)} % de vida máxima` });
  if (m.speedMult < 1) out.push({ icon: '➖', text: `−${pct(m.speedMult)} % de velocidad` });
  return out;
}

// Juegos de gráficos distintos (sin repetir), para cargarlos y crear sus animaciones.
export function getCharacterSpriteSets() {
  const seen = new Map();
  CHARACTERS.forEach(c => { if (c.sprites && !seen.has(c.sprites.key)) seen.set(c.sprites.key, c.sprites); });
  EXTRA_SPRITE_SETS.forEach(sp => { if (!seen.has(sp.key)) seen.set(sp.key, sp); });
  return [...seen.values()];
}
