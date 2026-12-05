// @ts-nocheck
// LA BIBLIA POR EXCELENCIA: compendio de las armas y evoluciones que has descubierto (botón 📖 del
// menú). Todo sale de los datos de las armas (js/weapons/), así que un arma o evolución nueva
// aparece sola. Lo descubierto se guarda en el progreso (js/achievements.js → codex).
// Lo que no has descubierto sale totalmente oculto ("???"), como en Vampire Survivors.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { AudioSys } from '../../audio.js?v=116';
import { WEAPONS, getWeaponMaxLevel, WEAPON_BY_ID } from '../../weapons/index.js?v=116';
import { PASSIVE_UPGRADES } from '../../data/upgrades.js?v=116';
import { isShopWeapon } from '../../data/weaponShop.js?v=116';
import { getCodex } from '../../achievements.js?v=116';

const KIND_LABEL = { melee: 'Cuerpo a cuerpo', ranged: 'A distancia', aura: 'A tu alrededor' };
const PASSIVE_BY_ID = new Map(PASSIVE_UPGRADES.map(p => [p.id, p]));
const TABS = [
  { id: 'weapons', icon: '🔫', name: 'Armas' },
  { id: 'evolutions', icon: '🧬', name: 'Evoluciones' }
];

// ¿Descubiertas? Además de lo guardado en el codex: el Láser (arma inicial), las evoluciones que ya
// constaban en las estadísticas de guardados antiguos y las armas de una evolución descubierta
// (también la que consume, p. ej. el Domo-Fish del Rayo Omega).
function getDiscovery() {
  const cx = getCodex();
  const evo = new Set([...Object.keys(cx.evolutions), ...Object.keys(cx.lifeEvolutions)]);
  const weapons = new Set(['laser', ...Object.keys(cx.weapons)]);
  WEAPONS.forEach(w => {
    if (!w.evolution || !evo.has(w.evolution.id)) return;
    weapons.add(w.id);
    Object.keys(w.evolution.requiresWeapons || {}).forEach(id => weapons.add(id));
  });
  return { weapons, evo };
}

const lockedCard = (text) => `
  <div class="achv-card is-hidden bible-card">
    <div class="achv-card-icon-box"><span class="achv-card-icon">❔</span></div>
    <div class="achv-card-body">
      <div class="achv-card-name">???</div>
      <div class="achv-card-desc">${text}</div>
    </div>
  </div>`;

function weaponCard(w) {
  const upgrades = w.upgrades.filter(u => !u.activator);
  const activator = w.upgrades.find(u => u.activator);
  const kind = KIND_LABEL[w.kind] ? `<span class="bible-tag">${KIND_LABEL[w.kind]}</span>` : '';
  const shop = isShopWeapon(w.id) ? '<div class="bible-note">🔫 Se compra en Armas Chang Choo Yo (Tienda).</div>' : '';
  const evo = w.evolution ? `<div class="bible-note">🧬 Puede evolucionar.</div>` : '';
  return `
    <div class="achv-card is-unlocked bible-card">
      <div class="achv-card-icon-box"><span class="achv-card-icon">${w.icon}</span></div>
      <div class="achv-card-body">
        <div class="achv-card-name">${w.name} ${kind}</div>
        <div class="achv-card-desc">${activator?.desc || ''}</div>
        <div class="bible-sub">Mejoras · nivel máximo ${getWeaponMaxLevel(w.id)}</div>
        <ul class="bible-upgrades">
          ${upgrades.map(u => `<li><strong>${u.title}</strong> <small>×${u.maxLevel || 1}</small> · ${u.desc}</li>`).join('')}
        </ul>
        ${shop}${evo}
      </div>
    </div>`;
}

// Receta de una evolución en texto: "Láser Táctico NV.8 + Domo-Fish 360 NV.8 (se consume)".
function recipeHtml(w) {
  const e = w.evolution;
  const parts = [`<strong>${w.name}</strong> NV.${getWeaponMaxLevel(w.id)}`];
  if (e.passive) parts.push(`<strong>${PASSIVE_BY_ID.get(e.passive)?.title || e.passive}</strong> (pasiva, cualquier nivel)`);
  Object.entries(e.requiresWeapons || {}).forEach(([id, lvl]) => {
    const consumed = (e.consumes || []).includes(id) ? ' (se consume y libera su hueco)' : '';
    parts.push(`<strong>${WEAPON_BY_ID.get(id)?.name || id}</strong> NV.${lvl}${consumed}`);
  });
  return parts.join(' + ');
}

function evolutionCard(w) {
  const e = w.evolution;
  return `
    <div class="achv-card is-unlocked bible-card">
      <div class="achv-card-icon-box"><span class="achv-card-icon">${e.icon}</span></div>
      <div class="achv-card-body">
        <div class="achv-card-name">${e.name} <span class="bible-tag">Evoluciona: ${w.name}</span></div>
        <div class="achv-card-desc">${e.desc}</div>
        <div class="bible-sub">Cómo se consigue</div>
        <div class="bible-recipe">${recipeHtml(w)}</div>
        <div class="bible-note">Con la receta lista, sale en un cofre de jefe, de enemigo dorado o del Operador Corrupto.</div>
      </div>
    </div>`;
}

export const BibleMethods = {
  openBibleModal() {
    const modal = document.getElementById('bible-modal');
    if (!modal) return;
    this._bibleTab = this._bibleTab || 'weapons';
    this.renderBibleModal();
    modal.classList.remove('hidden');
  },

  renderBibleModal() {
    const tabs = document.getElementById('bible-tabs');
    const list = document.getElementById('bible-list');
    const counter = document.getElementById('bible-counter');
    if (!tabs || !list) return;
    const { weapons, evo } = getDiscovery();
    const withEvo = WEAPONS.filter(w => w.evolution);
    const counts = {
      weapons: [WEAPONS.filter(w => weapons.has(w.id)).length, WEAPONS.length],
      evolutions: [withEvo.filter(w => evo.has(w.evolution.id)).length, withEvo.length]
    };
    const done = counts.weapons[0] + counts.evolutions[0];
    const total = counts.weapons[1] + counts.evolutions[1];
    if (counter) counter.textContent = `${done}/${total} descubierto`;

    const tab = this._bibleTab || 'weapons';
    tabs.innerHTML = '';
    TABS.forEach(t => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `achv-tab${t.id === tab ? ' is-active' : ''}`;
      btn.innerHTML = `${t.icon} ${t.name} <small>${counts[t.id][0]}/${counts[t.id][1]}</small>`;
      btn.onclick = (e) => {
        e.stopPropagation();
        this._bibleTab = t.id;
        AudioSys.pickup();
        this.renderBibleModal();
      };
      tabs.appendChild(btn);
    });

    // Descubiertas primero; las ocultas, al final.
    if (tab === 'weapons') {
      const sorted = [...WEAPONS].sort((a, b) => Number(weapons.has(b.id)) - Number(weapons.has(a.id)));
      list.innerHTML = sorted.map(w => (weapons.has(w.id) ? weaponCard(w) : lockedCard('Arma sin descubrir.'))).join('');
    } else {
      const sorted = [...withEvo].sort((a, b) => Number(evo.has(b.evolution.id)) - Number(evo.has(a.evolution.id)));
      list.innerHTML = sorted.map(w => (evo.has(w.evolution.id) ? evolutionCard(w) : lockedCard('Evolución sin descubrir.'))).join('');
    }
    list.scrollTop = 0;
  }
};
