// @ts-nocheck
// Efectos de sonido sintetizados con Web Audio.

// --- AUDIO SINTETIZADO ---
// Límites para que los sonidos repetidos (cientos de golpes por segundo en las hordas)
// no saturen el audio del móvil: cada efecto frecuente suena como mucho una vez cada X ms
// y nunca hay más de MAX_VOICES osciladores sonando a la vez.
const MAX_VOICES = 24;
const MIN_GAP_MS = { hit: 45, kill: 50, pickup: 35, scrapPickup: 50, hurt: 60, voceoPulse: 380, corruptBlast: 70, stampThud: 60, batonSwing: 150, batonHit: 90 };

// Volumen de los efectos (Opciones). Se guarda en este dispositivo, no en la nube.
const VOLUME_STORAGE_KEY = 'gsosito_survivor_audio_v1';

function loadAudioSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(VOLUME_STORAGE_KEY) || 'null');
    const volume = Number(s?.volume);
    return { volume: Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 1, muted: Boolean(s?.muted) };
  } catch (e) {
    return { volume: 1, muted: false };
  }
}

export const AudioSys = {
  ctx: null,
  master: null, // ganancia general: todos los sonidos pasan por aquí
  settings: loadAudioSettings(),
  activeVoices: 0,
  _lastPlayedAt: {},

  // 0..1
  getVolume() { return this.settings.volume; },
  isMuted() { return this.settings.muted; },
  setVolume(v) {
    this.settings.volume = Math.max(0, Math.min(1, Number(v) || 0));
    this.applyVolume();
  },
  setMuted(m) {
    this.settings.muted = Boolean(m);
    this.applyVolume();
  },
  applyVolume() {
    try { localStorage.setItem(VOLUME_STORAGE_KEY, JSON.stringify(this.settings)); } catch (e) {}
    if (this.master) this.master.gain.value = this.settings.muted ? 0 : this.settings.volume;
  },
  // Sonido corto para probar el volumen al moverlo.
  previewVolume() {
    this.init();
    this.playTone(660, 'triangle', 0.08, 0.06, 880);
  },
  // Devuelve false si el efecto `key` sonó hace menos de su intervalo mínimo.
  canPlay(key) {
    const gap = MIN_GAP_MS[key];
    if (!gap) return true;
    const now = performance.now();
    if (now - (this._lastPlayedAt[key] ?? -Infinity) < gap) return false;
    this._lastPlayedAt[key] = now;
    return true;
  },
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.applyVolume();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  },
  playTone(freq, type, duration, vol = 0.07, slideTo = null) {
    if (!this.ctx || this.activeVoices >= MAX_VOICES) return;
    // En silencio no se crea nada (ahorra trabajo en móvil).
    if (this.settings.muted || this.settings.volume <= 0) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), this.ctx.currentTime + duration);
      }
      gain.gain.setValueAtTime(vol, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(this.master || this.ctx.destination);
      this.activeVoices++;
      osc.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        osc.disconnect();
        gain.disconnect();
      };
      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch (e) {}
  },
  shoot() { this.playTone(980, 'triangle', 0.06, 0.045, 260); },
  novaShoot() { this.playTone(620, 'sawtooth', 0.14, 0.055, 190); },
  fusionShoot() {
    this.playTone(760, 'sawtooth', 0.13, 0.06, 280);
    setTimeout(() => this.playTone(1140, 'triangle', 0.11, 0.05, 420), 25);
  },
  fusionUnlock() {
    [330, 440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'sawtooth', 0.18, 0.075, f * 1.12), i * 55);
    });
  },
  fireworkPop() {
    this.playTone(420, 'sine', 0.18, 0.06, 980);
    setTimeout(() => this.playTone(180, 'sawtooth', 0.22, 0.06, 55), 140);
  },
  tamperZap() {
    this.playTone(1480, 'sawtooth', 0.09, 0.065, 320);
    setTimeout(() => this.playTone(860, 'square', 0.08, 0.045, 190), 35);
  },
  // Defensa (porra): silbido del barrido y golpe seco si alcanza a alguien.
  batonSwing() { if (!this.canPlay('batonSwing')) return; this.playTone(520, 'triangle', 0.07, 0.03, 180); },
  batonHit() { if (!this.canPlay('batonHit')) return; this.playTone(150, 'square', 0.06, 0.05, 70); },
  voceoPulse() { if (!this.canPlay('voceoPulse')) return; this.playTone(240, 'sine', 0.12, 0.03, 170); },
  bossOrbShoot() { this.playTone(310, 'sine', 0.16, 0.065, 110); },
  sawShoot() { this.playTone(340, 'sawtooth', 0.16, 0.055, 140); },
  hit() { if (!this.canPlay('hit')) return; this.playTone(185, 'sawtooth', 0.055, 0.045, 80); },
  kill() { if (!this.canPlay('kill')) return; this.playTone(290, 'square', 0.1, 0.055, 65); },
  pickup() { if (!this.canPlay('pickup')) return; this.playTone(720, 'sine', 0.07, 0.05, 1240); },
  scrapPickup() {
    if (!this.canPlay('scrapPickup')) return;
    this.playTone(920, 'triangle', 0.06, 0.055, 1380);
    setTimeout(() => this.playTone(1380, 'sine', 0.07, 0.05, 1760), 35);
  },
  chestPickup() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'triangle', 0.16, 0.075, f * 1.15), i * 55);
    });
  },
  commLossStun() {
    this.playTone(540, 'square', 0.08, 0.05, 220);
    setTimeout(() => this.playTone(310, 'sawtooth', 0.11, 0.045, 140), 45);
  },
  magnetPickup() {
    [520, 740, 1020].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'triangle', 0.11, 0.06, f * 1.25), i * 55);
    });
  },
  bombExplosion() {
    this.playTone(150, 'sawtooth', 0.36, 0.11, 32);
    setTimeout(() => this.playTone(95, 'square', 0.28, 0.08, 28), 55);
  },
  // Logro desbloqueado: arpegio ascendente brillante.
  achievement() {
    [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => setTimeout(() => this.playTone(f, 'square', 0.14, 0.04, f * 1.01), i * 85));
  },
  // Aviso del pop-up GILI-VISION: "ding" de error de ordenador (dos notas).
  popupDing() {
    this.playTone(880, 'triangle', 0.12, 0.06);
    setTimeout(() => this.playTone(660, 'triangle', 0.22, 0.06), 110);
  },
  // Sirena de ¡EVACUACIÓN!: dos tonos que suben y bajan, 4 veces.
  evacuationSiren() {
    [0, 1, 2, 3].forEach(i => setTimeout(() => {
      this.playTone(i % 2 ? 660 : 880, 'square', 0.22, 0.04, i % 2 ? 880 : 660);
    }, i * 240));
  },
  hordeAlert() {
    [220, 180, 220].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'sawtooth', 0.22, 0.07, f * 0.75), i * 320);
    });
  },
  portalOpen() {
    [330, 495, 660, 990].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'sine', 0.18, 0.06, f * 1.18), i * 65);
    });
  },
  dimensionShift() {
    this.playTone(180, 'sawtooth', 0.35, 0.08, 740);
    setTimeout(() => this.playTone(620, 'triangle', 0.28, 0.07, 220), 120);
  },
  ticketPrint() {
    const pulses = 11;
    for (let i = 0; i < pulses; i++) {
      setTimeout(() => {
        const baseFreq = 1350 + (i % 3) * 140;
        this.playTone(baseFreq, 'square', 0.022, 0.032, baseFreq * 0.72);
      }, i * 38);
    }
  },
  levelUp() {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'triangle', 0.14, 0.07), i * 65);
    });
  },
  hurt() { if (!this.canPlay('hurt')) return; this.playTone(130, 'sawtooth', 0.2, 0.08, 48); },

  // --- Operador Corrupto ---
  corruptCharge() { this.playTone(150, 'sawtooth', 0.42, 0.045, 640); },
  corruptBlast() {
    if (!this.canPlay('corruptBlast')) return;
    this.playTone(120, 'square', 0.26, 0.075, 38);
    setTimeout(() => this.playTone(560, 'sawtooth', 0.12, 0.035, 90), 20);
  },
  corruptDash() { this.playTone(980, 'sawtooth', 0.24, 0.05, 130); },
  corruptBlink() {
    this.playTone(1250, 'sine', 0.16, 0.05, 210);
    setTimeout(() => this.playTone(240, 'sine', 0.22, 0.05, 1350), 170);
  },
  corruptLaser() {
    this.playTone(72, 'sawtooth', 1.3, 0.06, 150);
    this.playTone(1500, 'square', 1.0, 0.012, 700);
  },
  corruptPhase() {
    [110, 92, 73, 55].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'sawtooth', 0.5, 0.085, f * 0.6), i * 140);
    });
  },
  corruptDeath() {
    this.playTone(400, 'sawtooth', 0.9, 0.07, 40);
    [660, 523.25, 392, 261.63].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'square', 0.16, 0.05, f * 0.5), 120 + i * 110);
    });
  },
  chestDrop() { this.playTone(900, 'sine', 0.5, 0.05, 160); },
  // ZDRINK: chasquido de lata + burbujeo que sube
  zdrink() {
    this.playTone(1800, 'square', 0.04, 0.04, 600);
    [520, 660, 830, 1040, 1310].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'triangle', 0.09, 0.05, f * 1.25), 50 + i * 55);
    });
  },
  zdrinkEnd() { this.playTone(700, 'sine', 0.3, 0.04, 220); },

  // --- Inspector de EULEN ---
  paperRustle() { this.playTone(2400, 'square', 0.05, 0.012, 1800); setTimeout(() => this.playTone(2100, 'square', 0.05, 0.012, 1500), 60); },
  paperThrow() { this.playTone(1600, 'triangle', 0.1, 0.03, 600); },
  stampThud() {
    if (!this.canPlay('stampThud')) return;
    this.playTone(90, 'square', 0.18, 0.09, 40);
    setTimeout(() => this.playTone(240, 'triangle', 0.08, 0.04, 120), 20);
  },
  protocolBeep() { [880, 880, 1320].forEach((f, i) => setTimeout(() => this.playTone(f, 'square', 0.08, 0.035), i * 140)); },
  fine() { [400, 300, 200].forEach((f, i) => setTimeout(() => this.playTone(f, 'sawtooth', 0.16, 0.06, f * 0.8), i * 110)); },
  parte() { this.playTone(520, 'square', 0.12, 0.045, 300); },
  approved() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => this.playTone(f, 'triangle', 0.2, 0.07, f * 1.02), i * 90)); }
};

function unlockAudioOnFirstInteraction() {
  AudioSys.init();
  window.removeEventListener('pointerdown', unlockAudioOnFirstInteraction);
  window.removeEventListener('touchstart', unlockAudioOnFirstInteraction);
}

window.addEventListener('pointerdown', unlockAudioOnFirstInteraction, { passive: true });

window.addEventListener('touchstart', unlockAudioOnFirstInteraction, { passive: true });
