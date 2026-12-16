// @ts-nocheck
// Informe del turno (solo con ?debug=1): sirve para comparar partidas y ajustar el equilibrio.
//   · Daño HECHO por arma: total, % del total, DPS desde su primer golpe, golpes, % de críticos,
//     bajas, daño a jefes y "daño perdido" (overkill: el que sobra al rematar).
//   · Bajas por tipo de enemigo y tiempo que se tarda en tumbar a cada jefe.
//   · XP total, XP por minuto y minuto en que se alcanza cada 5 niveles.
//   · Daño RECIBIDO por origen (golpes, golpe más fuerte), curación y vida mínima.
//   · Evolución minuto a minuto: nivel, bajas, daño hecho y recibido, XP y enemigos vivos.
//   · Tickets: mejoras cogidas, re-tiradas y pasadas.
//   · Chatarra por origen, armas y pasivas finales.
// El botón 📋 copia todos los datos en JSON (también salen en la consola) para pegarlos donde sea.
// La chatarra de la partida se suma SIEMPRE con addRunChapas(cantidad, origen), haya informe o no.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { getWeaponSlotInfo, getPassiveSlotInfo } from '../../data/upgrades.js?v=224';
import { WEAPON_BY_ID } from '../../weapons/index.js?v=224';
import { removeDomElement } from '../../dom.js?v=224';
import { formatTime } from '../../utils.js?v=224';
import { SHIFT_BOSSES } from '../../data/shiftBosses.js?v=224';

const REPORT_ID = 'run-report';
const SAMPLE_EVERY = 60; // segundos entre filas de la tabla "minuto a minuto"
const SOURCE_LABELS = {
  enemies: 'Enemigos',
  golden: 'Dorados',
  chests: 'Cofres de jefe',
  corrupt: 'Operador Corrupto',
  extra: 'Horas Extra (ticket)',
  bonus: 'Bonus de victoria'
};
// Daño hecho que no viene de un arma.
const DEALT_LABELS = { bomb: '💥 Bomba', revive: '💖 Onda de Revivir', raise_dead: '💀 Alzar caídos', assemble: '🦸 Assemble', other: '❔ Otros' };

// Nombre de cada tipo de enemigo en el informe (daño recibido por origen y bajas).
const ENEMY_LABELS = {
  catOrange: 'Gatos', catGray: 'Gatos', mutantRat: 'Ratas', rat2: 'Ratas de la nave', rat1: 'Ratas', crow: 'Cuervos', eagle: 'Águilas', thief: 'Ladrones', thiefNight: 'Ladrones',
  logistics: 'Logística', poop: 'Caquitas', forklift: 'Carretillas', foreman: 'Capataces', execSuit: 'Trajeados',
  cleaner: 'Limpieza',
  fox: 'Zorros', boar: 'Jabalíes', deer: 'Ciervos', vulture: 'Buitres', shroom: 'Setas', shroomBlue: 'Setillas azules', tractor: 'Tractores', snake: 'Serpientes',
  catStreet: 'Gatos callejeros', ratGray: 'Ratas grises gordas', bat: 'Murciélagos', jeep: 'Jeeps', barrier: 'Barreras de obra'
};

const isDebug = () => {
  try {
    return new URLSearchParams(window.location.search).has('debug');
  } catch (e) {
    return false;
  }
};

const n0 = (v) => Math.round(v).toLocaleString('es-ES');
const pct = (a, b) => `${Math.round((a / Math.max(1, b)) * 100)} %`;
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const table = (head, rows) => rows.length
  ? `<table class="rr-table"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`
  : '';
const section = (title, html, open = true) => html
  ? `<details class="rr-section"${open ? ' open' : ''}><summary>${title}</summary>${html}</details>`
  : '';

