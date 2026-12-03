// @ts-nocheck
// Informe del turno (solo con ?debug=1): de dónde sale la chatarra, daño recibido y curado, nivel y
// armas. Sirve para comparar partidas (sin mejoras / con la expendedora al máximo) y ajustar el equilibrio.
// La chatarra de la partida se suma SIEMPRE con addRunChapas(cantidad, origen), haya informe o no.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { getWeaponSlotInfo, getPassiveSlotInfo } from '../../data/upgrades.js?v=81';
import { removeDomElement } from '../../dom.js?v=81';
import { formatTime } from '../../utils.js?v=81';
import { SHIFT_BOSSES } from '../../data/shiftBosses.js?v=81';

const REPORT_ID = 'run-report';
const SOURCE_LABELS = {
  enemies: 'Enemigos',
  golden: 'Dorados',
  chests: 'Cofres de jefe',
  corrupt: 'Operador Corrupto',
  extra: 'Horas Extra (ticket)',
  bonus: 'Bonus de victoria'
};

// Nombre de cada tipo de enemigo en el informe (daño recibido por origen).
const ENEMY_LABELS = {
  catOrange: 'Gatos', catGray: 'Gatos', mutantRat: 'Ratas', crow: 'Cuervos', thief: 'Ladrones',
  logistics: 'Logística', forklift: 'Carretillas', foreman: 'Capataces', execSuit: 'Trajeados',
  cleaner: 'Limpieza'
};

const isDebug = () => {
  try {
    return new URLSearchParams(window.location.search).has('debug');
  } catch (e) {
    return false;
  }
};

export const RunReportMethods = {
  resetRunReport() {
    this.runReport = {
      chapas: { enemies: 0, golden: 0, chests: 0, corrupt: 0, extra: 0, bonus: 0 },
      taken: 0,
      healed: 0,
      damageBy: {},
      lastHp: null
    };
    this.clearRunReport();
  },

  // Suma chatarra a la partida, anotando de dónde viene (ver SOURCE_LABELS).
  addRunChapas(amount, source = 'enemies') {
    this.runChapasCollected = (this.runChapasCollected || 0) + amount;
    const c = this.runReport?.chapas;
    if (c) c[source] = (c[source] || 0) + amount;
  },

  // Daño recibido por origen (enemigo, proyectiles, pop-up...).
  addReportDamage(source, amount) {
    const d = this.runReport?.damageBy;
    if (d) d[source] = (d[source] || 0) + amount;
  },

  getDamageSourceLabel(eData) {
    if (eData.isStampede) return 'Estampida (¡EVACUACIÓN!)';
    if (eData.isTolcrap) return eData.tolcrapVariant === 'heavy' ? 'Tolcrap Pesado' : 'Tolcrap';
    if (eData.isInspector) return 'Inspector';
    if (eData.shiftBoss) return SHIFT_BOSSES[eData.shiftBoss]?.report || 'Jefes';
    if (eData.isCorruptOperator) return 'Operador Corrupto';
    const name = ENEMY_LABELS[eData.type] || 'Otros';
    return eData.isGolden ? `${name} (dorados)` : name;
  },

  // Cada frame jugando: vida perdida y curada (por diferencia con el frame anterior, así cuenta
  // cualquier daño o curación sin tener que apuntarlo en cada sitio).
  updateRunReport() {
    const r = this.runReport;
    const st = this.player.getData('stats');
    if (!r || !st) return;
    if (r.lastHp != null) {
      const d = st.hp - r.lastHp;
      if (d < 0) r.taken -= d;
      else r.healed += d;
    }
    r.lastHp = st.hp;
  },

  showRunReport(won) {
    if (!isDebug() || !this.runReport) return;
    const r = this.runReport;
    const st = this.player.getData('stats');
    const total = Object.values(r.chapas).reduce((a, b) => a + b, 0);
    const chapaRows = Object.keys(SOURCE_LABELS)
      .filter(k => r.chapas[k] > 0)
      .map(k => `<tr><td>${SOURCE_LABELS[k]}</td><td>${r.chapas[k]}</td><td>${Math.round((r.chapas[k] / Math.max(1, total)) * 100)} %</td></tr>`)
      .join('');
    const dmgTotal = Object.values(r.damageBy).reduce((a, b) => a + b, 0);
    const dmgRows = Object.entries(r.damageBy)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([k, v]) => `<tr><td>${k}</td><td>${Math.round(v)}</td><td>${Math.round((v / Math.max(1, dmgTotal)) * 100)} %</td></tr>`)
      .join('');
    const passives = (st.passiveOrder || []).map(id => {
      const p = getPassiveSlotInfo(id, st);
      return `${p.icon} ${p.name} NV.${p.level}`;
    }).join('<br>') || '(ninguna)';
    const weapons = (st.weaponOrder || []).map(id => {
      const w = getWeaponSlotInfo(id, st);
      return `${w.icon} ${w.name} NV.${w.level}${w.evolved ? ' (EVO)' : ''}`;
    }).join('<br>');

    removeDomElement(REPORT_ID);
    const el = document.createElement('div');
    el.id = REPORT_ID;
    el.innerHTML = `
      <div class="rr-title">📊 INFORME DEL TURNO (debug) · ${won ? 'VICTORIA' : 'DERROTA'}</div>
      <div class="rr-line">⏱️ ${formatTime(this.elapsedTime)} · NV.${st.level} · ${this.kills} bajas</div>
      <div class="rr-line">❤️ Daño recibido: <b>${Math.round(Object.values(r.damageBy).reduce((a, b) => a + b, 0))}</b> · Curado: <b>${Math.round(r.healed)}</b> · Vida máx.: ${st.maxHp}</div>
      <table class="rr-table"><tr><th>Chatarra</th><th>${total}</th><th></th></tr>${chapaRows}</table>
      ${dmgRows ? `<table class="rr-table"><tr><th>Daño recibido de</th><th>${Math.round(dmgTotal)}</th><th></th></tr>${dmgRows}</table>` : ''}
      <div class="rr-line rr-weapons">${weapons}</div>
      <div class="rr-line rr-weapons">${passives}</div>
    `;
    document.body.appendChild(el);
  },

  clearRunReport() {
    removeDomElement(REPORT_ID);
  }
};
