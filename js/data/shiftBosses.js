// @ts-nocheck
// JEFES CON GUION DE ATAQUES (código: scenes/systems/shiftBosses.js · gráficos provisionales:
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
//   sprite          opcional: imagen con 3 poses (frente, lado, espaldas) como la del Inspector. Si
//                   carga, se usa en lugar de `texture` y se anima como el Inspector (marioneta:
//                   pasos al andar, se agacha al cargar, se inclina al embestir...).
//                     texture: clave de la imagen (se carga en SurvivorScene.preload())
//                     bodyRadius: radio del círculo de colisión, en fracción del alto del dibujo
//                     fxScale: tamaño de sus ataques (sustituye a `scale` para salidas y avisos)
//                     footY: distancia del centro a los pies (donde deja el rastro de agua)
//                     heldBarrier: lleva la barrera en la mano (se dibuja aparte del jefe y es la
//                       misma que golpea en barridos y estocadas):
//                       hands: punto de la mano en cada pose [x, y], en px desde el centro del
//                              dibujo mirando a la derecha (en la de espaldas va por detrás)
//                       length / thickness: largo (px) y grosor (×) de la barrera
//                       angle: ángulo en reposo (rad; -1 = hacia arriba y adelante)
//                       raised: ángulo mientras avisa de un ataque (la levanta)
//   waterTrail      opcional: va dejando un rastro de charcos. true = como el personal de limpieza, o
//                   { scale, every, length, life }: tamaño de cada charco, cada cuántos px deja uno,
//                   largo máximo del rastro (px) y segundos que dura cada charco.
//   rare            opcional: ataque raro fuera de la rotación: { type, first, every: [mín, máx] }
//                   (segundos desde que aparece hasta el primero, y entre uno y el siguiente).
//                   minMissing: solo si le falta al menos esa fracción de vida (si no, lo retrasa)
//   quips           opcional: frases que suelta al empezar un ataque: { lines, chance, cooldown }
//                   (con walking: true, las dice mientras camina entre ataques)
//                   (probabilidad en cada ataque y segundos mínimos entre una frase y la siguiente).

