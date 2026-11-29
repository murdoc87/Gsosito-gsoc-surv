// @ts-nocheck
// Progreso permanente (chatarra y mejoras compradas) guardado en localStorage.

import { SHOP_UPGRADES } from './data/shop.js?v=34';

export const META_STORAGE_KEY = 'gsosito_survivor_meta_v1';

// Los niveles se generan a partir de SHOP_UPGRADES: una mejora nueva en data/shop.js se guarda
// sola, sin tocar este archivo. Las mejoras que no estén en el guardado empiezan en 0.
export function getEmptyMeta() {
  const levels = {};
  SHOP_UPGRADES.forEach(upg => { levels[upg.id] = 0; });
  return { chapas: 0, levels };
}

export function loadMeta() {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const meta = getEmptyMeta();
    meta.chapas = Number(parsed?.chapas) || 0;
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
}

export function resetMeta() {
  const empty = getEmptyMeta();
  saveMeta(empty);
  refreshMenuChatarraUI();
  return empty;
}

export function getUpgradeCost(upg, currentLevel) {
  return upg.baseCost + currentLevel * upg.stepCost;
}

export function refreshMenuChatarraUI() {
  const meta = loadMeta();
  const menuEl = document.getElementById('menu-chapas-val');
  const shopEl = document.getElementById('shop-chapas-val');
  if (menuEl) menuEl.textContent = String(meta.chapas);
  if (shopEl) shopEl.textContent = String(meta.chapas);
}
