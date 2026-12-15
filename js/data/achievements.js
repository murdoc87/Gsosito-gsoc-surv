// @ts-nocheck
// LOGROS (editables)
// ==================
// Cada logro:
//   id        identificador único. NO lo cambies una vez publicado: es la clave del guardado
//             (si lo cambias, quien ya lo tuviera lo perdería).
//   category  pestaña del menú: una de las claves de ACHIEVEMENT_CATEGORIES (abajo).
//   icon      un emoji ('🐀') o la ruta de una imagen ('img/Achievements/plagas.png', 64x64 recomendado).
//   name      nombre del logro.
//   desc      qué hay que hacer.
//   target    a cuánto tiene que llegar el progreso (1 = "hazlo una vez").
//   progress  función que dice cuánto llevas. Recibe s con:
//               s.life  estadísticas de toda la vida (se guardan; ver lista abajo)
//               s.run   estadísticas de la partida en curso (o de la última)
//               s.shop  { maxed, total }: mejoras de la expendedora al máximo / total
//   reward    opcional: { chapas: 100 } y/o { character: 'id de data/characters.js' }.
//   hidden    opcional: true = sale como "???" en el menú hasta conseguirlo.
//   hint      opcional (para los hidden): pista corta que se ve en lugar de la descripción mientras
//             sigue oculto.
//   secretReward  opcional: true = el logro se ve, pero el personaje del premio sale como "👤 ???"
//             hasta conseguirlo (y su arma de la tienda, como "???": data/weaponShop.js).
//
// Estadísticas de s.life disponibles:
//   runs, wins (derrotas = runs − wins: solo cuentan los turnos ganados o perdidos, no los abandonados), kills, killsByType.<tipo> (catOrange, catGray, mutantRat, rat1, rat2, crow, eagle, thief, thiefNight, logistics, poop,
//   foreman, execSuit, forklift, cleaner, fox, boar, deer, vulture, shroom, tractor, snake), goldenKills, bossKills, revives, goldenTickets, popupsClosed,
//   popupFastest (segundos, null si ninguno), evacClean (evacuaciones esquivadas), evacCleanWins
//   (turnos completados con alguna evacuación y sin que te golpee ninguna), tolcrapFast, corruptDefeated,
//   evolutions.<id> (rayo_omega, tormenta, apagon, enjambre, megafonia, alta_tension, pasos_cri, legion_cra, cafe_cigarro), winsLowHp, winsLaserOnly,
//   winsNoPassive, winsNoShop, best.runKills, best.level, best.noHit (segundos seguidos sin daño),
//   levelsWon.<id del turno> (day, afternoon, night, twelve: veces completado)
//   overtimeWon.<id del turno> (veces completado en modo Horas extra)
//   winsByChar.<id del personaje> (gsosito, vigilante, tecnico...: turnos completados con él),
//   oneWeaponWins.<id del turno> (turnos completados sin coger ningún arma aparte de la inicial),
//   best.deadlyTime (segundos seguidos con la horda mortal activa), best.frenzies (Frenesís en un
//   turno), anacondaClean (El Anaconda derrotado sin que te toque la Meadita), winsNoScrap (turnos
//   completados sin recoger chatarra), bossNoHit (jefes finales derrotados sin recibir daño),
//   winsCharLevel.<personaje>_<turno> (p. ej. vigilante_afternoon: turnos completados con ese personaje),
//   noDamageWins.<id del turno> (turnos completados sin recibir ningún daño), overqualified (turnos
//   con el Láser, la Defensa y la Torreta al máximo a la vez), nightClockIns (veces que se ha fichado
//   la entrada entre las 00:01 y las 05:59)
//
// Las recompensas de chatarra son pequeñas a propósito: lo importante de un logro es lo que
// desbloquea (personajes, turnos...). La chatarra se gasta en la expendedora y en contratar personajes.
//
// Si quieres un logro con una condición que no está aquí, pídemelo y añado la estadística.

