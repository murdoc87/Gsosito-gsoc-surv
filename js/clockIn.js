// @ts-nocheck
// PANTALLA INICIAL "FICHAR ENTRADA"
// Los navegadores no dejan sonar nada hasta que el jugador toca la pantalla o pulsa una tecla (y un
// clic simulado por código no cuenta). En lugar de esperar a un toque cualquiera, el juego empieza
// con un fichador: el toque para fichar es ese gesto, así la música del menú arranca justo al entrar.
// Vale tocar en cualquier sitio de la pantalla o pulsar una tecla.
import { AudioSys } from './audio.js?v=224';
import { track, checkAchievements, saveProgress, refreshAchievementBadge } from './achievements.js?v=224';

const LEAVE_DELAY_MS = 650;   // tiempo que se ve "ENTRADA 09:14" antes de desvanecerse
const FADE_MS = 450;          // duración del fundido (igual que en style.css → .clock-in-screen)
// Mientras el juego se prepara (texturas, animaciones: SurvivorScene.create), el navegador está ocupado y
// un toque tardaría segundos en responder. Por eso el fichador muestra "Cargando..." y no acepta el toque
// hasta el aviso 'gsosito-ready' (15/12/2026). Por si el aviso no llegara, se activa igualmente a los:
const READY_FALLBACK_MS = 20000;

export function initClockIn() {
  const screen = document.getElementById('clock-in-screen');
  if (!screen) return;
  const timeEl = document.getElementById('clock-in-time');
  const dateEl = document.getElementById('clock-in-date');

  // Hora y fecha reales, como en un fichador.
  const pad = n => String(n).padStart(2, '0');
  const showNow = () => {
    const d = new Date();
    if (timeEl) timeEl.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    if (dateEl) dateEl.textContent = d.toLocaleDateString('es-ES', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).toUpperCase();
  };
  showNow();
  const timer = setInterval(showNow, 1000);

  const btn = document.getElementById('clock-in-btn');
  const hint = screen.querySelector('.clock-in-hint');
  const btnText = btn ? btn.textContent : '';
  const hintText = hint ? hint.textContent : '';
  let ready = Boolean(window.__gsositoReady);
  const setReady = () => {
    if (ready && !screen.classList.contains('is-loading')) return;
    ready = true;
    screen.classList.remove('is-loading');
    if (btn) { btn.textContent = btnText; btn.disabled = false; }
    if (hint) hint.textContent = hintText;
  };
  if (!ready) {
    screen.classList.add('is-loading');
    if (btn) { btn.textContent = '⏳ CARGANDO...'; btn.disabled = true; }
    if (hint) hint.textContent = 'Preparando el turno...';
    window.addEventListener('gsosito-ready', setReady, { once: true });
    setTimeout(setReady, READY_FALLBACK_MS);
  }

  let punched = false;
  const onKey = (e) => {
    if (e.key === 'Tab' || e.key === 'Escape') return;
    clockIn(e);
  };
  function clockIn(e) {
    if (punched || !ready) return;
    punched = true;
    if (e?.preventDefault) e.preventDefault();
    clearInterval(timer);
    // Este toque es el gesto que permite el sonido: pip de fichador y música del menú.
    AudioSys.init();
    AudioSys.clockIn();
    AudioSys.playMenuMusic();
    const d = new Date();
    if (timeEl) timeEl.textContent = `✔ ENTRADA ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    // Logro oculto "Noctámbulo": fichar entre las 00:01 y las 05:59 (hora del dispositivo).
    const mins = d.getHours() * 60 + d.getMinutes();
    if (mins >= 1 && mins <= 5 * 60 + 59) {
      track('night_clockin');
      checkAchievements();
      saveProgress();
      refreshAchievementBadge();
    }
    screen.classList.add('is-punched');
    window.removeEventListener('keydown', onKey);
    setTimeout(() => screen.classList.add('is-leaving'), LEAVE_DELAY_MS);
    setTimeout(() => screen.remove(), LEAVE_DELAY_MS + FADE_MS);
  }

  screen.addEventListener('click', clockIn);
  window.addEventListener('keydown', onKey);
}
