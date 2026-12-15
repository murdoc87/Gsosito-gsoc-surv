// @ts-nocheck
// JEFES CON GUION DE ATAQUES (código: scenes/systems/shiftBosses.js · gráficos provisionales:
// js/shiftBossTextures.js). Se lanzan desde el guion del turno (js/data/shifts/afternoon.js) con
//   { type: 'miniBoss', boss: 'cleanerTech' }   o   { type: 'finalBoss', boss: 'maintenance' }.
//
// Campos comunes:
//   name            nombre en la barra de vida. (Al aparecer no hay texto de aviso: sale la señal
//                   parpadeante debajo del reloj, hud.js → showBossWarning; 12/12/2026.)
//   report          nombre en el informe del turno (daño recibido)
//   final           true = jefe final: al morir, cofre y puerta de salida (victoryText)
//   baseHp, hpMult  vida = baseHp × hpMult × (1 + (nivel del jugador - 1)/18)^1,15, con el nivel como
//                   mucho 90 (utils.js → getBossHpScale; antes × (1 + tiempo/270))
//   damage          daño por contacto; los ataques hacen damage × su damageMult
//   speed           [fase 1, fase 2] · keepDistance: se queda a esta distancia (0 = va a por ti)
//   scale           tamaño del sprite (2 = el doble del dibujo); bodyRadius y footY van en medidas
//                   del dibujo sin escalar
//   attackGap       [fase 1, fase 2] segundos de descanso entre ataques
//   rotation        [fase 1, fase 2] orden de los ataques (se repite). La fase 2 empieza al 50 %.
//   weights         opcional, en lugar de `rotation`: [fase 1, fase 2] { ataque: peso }: cada ataque se
//                   sortea según su peso (frecuencia en vez de orden; p. ej. Rabito)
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
//   tint            opcional: color con el que se tiñe el dibujo (multiplica)
//   aura            opcional: color del aura que late a sus pies (p. ej. el esbirro de UNION, morada)
//   duo             opcional, jefes en pareja (el guion los saca juntos con `partner`): cuando muere
//                   uno, el otro se "empodera" con duo.empowered:
//                     announce: lo que dice (bocadillo) · heal: fracción de su vida máxima que recupera
//                     scale: crece (×) · speedMult / gapMult: más rápido / menos descanso (×)
//                     aura: color de su aura desde entonces · flash: [r, g, b] destello de pantalla
//                     rotation: sus ataques desde entonces · rare: opcional, sustituye a `rare`
//                     keepDistance: opcional, sustituye al suyo (0 = te persigue)
//                     linger: { attacks, time, color, damageMult, tick }: esos ataques dejan charcos
//                       que duran `time` s y hacen damage × damageMult cada `tick` s si los pisas
//                     unstoppable: no se le puede aturdir · rageSpeed: hasta +x de velocidad
//                       cuanta menos vida (0,3 = +30 % casi muerto)
//                     chain: { after, then }: tras el ataque `after`, hace `then` sin descansar
//                     layoffPulses / glareCount: más anillos de cartas / rayos del Destello
//                   El cofre y la puerta de salida salen al caer el segundo.