// Interruptor del sistema de logros.
//   true  = botón "🏆 Logros" en el menú, avisos, recompensas y desbloqueos.
//   false = oculto (p. ej. mientras desarrollas): las estadísticas se siguen contando, pero no se
//           desbloquea nada; al volver a true, los logros ya cumplidos se desbloquean solos.
//   Con ?debug=1 en la URL siempre están activos.
export const ACHIEVEMENTS_ENABLED = true;

// Temporada de logros: al activar los logros (ACHIEVEMENTS_ENABLED = true), cada jugador empieza
// DESDE CERO la primera vez que abre esa versión: se borran sus estadísticas de logros y los logros
// que tuviera (no la chatarra, la expendedora, los turnos desbloqueados ni los personajes contratados).
// Así nadie se encuentra logros ya completados por lo que jugó antes. Subir este número vuelve a
// ponerlos a cero (p. ej. para una "temporada 2").
export const ACHIEVEMENTS_SEASON = 1;

export const ACHIEVEMENT_CATEGORIES = [
  { id: 'all', name: 'Todos', icon: '🏆' },
  { id: 'combate', name: 'Combate', icon: '⚔️' },
  { id: 'supervivencia', name: 'Supervivencia', icon: '🛡️' },
  { id: 'armamento', name: 'Armamento', icon: '🧬' },
  { id: 'eventos', name: 'Eventos', icon: '🚨' },
  { id: 'desafio', name: 'Desafío', icon: '🎯' },
  { id: 'coleccion', name: 'Colección', icon: '🛒' }
];

const evoCount = (s) => Object.keys(s.life.evolutions || {}).length;

// Logro de bajas de un enemigo (dos por enemigo: unos 4 turnos y unos 25). types: los tipos de
// data/enemies.js que cuentan (killsByType).
const killsOf = (types) => (s) => types.reduce((t, k) => t + (s.life.killsByType[k] || 0), 0);
const killTier = (id, icon, name, what, types, target, chapas) => ({
  id, category: 'combate', icon, name, desc: `Elimina ${String(target).replace(/\B(?=(\d{3})+$)/g, '.')} ${what}.`,
  target, progress: killsOf(types), reward: { chapas }
});

