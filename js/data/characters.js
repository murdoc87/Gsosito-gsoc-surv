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
//
// Los nombres de los personajes bloqueados son provisionales: cámbialos a tu gusto.

export const DEFAULT_CHARACTER_ID = 'gsosito';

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
    playable: true
  },
  {
    id: 'vigilante',
    name: 'Vigilante',
    title: 'Vigilante de seguridad',
    portrait: 'img/Player/gsosito/retrato_1.png',
    desc: 'Arma inicial: Defensa · Rondas a pie por el perímetro, porra en mano.',
    startingWeapon: 'baton',
    unlockedBy: 'inspeccion',
    cost: 600,
    playable: false
  },
  {
    id: 'tecnica',
    name: 'Técnica de I+D',
    title: 'Laboratorio CRA',
    portrait: 'img/Player/gsosito/retrato_1.png',
    desc: 'Experta en prototipos de armamento.',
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
    unlockedBy: 'cliente_vip',
    cost: 800,
    playable: false
  }
];