export const SHIFT_BOSSES = {
  // TÉCNICO DE LIMPIEZA: no para quieto y va dejando un rastro de agua grande. Con frecuencia lanza
  // un cubo de agua ("¡LIMPIESA!") que hace daño donde cae y deja un charco enorme que tarda en
  // secarse. De vez en cuando, "Cargar móvil, ¿sí?": descarga eléctrica; si te pilla con los pies en
  // un charco, daño ×2 y te electrocuta (se te ve el esqueleto).
  cleanerTech: {
    name: 'MINI BOSS · TÉCNICO DE LIMPIEZA', announce: '⚠️ ¡EL TÉCNICO DE LIMPIEZA HA APARECIDO!',
    report: 'Técnico de limpieza', texture: 'boss_cleaner_tech', scale: 2,
    // footY medido sobre el dibujo de 356x200 (5/12/2026; antes 66 con el de 150 de alto).
    sprite: { texture: 'limpiesa_img', bodyRadius: 0.2, fxScale: 1.4, footY: 88 }, // img/Bosses/limpiesa.png
    // Vida 0.45 (antes 0.6) y más pausa entre ataques (antes [1.5, 1.05]): era un muro para todos y su
    // cofre es el primero del turno que puede traer una evolución (simulaciones 4/12/2026).
    baseHp: 2150, hpMult: 0.45, damage: 30, xp: 140,
    speed: [72, 86], keepDistance: 0, attackGap: [1.8, 1.3],
    bodyRadius: 15, footY: 26,
    waterTrail: { scale: 1.6, every: 20, length: 520, life: 6 },
    rotation: [
      ['bucket', 'drops', 'bucket', 'shock', 'bucket', 'bucket', 'shock'],
      ['bucket', 'bucket', 'shock', 'bucket', 'drops', 'bucket', 'shock']
    ],
    // Cubo de agua ("¡LIMPIESA!"): vuela hasta donde estás (y en la fase 2 otro cerca); donde cae
    // hace daño y deja un charco grande (puddleScale) que dura puddleLife segundos.
    bucket: { charge: 0.45, count: [1, 2], warn: [1.0, 0.85], radius: 66, spread: [90, 150], damageMult: 0.9, puddleScale: 5, puddleLife: 8 },
    // Fregonazo: abanico de gotas; donde caen queda un charco (puddleChance).
    drops: { charge: 0.45, count: [5, 8], spread: [0.85, 1.15], speed: 200, lifeMs: 1300, damageMult: 0.45, puddleChance: 0.6 },
    // Cubo al suelo: charcos marcados alrededor de ti (uno justo debajo).
    splash: { count: [4, 6], spread: 110, warn: [0.9, 0.75] },
    // ¡VITAMINA! (raro): se come una mandarina y se cura healPct de su vida máxima. Solo si le falta
    // al menos el 20 % de vida; la primera a los 30 s y luego cada 35-45 s (30-40 en la fase 2).
    rare: { type: 'vitamin', first: 30, every: [[35, 45], [30, 40]], minMissing: 0.2 },
    vitamin: { charge: 0.6, healPct: 0.2, particles: 16 },
    // Descarga ("Cargar móvil, ¿sí?"): avisa con chispas y te alcanza si estás a menos de `range`.
    // Con los pies en un charco, daño ×wetMult.
    // wetMult 1.4 (antes 2): con el rastro de agua era una trampa casi sin salida (simulaciones 4/12/2026).
    // charge 1,6 / 1,35 s (antes 1,2 / 1,0): el círculo se llenaba tan rápido que casi no daba tiempo a salir.
    shock: { charge: [1.6, 1.35], range: 310, damageMult: 0.8, wetMult: 1.4, skeleton: 0.9 }
  },

  // RABITO, el chófer del Tolcrap (2º mini-jefe del turno de DÍA, 8:30): grande y lento. Chatarra,
  // bombardeo "¡VIVA ESPAÑA!" y embestida de toro.
  rabito: {
    name: 'MINI BOSS · RABITO, CHÓFER DE TOLCRAP', announce: '⚠️ ¡RABITO HA APARCADO EL CAMIÓN!',
    report: 'Rabito', texture: 'boss_rabito', scale: 2,
    sprite: { texture: 'rabito_img', bodyRadius: 0.2, fxScale: 1.4 }, // img/Bosses/rabito.png
    baseHp: 2150, hpMult: 1.0, damage: 38, xp: 200, // ~6.900 de vida a los 10:00
    speed: [40, 50], keepDistance: 0, attackGap: [1.6, 1.1],
    bodyRadius: 22, footY: 34,
    rotation: [
      ['scrap', 'bombs', 'bull', 'scrap', 'bull'],
      ['scrap', 'bull', 'ole', 'bombs', 'bull', 'ole']
    ],
    // Lanzamiento de chatarra ("¡Dale al botoncito!!"): abanico de piezas metálicas (tuercas,
    // tornillos, engranajes, chapas y tapacubos).
    scrap: { charge: 0.55, count: [7, 10], spread: [1.3, 1.7], speed: [170, 240], lifeMs: 3000, damageMult: 0.5 },
    // Bombardeo "¡VIVA ESPAÑA!" (sustituye a la paellera): marca en el suelo `count` áreas rojas que
    // parpadean (una justo debajo del jugador y el resto a menos de `spread` px) y a los `warn` s
    // cae en cada una una bomba con la bandera de España (la bomba se ve caer los últimos `fall` s).
    // Hace bastante daño: hay que salir de las áreas.
    bombs: { count: [5, 7], radius: 46, spread: 190, warn: 3.0, stagger: 0.12, fall: 0.45, damageMult: 1.4 },
    // Embestida de toro: marca su trayectoria con los colores de la bandera de España y carga
    // por ella ("¡EH, TORO!!").
    bull: { warn: [1.0, 0.75], speed: 470, duration: 0.85, damageMult: 1.3 },
    // ¡Viva la chatarra! (fase 2): anillo de chapas en todas direcciones, dos veces.
    ole: { charge: 0.6, count: 14, pulses: 2, gap: 0.35, speed: 190, damageMult: 0.45 }
  },

  // TÉCNICO OWLEN (2º mini-jefe del turno de tarde, 10:00): el técnico de la empresa de seguridad
  // (img/Bosses/inspector.png). Tira cables electrificados, instala detectores que saltan, hace la
  // prueba de megafonía (te empuja) y, rara vez, la "Asistencia técnica Nivel 3": el suelo se llena
  // de círculos amarillos y si te pilla en uno te deja paralizado (sin moverte ni atacar).
  owlenTech: {
    name: 'MINI BOSS · TÉCNICO OWLEN', announce: '⚠️ ¡HA LLEGADO EL TÉCNICO DE OWLEN!',
    report: 'Técnico Owlen', texture: 'inspector_boss', scale: 2,
    sprite: { texture: 'inspector_img', bodyRadius: 0.2, fxScale: 1.4 },
    // Sus ataques ya dicen su nombre: las frases sueltas las dice mientras camina (walking).
    quips: { lines: ['¿Quién ha tocado la centralita?', 'Esto lo arreglo en un momento', 'Hay que resetear el panel'], chance: 0.35, cooldown: 7, walking: true },
    baseHp: 2150, hpMult: 1.0, damage: 36, xp: 200, // ~6.900 de vida a los 10:00 (como Rabito)
    speed: [60, 74], keepDistance: 150, attackGap: [1.5, 1.05],
    bodyRadius: 15, footY: 34,
    rotation: [
      ['cable', 'sensors', 'megaphone', 'cable', 'sensors', 'megaphone'],
      ['cable', 'sensors', 'cable', 'megaphone', 'sensors', 'cable', 'megaphone']
    ],
    // Asistencia técnica Nivel 3: la primera a los 20 s y luego cada 30-40 s (25-32 en la fase 2).
    rare: { type: 'level3', first: 20, every: [[30, 40], [25, 32]] },
    // ¡Tirando cable!: líneas electrificadas en abanico hacia ti.
    cable: { count: [3, 5], spread: [0.75, 1.05], length: 420, width: 30, warn: [0.9, 0.75], damageMult: 0.9 },
    // Instalando detectores: círculos alrededor de ti (uno a tus pies) que saltan con alarma.
    sensors: { count: [3, 5], radius: 44, spread: 150, warn: [1.2, 1.0], stagger: 0.15, damageMult: 0.8 },
    // ¡Prueba de megafonía!: círculo alrededor de él que se carga; al llenarse daña y te empuja
    // (push px/s durante pushTime s: ~140 px).
    megaphone: { radius: 150, warn: [1.1, 0.9], damageMult: 0.7, push: 560, pushTime: 0.25 },
    // Asistencia técnica Nivel 3: rejilla de círculos amarillos (cols × rows, separados spacing px)
    // con huecos (gapChance, y siempre 2 cerca de ti); si al acabar warn pisas uno, paralyze s
    // paralizado.
    level3: { radius: 42, spacing: 105, cols: 9, rows: 6, gapChance: 0.35, warn: 1.3, paralyze: 3 }
  },

  // JEFE DE MANTENIMIENTO (jefe final): melena plateada, mono rojo y una barrera de aparcamiento
  // enorme. Casi todo son barrerazos: en arco delante de él o estirándola hacia ti desde lejos, con
  // un aviso corto. Rara vez llama a la empresa mantenedora: aparecen muchos de logística.
  maintenance: {
    name: 'JEFE DE MANTENIMIENTO', announce: '⚠️ ¡HA LLEGADO EL JEFE DE MANTENIMIENTO!',
    report: 'Jefe de mantenimiento', texture: 'boss_maintenance', scale: 2,
    // img/Bosses/mantenimiento_sin_barrera.png + la barrera dibujada aparte
    sprite: {
      texture: 'mantenimiento_img', bodyRadius: 0.2, fxScale: 1.4,
      // Manos medidas sobre el dibujo de 358x200 (5/12/2026); la barrera, proporcional (antes 120).
      heldBarrier: { hands: { front: [51, -18], side: [39, -23], back: [40, 20] }, length: 160, thickness: 1.1, angle: -1.05, raised: -1.9 }
    },
    quips: { lines: ['¡Buenas, seguridad!', '¡Joder, aún no he comido!'], chance: 0.5, cooldown: 5 },
    final: true, victoryText: '🏆 ¡MANTENIMIENTO REPARADO! RECOGE EL COFRE Y CRUZA LA PUERTA',
    baseHp: 2800, hpMult: 0.85, damage: 34, xp: 260, // ~10.300 a los 15:00 (como el Inspector a los 12:00)
    speed: [55, 70], keepDistance: 170, attackGap: [1.35, 0.9],
    bodyRadius: 15, footY: 34,
    rotation: [
      ['sweep', 'thrust', 'sweep', 'thrust', 'rain', 'sweep', 'thrust', 'summon'],
      ['octa', 'thrust', 'sweep', 'thrust', 'octa', 'rain', 'thrust', 'summon']
    ],
    // Barrido con la barrera: arco enorme delante de él (aviso corto: warn segundos).
    sweep: { warn: [0.85, 0.7], radius: 235, arcDeg: 150, damageMult: 1.1 },
    // Estocada: estira la barrera hacia ti en línea larga y estrecha (aviso corto).
    thrust: { warn: [0.85, 0.7], length: 430, width: 36, damageMult: 1.2 },
    // "¡EMPRESA MANTENEDORA!": tras `charge` s aparecen `count` de logística a su alrededor.
    summon: { charge: 0.9, count: [7, 10], type: 'logistics', radius: [70, 130] },
    // Lluvia de herramientas: caen en círculos marcados alrededor de ti.
    rain: { count: [6, 9], radius: 38, spread: 170, warn: [1.0, 0.85], stagger: 0.12, damageMult: 0.8 },
    // Barridos encadenados (fase 2), alternando lado.
    octa: { slashes: 3, interval: 0.6, radius: 215, arcDeg: 140, warn: 0.7, damageMult: 0.8 }
  }
};
