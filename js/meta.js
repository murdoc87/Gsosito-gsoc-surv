// @ts-nocheck
// Progreso permanente (chatarra y mejoras compradas) guardado en localStorage.

import { SHOP_UPGRADES } from './data/shop.js?v=177';
import { notifyLocalSaved } from './cloud/cloud.js?v=177';

export const META_STORAGE_KEY = 'gsosito_survivor_meta_v1';

// Los niveles se generan a partir de SHOP_UPGRADES: una mejora nueva en data/shop.js se guarda
// sola, sin tocar este archivo. Las mejoras que no estén en el guardado empiezan en 0.
// disabled: interruptor de la expendedora ("Jugar sin mejoras"). Con true, las partidas se juegan
// como si no se hubiera comprado nada (no se pierde nada: al volver a false, todo vuelve).
// weapons: armas compradas en Armas Chang Choo Yo ({ idArma: true }, data/weaponShop.js). No les
// afecta el interruptor ni cuentan para el recargo de la expendedora.
// off: mejoras desactivadas una a una ({ idMejora: true }): no se pierden los niveles, pero la
// partida se juega como si no las tuvieras (ver getActiveLevels). En la tienda salen con una X roja.
export function getEmptyMeta() {
  const levels = {};
  SHOP_UPGRADES.forEach(upg => { levels[upg.id] = 0; });
  return { chapas: 0, levels, disabled: false, weapons: {}, off: {} };
}

// Niveles que cuentan en la partida: 0 si la expendedora está apagada ("MEJORAS: OFF") o si esa
// mejora está desactivada; si no, lo comprado. (Los precios siguen contando todo lo comprado.)
export function getActiveLevels(meta) {
  const active = {};
  SHOP_UPGRADES.forEach(upg => {
    active[upg.id] = meta?.disabled || meta?.off?.[upg.id] ? 0 : (Number(meta?.levels?.[upg.id]) || 0);
  });
  return active;
}

export function loadMeta() {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const meta = getEmptyMeta();
    meta.chapas = Number(parsed?.chapas) || 0;
    meta.disabled = Boolean(parsed?.disabled);
    let refunded = 0;
    SHOP_UPGRADES.forEach(upg => {
      let lvl = Number(parsed?.levels?.[upg.id]) || 0;
      // Si una mejora ha bajado su nivel máximo (Protocolo Lázaro: 2 → 1), se devuelve la chatarra de
      // los niveles que sobran (su precio sin el recargo) y se guarda.
      while (lvl > upg.maxLevel) {
        lvl--;
        refunded += upg.baseCost + lvl * upg.stepCost;
      }
      meta.levels[upg.id] = lvl;
      if (parsed?.off?.[upg.id] === true) meta.off[upg.id] = true;
    });
    if (refunded > 0) {
      meta.chapas += refunded;
      saveMeta(meta); // también a la nube, para que no vuelva a bajar el nivel viejo
    }
    Object.entries(parsed?.weapons || {}).forEach(([id, owned]) => { if (owned === true) meta.weapons[id] = true; });
    return meta;
  } catch (e) {
    return getEmptyMeta();
  }
}

export function saveMeta(meta) {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch (e) {}
  notifyLocalSaved(); // con la sesión iniciada, se sube también a la nube (js/cloud/cloud.js)
}

export function resetMeta() {
  const empty = getEmptyMeta();
  saveMeta(empty);
  refreshMenuChatarraUI();
  return empty;
}

// Recargo global (como en Vampire Survivors): cada mejora comprada, de cualquier tipo, encarece
// TODAS las demás un PURCHASE_SURCHARGE (5 %). Así el orden de compra importa y la última
// mejora sale bastante más cara que la primera.
export const PURCHASE_SURCHARGE = 0.05;

// Mejoras compradas en total (suma de niveles de la expendedora).
export function getTotalPurchases(levels) {
  return Object.values(levels || {}).reduce((sum, lvl) => sum + (Number(lvl) || 0), 0);
}

// Precio del siguiente nivel: (baseCost + nivel × stepCost) × (1 + PURCHASE_SURCHARGE × compras totales).
export function getUpgradeCost(upg, currentLevel, levels = null) {
  const tierCost = upg.baseCost + currentLevel * upg.stepCost;
  return Math.round(tierCost * (1 + PURCHASE_SURCHARGE * getTotalPurchases(levels)));
}

export function refreshMenuChatarraUI() {
  const meta = loadMeta();
  const menuEl = document.getElementById('menu-chapas-val');
  const shopEl = document.getElementById('shop-chapas-val');
  if (menuEl) menuEl.textContent = String(meta.chapas);
  if (shopEl) shopEl.textContent = String(meta.chapas);
  // Aviso en el menú principal mientras la expendedora está apagada.
  const offEl = document.getElementById('menu-shop-off');
  if (offEl) offEl.classList.toggle('hidden', !meta.disabled);
}
