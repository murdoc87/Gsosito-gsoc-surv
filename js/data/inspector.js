// @ts-nocheck
// Inspector de EULEN: jefe final del turno de día ("Auditoría sorpresa"). Código: scenes/systems/inspector.js.
// Los pares [a, b] son [fase 1, fase 2] (la fase 2, "Inspección exhaustiva", empieza al 50 % de vida).

export const INSPECTOR = {
  baseHp: 2800,             // vida = baseHp × (1 + (nivel - 1)/18)^1,15 (utils.js → getBossHpScale): ~13.100 a nivel 52
  contactDamage: 34,
  speed: [52, 64],          // paseando
  fastSpeed: [100, 120],    // si te alejas mucho
  keepDistance: 210,        // distancia a la que le gusta "inspeccionarte" (es grande: 150 px)
  farDistance: 370,
  attackGap: [1.5, 1.0],    // descanso entre ataques
  rotation: [
    ['papers', 'stamps', 'protocol', 'papers', 'audit'],
    ['papers', 'stamps', 'storm', 'protocol', 'stamps', 'audit']
  ],

  // Parte de incidencia: abanico de hojas. Si una te toca, te cae un parte al azar.
  papers: { charge: 0.5, count: [5, 7], spread: [0.95, 1.25], speed: [170, 195], damageMult: 0.4, lifeMs: 3200 },
  // Sello DENEGADO: caen sobre círculos marcados; la marca que dejan ralentiza.
  // follow: durante esa fracción del aviso los círculos te siguen (tratan de caer en tu zona; 12/12/2026).
  stamps: { count: [3, 5], radius: 44, warn: [1.15, 0.95], stagger: 0.18, damageMult: 0.9, markDuration: 5, markSlow: 0.55, follow: 0.5 },
  // Zona de protocolo: hay que estar dentro al acabar la cuenta atrás o te multa (daño + parte).
  protocol: { radius: [92, 72], countdown: 3, distance: [150, 230], fineDamageMult: 0.8 },
  // Auditoría: llama a su equipo, que entra en formación cortándote el paso.
  audit: { count: [5, 7] },
  // Tormenta de papeleo (solo fase 2): espiral de hojas a su alrededor.
  storm: { arms: 4, steps: 10, interval: 0.09, speed: 160, damageMult: 0.3 }
};

// Partes: penalizaciones temporales. Distintos se acumulan; uno repetido reinicia su tiempo.
// Un botiquín los anula todos.
export const PARTE_DURATION = 7;
export const PARTES = {
  uniforme: { name: 'Sin zapatos de seguridad', short: 'Zapatos', icon: '👕', effect: '-30% velocidad', speedMult: 0.7 },
  retraso: { name: 'Retraso en el relevo', short: 'Relevo', icon: '⏰', effect: '-35% cadencia', fireRateMult: 0.65 },
  registro: { name: 'Olvido de tarjeta', short: 'Tarjeta', icon: '📝', effect: '-50% XP', xpMult: 0.5 },
  fichaje: { name: 'Fichaje erróneo', short: 'Fichaje', icon: '🕒', effect: '+25% daño recibido', damageTakenMult: 1.25 }
};

// Multiplicador total de un efecto (speedMult, fireRateMult, xpMult, damageTakenMult) según los
// partes activos del jugador.
export function getParteMult(st, field) {
  if (!st || !st.partes) return 1;
  let m = 1;
  for (const id in st.partes) {
    if (st.partes[id] > 0 && PARTES[id] && PARTES[id][field] != null) m *= PARTES[id][field];
  }
  return m;
}
