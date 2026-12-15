// @ts-nocheck
// Efectos de sonido sintetizados con Web Audio.

// --- AUDIO SINTETIZADO ---
// Límites para que los sonidos repetidos (cientos de golpes por segundo en las hordas)
// no saturen el audio del móvil: cada efecto frecuente suena como mucho una vez cada X ms
// y nunca hay más de MAX_VOICES osciladores sonando a la vez.
const MAX_VOICES = 24;
const MIN_GAP_MS = { hit: 45, kill: 50, pickup: 35, scrapPickup: 50, hurt: 60, hurtSoft: 260, bubblePop: 120, voceoPulse: 380, corruptBlast: 70, stampThud: 60, batonSwing: 150, batonHit: 90 };

// Volumen de los efectos (Opciones). Se guarda en este dispositivo, no en la nube.
const VOLUME_STORAGE_KEY = 'gsosito_survivor_audio_v1';

// Música del menú principal (Opciones → Música). Cada vez que se llega al menú (al abrir el juego
// o al volver de una partida) suena uno de `tracks` al azar. Para añadir otro tema, añade su ruta.
// Los fundidos valen para todas las pistas; la música de cada turno está en data/levels.js (music).
const MENU_MUSIC = { tracks: ['audio/main.mp3', 'audio/main_2.mp3'], defaultVolume: 0.5, fadeIn: 1.5, fadeOut: 1.2 };
const isMenuTrack = (src) => MENU_MUSIC.tracks.includes(src);

const clamp01 = (v, def) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(1, Number(v))) : def);

function loadAudioSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(VOLUME_STORAGE_KEY) || 'null');
    return {
      volume: clamp01(s?.volume, 1),
      muted: Boolean(s?.muted),
      musicVolume: clamp01(s?.musicVolume, MENU_MUSIC.defaultVolume),
      musicMuted: Boolean(s?.musicMuted)
    };
  } catch (e) {
    return { volume: 1, muted: false, musicVolume: MENU_MUSIC.defaultVolume, musicMuted: false };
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
    if (this.musicWanted) this.fadeMusicTo(this.getMusicTarget(), 0.15);
  },

  // ---------------------------------------------------------------------------
  // MÚSICA: la del menú principal y la de cada turno (data/levels.js → music), en bucle, con
  // fundido al cambiar de una a otra. Todas usan el volumen de Opciones → Música.
  // Pasa por Web Audio (no por el volumen del <audio>): en iPhone/iPad Safari no deja cambiar el
  // volumen de un <audio>, pero sí el de un nodo de ganancia. Los navegadores no dejan que suene nada
  // hasta que el jugador toca la pantalla o una tecla: hasta entonces queda pendiente.
  // ---------------------------------------------------------------------------
  musicWanted: null,  // ruta de la pista que debería sonar ahora (null = silencio)
  music: null,        // pista actual { src, el: <audio>, gain: nodo de ganancia }
  _tracks: {},        // pistas ya creadas, por ruta

  getMusicVolume() { return this.settings.musicVolume; },
  isMusicMuted() { return this.settings.musicMuted; },
  setMusicVolume(v) {
    this.settings.musicVolume = clamp01(v, MENU_MUSIC.defaultVolume);
    this.applyVolume();
  },
  setMusicMuted(m) {
    this.settings.musicMuted = Boolean(m);
    this.applyVolume();
  },
  getMusicTarget() {
    return this.settings.musicMuted ? 0 : this.settings.musicVolume;
  },

  // Crea (una vez) el <audio> de la pista y lo conecta (solo cuando ya hay contexto de audio).
  ensureMusic(src) {
    if (!this.ctx || !src) return null;
    if (this._tracks[src]) return this._tracks[src];
    try {
      const el = new Audio(src);
      el.loop = true;
      el.preload = 'auto';
      const source = this.ctx.createMediaElementSource(el);
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain);
      // Directa a la salida (no por "master"): silenciar los efectos no silencia la música.
      gain.connect(this.ctx.destination);
      this._tracks[src] = { src, el, gain, stopTimer: null };
    } catch (e) {
      return null;
    }
    return this._tracks[src];
  },

  // Lleva el volumen de una pista (por defecto la actual) a `target` en `seconds` segundos.
  fadeMusicTo(target, seconds, track = this.music) {
    if (!track || !this.ctx) return;
    const now = this.ctx.currentTime;
    const g = track.gain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(target, now + Math.max(0.01, seconds));
  },

  // Desvanece una pista y la para al terminar (si no se ha vuelto a pedir mientras tanto).
  fadeOutTrack(track) {
    if (!track) return;
    this.fadeMusicTo(0, MENU_MUSIC.fadeOut, track);
    if (track.stopTimer) clearTimeout(track.stopTimer);
    track.stopTimer = setTimeout(() => {
      track.stopTimer = null;
      if (this.musicWanted !== track.src) track.el.pause();
    }, MENU_MUSIC.fadeOut * 1000 + 100);
  },

  // Que suene la pista `src` (en bucle, con entrada suave). La que sonara antes se desvanece.
  // Si aún no se puede (sin toque del jugador), sonará al primer toque.
  playMusic(src) {
    if (!src) return this.stopMusic();
    if (this.music && this.music.src !== src) this.fadeOutTrack(this.music);
    this.musicWanted = src;
    if (!this.ctx || document.hidden) return;
    const m = this.ensureMusic(src);
    if (!m) return;
    if (m.stopTimer) { clearTimeout(m.stopTimer); m.stopTimer = null; }
    this.music = m;
    const p = m.el.play();
    if (p && p.catch) p.catch(() => {});
    this.fadeMusicTo(this.getMusicTarget(), MENU_MUSIC.fadeIn, m);
  },

  // Silencio (con fundido).
  stopMusic() {
    this.musicWanted = null;
    this.fadeOutTrack(this.music);
  },

  // Menú principal: un tema al azar. Si ya está sonando uno del menú (al abrir el juego se llama
  // más de una vez), se deja el mismo; al elegir uno nuevo, empieza desde el principio.
  playMenuMusic() {
    if (isMenuTrack(this.musicWanted)) return this.playMusic(this.musicWanted);
    const src = MENU_MUSIC.tracks[Math.floor(Math.random() * MENU_MUSIC.tracks.length)];
    const t = this._tracks[src];
    if (t && t.el.paused) { try { t.el.currentTime = 0; } catch (e) {} }
    this.playMusic(src);
  },
  stopMenuMusic() { if (isMenuTrack(this.musicWanted)) this.stopMusic(); },

  // Pestaña oculta o móvil bloqueado: todo en pausa (y al volver, sigue la que tocaba).
  pauseAllMusic() { Object.values(this._tracks).forEach(t => t.el.pause()); },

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
  // Frenesí: acorde rasgado que sube.
  frenzy() {
    [196, 261.63, 329.63, 392].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'sawtooth', 0.22, 0.07, f * 1.5), i * 45);
    });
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
  // Fichador de la pantalla inicial: doble "pip".
  clockIn() {
    this.playTone(1320, 'square', 0.07, 0.05);
    setTimeout(() => this.playTone(1760, 'square', 0.1, 0.05), 95);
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
  // ¡CORTE DE LUZ!: zumbido que se apaga y un chasquido.
  powerCut() {
    this.playTone(240, 'sawtooth', 0.55, 0.05, 40);
    setTimeout(() => this.playTone(90, 'square', 0.08, 0.06, 50), 420);
  },
  // Señal PCI: pitido corto de alarma y "fuuu" de la llama.
  pciFlame() {
    this.playTone(1180, 'square', 0.06, 0.03);
    setTimeout(() => this.playTone(260, 'sawtooth', 0.22, 0.035, 120), 70);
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
  // Curación de un jefe (¡VITAMINA!): arpegio suave hacia arriba con brillo.
  bossHeal() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'sine', 0.22, 0.06, f * 1.08), i * 70);
    });
    setTimeout(() => this.playTone(2093, 'triangle', 0.3, 0.025, 2637), 380);
  },
  levelUp() {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'triangle', 0.14, 0.07), i * 65);
    });
  },
  hurt() { if (!this.canPlay('hurt')) return; this.playTone(130, 'sawtooth', 0.2, 0.08, 48); },
  // Daño por contacto (se va drenando la vida, systems/contactDrain.js): golpe sordo, grave, corto y bajito,
  // como mucho cada 0,26 s para que no moleste.
  hurtSoft() { if (!this.canPlay('hurtSoft')) return; this.playTone(105, 'triangle', 0.09, 0.05, 62); },
  // Desodorante (systems/deodorant.js): burbuja que se rompe (sube de tono) y que vuelve (dos notas suaves).
  bubblePop() { if (!this.canPlay('bubblePop')) return; this.playTone(380, 'sine', 0.07, 0.05, 900); },
  bubbleReady() { this.playTone(660, 'sine', 0.08, 0.03, 880); },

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
  // Llamada de Alfonsillo: timbre de teléfono (dos ráfagas) y descolgar.
  phoneRing() { [0, 120, 260, 380].forEach((d, i) => setTimeout(() => this.playTone(i % 2 ? 1180 : 940, 'square', 0.09, 0.03), d)); },
  phonePickup() { [660, 990].forEach((f, i) => setTimeout(() => this.playTone(f, 'triangle', 0.12, 0.05, f * 1.05), i * 90)); },
  phoneHangup() { this.playTone(420, 'square', 0.18, 0.04, 260); },
  parte() { this.playTone(520, 'square', 0.12, 0.045, 300); },
  approved() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => this.playTone(f, 'triangle', 0.2, 0.07, f * 1.02), i * 90)); }
};