export const RunReportMethods = {
  resetRunReport() {
    this.runReport = {
      chapas: { enemies: 0, golden: 0, chests: 0, corrupt: 0, extra: 0, bonus: 0 },
      taken: 0,
      healed: 0,
      damageBy: {},     // daño recibido por origen
      hitsBy: {},       // golpes recibidos por origen
      maxHit: { amount: 0, source: '', t: 0 },
      minHp: { pct: 1, t: 0 },
      lastHp: null,
      dealt: {},        // daño hecho por origen: { dmg, overkill, hits, crits, kills, boss, first }
      killsBy: {},      // bajas por tipo de enemigo
      bosses: [],       // jefes tumbados: { name, t, secs }
      xp: 0,
      levels: [],       // { level, t } cada vez que se sube de nivel
      lastLevel: null,
      tickets: { picks: [], rerolls: 0, skips: 0, vetoed: [] },
      samples: [],      // fila por minuto
      nextSample: SAMPLE_EVERY,
      peakAlive: 0,
      aliveTimer: 0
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
    const r = this.runReport;
    if (!r) return;
    r.damageBy[source] = (r.damageBy[source] || 0) + amount;
    r.hitsBy[source] = (r.hitsBy[source] || 0) + 1;
    if (amount > r.maxHit.amount && source !== 'Pop-up GILI-VISION') {
      r.maxHit = { amount, source, t: this.elapsedTime };
    }
  },

  // Daño hecho a un enemigo (desde damageEnemy, antes de restarlo). hpBefore: su vida antes del golpe.
  reportDamageDealt(source, dmg, hpBefore, isCrit, eData) {
    const r = this.runReport;
    if (!r) return;
    let d = r.dealt[source];
    if (!d) d = r.dealt[source] = { dmg: 0, overkill: 0, hits: 0, crits: 0, kills: 0, boss: 0, first: this.elapsedTime };
    const useful = Math.max(0, Math.min(dmg, hpBefore));
    d.dmg += useful;
    d.overkill += dmg - useful;
    d.hits++;
    if (isCrit) d.crits++;
    if (eData.isBoss) {
      d.boss += useful;
      if (eData._rrFirstHit == null) eData._rrFirstHit = this.elapsedTime;
    }
  },

  // Baja (desde damageEnemy): por arma, por tipo de enemigo y tiempo de cada jefe.
  reportKill(source, eData) {
    const r = this.runReport;
    if (!r) return;
    if (r.dealt[source]) r.dealt[source].kills++;
    const label = this.getDamageSourceLabel(eData);
    r.killsBy[label] = (r.killsBy[label] || 0) + 1;
    if (eData.isBoss) {
      const from = eData.spawnedAt ?? eData._rrFirstHit ?? this.elapsedTime;
      r.bosses.push({ name: eData.name || label, t: this.elapsedTime, secs: this.elapsedTime - from });
    }
  },

  // Ticket: 'pick' (mejora cogida), 'reroll', 'skip' o 'veto' (Cambio de cuadrante).
  reportTicket(kind, upg, level) {
    const r = this.runReport;
    if (!r) return;
    if (kind === 'reroll') r.tickets.rerolls++;
    else if (kind === 'veto') (r.tickets.vetoed || (r.tickets.vetoed = [])).push(upg?.title || '?');
    else if (kind === 'skip') r.tickets.skips++;
    else r.tickets.picks.push({ t: Math.round(this.elapsedTime), level, title: upg?.title || '?', icon: upg?.icon || '' });
  },

  getDamageSourceLabel(eData) {
    if (eData.anacondaSnake) return 'Serpientes de El Anaconda';
    if (eData.isStampede) return 'Estampida (¡EVACUACIÓN!)';
    if (eData.isTolcrap) return eData.tolcrapVariant === 'heavy' ? 'Tolcrap Pesado' : 'Tolcrap';
    if (eData.isInspector) return 'Chicote';
    if (eData.shiftBoss) return SHIFT_BOSSES[eData.shiftBoss]?.report || 'Jefes';
    if (eData.isCorruptOperator) return 'Operador Corrupto';
    const name = ENEMY_LABELS[eData.type] || 'Otros';
    return eData.isGolden ? `${name} (dorados)` : name;
  },

  // Cada frame jugando: vida perdida y curada (por diferencia con el frame anterior, así cuenta
  // cualquier daño o curación sin tener que apuntarlo en cada sitio), vida mínima, subidas de
  // nivel, pico de enemigos vivos y una fila de datos cada SAMPLE_EVERY segundos.
  updateRunReport(dt = 0) {
    const r = this.runReport;
    const st = this.player.getData('stats');
    if (!r || !st) return;
    if (r.lastHp != null) {
      const d = st.hp - r.lastHp;
      if (d < 0) r.taken -= d;
      else r.healed += d;
    }
    r.lastHp = st.hp;
    const hpPct = st.hp / Math.max(1, st.maxHp);
    if (hpPct < r.minHp.pct) r.minHp = { pct: Math.max(0, hpPct), t: this.elapsedTime };
    if (r.lastLevel == null) r.lastLevel = st.level;
    while (r.lastLevel < st.level) {
      r.lastLevel++;
      r.levels.push({ level: r.lastLevel, t: this.elapsedTime });
    }
    r.aliveTimer -= dt;
    if (r.aliveTimer <= 0) {
      r.aliveTimer = 1;
      const alive = this.enemies?.countActive(true) || 0;
      if (alive > r.peakAlive) r.peakAlive = alive;
    }
    if (this.elapsedTime >= r.nextSample) {
      r.nextSample += SAMPLE_EVERY;
      this.takeRunReportSample();
    }
  },

  // Fila de la tabla minuto a minuto (los valores son acumulados; la tabla muestra la diferencia).
  takeRunReportSample() {
    const r = this.runReport;
    const st = this.player.getData('stats');
    if (!r || !st) return;
    r.samples.push({
      t: this.elapsedTime,
      level: st.level,
      kills: this.kills,
      dealt: Object.values(r.dealt).reduce((a, d) => a + d.dmg, 0),
      taken: sum(r.damageBy),
      xp: r.xp,
      alive: this.enemies?.countActive(true) || 0,
      hpPct: st.hp / Math.max(1, st.maxHp)
    });
  },

  dealtLabel(source, st) {
    if (DEALT_LABELS[source]) return DEALT_LABELS[source];
    if (WEAPON_BY_ID.has(source)) {
      const w = getWeaponSlotInfo(source, st);
      return `${w.icon} ${w.name} NV.${w.level}${w.evolved ? ' (EVO)' : ''}`;
    }
    return source;
  },

  showRunReport(won) {
    if (!isDebug() || !this.runReport) return;
    const r = this.runReport;
    const st = this.player.getData('stats');
    const T = Math.max(1, this.elapsedTime);
    const mins = T / 60;
    // Última fila (minuto incompleto) para la tabla.
    if (!r.samples.length || r.samples[r.samples.length - 1].t < T - 1) this.takeRunReportSample();

    // --- Daño hecho por arma ---
    const dealtEntries = Object.entries(r.dealt).sort((a, b) => b[1].dmg - a[1].dmg);
    const dealtTotal = dealtEntries.reduce((a, [, d]) => a + d.dmg, 0);
    const dealtRows = dealtEntries.map(([k, d]) => [
      this.dealtLabel(k, st),
      n0(d.dmg),
      pct(d.dmg, dealtTotal),
      n0(d.dmg / Math.max(1, T - d.first)),
      n0(d.hits),
      pct(d.crits, d.hits),
      n0(d.kills),
      n0(d.boss),
      pct(d.overkill, d.dmg + d.overkill)
    ]);

    // --- Bajas y jefes ---
    const killRows = Object.entries(r.killsBy).sort((a, b) => b[1] - a[1])
      .map(([k, v]) => [k, n0(v), pct(v, this.kills), (v / mins).toFixed(1)]);
    const bossRows = r.bosses.map(b => [b.name, formatTime(b.t), `${Math.round(b.secs)} s`]);

    // --- XP y niveles ---
    const levelMarks = r.levels.filter(l => l.level % 5 === 0).map(l => `NV.${l.level} ${formatTime(l.t)}`).join(' · ');

    // --- Daño recibido ---
    const takenTotal = sum(r.damageBy);
    const takenRows = Object.entries(r.damageBy).sort((a, b) => b[1] - a[1])
      .map(([k, v]) => [k, n0(v), pct(v, takenTotal), n0(r.hitsBy[k] || 0), n0(v / Math.max(1, r.hitsBy[k] || 1))]);

    // --- Minuto a minuto ---
    let prev = { t: 0, kills: 0, dealt: 0, taken: 0, xp: 0 };
    const sampleRows = r.samples.map(s => {
      const row = [formatTime(s.t), s.level, n0(s.kills - prev.kills), n0(s.dealt - prev.dealt), n0(s.taken - prev.taken), n0(s.xp - prev.xp), s.alive, pct(s.hpPct, 1)];
      prev = s;
      return row;
    });

    // --- Chatarra, tickets, armas y pasivas ---
    const chapaTotal = sum(r.chapas);
    const chapaRows = Object.keys(SOURCE_LABELS).filter(k => r.chapas[k] > 0)
      .map(k => [SOURCE_LABELS[k], r.chapas[k], pct(r.chapas[k], chapaTotal)]);
    const picks = r.tickets.picks.map(p => `${formatTime(p.t)} NV.${p.level} ${p.icon} ${p.title}`).join('<br>');
    const passives = (st.passiveOrder || []).map(id => {
      const p = getPassiveSlotInfo(id, st);
      return `${p.icon} ${p.name} NV.${p.level}`;
    }).join('<br>') || '(ninguna)';
    const weapons = (st.weaponOrder || []).map(id => this.dealtLabel(id, st)).join('<br>');

    // Datos completos (botón Copiar y consola).
    const data = {
      won, levelId: this.currentLevelId, time: Math.round(T), level: st.level, kills: this.kills, score: this.score,
      maxHp: st.maxHp, xp: r.xp, peakAlive: r.peakAlive, healed: Math.round(r.healed),
      minHp: r.minHp, maxHit: r.maxHit,
      dealt: Object.fromEntries(dealtEntries.map(([k, d]) => [k, { ...d, dmg: Math.round(d.dmg), overkill: Math.round(d.overkill) }])),
      damageTaken: r.damageBy, hitsTaken: r.hitsBy, killsBy: r.killsBy, bosses: r.bosses,
      levels: r.levels, samples: r.samples, tickets: r.tickets, chapas: r.chapas,
      weapons: st.weaponOrder, passives: st.passiveOrder
    };
    try { console.log('[informe del turno]', data); } catch (e) {}

    removeDomElement(REPORT_ID);
    const el = document.createElement('div');
    el.id = REPORT_ID;
    el.innerHTML = `
      <div class="rr-head">
        <div class="rr-title">📊 INFORME DEL TURNO (debug) · ${won ? 'VICTORIA' : 'DERROTA'}</div>
        <div class="rr-buttons">
          <button type="button" class="rr-btn" data-rr="copy" title="Copiar todos los datos (JSON)">📋</button>
          <button type="button" class="rr-btn" data-rr="close" title="Cerrar el informe">✕</button>
        </div>
      </div>
      <div class="rr-line">⏱️ ${formatTime(T)} · NV.${st.level} · ${n0(this.kills)} bajas (${(this.kills / mins).toFixed(0)}/min) · pico de ${r.peakAlive} enemigos vivos</div>
      <div class="rr-line">⚔️ Daño hecho: <b>${n0(dealtTotal)}</b> (${n0(dealtTotal / T)} DPS medio)</div>
      <div class="rr-line">✨ XP: <b>${n0(r.xp)}</b> (${n0(r.xp / mins)}/min)${levelMarks ? `<br><span class="rr-dim">${levelMarks}</span>` : ''}</div>
      <div class="rr-line">❤️ Recibido: <b>${n0(takenTotal)}</b> · Curado: <b>${n0(r.healed)}</b> · Vida máx.: ${st.maxHp} · Mínima: ${pct(r.minHp.pct, 1)} (${formatTime(r.minHp.t)})${r.maxHit.amount ? ` · Peor golpe: ${n0(r.maxHit.amount)} (${r.maxHit.source}, ${formatTime(r.maxHit.t)})` : ''}</div>
      ${section('⚔️ Daño hecho por arma', table(['Origen', 'Daño', '%', 'DPS', 'Golpes', 'Crít.', 'Bajas', 'A jefes', 'Overkill'], dealtRows))}
      ${section('💀 Bajas por enemigo', table(['Enemigo', 'Bajas', '%', '/min'], killRows))}
      ${section('👹 Jefes tumbados', table(['Jefe', 'Cae en', 'Tardó'], bossRows))}
      ${section('🩸 Daño recibido de', table(['Origen', 'Daño', '%', 'Golpes', 'Media'], takenRows))}
      ${section('📈 Minuto a minuto', table(['Min', 'NV', 'Bajas', 'Daño hecho', 'Recibido', 'XP', 'Vivos', 'Vida'], sampleRows))}
      ${section(`🎟️ Tickets: ${r.tickets.picks.length} mejoras · ${r.tickets.rerolls} re-tiradas · ${r.tickets.skips} pasadas${r.tickets.vetoed?.length ? ` · ${r.tickets.vetoed.length} vetada${r.tickets.vetoed.length > 1 ? 's' : ''}: ${r.tickets.vetoed.join(', ')}` : ''}`, picks ? `<div class="rr-line rr-dim">${picks}</div>` : '', false)}
      ${section(`⚙️ Chatarra: ${chapaTotal}`, table(['Origen', 'Cant.', '%'], chapaRows), false)}
      ${section('🧰 Armas y pasivas finales', `<div class="rr-line rr-weapons">${weapons}</div><div class="rr-line rr-weapons">${passives}</div>`)}
    `;
    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rr]');
      if (!btn) return;
      e.stopPropagation();
      if (btn.dataset.rr === 'close') this.clearRunReport();
      else {
        const text = JSON.stringify(data, null, 1);
        const done = () => { btn.textContent = '✅'; setTimeout(() => { btn.textContent = '📋'; }, 1200); };
        try { navigator.clipboard.writeText(text).then(done, () => window.prompt('Copia los datos:', text)); }
        catch (err) { window.prompt('Copia los datos:', text); }
      }
    });
    document.body.appendChild(el);
  },

  clearRunReport() {
    removeDomElement(REPORT_ID);
  }
};
