// @ts-nocheck
// Turnos (niveles) que se eligen al pulsar "Empezar turno".
//   img: ilustración de la tarjeta (recomendado 320x240 px, 4:3). Si no existe, la tarjeta muestra
//        un degradado con el icono, así que se puede añadir la imagen más adelante.
//   available: false = el turno aún no existe en el juego: la tarjeta sale como "Próximamente".
//   music: opcional, música del turno en bucle (p. ej. 'audio/dia.mp3'). Sin music, silencio.
//   badge: opcional, cartelito verde en la esquina de la ilustración (p. ej. 'BETA').
//   unlockedBy: requisito para poder jugarlo (gratis, se desbloquean de forma escalonada):
//        { level: 'day' }         completar ese turno al menos una vez
//        { achievement: 'id' }    tener ese logro (data/achievements.js)
//        se pueden combinar los dos; null = desde el principio.
//   victoryChapas: chatarra extra al completar el turno (14/12/2026; antes 30 en todos). Los turnos más
//        largos y difíciles pagan más.
// La escena sabe qué turno se está jugando con this.currentLevelId.
// Esto es solo la tarjeta del menú. Lo que pasa al jugar cada turno (oleadas, hordas, jefes,
// eventos) está en su guion: js/data/shifts/.

export const DEFAULT_LEVEL_ID = 'day';

export const LEVELS = [
  {
    id: 'day',
    name: 'Turno de día',
    hours: '06:00 – 14:00',
    icon: '☀️',
    img: 'img/Menu/turno_dia.jpg',
    music: 'audio/dia.mp3',
    gradient: 'linear-gradient(160deg, #fde68a 0%, #f59e0b 55%, #b45309 100%)',
    desc: 'El perímetro de siempre. Sobrevive 12 minutos y derrota al Director de RRHH.',
    victoryText: '¡Has sobrevivido al perímetro!',
    victoryChapas: 40,
    available: true,
    unlockedBy: null
  },
  {
    id: 'afternoon',
    name: 'Turno de tarde',
    hours: '14:00 – 22:00',
    icon: '🌇',
    img: 'img/Menu/turno_tarde.jpg',
    // Bajada 16 dB respecto al original (sonaba mucho más alta que la de día y tapaba los efectos);
    // el original está en backup/audio/tarde_original.mp3 (no se sube a git).
    music: 'audio/tarde.mp3',
    gradient: 'linear-gradient(160deg, #fdba74 0%, #ea580c 50%, #7c2d12 100%)',
    desc: 'La nave logística por dentro. Sobrevive 15 minutos y derrota al Jefe de Mantenimiento.',
    victoryText: '¡Has sobrevivido a la nave logística!',
    victoryChapas: 80,
    available: true,
    unlockedBy: { level: 'day' }
  },
  {
    id: 'night',
    name: 'Turno de noche',
    hours: '22:00 – 06:00',
    icon: '🌙',
    img: 'img/Menu/turno_noche.jpg',
    // Bajada 16 dB respecto al original (como la de tarde: sonaba mucho más alta que la de día);
    // el original está en backup/audio/noche_original.mp3 (no se sube a git).
    music: 'audio/noche.mp3',
    gradient: 'linear-gradient(160deg, #6366f1 0%, #1e1b4b 60%, #020617 100%)',
    desc: 'La finca del VIP, de noche. Sobrevive 20 minutos y derrota al Director de UNION.',
    badge: 'BETA',
    victoryText: '¡Has sobrevivido a la noche en la finca!',
    victoryChapas: 140,
    available: true,
    unlockedBy: { level: 'afternoon' }
  },
  {
    id: 'twelve',
    name: 'Turno de 12 horas',
    hours: '06:00 – 18:00\n18:00 – 06:00', // dos turnos: se muestran en dos líneas
    icon: '⏱️',
    img: 'img/Menu/12h.jpg',
    gradient: 'linear-gradient(160deg, #f87171 0%, #b91c1c 55%, #450a0a 100%)',
    desc: 'Próximamente.',
    available: false,
    unlockedBy: { level: 'night', achievement: 'contrato_basura' }
  }
];

export function getLevelById(id) {
  return LEVELS.find(l => l.id === id) || LEVELS.find(l => l.id === DEFAULT_LEVEL_ID);
}
