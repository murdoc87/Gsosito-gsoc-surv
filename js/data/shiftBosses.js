// @ts-nocheck
// JEFES DEL TURNO DE TARDE (código: scenes/systems/shiftBosses.js · gráficos provisionales:
// js/shiftBossTextures.js). Se lanzan desde el guion del turno (js/data/shifts/afternoon.js) con
//   { type: 'miniBoss', boss: 'cleanerTech' }   o   { type: 'finalBoss', boss: 'maintenance' }.
//
// Campos comunes:
//   name, announce  nombre en la barra de vida y aviso al aparecer
//   report          nombre en el informe del turno (daño recibido)
//   final           true = jefe final: al morir, cofre y puerta de salida (victoryText)
//   baseHp, hpMult  vida = baseHp × hpMult × (1 + tiempo/270)
//   damage          daño por contacto; los ataques hacen damage × su damageMult
//   speed           [fase 1, fase 2] · keepDistance: se queda a esta distancia (0 = va a por ti)
//   scale           tamaño del sprite (2 = el doble del dibujo); bodyRadius y footY van en medidas
//                   del dibujo sin escalar
//   attackGap       [fase 1, fase 2] segundos de descanso entre ataques
//   rotation        [fase 1, fase 2] orden de los ataques (se repite). La fase 2 empieza al 50 %.
//   Los pares [a, b] de cada ataque son [fase 1, fase 2].

export const SHIFT_BOSSES = {
  // TÉCNICO DE LIMPIEZA: fregona (gotas que dejan charcos) y descargas eléctricas. Si te pilla una
  // descarga con los pies en un charco: daño ×2 y te electrocuta (se te ve el esqueleto).
  cleanerTech: {
    name: 'MINI BOSS · TÉCNICO DE LIMPIEZA', announce: '⚠️ ¡EL TÉCNICO DE LIMPIEZA HA APARECIDO!',
    report: 'Técnico de limpieza', texture: 'boss_cleaner_tech', scale: 2,
    baseHp: 2150, hpMult: 0.6, damage: 30, xp: 140,
    speed: [50, 62], keepDistance: 0, attackGap: [1.7, 1.15],
    bodyRadius: 15, footY: 26, waterTrail: true,
    rotation: [
      ['drops', 'shock', 'splash', 'drops', 'shock'],
      ['drops', 'splash', 'shock', 'drops', 'splash', 'shock']
    ],
    // Fregonazo: abanico de gotas; donde caen queda un charco (puddleChance).
    drops: { charge: 0.45, count: [5, 8], spread: [0.85, 1.15], speed: 200, lifeMs: 1300, damageMult: 0.45, puddleChance: 0.6 },
    // Cubo al suelo: charcos marcados alrededor de ti (uno justo debajo).
    splash: { count: [4, 6], spread: 110, warn: [0.9, 0.75] },
    // Descarga: avisa con chispas y te alcanza si estás a menos de `range`.
    shock: { charge: [1.1, 0.85], range: 360, damageMult: 0.8, wetMult: 2, skeleton: 0.9 }
  },

  // RABITO, el chófer del Tolcrap: grande y lento. Chatarra, paella y embestida de toro.
  rabito: {
    name: 'MINI BOSS · RABITO, CHÓFER DE TOLCRAP', announce: '⚠️ ¡RABITO HA APARCADO EL CAMIÓN!',
    report: 'Rabito', texture: 'boss_rabito', scale: 2,
    baseHp: 2150, hpMult: 1.0, damage: 38, xp: 200, // ~6.900 de vida a los 10:00
    speed: [40, 50], keepDistance: 0, attackGap: [1.6, 1.1],
    bodyRadius: 22, footY: 34,
    rotation: [
      ['scrap', 'paella', 'bull', 'scrap', 'bull'],
      ['scrap', 'bull', 'ole', 'paella', 'bull', 'ole']
    ],
    // Lanzamiento de chatarra: abanico de tuercas, chapas y tapacubos.
    scrap: { charge: 0.55, count: [7, 10], spread: [1.3, 1.7], speed: [170, 240], lifeMs: 3000, damageMult: 0.5 },
    // Paellera gigante que va hacia ti y vuelve como un bumerán.
    paella: { charge: 0.6, speed: 230, out: 1.15, damageMult: 0.9, scale: 2.2 },
    // Embestida de toro: marca una línea y carga por ella ("¡OLÉ!").
    bull: { warn: [1.0, 0.75], speed: 470, duration: 0.85, damageMult: 1.3 },
    // ¡Viva la chatarra! (fase 2): anillo de chapas en todas direcciones, dos veces.
    ole: { charge: 0.6, count: 14, pulses: 2, gap: 0.35, speed: 190, damageMult: 0.45 }
  },

  // PERSONAL DE MANTENIMIENTO (jefe final): chaqueta rojo oscuro, pantalón negro, melena plateada y una barrera de
  // aparcamiento enorme. Pega desde muy lejos.
  maintenance: {
    name: 'PERSONAL DE MANTENIMIENTO', announce: '⚠️ ¡HA LLEGADO EL PERSONAL DE MANTENIMIENTO!',
    report: 'Personal de mantenimiento', texture: 'boss_maintenance', scale: 2,
    final: true, victoryText: '🏆 ¡MANTENIMIENTO REPARADO! RECOGE EL COFRE Y CRUZA LA PUERTA',
    baseHp: 2800, hpMult: 0.85, damage: 34, xp: 260, // ~10.300 a los 15:00 (como el Inspector a los 12:00)
    speed: [55, 70], keepDistance: 170, attackGap: [1.35, 0.9],
    bodyRadius: 15, footY: 34,
    rotation: [
      ['sweep', 'thrust', 'sweep', 'rain'],
      ['octa', 'thrust', 'rain', 'sweep', 'octa', 'thrust']
    ],
    // Barrido: arco enorme delante de él.
    sweep: { warn: [0.85, 0.65], radius: 235, arcDeg: 150, damageMult: 1.1 },
    // Estocada: línea larga y estrecha hacia ti.
    thrust: { warn: [0.8, 0.6], length: 430, width: 36, damageMult: 1.2 },
    // Lluvia de herramientas: caen en círculos marcados alrededor de ti.
    rain: { count: [6, 9], radius: 38, spread: 170, warn: [1.0, 0.85], stagger: 0.12, damageMult: 0.8 },
    // Barridos encadenados (fase 2), alternando lado.
    octa: { slashes: 3, interval: 0.5, radius: 215, arcDeg: 140, warn: 0.5, damageMult: 0.8 }
  }
};