export const ACHIEVEMENTS = [
  // ---------------- COMBATE ----------------
  // Bajas por enemigo: dos logros cada uno, seguidos y en el orden en que aparecen (día, tarde, noche).
  // Cifras (9/12/2026), medidas con el simulador y con una partida real de tarde: el primero pide
  // unos 4 turnos completos y el segundo unos 25. Las ratas suman las del día (mutantRat, rat1) y las
  // de la nave (rat2); los ladrones salen en los tres turnos.
  // Día
  killTier('plagas', '🐀', 'Control de plagas', 'ratas', ['mutantRat', 'rat1', 'rat2'], 3000, 60),
  killTier('kill_rat_2', '🎶', 'El flautista del Burguer King', 'ratas', ['mutantRat', 'rat1', 'rat2'], 20000, 180),
  killTier('kill_cat_1', '🐈', 'Ni un gato en el perímetro', 'gatos', ['catOrange', 'catGray'], 2000, 60),
  killTier('kill_cat_2', '😼', 'Siete vidas, cero oportunidades', 'gatos', ['catOrange', 'catGray'], 12500, 180),
  killTier('kill_crow_1', '🐦', 'Espantapájaros', 'cuervos', ['crow'], 3000, 60),
  killTier('kill_crow_2', '🐦', 'Ni un cuervo en el tejado', 'cuervos', ['crow'], 20000, 180),
  killTier('prohibido_robar', '🦹', 'Prohibido robar', 'ladrones', ['thief', 'thiefNight'], 3000, 60),
  killTier('kill_thief_2', '🚔', 'Ni butrón, ni butrán', 'ladrones', ['thief', 'thiefNight'], 20000, 180),
  killTier('kill_logistics_1', '📦', 'Albarán devuelto', 'operarios de logística', ['logistics'], 3000, 60),
  killTier('kill_logistics_2', '🗃️', 'Inventario a cero', 'operarios de logística', ['logistics'], 20000, 180),
  killTier('kill_forklift_1', '🏗️', 'Carnet de carretillero', 'carretillas', ['forklift'], 2500, 60),
  killTier('kill_forklift_2', '🏗️', 'Desguace industrial', 'carretillas', ['forklift'], 15000, 180),
  killTier('kill_foreman_1', '✊', 'Huelga general', 'capataces', ['foreman'], 2000, 60),
  killTier('kill_foreman_2', '✊', 'Comité de empresa', 'capataces', ['foreman'], 12500, 180),
  killTier('kill_suit_1', '👔', 'Despido procedente', 'trajeados', ['execSuit'], 1500, 60),
  killTier('kill_suit_2', '👔', 'Subrogación', 'trajeados', ['execSuit'], 8000, 180),
  // Tarde
  killTier('kill_eagle_1', '🦅', '¿Gaviolas?', 'águilas', ['eagle'], 3000, 60),
  killTier('kill_eagle_2', '🦅', 'Gaviotas. ¡Pues tríncame las...!', 'águilas', ['eagle'], 20000, 180),
  killTier('kill_cleaner_1', '🧽', 'Suelo mojado', 'limpiadores', ['cleaner'], 3000, 60),
  killTier('kill_cleaner_2', '🧽', 'Escuadrón de la fregona', 'limpiadores', ['cleaner'], 20000, 180),
  // Serpientes: solo las invoca El Anaconda (unas 20 por combate).
  killTier('encantador', '🐍', 'Encantador de serpientes', 'serpientes de El Anaconda', ['snake'], 100, 60),
  killTier('kill_snake_2', '🐍', 'Asssssesino', 'serpientes de El Anaconda', ['snake'], 500, 180),
  // Noche
  killTier('kill_fox_1', '🦊', 'Más listo que un zorro', 'zorros', ['fox'], 3000, 60),
  killTier('kill_fox_2', '🦊', 'Zorricidio', 'zorros', ['fox'], 20000, 180),
  killTier('kill_boar_1', '🐗', 'Soy un jabalí, no un puerco', 'jabalíes', ['boar'], 6000, 60),
  killTier('kill_boar_2', '🍖', 'Jabalí a la brasa', 'jabalíes', ['boar'], 40000, 180),
  killTier('kill_vulture_1', '🪶', 'Anti-carroña', 'buitres', ['vulture'], 5000, 60),
  killTier('kill_vulture_2', '🦴', 'Ni un buitre en la finca', 'buitres', ['vulture'], 30000, 180),
  killTier('kill_shroom_1', '🍄', 'Catador de setas', 'setas', ['shroom'], 4000, 60),
  killTier('kill_shroom_2', '🍄', 'Desahuciador de Pitufos', 'setas', ['shroom'], 25000, 180),
  killTier('kill_deer_1', '🦌', 'La madre de Bambi', 'ciervos', ['deer'], 4000, 60),
  killTier('kill_deer_2', '🦌', 'Coto cerrado', 'ciervos', ['deer'], 25000, 180),
  killTier('kill_tractor_1', '🚜', 'ITV suspendida', 'tractores', ['tractor'], 1500, 60),
  killTier('kill_tractor_2', '🚜', 'Siniestro total', 'tractores', ['tractor'], 8000, 180),

  // Otros de combate
  {
    id: 'turno_movido', category: 'combate', icon: '💀',
    // 15.000 (antes 1.000 y luego 10.000): una noche completa llegó a 24.468 bajas (7/12/2026).
    name: 'Turno movidito', desc: 'Consigue 15.000 bajas en un solo turno.',
    target: 15000, progress: (s) => s.life.best.runKills,
    reward: { chapas: 150 }
  },
  {
    id: 'exterminio', category: 'combate', icon: '☠️',
    name: 'Exterminio', desc: 'Acumula 250.000 bajas entre todos tus turnos.',
    target: 250000, progress: (s) => s.life.kills,
    reward: { chapas: 200 }
  },
  {
    id: 'fiebre_oro', category: 'combate', icon: '✨',
    name: 'Fiebre del oro', desc: 'Elimina 50 enemigos dorados.',
    target: 50, progress: (s) => s.life.goldenKills,
    reward: { chapas: 80 }
  },
  {
    id: 'desguace', category: 'combate', icon: '🚛',
    name: 'AudiTol', desc: 'Derrota a Tolcrap en menos de 40 segundos desde que aparece.',
    target: 1, progress: (s) => s.life.tolcrapFast,
    reward: { chapas: 80 }
  },
  {
    id: 'senal', category: 'combate', icon: '🟣',
    name: 'Anomalía no tan aparente', desc: 'Derrota al Operador Corrupto en la Sala CRA.',
    target: 1, progress: (s) => s.life.corruptDefeated,
    reward: { chapas: 120 }
  },

  // ---------------- SUPERVIVENCIA ----------------
  {
    id: 'inspeccion', category: 'supervivencia', icon: '📋',
    name: 'Operador diurno', desc: 'Completa el Turno de día.',
    target: 1, progress: (s) => s.life.levelsWon.day || 0,
    reward: { character: 'vigilante' }
  },
  {
    id: 'relevo_tarde', category: 'supervivencia', icon: '🌇',
    name: 'Relevo de tarde', desc: 'Completa el Turno de tarde.',
    target: 1, progress: (s) => s.life.levelsWon.afternoon || 0,
    reward: { chapas: 100 }
  },
  {
    id: 'guardia_nocturna', category: 'supervivencia', icon: '🌙',
    name: 'Guardia nocturna', desc: 'Completa el Turno de noche.',
    target: 1, progress: (s) => s.life.levelsWon.night || 0,
    reward: { chapas: 150 }
  },
  // Cuando se abra el turno de 12 h: logro 'turno_12h' con progress s.life.levelsWon.twelve.
  {
    id: 'mano_dura', category: 'supervivencia', icon: '🦺',
    name: 'Mano dura', desc: 'Completa un turno con el Vigilante.',
    target: 1, progress: (s) => s.life.winsByChar?.vigilante || 0,
    reward: { chapas: 80 }
  },
  {
    id: 'trabajo_campo', category: 'supervivencia', icon: '🔧',
    name: 'Trabajo de campo', desc: 'Completa un turno con el Técnico.',
    target: 1, progress: (s) => s.life.winsByChar?.tecnico || 0,
    reward: { chapas: 80 }
  },
  {
    id: 'intocable', category: 'supervivencia', icon: '🛡️',
    name: 'Intocable', desc: 'Aguanta 3 minutos seguidos sin recibir daño.',
    target: 180, progress: (s) => Math.floor(s.life.best.noHit),
    reward: { chapas: 80 }
  },
  {
    id: 'por_los_pelos', category: 'supervivencia', icon: '🩸',
    name: 'Pillándose los dedos', desc: 'Completa un turno con menos del 10 % de vida.',
    target: 1, progress: (s) => s.life.winsLowHp,
    reward: { chapas: 100 }
  },
  {
    id: 'lazaro', category: 'supervivencia', icon: '💖',
    name: 'Levántate y gestiona', desc: 'Vuelve a la vida con el Protocolo Lázaro.',
    target: 1, progress: (s) => s.life.revives,
    reward: { chapas: 25 }
  },
  {
    id: 'ascenso', category: 'supervivencia', icon: '📈',
    name: 'Quinquenio', desc: 'Llega a nivel 50 en un turno.',
    target: 50, progress: (s) => s.life.best.level,
    reward: { chapas: 80 }
  },
  {
    id: 'veterano', category: 'supervivencia', icon: '🧟',
    name: 'Operador Veterano', desc: 'Juega 25 turnos.',
    target: 25, progress: (s) => s.life.runs,
    reward: { chapas: 60 }
  },
  {
    // Derrotas = turnos jugados hasta el final (runs) menos los ganados (wins). Abandonar no cuenta.
    id: 'hombre_muerto', category: 'supervivencia', icon: '👤',
    name: 'Hombre Muerto', desc: 'Pierde en un turno 10 veces.',
    target: 10, progress: (s) => Math.max(0, s.life.runs - s.life.wins),
    reward: { chapas: 30 }
  },
  {
    id: 'marco_polo', category: 'supervivencia', icon: '🧭',
    name: 'Marco Polo', desc: 'Pierde en un turno 50 veces.',
    target: 50, progress: (s) => Math.max(0, s.life.runs - s.life.wins),
    reward: { chapas: 100 }
  },

  // ---------------- ARMAMENTO ----------------
  {
    id: 'mutacion', category: 'armamento', icon: '🧬',
    name: 'Mutación', desc: 'Consigue tu primera evolución de arma.',
    target: 1, progress: evoCount,
    reward: { chapas: 40 }
  },
  {
    id: 'evo_rayo_omega', category: 'armamento', icon: '☀️',
    name: 'Plasma dorado', desc: 'Consigue el Rayo Omega Solar (Láser + Domo-Fish).',
    target: 1, progress: (s) => (s.life.evolutions.rayo_omega ? 1 : 0),
    reward: { chapas: 20 }
  },
  {
    id: 'evo_tormenta', category: 'armamento', icon: '⛈️',
    name: 'Chispazo', desc: 'Consigue el Ataque estático (Tamper + Cafeína).',
    target: 1, progress: (s) => (s.life.evolutions.tormenta ? 1 : 0),
    reward: { chapas: 20 }
  },
  {
    id: 'evo_apagon', category: 'armamento', icon: '🌑',
    name: 'Grupo electrógeno', desc: 'Consigue el Apagón General (Pérdida de comunicación + Suerte).',
    target: 1, progress: (s) => (s.life.evolutions.apagon ? 1 : 0),
    reward: { chapas: 20 }
  },
  {
    id: 'evo_enjambre', category: 'armamento', icon: '🛰️',
    name: 'Mente colmena', desc: 'Consigue el Enjambre Autónomo (Drones + Imán).',
    target: 1, progress: (s) => (s.life.evolutions.enjambre ? 1 : 0),
    reward: { chapas: 20 }
  },
  {
    id: 'evo_megafonia', category: 'armamento', icon: '📯',
    name: 'La instalación está siendo vigilada', desc: 'Consigue la Megafonía de Intrusión (Voceo + Veteranía).',
    target: 1, progress: (s) => (s.life.evolutions.megafonia ? 1 : 0),
    reward: { chapas: 20 }
  },
  {
    id: 'evo_alta_tension', category: 'armamento', icon: '🛡️',
    name: 'Onda expansiva', desc: 'Consigue la Porra de choque (Defensa + Sentidos).',
    target: 1, progress: (s) => (s.life.evolutions.alta_tension ? 1 : 0),
    reward: { chapas: 20 }
  },
  {
    id: 'evo_pasos_cri', category: 'armamento', icon: '🔥',
    name: 'Paso, que voy ardiendo', desc: 'Consigue los Pasos CRI (Señal PCI + Botas de seguridad).',
    target: 1, progress: (s) => (s.life.evolutions.pasos_cri ? 1 : 0),
    reward: { chapas: 20 }
  },
  {
    id: 'evo_legion_cra', category: 'armamento', icon: '☠️',
    name: 'Ejército cálcico', desc: 'Consigue la Legión de la CRA (Esqueletos + Restauración).',
    target: 1, progress: (s) => (s.life.evolutions.legion_cra ? 1 : 0),
    reward: { chapas: 20 }
  },
  {
    id: 'evo_cafe_cigarro', category: 'armamento', icon: '💎',
    name: 'Café y cigarro...', desc: 'Consigue Ejército Esquirlado (Torreta + Cafeína).',
    target: 1, progress: (s) => (s.life.evolutions.cafe_cigarro ? 1 : 0),
    reward: { chapas: 20 }
  },
  {
    id: 'laboratorio', category: 'armamento', icon: '🧪',
    name: 'Dame un Token', desc: 'Consigue 6 evoluciones de arma (en cualquier turno).',
    target: 6, progress: evoCount,
    reward: { character: 'tecnico' }
  },
  {
    id: 'ticket_dorado', category: 'armamento', icon: '🎟️',
    name: 'Ticket dorado', desc: 'Consigue un ticket dorado de mejora.',
    target: 1, progress: (s) => s.life.goldenTickets,
    reward: { chapas: 25 }
  },

  // ---------------- EVENTOS ----------------
  {
    id: 'gili_victima', category: 'eventos', icon: '🌐',
    name: 'Gili-víctima', desc: 'Cierra 10 pop-ups de GILI-VISION.',
    target: 10, progress: (s) => s.life.popupsClosed,
    reward: { chapas: 40 }
  },
  {
    id: 'reflejos', category: 'eventos', icon: '⚡',
    name: 'Billy El niño', desc: 'Cierra un pop-up de GILI-VISION en menos de 1,3 segundos.',
    target: 1, progress: (s) => (s.life.popupFastest != null && s.life.popupFastest < 1.3 ? 1 : 0),
    reward: { chapas: 60 }
  },
  {
    id: 'simulacro', category: 'eventos', icon: '🚨',
    // Antes bastaba con esquivar una evacuación; desde el 8/12/2026, todas las de un turno completado.
    name: 'Simulacro superado', desc: 'Completa un turno sin que te golpee ninguna ¡EVACUACIÓN!',
    target: 1, progress: (s) => s.life.evacCleanWins || 0,
    reward: { chapas: 80 }
  },

  // ---------------- DESAFÍO ----------------
  {
    // Cada turno jugable completado solo con el arma inicial (se puede mejorar). Cuando se abra el
    // turno de 12 h: añadir 'twelve' a la lista y poner target: 4.
    // Reto a la vista (hay que buscarlo a propósito) pero el premio es secreto: el Responsable de Sala.
    // Ayudas (10/12/2026): bono «🎯 Especialista» con el arma inicial al máximo (systems/pressure.js),
    // y de noche tope de tractores y calma con el jefe final (data/shifts/night.js).
    id: 'especialista', category: 'desafio', icon: '🎯', secretReward: true,
    name: 'Navaja Suiza Táctica', desc: 'Completa los turnos de día, tarde y noche sin coger ningún arma más que la inicial (puedes mejorarla, coger pasivas y evolucionarla).',
    target: 3, progress: (s) => ['day', 'afternoon', 'night'].filter(id => (s.life.oneWeaponWins?.[id] || 0) > 0).length,
    reward: { character: 'responsable_sala' }
  },
  {
    id: 'minimalista', category: 'desafio', icon: '🚫', hidden: true,
    name: 'Activista', desc: 'Completa el turno sin coger ninguna pasiva.',
    hint: 'Quien no necesita nada, lo tiene todo.',
    target: 1, progress: (s) => s.life.winsNoPassive,
    reward: { chapas: 120 }
  },
  {
    id: 'contrato_basura', category: 'desafio', icon: '🧾', hidden: true,
    name: 'Contrato basura', desc: 'Completa el turno sin ninguna mejora comprada en la expendedora.',
    hint: 'Ni un solo extra de la máquina expendedora.',
    target: 1, progress: (s) => s.life.winsNoShop,
    reward: { chapas: 150 }
  },
  {
    // 14/12/2026: modo Horas extra (data/shifts/index.js → OVERTIME). s.life.overtimeWon.<turno>.
    id: 'horas_extra', category: 'desafio', icon: '⏱️',
    name: 'Horas extra', desc: 'Completa los turnos de día, tarde y noche en modo Horas extra.',
    target: 3, progress: (s) => ['day', 'afternoon', 'night'].filter(id => (s.life.overtimeWon?.[id] || 0) > 0).length,
    reward: { chapas: 300 }
  },
  {
    id: 'ultimo_en_salir', category: 'desafio', icon: '🚪', hidden: true,
    name: 'El último en salir', desc: 'Aguanta 2 minutos con la horda mortal activa.',
    hint: 'Cuando la horda ya no perdona, resiste.',
    target: 120, progress: (s) => Math.floor(s.life.best.deadlyTime || 0),
    reward: { chapas: 150 }
  },
  {
    id: 'huelo_tu_miedo', category: 'desafio', icon: '🐍', hidden: true,
    name: 'No había miedo que oler', desc: 'Derrota a El Anaconda sin que te toque su Meadita.',
    hint: 'Que El Anaconda no te salpique ni una gota.',
    target: 1, progress: (s) => s.life.anacondaClean || 0,
    reward: { chapas: 120 }
  },
  {
    id: 'pobre_honrado', category: 'desafio', icon: '🪙', hidden: true,
    name: 'Pobre, pero honrado', desc: 'Completa un turno sin recoger ni una pieza de chatarra.',
    hint: 'Terminar el trabajo sin llevarse nada a casa.',
    target: 1, progress: (s) => s.life.winsNoScrap || 0,
    reward: { chapas: 100 }
  },
  {
    id: 'fuera_de_si', category: 'desafio', icon: '😡', hidden: true,
    name: 'Fuera de sí', desc: 'Activa el Frenesí 8 veces en un mismo turno.',
    hint: 'Pierde los papeles una y otra vez en un mismo turno.',
    target: 8, progress: (s) => s.life.best.frenzies || 0,
    reward: { chapas: 100 }
  },
  {
    id: 'jefe_sin_rasgunos', category: 'desafio', icon: '👔', hidden: true,
    name: 'Jefe no-hiteado', desc: 'Derrota a un jefe final de turno sin recibir daño desde que aparece.',
    hint: 'Al jefe final, ni tocarte.',
    target: 1, progress: (s) => s.life.bossNoHit || 0,
    reward: { chapas: 200 }
  },
  {
    id: 'masachs', category: 'desafio', icon: '🦺', hidden: true,
    name: 'Masachs!', desc: 'Completa el Turno de tarde con el Vigilante.',
    hint: 'La nave logística necesita mano dura.',
    target: 1, progress: (s) => s.life.winsCharLevel?.vigilante_afternoon || 0,
    reward: { chapas: 120 }
  },
  {
    id: 'urrutia', category: 'desafio', icon: '🦉', hidden: true,
    name: 'Urrutia!', desc: 'Completa el Turno de noche sin recibir daño. ¡Solo para Señores de la noche!',
    hint: 'Una noche entera sin un solo rasguño.',
    target: 1, progress: (s) => s.life.noDamageWins?.night || 0,
    reward: { chapas: 300 }
  },
  {
    id: 'abro_sd', category: 'desafio', icon: '💾', hidden: true,
    name: '¿Abro SD?', desc: 'Completa el Turno de día con el Técnico.',
    hint: 'Un turno de día con el del laboratorio.',
    target: 1, progress: (s) => s.life.winsCharLevel?.tecnico_day || 0,
    reward: { chapas: 100 }
  },
  {
    // La Defensa y la Torreta se compran en Armas Chang Choo Yo (salvo que el personaje empiece con ellas).
    id: 'sobrecualificado', category: 'desafio', icon: '🎓', hidden: true,
    name: 'Sobrecualificado', desc: 'Con un mismo personaje, sube al máximo el Láser Táctico, la Defensa y la Torreta automática en el mismo turno.',
    hint: 'Láser, porra y torreta… ¡All-In!.',
    target: 1, progress: (s) => s.life.overqualified || 0,
    reward: { chapas: 150 }
  },
  {
    // Se cuenta en la pantalla de fichar (js/clockIn.js), con la hora del dispositivo.
    id: 'noctambulo', category: 'desafio', icon: '🌜', hidden: true,
    name: 'Noctámbulo', desc: 'Ficha la entrada entre las 00:01 y las 05:59 de la madrugada.',
    hint: 'Hay quien ficha cuando los demás duermen…',
    target: 1, progress: (s) => s.life.nightClockIns || 0,
    reward: { chapas: 50 }
  },

  // ---------------- COLECCIÓN ----------------
  {
    // Personaje secreto: la Reponedora. Pide dos cosas (cada una cuenta 1 en la barra): toda la
    // expendedora al máximo y haber completado los 4 turnos.
    id: 'cliente_vip', category: 'coleccion', icon: '🛒', hidden: true,
    name: 'Cliente VIP', desc: 'Sube toda la expendedora al máximo y completa los 4 turnos.',
    hint: 'El mejor cliente de la máquina… y de todos los turnos.',
    target: 2,
    progress: (s) => (s.shop.total > 0 && s.shop.maxed >= s.shop.total ? 1 : 0) +
      (['day', 'afternoon', 'night', 'twelve'].every(id => (s.life.levelsWon[id] || 0) > 0) ? 1 : 0),
    reward: { character: 'reponedora' }
  }
];