export const SHIFT_BOSSES = {
  // TÉCNICO DE LIMPIEZA: no para quieto y va dejando un rastro de agua grande. Con frecuencia lanza
  // un cubo de agua ("¡LIMPIESA!") que hace daño donde cae y deja un charco enorme que tarda en
  // secarse. De vez en cuando, "Cargar móvil, ¿sí?": descarga eléctrica; si te pilla con los pies en
  // un charco, daño ×2 y te electrocuta (se te ve el esqueleto).
  cleanerTech: {
    name: 'MINI BOSS · TÉCNICO DE LIMPIEZA',
    report: 'Técnico de limpieza', texture: 'boss_cleaner_tech', scale: 2,
    // footY medido sobre el dibujo de 356x200 (5/12/2026; antes 66 con el de 150 de alto).
    sprite: { texture: 'limpiesa_img', bodyRadius: 0.2, fxScale: 1.4, footY: 88 }, // img/Bosses/limpiesa.png
    // Vida 0.45 (antes 0.6) y más pausa entre ataques (antes [1.5, 1.05]): era un muro para todos y su
    // cofre es el primero del turno que puede traer una evolución (simulaciones 4/12/2026).
    // hpMult 0,6 (antes 0,45, 8/12/2026): una jugadora a nivel 31 lo tumbó en 15 s.
    // damage 20 (antes 30, 14/12/2026): sin mejoras era el muro del minuto 5 de la tarde.
    baseHp: 2150, hpMult: 0.6, damage: 20, xp: 140,
    speed: [72, 86], keepDistance: 0, attackGap: [1.8, 1.3],
    bodyRadius: 15, footY: 26,
    waterTrail: { scale: 1.6, every: 20, length: 520, life: 6 },
    rotation: [
      // Una descarga cada 9 ataques en la fase 1 y cada 8 en la 2 (antes cada 6, y antes aún dos por
      // vuelta): el agua es lo suyo; la descarga, un susto de vez en cuando (7/12/2026).
      ['bucket', 'drops', 'bucket', 'bucket', 'drops', 'bucket', 'shock', 'bucket', 'drops'],
      ['bucket', 'drops', 'bucket', 'shock', 'bucket', 'drops', 'bucket', 'bucket']
    ],
    // Cubo de agua ("¡LIMPIESA!"): vuela hasta donde estás (y en la fase 2 otro cerca); donde cae
    // hace daño y deja un charco grande (puddleScale) que dura puddleLife segundos.
    // charge 0,7 y warn 1,35 / 1,15 (antes 0,45 y 1,0 / 0,85): más tiempo para apartarse (7/12/2026).
    bucket: { charge: 0.7, count: [1, 2], warn: [1.35, 1.15], radius: 66, spread: [90, 150], damageMult: 0.9, puddleScale: 5, puddleLife: 8 },
    // Fregonazo: abanico de gotas; donde caen queda un charco (puddleChance).
    drops: { charge: 0.45, count: [5, 8], spread: [0.85, 1.15], speed: 200, lifeMs: 1300, damageMult: 0.45, puddleChance: 0.6 },
    // ¡VITAMINA! (raro): se come una mandarina y se cura healPct de su vida máxima. Solo si le falta
    // al menos el 20 % de vida; la primera a los 30 s y luego cada 35-45 s (30-40 en la fase 2).
    rare: { type: 'vitamin', first: 30, every: [[35, 45], [30, 40]], minMissing: 0.2 },
    vitamin: { charge: 0.6, healPct: 0.2, particles: 16 },
    // Descarga ("Cargar móvil, ¿sí?"): avisa con chispas y te alcanza si estás a menos de `range`.
    // Con los pies en un charco, daño ×wetMult.
    // wetMult 1.4 (antes 2): con el rastro de agua era una trampa casi sin salida (simulaciones 4/12/2026).
    // charge 1,6 / 1,35 s (antes 1,2 / 1,0): el círculo se llenaba tan rápido que casi no daba tiempo a salir.
    // range 260 (antes 310).
    // Dos variantes al 50 %: el círculo grande alrededor de él (range) o "chispazos" (spots): círculos
    // pequeños que parpadean alrededor de ti (uno a tus pies) y descargan al llenarse.
    shock: { charge: [1.6, 1.35], range: 260, damageMult: 0.8, wetMult: 1.4, skeleton: 1.4,
      spots: { count: [5, 7], radius: 40, spread: 170, warn: [1.4, 1.2], stagger: 0.1 } }
  },

  // RABITO, el chófer del Tolcrap (2º mini-jefe del turno de DÍA, 8:00): grande y lento. Chatarra
  // (muy a menudo), embestida de toro (a veces) y bombardeo "¡¡ES-PA-ÑA!!" (poco). Elige sus ataques
  // por frecuencia (weights), no en orden (12/12/2026).
  rabito: {
    name: 'MINI BOSS · RABITO, CHÓFER DE TOLCRAP',
    report: 'Rabito', texture: 'boss_rabito', scale: 2,
    sprite: { texture: 'rabito_img', bodyRadius: 0.2, fxScale: 1.4 }, // img/Bosses/rabito.png
    baseHp: 2150, hpMult: 1.0, damage: 31, xp: 200, // ~6.900 de vida a los 10:00 · damage 31 (antes 38, 14/12/2026)
    speed: [40, 50], keepDistance: 0, attackGap: [1.6, 1.1],
    bodyRadius: 22, footY: 34,
    weights: [
      { scrap: 6, bull: 3, bombs: 1 },
      { scrap: 6, bull: 3, ole: 2, bombs: 1 }
    ],
    // Lanzamiento de chatarra: abanico de piezas metálicas (tuercas, tornillos, engranajes, chapas y
    // tapacubos). En la fase 2, más piezas.
    scrap: { charge: 0.55, count: [7, 14], spread: [1.3, 1.7], speed: [170, 240], lifeMs: 3000, damageMult: 0.5, say: '🔘 ¡¡Dale al botoncito!!' },
    // Bombardeo: marca en el suelo `count` áreas con los colores de la bandera de España (stripes) que
    // parpadean (una justo debajo del jugador y el resto a menos de `spread` px) y a los `warn` s
    // cae en cada una una bomba con la bandera (la bomba se ve caer los últimos `fall` s).
    // Hace bastante daño: hay que salir de las áreas.
    bombs: { count: [5, 7], radius: 46, spread: 190, warn: 3.0, stagger: 0.12, fall: 0.45, damageMult: 1.4, stripes: [0xc60b1e, 0xffc400], say: '🇪🇸 ¡¡ES-PA-ÑA!!' },
    // Embestida de toro: marca su trayectoria con los colores de la bandera de España y carga por
    // ella. De gran alcance: duration 1,4 s (antes 0,85; ~660 px).
    bull: { warn: [1.0, 0.75], speed: 470, duration: 1.4, damageMult: 1.3, say: '🐂 ¡¡Eh, toro!!' },
    // Es la hora de la chatarra (fase 2): anillo de chapas en todas direcciones, 4 veces (antes 2).
    ole: { charge: 0.6, count: 14, pulses: 4, gap: 0.35, speed: 190, damageMult: 0.45, say: '🇪🇸 ¡¡Es la hora de la chatarra!!' }
  },

  // TÉCNICO OWLEN (2º mini-jefe del turno de tarde, 10:00): el técnico de la empresa de seguridad
  // (img/Bosses/inspector.png). Tira cables electrificados, instala detectores que saltan, hace la
  // prueba de megafonía (te empuja) y, rara vez, la "Asistencia técnica Nivel 3": el suelo se llena
  // de círculos amarillos y si te pilla en uno te deja paralizado (sin moverte ni atacar).
  owlenTech: {
    name: 'MINI BOSS · TÉCNICO OWLEN',
    report: 'Técnico Owlen', texture: 'inspector_boss', scale: 2,
    sprite: { texture: 'inspector_img', bodyRadius: 0.2, fxScale: 1.4 },
    // Sus ataques ya dicen su nombre: las frases sueltas las dice mientras camina (walking).
    quips: { lines: ['¿Quién ha tocado el cableado?', 'Me cago en la puta, ¡me he dejado el cable en casa!', 'Vamos a realizar pruebas...'], chance: 0.35, cooldown: 7, walking: true },
    baseHp: 2150, hpMult: 1.0, damage: 31, xp: 200, // ~6.900 de vida a los 10:00 (como Rabito) · damage 31 (antes 36, 15/12/2026)
    speed: [60, 74], keepDistance: 150, attackGap: [1.5, 1.05],
    bodyRadius: 15, footY: 34,
    rotation: [
      ['cable', 'sensors', 'megaphone', 'cable', 'sensors', 'megaphone'],
      ['cable', 'sensors', 'cable', 'megaphone', 'sensors', 'cable', 'megaphone']
    ],
    // Asistencia técnica Nivel 3: la primera a los 20 s y luego cada 30-40 s (25-32 en la fase 2).
    rare: { type: 'level3', first: 20, every: [[30, 40], [25, 32]] },
    // ¡Tirando cable!: líneas electrificadas en abanico hacia ti.
    // Áreas algo mayores y avisos más largos (8/12/2026; antes length 420, width 30, warn 0,9 / 0,75).
    cable: { count: [3, 5], spread: [0.75, 1.05], length: 460, width: 36, warn: [1.1, 0.9], damageMult: 0.9 },
    // Instalando detectores: círculos alrededor de ti (uno a tus pies) que saltan con alarma.
    sensors: { count: [3, 5], radius: 52, spread: 150, warn: [1.4, 1.2], stagger: 0.15, damageMult: 0.8 }, // antes radio 44, warn 1,2 / 1,0
    // ¡Prueba de megafonía!: círculo alrededor de él que se carga; al llenarse daña y te empuja
    // (push px/s durante pushTime s: ~140 px).
    // radius 220 (antes 150): se queda a 150 ± 30 px de ti (keepDistance), así que no llegaba nunca.
    megaphone: { radius: 220, warn: [1.3, 1.1], damageMult: 0.7, push: 560, pushTime: 0.25 },
    // Asistencia técnica Nivel 3: rejilla de círculos amarillos (cols × rows, separados spacing px)
    // con huecos (gapChance, y siempre 2 cerca de ti); si al acabar warn pisas uno, paralyze s
    // paralizado.
    level3: { radius: 46, spacing: 105, cols: 9, rows: 6, gapChance: 0.35, warn: 1.5, paralyze: 3 } // antes radio 42, warn 1,3
  },

  // JEFE DE MANTENIMIENTO (jefe final): melena plateada, mono rojo y una barrera de aparcamiento
  // enorme. Casi todo son barrerazos: en arco delante de él o estirándola hacia ti desde lejos, con
  // un aviso corto. Rara vez llama a la empresa mantenedora: aparecen muchos de logística.
  maintenance: {
    name: 'JEFE DE MANTENIMIENTO',
    report: 'Jefe de mantenimiento', texture: 'boss_maintenance', scale: 2,
    // img/Bosses/mantenimiento_sin_barrera.png + la barrera dibujada aparte
    sprite: {
      texture: 'mantenimiento_img', bodyRadius: 0.2, fxScale: 1.4,
      // Manos medidas sobre el dibujo de 358x200 (5/12/2026); la barrera, proporcional (antes 120).
      heldBarrier: { hands: { front: [51, -18], side: [39, -23], back: [40, 20] }, length: 160, thickness: 1.1, angle: -1.05, raised: -1.9 }
    },
    quips: { lines: ['¡Buenas Seguridad! La barrera va a ir fina...', '¡Joder Seguridad! ¡Que aun no he comido!'], chance: 0.5, cooldown: 5 },
    final: true, victoryText: '🏆 ¡MANTENIMIENTO REPARADO! RECOGE EL COFRE Y CRUZA LA PUERTA',
    // hpMult 0,75 (antes 0,85): compensa el escalado por nivel más fuerte (utils.js, 8/12/2026).
    baseHp: 2800, hpMult: 0.75, damage: 30, xp: 260, // ~10.300 a nivel 55 · damage 30 (antes 34, 15/12/2026)
    speed: [55, 70], keepDistance: 170, attackGap: [1.35, 0.9],
    bodyRadius: 15, footY: 34,
    rotation: [
      ['sweep', 'thrust', 'sweep', 'thrust', 'rain', 'sweep', 'thrust', 'summon'],
      ['octa', 'thrust', 'sweep', 'thrust', 'octa', 'rain', 'thrust', 'summon']
    ],
    // Barrido con la barrera: arco enorme delante de él (aviso corto: warn segundos).
    // warn 1,0 / 0,8 (antes 0,85 / 0,7, 8/12/2026): quitaba un 30 % de la vida casi sin tiempo.
    sweep: { warn: [1.0, 0.8], radius: 235, arcDeg: 150, damageMult: 1.1 },
    // Estocada: estira la barrera hacia ti en línea larga y estrecha (aviso corto).
    thrust: { warn: [1.0, 0.8], length: 430, width: 36, damageMult: 1.2 },
    // Reclamo a la empresa mantenedora: tras `charge` s aparecen `count` de logística a su alrededor.
    summon: { charge: 0.9, count: [7, 10], type: 'logistics', radius: [70, 130], say: '📣 ¡RECLAMO A LA EMPRESA MANTENEDORA!' },
    // Reparación express: lluvia de herramientas que caen en círculos marcados alrededor de ti.
    rain: { count: [6, 9], radius: 38, spread: 170, warn: [1.0, 0.85], stagger: 0.12, damageMult: 0.8, say: '🔧 ¡REPARACIÓN EXPRESS!' },
    // Barridos en espiral (fase 2): `slashes` veces, marca un círculo completo `advance` px por
    // delante de él (hacia ti), avanza hasta ahí mientras avisa (`warn` s) y gira la barrera una vuelta
    // entera. Uno cada `interval` s. (12/12/2026; antes 3 barridos en arco alternando lado.)
    octa: { slashes: 2, advance: 110, radius: 190, warn: 0.85, interval: 0.95, damageMult: 0.85 }
  },

  // ===========================================================================================
  // TURNO DE NOCHE (la finca del VIP): gráficos provisionales en js/nightTextures.js
  // ===========================================================================================

  // EL ANACONDA (1er mini-jefe, 5:00): encapuchado con pasamontañas y una anaconda enroscada al cuerpo
  // (img/Bosses/anaconda.png). La Meadita (chorro corto que ralentiza), embestida, el Chorrazo (aviso
  // y chorro que empuja) y, en la fase 2, "¡Serpientes a mí!": serpientes que cruzan la pantalla.
  anaconda: {
    name: 'MINI BOSS · EL ANACONDA',
    report: 'El Anaconda', texture: 'boss_anaconda', scale: 2,
    sprite: { texture: 'anaconda_img', bodyRadius: 0.2, fxScale: 1.4 }, // img/Bosses/anaconda.png
    quips: { lines: ['¡Esta finca la vi yo primero!', 'Huelo tu miedo...'], chance: 0.4, cooldown: 7, walking: true },
    // hpMult 1: ya es el mini-jefe más peligroso de la noche (con 1,5 o 2, en el simulador causaba
    // ~40 % de todo el daño); la queja era la segunda mitad del turno, no él.
    // hpMult 0,8 (antes 1, 15/12/2026) y damage 22 (antes 34, 14/12/2026): era el muro del minuto 5 sin mejoras.
    baseHp: 2000, hpMult: 0.8, damage: 22, xp: 200, // ~3.800 de vida a nivel 26
    speed: [46, 58], keepDistance: 0, attackGap: [1.5, 1.1],
    bodyRadius: 18, footY: 20,
    rotation: [
      ['pee', 'lunge', 'jet', 'pee', 'lunge'],
      ['jet', 'lunge', 'pee', 'snakes', 'lunge', 'jet']
    ],
    // Meadita ("¡Joder, me meo!"): chorro amarillo hacia ti que crece hasta `length` px en `grow` s,
    // dura `hold` s girando despacio hacia ti (`turn` rad/s) y se corta. Si te toca: daño cada `tick`
    // s y vas a `slowMult` de tu velocidad (hasta `slowLinger` s después de salir).
    // length 260 (antes 140). turn 0,35 (antes 1,2): giraba más rápido de lo que se le puede rodear
    // (a 150 px, el jugador da la vuelta a ~0,67 rad/s) y no había forma de esquivarla.
    // warn: aviso (franja amarilla) antes de que salga el chorro; sigue tu posición la primera mitad y
    // luego se queda fijo. turn: lo que gira después hacia ti (rad/s; 0,12 = casi nada). (10/12/2026:
    // antes salía sin aviso y girando a 0,35: casi imposible de esquivar.) 10/12/2026: aviso 0,9/0,75 →
    // 0,7/0,6 y length 260 → 340.
    pee: { warn: [0.7, 0.6], length: 340, grow: 0.5, hold: [1.0, 1.3], width: 16, tick: 0.35, damageMult: 0.3, slowMult: 0.55, slowLinger: 0.6, turn: 0.12, say: '💦 ¡Joder! ¡Que me meo!' },
    // Embestida: se lanza recto hacia ti (como la de Rabito, marcada en verde).
    lunge: { warn: [0.95, 0.75], speed: 520, duration: 0.7, damageMult: 1.3, flag: false, color: 0x65a30d, say: '🐍 ¡Allé voy!' },
    // Chorrazo ("¡Toma esto!"): marca un cono hacia ti (radius px, arcDeg grados) que se carga en
    // `warn` s y luego un abanico de chorros por él: daño y te empuja lejos de él (push px/s durante
    // pushTime s, ~150 px). Antes era una franja recta. radius 230 → 300 (10/12/2026).
    jet: { radius: 300, arcDeg: 45, warn: [1.1, 0.9], damageMult: 1.1, push: 620, pushTime: 0.25, say: '💦 ¡CHORRAZO!' },
    // ¡Serpientes a mí! (fase 2): tras `charge` s, `count` serpientes cruzan la pantalla en horizontal
    // a `speed` px/s, repartidas a ±spread px de tu altura y escalonadas (`stagger` s entre una y
    // otra). Su trayectoria se marca en el suelo `warn` s antes de que entren. count 5-7 → 8-11 y spread 220 → 260 (10/12/2026).
    snakes: { charge: 0.8, count: [8, 11], speed: 230, spread: 260, stagger: 0.25, warn: 0.7, say: '🐍 ¡¡Ayuda!!' }
  },

  // EL CIERVAN GOGH (2º mini-jefe, 10:00): ciervo blanco enorme, artista atormentado (le falta una
  // oreja y lleva su paleta; img/Bosses/deer.png). Inspirado en alguien que dibujó un ciervo blanco
  // en el ordenador en horas de trabajo: sus ataques son herramientas de dibujo (versión 155; antes
  // cornada recta y pisotón).
  ciervanGogh: {
    name: 'MINI BOSS · EL CIERVAN GOGH',
    report: 'El Ciervan Gogh', texture: 'boss_ciervan', walkFrames: ['boss_ciervan', 'boss_ciervan_1'], scale: 2,
    sprite: { texture: 'ciervan_img', bodyRadius: 0.2, fxScale: 1.4 }, // img/Bosses/deer.png
    quips: { lines: ['¡Esto lo hago en un momento, que no me ve nadie!', '¡Ctrl+Z! ¡¡CTRL+Z!!', '¡Girasoles!'], chance: 0.4, cooldown: 7, walking: true },
    // hpMult 2 (antes 1, 7/12/2026): en una partida fuerte moría en 18 s.
    baseHp: 2150, hpMult: 2.0, damage: 28, xp: 220, // ~12.800 de vida a nivel 37 · damage 28 (antes 38, 14-15/12/2026: muro del minuto 10 sin mejoras)
    speed: [62, 76], keepDistance: 0, attackGap: [1.5, 1.05],
    bodyRadius: 20, footY: 36,
    rotation: [
      ['pencils', 'starry', 'fill', 'select', 'pencils', 'starry'],
      ['pencils', 'paste', 'starry', 'select', 'fill', 'paste']
    ],
    // Daño de los ataques nuevos algo más bajo que la vieja cornada (1,3): en el simulador (8/12/2026)
    // el ciervo pasó a matar al bot en partidas en las que antes sobrevivía.
    // A mano alzada: lluvia de `count` lápices (al azar entre los dos números, en las dos fases) que
    // caen en círculos marcados: uno donde estás y el resto a menos de 50 + `spread` px. (12/12/2026;
    // antes un zigzag a lápiz por el que embestía.)
    pencils: { count: [[5, 10], [5, 10]], radius: 34, spread: 120, warn: 1.3, stagger: 0.08, fall: 0.4, damageMult: 0.8, tex: 'pencil', texScale: 2, color: 0xfacc15, rings: [0xfacc15, 0x1e293b], soft: true, say: '✏️ ¡A MANO ALZADA!' },
    // La noche estrellada: tras `charge` s, durante `duration` s cada `every` s sale un disparo de
    // `arms` estrellas de colores que va girando `turn` rad.
    starry: { charge: 0.6, duration: 1.6, every: 0.1, turn: 0.35, arms: [3, 4], speed: 170, lifeMs: 3200, damageMult: 0.45 },
    // Bote de pintura (como la herramienta de Paint): `count` manchas de color alrededor de ti (una
    // debajo) que se van rellenando en `warn` s (escalonadas `stagger` s) y, al llenarse, hacen daño.
    // La pintura se queda `linger` s en el suelo (solo se ve). radius: [fase 1, fase 2].
    fill: { count: [3, 5], radius: [50, 62], spread: 170, warn: [1.35, 1.15], stagger: 0.15, damageMult: 0.75, linger: 1.4, say: '🪣 ¡Pinto y coloreo!' },
    // Selección + Supr: rectángulo de selección (w × h px, con borde de hormigas) a tu alrededor; si
    // sigues dentro al acabar `warn` s, "SUPR": daño fuerte. En la fase 2, `count` rectángulos.
    select: { w: 250, h: 170, count: [1, 2], warn: [1.6, 1.4], stagger: 0.45, damageMult: 1.1, say: '⬚ Seleccionar todo…' },
    // Copiar y pegar (fase 2): `count` copias suyas en boceto SALEN DE ÉL y se deslizan en `travel` s
    // (escalonadas `stagger` s) hasta su sitio, a `dist` px de ti; allí marcan su línea `warn` s y
    // embisten una vez (speed px/s durante duration s; radius: tamaño del golpe). No se les puede pegar.
    paste: { count: [2, 3], dist: 300, travel: 0.35, warn: 0.95, stagger: 0.25, speed: 560, duration: 1.0, radius: 26, damageMult: 0.85, say: '📋 Ctrl+C… ¡Ctrl+V!' }
  },

  // LA SETA MADRE (3er mini-jefe, 15:00; 11/12/2026): seta enorme y vieja, lenta, que va soltando
  // esporas AZULES al andar (sporeTrail: no envenenan, solo frenan; spores.js → BLUE_SPORES). Dibujo: img/Bosses/seta.png (3 poses);
  // si no carga, el de nightTextures.js.
  setaMadre: {
    name: 'MINI BOSS · LA SETA MADRE',
    report: 'La Seta Madre', texture: 'boss_seta_madre', walkFrames: ['boss_seta_madre', 'boss_seta_madre_1'], scale: 2,
    sprite: { texture: 'seta_img', bodyRadius: 0.2, fxScale: 1.4 }, // img/Bosses/seta.png
    quips: { lines: ['¡Hoy el bosque se va a alimentar!', 'Respira hondo... que verás qué hongo...', 'Aquí todo MUERE'], chance: 0.4, cooldown: 7, walking: true },
    baseHp: 2000, hpMult: 1.8, damage: 34, xp: 240, // ~16.000 de vida a nivel 50
    speed: [40, 50], keepDistance: 0, attackGap: [1.6, 1.15],
    bodyRadius: 20, footY: 34,
    sporeTrail: true,
    rotation: [
      ['spores', 'roots', 'brood', 'spores', 'roots'],
      ['burrow', 'spores', 'roots', 'brood', 'burrow', 'roots']
    ],
    // ¡Respira hondo!: `count` círculos violetas alrededor de ti (uno debajo) que se cierran en `warn` s
    // (escalonados `stagger`): daño y te FRENAN 2 s si estás dentro, y dejan `clouds` nubes de esporas
    // violetas grandes (×cloudScale; frenan, no envenenan: 16/12/2026, antes verdes y venenosas).
    spores: { count: [3, 5], radius: 56, spread: 160, warn: [1.2, 1.0], stagger: 0.15, damageMult: 0.6, clouds: 3, cloudScale: 1.6, say: '🍄 ¡RESPIRA HONDO!' },
    // ¡Raíces!: raíces que crecen por el suelo desde ella hacia ti (1 en la fase 1; 3 en abanico,
    // separadas `fan` rad, en la fase 2; el aviso son las propias raíces, sin rectángulo). Al golpear:
    // daño y te enraízan `root` s (no te puedes mover).
    roots: { count: [1, 3], fan: 0.42, length: 440, width: 38, warn: [1.05, 0.9], damageMult: 0.9, root: 0.6, say: '🌱 ¡RAÍCES!' },
    // ¡¡Alimentaos!!: pare setas con patas a su alrededor (como el `summon` de otros jefes).
    // 16/12/2026: setillas AZULES kamikaze (data/enemies.js → shroomBlue), antes las setas verdes venenosas.
    brood: { charge: 0.7, count: [6, 8], radius: [70, 110], type: 'shroomBlue', say: '¡¡Alimentaos, mis pequeños!!' },
    // ¡¡Atento a tus bajos!! (fase 2; animación nueva el 16/12/2026): avisa `windup` s (tiembla, gira sobre
    // su pie, se abre una grieta y salta tierra), se hunde en `sink` s (se encoge hacia el suelo; no se le
    // puede dañar), un círculo marrón te sigue `follow` s con tierra removiéndose (cada `moundEvery` s), se
    // queda fijo `warn` s más y sale de golpe ahí (brota en `emerge` s): daño, te empuja hacia fuera, salta
    // tierra y deja un anillo de `clouds` nubes de esporas violetas (frenan).
    burrow: { windup: 0.6, sink: 0.5, follow: 0.8, warn: 0.7, moundEvery: 0.12, emerge: 0.3, radius: 80, damageMult: 1.2, push: { speed: 560, time: 0.25 }, clouds: 6, say: '⬇️ ¡¡ATENTO A TUS BAJOS!!' }
  },

  // DIRECTOR DE UNION (jefe final de la noche, img/Bosses/director_union.png): sale de la caseta de
  // la puerta roja junto a su ESBIRRO, al que tiene controlado (aura morada). Si cae uno, el otro se
  // empodera (duo). Se queda lejos y da órdenes: billetes que caen del cielo, firmas, cartas de
  // despido que te dejan lento, una onda si te acercas y "¡A por él!" (su esbirro embiste). Rara
  // vez, el Convenio colectivo (rejilla que paraliza).
  unionDirector: {
    name: 'DIRECTOR DE UNION',
    report: 'Director de UNION', texture: 'inspector_boss', scale: 2,
    // union_img: img/Bosses/director_union.png (3 poses).
    // A tamaño real (200 px), como los demás jefes (16/12/2026: antes scale 1,25, que lo dejaba en ~245 px).
    sprite: { texture: 'union_img', bodyRadius: 0.2, fxScale: 1.6, scale: 1 },
    quips: { lines: ['¡Eso no está en el convenio del esclavo!', '¡Horas extra sin pagar!', '¡Estás despedido!', 'Eso no lo va a pagar la empresa...'], chance: 0.5, cooldown: 5 },
    final: true, victoryText: '🏆 ¡UNION DESPACHADA! RECOGE EL COFRE Y CRUZA LA PUERTA',
    // hpMult 2,8 (7/12/2026) a solas; 1,6 en pareja (versión 155: el que queda se cura).
    baseHp: 2800, hpMult: 1.6, damage: 40, xp: 300, // damage 40 (15/12/2026: vuelve de 35; con las oleadas nuevas la noche con todo se ganaba 9 de cada 10)
    speed: [58, 72], keepDistance: 160, attackGap: [1.2, 0.85],
    bodyRadius: 15, footY: 34,
    rotation: [
      ['cashrain', 'order', 'signhere', 'layoff', 'megaphone', 'order', 'cashrain', 'signhere'],
      ['cashrain', 'order', 'layoff', 'signhere', 'order', 'megaphone', 'cashrain', 'layoff', 'signhere']
    ],
    rare: { type: 'level3', first: 25, every: [[30, 40], [24, 32]] },
    // ¡Bonus para nadie!: lanza el fajo; círculos alrededor de ti donde caen fajos que revientan en
    // billetes (burst: cuántos salen volando; solo se ven).
    cashrain: { count: [5, 7], radius: 46, spread: 190, warn: 2.2, stagger: 0.1, fall: 0.45, damageMult: 1.2, tex: 'cash_wad', texScale: 2, burst: 6, color: 0x65a30d, rings: [0xa3e635, 0x4d7c0f], say: '💸 ¡BONUS PARA NADIE!' },
    // ¡A por él! (solo con el esbirro vivo): el esbirro hace su `attack` hacia ti con un aviso de `warn` s.
    order: { attack: 'lunge', warn: 0.6, say: '👉 ¡A POR ÉL!' },
    // ¡Largo de aquí!: onda alrededor de él que daña y empuja.
    megaphone: { radius: 160, warn: [1.0, 0.85], damageMult: 0.8, push: 600, pushTime: 0.25, color: 0xa855f7, say: '📢 ¡LARGO DE AQUÍ!' },
    // Convenio colectivo: la rejilla del Nivel 3 de Owlen (paraliza `paralyze` s), en morado.
    level3: { radius: 42, spacing: 105, cols: 9, rows: 6, gapChance: 0.35, warn: 1.3, paralyze: 2.5, color: 0xa855f7, say: '⛓️ ¡CONVENIO COLECTIVO!', sayColor: '#c084fc' },
    // Despido masivo: tras `charge` s, `pulses` anillos de `count` cartas de despido (cada `gap` s).
    // slow: la carta que te da te deja a `mult` de tu velocidad durante `time` s (otra lo renueva).
    layoff: { charge: 0.6, count: 16, pulses: 2, gap: 0.4, speed: 175, damageMult: 0.5, keys: ['layoff_letter'], spin: 200, color: 0xa855f7, slow: { mult: 0.4, time: 5 }, say: '📄 ¡DESPIDO MASIVO!' },
    // Firma tu esquela: `count` círculos seguidos donde estás en ese momento (cada `interval` s); cada
    // uno salta a los `warn` s. empCount: cuántos al quedarse solo.
    signhere: { count: 3, empCount: 5, interval: 0.45, radius: 58, warn: 0.9, damageMult: 0.9, say: '✍️ ¡FIRMA TU ESQUELA!' },
    // Si cae el esbirro: se hace cargo él. Hereda la sombra (te persigue y embiste) y sus Firmas y
    // Bonus dejan charcos de sombra que hacen daño (linger).
    duo: {
      empowered: {
        announce: '💼 ¡ME ENCARGO YO PERSONALMENTE!', heal: 0.5, scale: 1.2, speedMult: 1.15, gapMult: 0.8,
        aura: 0xa855f7, flash: [168, 85, 247], keepDistance: 0,
        linger: { attacks: ['signhere', 'cashrain'], time: 3, color: 0x581c87, damageMult: 0.25, tick: 0.5 },
        rotation: ['lunge', 'signhere', 'layoff', 'cashrain', 'lunge', 'megaphone', 'signhere', 'layoff'],
        layoffPulses: 3,
        rare: { type: 'level3', first: 10, every: [[15, 20], [12, 16]] } // el doble de seguido
      }
    },
    // Embestida en sombra (solo al quedarse solo).
    lunge: { warn: [0.85, 0.75], speed: 500, duration: 0.6, damageMult: 1.2, flag: false, color: 0xa855f7, say: '🌑 ¡LO HAGO YO MISMO!' }
  },

  // ESBIRRO DE UNION (pareja del Director; dibujo: img/Bosses/esbirro.png). Cuerpo a cuerpo y
  // rápido, con el aura morada del control del Director. Si cae el Director, se libera (aura roja):
  // Sin ataduras (no se le puede aturdir y va más rápido cuanta menos vida tiene) y ya no descansa
  // tras sus Embestidas en cadena (pisotón seguido).
  unionMinion: {
    name: 'JEFE DE SEGURIDAD',
    report: 'Esbirro de UNION', texture: 'inspector_boss', scale: 2,
    // union_minion_img: img/Bosses/esbirro.png (3 poses).
    sprite: { texture: 'union_minion_img', bodyRadius: 0.2, fxScale: 1.4 },
    aura: 0xa855f7,
    quips: { lines: ['Sí, jefe', 'Lo que usted diga, jefe', 'No puedo... resistir...'], chance: 0.35, cooldown: 7, walking: true },
    final: true, victoryText: '🏆 ¡UNION DESPACHADA! RECOGE EL COFRE Y CRUZA LA PUERTA',
    baseHp: 2800, hpMult: 1.4, damage: 38, xp: 260, // damage 38 (15/12/2026: vuelve de 33, como el Director)
    speed: [80, 95], keepDistance: 0, attackGap: [1.3, 0.95],
    bodyRadius: 15, footY: 34,
    rotation: [
      ['lunge', 'scrap', 'glare', 'stomp', 'lunge', 'scrap'],
      ['lunge', 'glare', 'stomp', 'scrap', 'lunge', 'glare', 'stomp']
    ],
    // ¡Sí, jefe!: embestida recta hacia ti (marcada en morado).
    lunge: { warn: [0.9, 0.75], speed: 520, duration: 0.65, damageMult: 1.2, flag: false, color: 0xa855f7, say: '👍 ¡SÍ, JEFE!' },
    // ¡Hay que revisarlo TODO!: abanico de papeles y carpetas.
    scrap: { charge: 0.55, count: [6, 9], spread: [1.2, 1.5], speed: [170, 230], lifeMs: 2800, damageMult: 0.5, keys: ['office_paper', 'office_folder'], say: '📁 Hay que revisarlo TODO' },
    // ¡A sus órdenes!: pisotón, onda que daña y empuja.
    stomp: { radius: 150, warn: [0.95, 0.8], damageMult: 0.8, push: 560, pushTime: 0.25, color: 0xa855f7, say: '👍 ¡A SUS ÓRDENES!' },
    // Destello: las gafas brillan y lanzan un rayo recto (beam: su color). count: rayos en abanico.
    // dazzle: si te da, te deslumbra esos segundos (paralizado; 12/12/2026).
    glare: { count: [1, 1], spread: [0.5, 0.5], length: 520, width: 22, warn: [0.9, 0.8], damageMult: 0.9, color: 0x67e8f9, beam: 0x22d3ee, dazzle: 1, say: '👓 *destello*', sayColor: '#67e8f9' },
    // Si cae el Director: libre del control (aura roja), más rápido y con ataques nuevos.
    duo: {
      empowered: {
        announce: '🔓 ¡AHORA EL JEFE SOY YO!', heal: 0.5, scale: 1.2, speedMult: 1.25, gapMult: 0.8,
        aura: 0xef4444, flash: [255, 60, 60],
        // Sin ataduras: no se le puede aturdir y, cuanta menos vida, más rápido (hasta +30 %).
        unstoppable: true, rageSpeed: 0.3,
        // Ya no obedece: tras las Embestidas en cadena, pisotón sin descansar.
        chain: { after: 'rampage', then: 'stomp' },
        glareCount: 3,
        rotation: ['rampage', 'tantrum', 'glare', 'desk', 'rampage', 'scrap', 'glare', 'desk']
      }
    },
    // Embestidas en cadena: `dashes` seguidas, cada una con un aviso corto (`warn` s).
    rampage: { dashes: 3, warn: 0.55, speed: 600, duration: 0.5, damageMult: 1.2, color: 0xef4444, say: '😡 ¡SE ACABÓ OBEDECER!' },
    // Rabieta: `pulses` ondas alrededor de él, cada vez más grandes (radius), que dañan y empujan.
    tantrum: { pulses: 3, gap: 0.45, radius: [120, 165, 210], warn: 0.75, damageMult: 0.75, push: 560, pushTime: 0.22, color: 0xef4444, say: '😤 ¡RABIETA!' },
    // Lanza la mesa del Director: círculo grande donde estás (y otro cerca); la mesa cae al acabar.
    desk: { count: [1, 2], radius: 85, spread: 130, warn: 1.6, stagger: 0.4, fall: 0.5, damageMult: 1.6, tex: 'office_desk', color: 0xef4444, rings: [0x92400e, 0xef4444], say: '🪑 ¡TOMA LA MESA DEL JEFE!' }
  }
};
