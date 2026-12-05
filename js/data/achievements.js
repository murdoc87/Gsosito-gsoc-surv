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
//
// Estadísticas de s.life disponibles:
//   runs, wins, kills, killsByType.<tipo> (catOrange, catGray, mutantRat, rat1, rat2, crow, eagle, thief, logistics,
//   foreman, execSuit, forklift), goldenKills, bossKills, revives, goldenTickets, popupsClosed,
//   popupFastest (segundos, null si ninguno), evacClean, tolcrapFast, corruptDefeated,
//   evolutions.<id> (rayo_omega, tormenta, apagon, enjambre, megafonia), winsLowHp, winsLaserOnly,
//   winsNoPassive, winsNoShop, best.runKills, best.level, best.noHit (segundos seguidos sin daño),
//   levelsWon.<id del turno> (day, afternoon, night, twelve: veces completado)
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
export const ACHIEVEMENTS_ENABLED = false;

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

export const ACHIEVEMENTS = [
  // ---------------- COMBATE ----------------
  {
    id: 'plagas', category: 'combate', icon: '🐀',
    name: 'Control de plagas', desc: 'Elimina 500 ratas mutantes.',
    // Cuentan las del día (mutantRat) y las de la nave de la tarde (rat1, rat2).
    target: 500, progress: (s) => (s.life.killsByType.mutantRat || 0) + (s.life.killsByType.rat1 || 0) + (s.life.killsByType.rat2 || 0),
    reward: { chapas: 40 }
  },
  {
    id: 'prohibido_robar', category: 'combate', icon: '🦹',
    name: 'Prohibido robar', desc: 'Elimina 500 ladrones.',
    target: 500, progress: (s) => s.life.killsByType.thief || 0,
    reward: { chapas: 60 }
  },
  {
    id: 'turno_movido', category: 'combate', icon: '💀',
    name: 'Turno movido', desc: 'Consigue 1.000 bajas en un solo turno.',
    target: 1000, progress: (s) => s.life.best.runKills,
    reward: { chapas: 80 }
  },
  {
    id: 'exterminio', category: 'combate', icon: '☠️',
    name: 'Exterminio', desc: 'Acumula 25.000 bajas entre todos tus turnos.',
    target: 25000, progress: (s) => s.life.kills,
    reward: { chapas: 120 }
  },
  {
    id: 'fiebre_oro', category: 'combate', icon: '✨',
    name: 'Fiebre del oro', desc: 'Elimina 50 enemigos dorados.',
    target: 10, progress: (s) => s.life.goldenKills,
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
    name: 'Señal restablecida', desc: 'Derrota al Operador Corrupto en la Sala CRA.',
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
    target: 40, progress: (s) => s.life.best.level,
    reward: { chapas: 80 }
  },
  {
    id: 'veterano', category: 'supervivencia', icon: '🧟',
    name: 'Operador Veterano', desc: 'Juega 25 turnos.',
    target: 25, progress: (s) => s.life.runs,
    reward: { chapas: 60 }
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
    name: 'Chispazo', desc: 'Consigue la Tormenta Eléctrica (Tamper + Cafeína).',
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
    id: 'laboratorio', category: 'armamento', icon: '🧪',
    name: 'Laboratorio CRA', desc: 'Consigue 5 evoluciones de arma (en cualquier turno).',
    target: 5, progress: evoCount,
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
    name: 'Simulacro superado', desc: 'Sobrevive a una ¡EVACUACIÓN! sin que te toque la estampida.',
    target: 1, progress: (s) => s.life.evacClean,
    reward: { chapas: 60 }
  },

  // ---------------- DESAFÍO ----------------
  {
    id: 'especialista', category: 'desafio', icon: '🎯', hidden: true,
    name: 'Técnico táctico', desc: 'Completa el turno sin coger ningún arma aparte del Láser Táctico.',
    target: 1, progress: (s) => s.life.winsLaserOnly,
    reward: { character: 'francotirador' }
  },
  {
    id: 'minimalista', category: 'desafio', icon: '🚫', hidden: true,
    name: 'Minimalista', desc: 'Completa el turno sin coger ninguna pasiva.',
    target: 1, progress: (s) => s.life.winsNoPassive,
    reward: { chapas: 120 }
  },
  {
    id: 'contrato_basura', category: 'desafio', icon: '🧾', hidden: true,
    name: 'Contrato basura', desc: 'Completa el turno sin ninguna mejora comprada en la expendedora.',
    target: 1, progress: (s) => s.life.winsNoShop,
    reward: { chapas: 150 }
  },

  // ---------------- COLECCIÓN ----------------
  {
    // Personaje secreto: la Reponedora. Pide dos cosas (cada una cuenta 1 en la barra): toda la
    // expendedora al máximo y haber completado los 4 turnos.
    id: 'cliente_vip', category: 'coleccion', icon: '🛒', hidden: true,
    name: 'Cliente VIP', desc: 'Sube toda la expendedora al máximo y completa los 4 turnos.',
    target: 2,
    progress: (s) => (s.shop.total > 0 && s.shop.maxed >= s.shop.total ? 1 : 0) +
      (['day', 'afternoon', 'night', 'twelve'].every(id => (s.life.levelsWon[id] || 0) > 0) ? 1 : 0),
    reward: { character: 'reponedora' }
  }
];
