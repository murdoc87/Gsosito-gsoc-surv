// @ts-nocheck
// PERSONAJES (editables)
// Cada personaje:
//   id          identificador único (no cambiarlo una vez publicado: se guarda el elegido y los contratados).
//   name, title nombre y cargo que se ven en el menú Personajes.
//   portrait    imagen del retrato (48x48 recomendado).
//   desc        descripción (arma inicial, estilo de juego...).
//   unlockedBy  id del logro que lo desbloquea (data/achievements.js); null = disponible desde el principio.
//   cost        chatarra para contratarlo una vez desbloqueado (0 = gratis al desbloquearlo).
//   startingWeapon  id del arma con la que empieza (js/weapons/: 'laser', 'baton'...). Las demás
//               armas, incluida la de los otros personajes, se consiguen en el ticket.
//   playable    false = aún no se puede jugar con él (le falta el arte): sale como "Próximamente" y
//               no se puede contratar todavía. Para probar el contrato, ponlo a true.
//   mods        ajustes de estadísticas (opcional; lo que falte vale 1):
//                 meleeDamageMult   daño de las armas cuerpo a cuerpo (Defensa)
//                 rangedDamageMult  daño de las armas a distancia (Láser, Domo-Fish, Tamper)
//               (el tipo de cada arma es su `kind` en js/weapons/; Drones y Voceo no cambian)
//   frenzy      barra de Frenesí (opcional; scenes/systems/frenzy.js). Al llenarse: tinte rojo,
//               "¡FRENESÍ!" encima y más daño y cadencia durante `duration` segundos.
//                 perKill / perHit   puntos por cada baja / cada golpe recibido
//                 base               puntos para llenarla la primera vez
//                 growPerUse, max    cada vez cuesta growPerUse puntos más, hasta max
//                 damageMult, fireRateMult   daño y cadencia mientras dura
//   sprites     gráficos del personaje en partida (sin sprites usa los de Gsosito). En `folder` van:
//                 idle_front.png, idle_back.png, idle_side.png (quieto de frente, de espaldas y de lado)
//                 walk_down_sheet.png, walk_up_sheet.png, walk_side_sheet.png (andando)
//               down / up / side: ancho de cada fotograma de la hoja (frameWidth, alto 48 px), cuántos
//               fotogramas tiene (frames) y a qué velocidad se anima (rate, fotogramas por segundo).
//
// Los nombres de los personajes bloqueados son provisionales: cámbialos a tu gusto.

export const DEFAULT_CHARACTER_ID = 'gsosito';

// Retrato de los personajes que aún no tienes (bloqueados o sin contratar) en el menú Personajes.
export const LOCKED_PORTRAIT = 'img/Player/blocked.png';

export const CHARACTERS = [
  {
    id: 'gsosito',
    name: 'Gsosito',
    title: 'Operador CRA',
    portrait: 'img/Player/gsosito/retrato_1.png',
    desc: 'Arma inicial: Láser Táctico · Equilibrio entre velocidad y daño.',
    startingWeapon: 'laser',
    unlockedBy: null,
    cost: 0,
    playable: true,
    sprites: {
      key: 'gsosito',
      folder: 'img/Player/gsosito',
      down: { frameWidth: 32, frames: 2, rate: 4 },
      up: { frameWidth: 33, frames: 2, rate: 4 },
      side: { frameWidth: 31, frames: 4, rate: 6 }
    }
  },
  {
    id: 'vigilante',
    name: 'Vigilante',
    title: 'Vigilante de seguridad',
    portrait: 'img/Player/vs/retrato_vs.png',
    desc: 'Arma inicial: Defensa · Daño cuerpo a cuerpo +50 % · armas a distancia −15 % · Frenesí: las bajas y los golpes llenan su barra.',
    startingWeapon: 'baton',
    unlockedBy: 'inspeccion',
    cost: 600,
    playable: true,
    mods: { meleeDamageMult: 1.5, rangedDamageMult: 0.85 },
    frenzy: { perKill: 1, perHit: 5, base: 60, growPerUse: 20, max: 160, duration: 15, damageMult: 1.35, fireRateMult: 1.4 },
    sprites: {
      key: 'vs',
      folder: 'img/Player/vs',
      down: { frameWidth: 32, frames: 2, rate: 4 },
      up: { frameWidth: 33, frames: 2, rate: 4 },
      side: { frameWidth: 24, frames: 4, rate: 6 }
    }
  },
  {
    id: 'tecnico',
    name: 'Técnico',
    title: 'Laboratorio CRA',
    portrait: 'img/Player/gsosito/retrato_1.png',
    desc: 'Experto en prototipos de armamento.',
    unlockedBy: 'laboratorio',
    cost: 1200,
    playable: false
  },
  {
    id: 'francotirador',
    name: 'Francotirador CRA',
    title: 'Tirador de precisión',
    portrait: 'img/Player/gsosito/retrato_1.png',
    desc: 'Un solo láser, pero bien afinado.',
    unlockedBy: 'especialista',
    cost: 0, // premio completo de un logro muy difícil
    playable: false
  },
  {
    id: 'reponedora',
    name: 'Reponedora',
    title: 'Técnica de máquinas expendedoras',
    portrait: 'img/Player/gsosito/retrato_1.png',
    desc: 'Conoce cada tornillo de la CRA-VEND 3000.',
    // Personaje SECRETO: logro oculto "Cliente VIP" (expendedora al máximo + los 4 turnos completados).
    unlockedBy: 'cliente_vip',
    cost: 800,
    playable: false
  }
];

// Juegos de gráficos distintos (sin repetir), para cargarlos y crear sus animaciones.
export function getCharacterSpriteSets() {
  const seen = new Map();
  CHARACTERS.forEach(c => { if (c.sprites && !seen.has(c.sprites.key)) seen.set(c.sprites.key, c.sprites); });
  return [...seen.values()];
}