// DESBLOQUEO DEL AUDIO: los navegadores solo dejan sonar audio tras un gesto REAL del jugador (los
// clics simulados por código no cuentan). Y no vale cualquier evento: en pantallas táctiles cuenta al
// LEVANTAR el dedo (pointerup/touchend/click), no al apoyarlo; con ratón, al pulsar; y las teclas.
// Por eso se escuchan todos y solo se deja de escuchar cuando el audio ya está en marcha de verdad
// (y la música sonando, si toca): si un evento no valía, el siguiente lo intenta otra vez.
const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];

function isAudioUnlocked() {
  if (!AudioSys.ctx || AudioSys.ctx.state !== 'running') return false;
  if (AudioSys.musicWanted && !document.hidden) return Boolean(AudioSys.music && !AudioSys.music.el.paused);
  return true;
}

function unlockAudioOnInteraction() {
  AudioSys.init();
  // La música estaba esperando a un toque válido.
  if (AudioSys.musicWanted && (!AudioSys.music || AudioSys.music.el.paused)) AudioSys.playMusic(AudioSys.musicWanted);
  // play() y resume() terminan un instante después: se comprueba entonces si ya está todo en marcha.
  setTimeout(() => {
    if (isAudioUnlocked()) UNLOCK_EVENTS.forEach(t => window.removeEventListener(t, unlockAudioOnInteraction, true));
  }, 250);
}

UNLOCK_EVENTS.forEach(t => window.addEventListener(t, unlockAudioOnInteraction, { capture: true, passive: true }));

// Pestaña oculta o móvil bloqueado: la música se pausa y sigue al volver.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) AudioSys.pauseAllMusic();
  else if (AudioSys.musicWanted) AudioSys.playMusic(AudioSys.musicWanted);
});
