// @ts-nocheck
// Progreso permanente (chatarra y mejoras compradas) guardado en localStorage.

import { SHOP_UPGRADES } from './data/shop.js?v=104';
import { notifyLocalSaved } from './cloud/cloud.js?v=104';

export const META_STORAGE_KEY = 'gsosito_survivor_meta_v1';

// Los niveles se generan a partir de SHOP_UPGRADES: una mejora nueva en data/shop.js se guarda
// sola, sin tocar este archivo. Las mejoras que no estén en el guardado empiezan en 0.
// disabled: interruptor de la expendedora ("Jugar sin mejoras"). Con true, las partidas se juegan
// como si no se hubiera comprado nada (no se pierde nada: al volver a false, todo vuelve).
export function getEmptyMeta() {
  const levels = {};
  SHOP_UPGRADES.forEach(upg => { levels[upg.id] = 0; });
  return { chapas: 0, levels, disabled: false };
}

export function loadMeta() {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const meta = getEmptyMeta();
    meta.chapas = Number(parsed?.chapas) || 0;
    meta.disabled = Boolean(parsed?.disabled);
    SHOP_UPGRADES.forEach(upg => {
      meta.levels[upg.id] = Number(parsed?.levels?.[upg.id]) || 0;
    });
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
