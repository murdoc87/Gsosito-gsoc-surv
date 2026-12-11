// @ts-nocheck
// Evento 📞 LLAMADA DE ALFONSILLO 11+1 (solo de noche; parámetros en data/mapEvents.js → CALL).
// Una tarjeta pequeña tipo ticket térmico arriba a la derecha (DOM, #alfonsillo-call) con una cuenta
// atrás de CALL.ring s. NO pausa la partida: solo avisa.
//   CONTESTAR (clic/toque, ESPACIO o ENTER): un premio al azar de CALL.buffs durante CALL.duration s.
//   COLGAR (RETROCESO) o no contestar a tiempo: la tarjeta se va y no pasa nada.
// El premio activo vive en this._callBuff = { id, t, regenT }: lo usan getCallBuffMult (daño en
// combat.js, velocidad en SurvivorScene.js, XP e imán en combat.js) y updateCallBuff (vida). El HUD lo
// enseña en la columna de la izquierda (hud.js).
// Lo programa y lanza el organizador de eventos (systems/mapEvents.js).
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import { AudioSys } from '../../audio.js?v=204';
import { CALL } from '../../data/mapEvents.js?v=204';

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const CallMethods = {
  startCall() {
    this.clearCall();
    const state = { t: 0, ringT: 0, done: false };
    const el = document.createElement('div');
    el.id = 'alfonsillo-call';
    el.className = 'call-ticket';
    el.innerHTML = `
      <div class="call-head">
        <span class="call-icon">📞</span>
        <div class="call-head-text">
          <div class="call-title">LLAMADA ENTRANTE</div>
          <div class="call-name">ALFONSILLO 11+1</div>
        </div>
        <span class="call-secs">${CALL.ring}</span>
      </div>
      <div class="call-bar"><div class="call-bar-fill"></div></div>
      <div class="call-actions">
        <button type="button" class="call-btn call-answer">✅ CONTESTAR</button>
        <button type="button" class="call-btn call-hang">❌ COLGAR</button>
      </div>
      <div class="call-keys">ESPACIO / ENTER · RETROCESO</div>`;
    // pointerdown: responde al momento en el móvil; stopPropagation: no toca el joystick.
    const on = (sel, fn) => el.querySelector(sel).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
    on('.call-answer', () => this.answerCall());
    on('.call-hang', () => this.hangUpCall());
    document.body.appendChild(el);
    // Teclado (PC): solo mientras se está jugando (no con el ticket de nivel ni en pausa).
    this._callKeyHandler = (e) => {
      if (this.gameState !== 'PLAYING' || this.inCraDimension) return;
      if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); this.answerCall(); }
      else if (e.key === 'Backspace') { e.preventDefault(); this.hangUpCall(); }
    };
    window.addEventListener('keydown', this._callKeyHandler);
    this._callEl = el;
    this._callState = state;
    AudioSys.phoneRing();
    return state;
  },

  // Cada frame mientras suena (con el reloj de la partida: se para en pausas y tickets).
  updateCall(st, dt) {
    if (st.done) return false;
    const el = this._callEl;
    if (!el) return false;
    el.style.display = '';
    st.t += dt;
    const left = Math.max(0, CALL.ring - st.t);
    el.querySelector('.call-secs').textContent = String(Math.ceil(left));
    el.querySelector('.call-bar-fill').style.width = `${(left / CALL.ring) * 100}%`;
    st.ringT += dt;
    if (st.ringT >= CALL.ringEvery) { st.ringT = 0; AudioSys.phoneRing(); }
    if (left <= 0) {
      st.done = true;
      this.addFloatingText(this.player.x, this.player.y - 40, '📵 Llamada perdida', '#94a3b8');
      this.clearCall();
      return false;
    }
    return true;
  },

  answerCall() {
    const st = this._callState;
    if (!st || st.done) return;
    st.done = true;
    // Con poca probabilidad, castigo en lugar de premio (CALL.debuffs).
    const bad = Math.random() < (CALL.badChance || 0);
    const pool = bad ? CALL.debuffs : CALL.buffs;
    const ids = Object.keys(pool);
    const id = ids[Math.floor(Math.random() * ids.length)];
    const b = pool[id];
    this._callBuff = { id, t: CALL.duration, regenT: 0, bad };
    if (bad) AudioSys.phoneHangup(); else AudioSys.phonePickup();
    const p = this.player;
    this.addFloatingText(p.x, p.y - 58, `📞 «${bad ? CALL.badSay : b.say}»`, bad ? '#fca5a5' : '#fde68a');
    this.addFloatingText(p.x, p.y - 38, `${b.icon} ALFONSILLO: ${b.short} (${fmt(CALL.duration)})`, bad ? '#f87171' : '#4ade80');
    this.clearCall();
    this.finishMapEvent('call');
  },

  hangUpCall() {
    const st = this._callState;
    if (!st || st.done) return;
    st.done = true;
    AudioSys.phoneHangup();
    this.addFloatingText(this.player.x, this.player.y - 40, '📵 Colgada', '#94a3b8');
    this.clearCall();
    this.finishMapEvent('call');
  },

  // Sala CRA: se esconde (al volver, updateCall la enseña otra vez).
  hideCall() {
    if (this._callEl) this._callEl.style.display = 'none';
  },

  clearCall() {
    if (this._callEl) this._callEl.remove();
    this._callEl = null;
    if (this._callKeyHandler) window.removeEventListener('keydown', this._callKeyHandler);
    this._callKeyHandler = null;
    if (this._callState) this._callState.done = true;
    this._callState = null;
  },

  // Cada frame mientras se juega: cuenta atrás del premio y la vida del café.
  updateCallBuff(dt) {
    const cb = this._callBuff;
    if (!cb) return;
    cb.t -= dt;
    if (cb.t <= 0) {
      this._callBuff = null;
      const msg = cb.bad ? '📞 Fin de la penalización tras ser reportado' : '📞 Se acabó el favor de Alfonsillo';
      if (this.player) this.addFloatingText(this.player.x, this.player.y - 40, msg, '#94a3b8');
      return;
    }
    const b = this.callCfg(cb);
    if (b?.regen) {
      cb.regenT += dt;
      if (cb.regenT >= 1) {
        cb.regenT -= 1;
        const st = this.player.getData('stats');
        // El castigo (regen negativo) nunca te deja por debajo de 1 de vida.
        if (st && st.hp > 0) st.hp = b.regen > 0 ? Math.min(st.maxHp, st.hp + b.regen) : Math.max(Math.min(st.hp, 1), st.hp + b.regen);
      }
    }
  },

  // Datos del premio o castigo activo.
  callCfg(cb) {
    return cb ? (cb.bad ? CALL.debuffs : CALL.buffs)[cb.id] : null;
  },

  // Multiplicador del premio (o castigo) activo para un efecto (damageMult, speedMult, xpMult, magnetMult).
  getCallBuffMult(field) {
    return this.callCfg(this._callBuff)?.[field] ?? 1;
  },

  // Para el HUD: { label, left, bad } o null.
  getCallBuffHud() {
    const cb = this._callBuff;
    const b = this.callCfg(cb);
    if (!b) return null;
    return { label: `📞 ${b.short} ${fmt(cb.t)}`, left: cb.t, bad: Boolean(cb.bad) };
  }
};
