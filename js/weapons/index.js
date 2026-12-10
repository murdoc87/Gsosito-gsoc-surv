// @ts-nocheck
// REGISTRO DE ARMAS
// =================
// Cada arma vive en su propio archivo de esta carpeta con todo lo suyo: datos, mejoras del ticket,
// cómo dispara y su evolución. El resto del juego (ticket, huecos del HUD, stats iniciales, bucle
// de disparo, evoluciones) se genera a partir de la lista WEAPONS de abajo.
//
// CÓMO AÑADIR UN ARMA
// -------------------
//  1. Copia una ficha parecida (p. ej. tamper.js) a js/weapons/miArma.js y rellena:
//       id          identificador único ('mi_arma')
//       name, icon  nombre e icono (HUD, ticket, modal de evolución)
//       kind        'melee' (cuerpo a cuerpo), 'ranged' (a distancia) o 'aura' (alrededor del jugador).
//                   El daño se multiplica con getWeaponDamageMult(st, kind) de js/weapons/damage.js
//                   (daño global, ajustes del personaje y Frenesí).
//       initStats() campos de stats que usa el arma, con sus valores al empezar la partida
//                   (p. ej. () => ({ miArma: { enabled: false, damage: 10, timer: 0 } }))
//       isActive(p) true cuando el jugador la ha activado (p. ej. p.miArma.enabled)
//       upgrades    mejoras del ticket. La que activa el arma lleva `activator: true`.
//                   Cada mejora tiene id, maxLevel, icon, title, desc, requires(p) y apply(p).
//       update(scene, st, dt, rate, enemies)
//                   se llama cada frame mientras la llevas: temporizador + disparo.
//                   rate = multiplicador de cadencia global (Cafeína, ZDRINK, partes...).
//                   Usa los métodos de la escena: scene.spawnPlayerProjectile(), scene.damageEnemy(),
//                   scene.findNearestEnemies(), scene.addFloatingText()...
//       maxLevel    opcional: nivel máximo del arma (por defecto MAX_WEAPON_LEVEL).
//       evolution   opcional: { id, name, icon, desc, passive: '<id de la pasiva>', apply(p) }.
//                   En update(), st.evolved?.[id del arma] dice si ya ha evolucionado.
//                   Recetas de arma + arma: requiresWeapons: { otraArma: nivel } y consumes: ['otraArma'].
//  2. Impórtala aquí y añádela a WEAPONS (el orden no importa).
//  3. Si usa texturas nuevas, créalas en js/textures.js.
//  4. Ejecuta `npm run bump` para que los navegadores carguen la versión nueva.

import { LASER } from './laser.js?v=182';
import { DOMOFISH } from './domofish.js?v=182';
import { TAMPER } from './tamper.js?v=182';
import { COMM_LOSS } from './commLoss.js?v=182';
import { DRONES } from './drones.js?v=182';
import { VOCEO } from './voceo.js?v=182';
import { BATON_WEAPON } from './baton.js?v=182';
import { PUNCH_WEAPON } from './punch.js?v=182';
import { PCI_WEAPON } from './pci.js?v=182';
import { TURRET_WEAPON } from './turret.js?v=182';
import { SKELETONS_WEAPON } from './skeletons.js?v=182';

export const WEAPONS = [LASER, DOMOFISH, TAMPER, COMM_LOSS, DRONES, VOCEO, BATON_WEAPON, PUNCH_WEAPON, PCI_WEAPON, TURRET_WEAPON, SKELETONS_WEAPON];

export const WEAPON_BY_ID = new Map(WEAPONS.map(w => [w.id, w]));

// Nivel máximo de un arma (como en Vampire Survivors): NV.1 al activarla + 7 mejoras.
// Al llegar, el ticket deja de ofrecer sus mejoras y puede evolucionar.
export const MAX_WEAPON_LEVEL = 8;

export function getWeaponMaxLevel(weaponId) {
  return WEAPON_BY_ID.get(weaponId)?.maxLevel ?? MAX_WEAPON_LEVEL;
}

// Campos de stats de todas las armas con sus valores iniciales (para getDefaultStats).
export function createWeaponStats() {
  return Object.assign({}, ...WEAPONS.map(w => w.initStats()));
}

// ¿La lleva ahora? Activada y no consumida por una evolución (p. ej. el Domo-Fish tras el Rayo Omega).
export function isWeaponOwned(weaponId, stats) {
  const w = WEAPON_BY_ID.get(weaponId);
  return Boolean(w && stats && !stats.consumed?.[weaponId] && w.isActive(stats));
}

// Nivel de un arma: 1 al activarla + cada mejora suya cogida en el ticket.
export function getWeaponLevel(weaponId, stats) {
  const w = WEAPON_BY_ID.get(weaponId);
  if (!w) return 0;
  const counts = stats?.upgradeCounts || {};
  let level = 1;
  for (const u of w.upgrades) {
    if (!u.activator) level += Number(counts[u.id]) || 0;
  }
  return level;
}

export function isWeaponMaxed(weaponId, stats) {
  return getWeaponLevel(weaponId, stats) >= getWeaponMaxLevel(weaponId);
}
