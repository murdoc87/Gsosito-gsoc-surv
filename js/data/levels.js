// @ts-nocheck
// Turnos (niveles) que se eligen al pulsar "Empezar turno".
//   img: ilustración de la tarjeta (recomendado 320x240 px, 4:3). Si no existe, la tarjeta muestra
//        un degradado con el icono, así que se puede añadir la imagen más adelante.
//   unlocked: false = la tarjeta sale bloqueada y no se puede elegir.
// De momento solo existe el turno de día: es la partida de siempre. Cuando se añadan los demás,
// la escena sabrá cuál se está jugando con this.currentLevelId.

export const DEFAULT_LEVEL_ID = 'day';

export const LEVELS = [
  {
    id: 'day',
    name: 'Turno de día',
    hours: '06:00 – 14:00',
    icon: '☀️',
    img: 'img/Menu/turno_dia.jpg',
    gradient: 'linear-gradient(160deg, #fde68a 0%, #f59e0b 55%, #b45309 100%)',
    desc: 'El perímetro de siempre. Sobrevive 12 minutos y derrota al Jefe Supremo.',
    unlocked: true
  },
  {
    id: 'afternoon',
    name: 'Turno de tarde',
    hours: '14:00 – 22:00',
    icon: '🌇',
    img: 'img/Menu/turno_tarde.jpg',
    gradient: 'linear-gradient(160deg, #fdba74 0%, #ea580c 50%, #7c2d12 100%)',
    desc: 'Próximamente.',
    unlocked: false
  },
  {
    id: 'night',
    name: 'Turno de noche',
    hours: '22:00 – 06:00',
    icon: '🌙',
    img: 'img/Menu/turno_noche.jpg',
    gradient: 'linear-gradient(160deg, #6366f1 0%, #1e1b4b 60%, #020617 100%)',
    desc: 'Próximamente.',
    unlocked: false
  },
  {
    id: 'twelve',
    name: 'Turno de 12 horas',
    hours: '06:00 – 18:00\n18:00 – 06:00', // dos turnos: se muestran en dos líneas
    icon: '⏱️',
    img: 'img/Menu/turno_12h.jpg',
    gradient: 'linear-gradient(160deg, #f87171 0%, #b91c1c 55%, #450a0a 100%)',
    desc: 'Próximamente.',
    unlocked: false
  }
];

export function getLevelById(id) {
  return LEVELS.find(l => l.id === id) || LEVELS.find(l => l.id === DEFAULT_LEVEL_ID);
}
