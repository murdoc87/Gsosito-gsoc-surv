// @ts-nocheck
// HUD dibujado en Phaser, textos flotantes, banner de horda y fuegos artificiales.
// Métodos de SurvivorScene: se añaden a su prototipo en scenes/SurvivorScene.js.
import Phaser from '../../phaser.js?v=224';
import { AudioSys } from '../../audio.js?v=224';
import { HUD_BASE_DEPTH, getWorldEntityDepth, formatTime, getDpr } from '../../utils.js?v=224';
import { PARTES } from '../../data/inspector.js?v=224';
import { MAX_WEAPON_SLOTS, MAX_PASSIVE_SLOTS, getWeaponSlotInfo, getPassiveSlotInfo } from '../../data/upgrades.js?v=224';
import { WEAPON_BY_ID } from '../../weapons/index.js?v=224';

// Textos flotantes: duración de la animación, tope de números de daño a la vez y tamaño de la caché.
const FLOATING_LABEL_DURATION = 0.65; // números de daño
// Mensajes ("¡HA APARECIDO UN ENEMIGO DORADO!", "+2 CHATARRA"...): duran según su longitud para que
// dé tiempo a leerlos. Suben al principio, se quedan quietos y se desvanecen al final.
const MESSAGE_MIN_DURATION = 1.2;
const MESSAGE_MAX_DURATION = 3.2;
const MESSAGE_SECONDS_PER_CHAR = 0.07;
const MESSAGE_RISE_TIME = 0.35;
const MESSAGE_FADE_TIME = 0.5;
function getMessageDuration(text) {
  const len = String(text).length;
  return Math.min(MESSAGE_MAX_DURATION, Math.max(MESSAGE_MIN_DURATION, 0.6 + len * MESSAGE_SECONDS_PER_CHAR));
}
const MAX_DAMAGE_NUMBERS = 40;
const FLOATING_LABEL_CACHE_MAX = 300;
// Números de daño con fuente de mapa de bits (getDamageFontKey): solo estos caracteres.
const DAMAGE_FONT_CHARS = '0123456789!';
const DAMAGE_FONT_TEXT_RE = /^[0-9!]+$/;
// Animación de los números de daño (15/12/2026): popFrom → escala inicial del 'pop' (vuelve a 1 en popTime s),
// rise px que sube, drift px de desvío lateral (al azar ±), fadeFrom fracción del tiempo desde la que se
// desvanece, y los críticos: critScale más grandes, critDuration s y temblor de shakePx durante shakeTime s.
// Colores: normal blanco y crítico amarillo, ambos con contorno negro (combat.js → damageEnemy).
const DAMAGE_ANIM = { popFrom: 1.55, popTime: 0.12, rise: 26, drift: 8, fadeFrom: 0.62, critScale: 1.35, critDuration: 0.8, shakePx: 2.2, shakeTime: 0.2 };

// Panel de vida/XP (pixel art). El retrato ocupa x/y 7-55 y su marco llega a 59, así que las barras
// empiezan en x 64. La placa de fondo es una textura que se genera una sola vez; las barras se
// dibujan en cada frame con hudGraphics.
const HUD_PANEL = { x: 7, y: 7, w: 192, h: 52 };
const HUD_BAR = { x: 64, w: 126, h: 11, hpY: 23, xpY: 37 };
const HUD_BAR_SEGMENT = 10; // separación de las muescas de las barras
// Franjas de color de arriba abajo (9 px de relleno): brillo, tono, sombra.
// Barra de Frenesí: x, y, ancho y alto, y cuánto bajan las filas de debajo cuando se ve.
const FRENZY_BAR = { x: 62, y: 60, w: 128, h: 7 };
const FRENZY_ROW = 12;
const FRENZY_ROWS = [0xfecaca, 0xf87171, 0xdc2626, 0xb91c1c, 0x991b1b, 0x7f1d1d, 0x450a0a];
// La misma barra sirve para el ¡ASSEMBLE! del Responsable de Sala (systems/assemble.js), en morado.
// Un personaje solo tiene una de las dos.
const CHARACTER_BARS = {
  frenzy: { label: 'FRENESÍ', rows: FRENZY_ROWS, bg: 0x1c0a0a, text: '#fca5a5', textActive: '#ff4d4d', border: 0xff4d4d },
  assemble: { label: 'ASSEMBLE', rows: [0xede9fe, 0xc4b5fd, 0xa78bfa, 0x8b5cf6, 0x7c3aed, 0x6d28d9, 0x2e1065], bg: 0x140a1f, text: '#c4b5fd', textActive: '#ede9fe', border: 0xa78bfa }
};
const HP_ROWS = [0xfecaca, 0xf87171, 0xef4444, 0xef4444, 0xdc2626, 0xdc2626, 0xb91c1c, 0x991b1b, 0x7f1d1d];
const XP_ROWS = [0xe0f2fe, 0x7dd3fc, 0x38bdf8, 0x38bdf8, 0x0ea5e9, 0x0284c7, 0x2563eb, 0x1d4ed8, 0x1e3a8a];

// Huecos de armas (fila de arriba) y pasivas (fila de abajo), a la derecha del panel de vida.
const HUD_SLOTS = { x: HUD_PANEL.x + HUD_PANEL.w + 6, y: HUD_PANEL.y, size: 20, gap: 3, rowGap: 4 };
const SLOT_COLORS = {
  weapon: { border: 0xf97316, fill: 0x2a1608 },
  passive: { border: 0x38bdf8, fill: 0x08182a },
  maxed: 0xfacc15,
  evolved: { border: 0xc084fc, fill: 0x2a0f3d },
  // Evolución lista: el marco late entre estos dos colores
  readyA: 0xfacc15,
  readyB: 0xe879f9
};

// Barra de vida de los jefes: morada por encima del 50 % y, por debajo, degradado hacia el rojo en
// BOSS_BAR_STEPS escalones (bloques de BOSS_BAR_BLOCK px).
const BOSS_BAR_PURPLE = 0xa855f7;
const BOSS_BAR_RED = 0xe11d1d;
const BOSS_BAR_STEPS = 6;
const BOSS_BAR_BLOCK = 6;
// Por debajo del 50 % ya empieza bastante rojiza (BOSS_BAR_RED_START del camino entre morado y rojo)
// y acaba roja del todo en el extremo izquierdo.
const BOSS_BAR_RED_START = 0.55;
const WARN_SCALE = 1.4; // tamaño de la señal de aviso de jefe (showBossWarning)
function bossBarColor(step) {
  const k = BOSS_BAR_RED_START + (1 - BOSS_BAR_RED_START) * (step / (BOSS_BAR_STEPS - 1));
  const ch = (sh) => Math.round(((BOSS_BAR_PURPLE >> sh) & 255) * (1 - k) + ((BOSS_BAR_RED >> sh) & 255) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export const HudMethods = {
  createHUD() {
    const dpr = getDpr();
    this.createHudPanelPlate();
    this.hudGraphics = this.add.graphics().setScrollFactor(0).setDepth(HUD_BASE_DEPTH);
    this.hudHpTrail = 1;
    this.hudLastTime = 0;
    this.hudPortrait = this.add.image(31, 31, 'portrait_gsosito').setScale(1).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 1);
    this.createHudPortraitFrame();

    const fontStyle = {
      fontFamily: '"Chakra Petch", "Press Start 2P", monospace',
      fontStyle: 'bold',
      resolution: dpr,
      stroke: '#000000',
      strokeThickness: 2
    };

    this.hudLevelText = this.add.text(HUD_BAR.x + 1, 8, 'NV.1', {
      ...fontStyle,
      fontSize: '12px',
      color: '#facc15'
    }).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2);

    this.hudHpText = this.add.text(HUD_BAR.x + 5, HUD_BAR.hpY, '100/100', {
      ...fontStyle,
      fontSize: '10px',
      color: '#ffffff'
    }).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2);

    this.hudXpText = this.add.text(HUD_BAR.x + 5, HUD_BAR.xpY, 'XP 0/15', {
      ...fontStyle,
      fontSize: '10px',
      color: '#e0f2fe'
    }).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2);

    const hudInfoStyle = {
      fontFamily: '"Chakra Petch", "Press Start 2P", monospace',
      fontStyle: 'bold',
      resolution: dpr,
      stroke: '#000000',
      strokeThickness: 3
    };

    this.hudTimeText = this.add.text(this.scale.width / 2, 10, '00:00 / 12:00', {
      ...hudInfoStyle,
      fontSize: '16px',
      color: '#f8fafc'
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2);
    // Relojito de Horas extra a la izquierda del tiempo (updateOvertimeHud).
    this.hudOvertimeIcon = this.add.image(0, 19, 'hud_overtime_clock').setScale(1.5)
      .setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);

    this.hudKillsText = this.add.text(10, 62, 'BAJAS: 0', {
      ...hudInfoStyle,
      fontSize: '13px',
      color: '#facc15'
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2);

    const hudChapaTex = this.resolveCustomOrFallbackTexture('chapa', 'chapa_fallback');
    this.hudChapaIcon = this.add.image(18, 87, hudChapaTex)
      .setDisplaySize(15, 15)
      .setScrollFactor(0)
      .setDepth(HUD_BASE_DEPTH + 2);

    this.hudChapaText = this.add.text(30, 80, '0', {
      ...hudInfoStyle,
      fontSize: '13px',
      color: '#fde047'
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2);

    // Resurrecciones restantes (Protocolo Lázaro). Solo se ve si queda alguna.
    this.hudReviveIcon = this.add.image(18, 108, 'hud_halo_heart')
      .setScrollFactor(0)
      .setDepth(HUD_BASE_DEPTH + 2)
      .setVisible(false);

    this.hudReviveText = this.add.text(30, 101, '', {
      ...hudInfoStyle,
      fontSize: '12px',
      color: '#f472b6'
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);

    // ZDRINK activo: bote y segundos restantes (debajo de las resurrecciones si las hay).
    this.hudZdrinkIcon = this.add.image(18, 108, 'zdrink_drop')
      .setScale(0.75)
      .setScrollFactor(0)
      .setDepth(HUD_BASE_DEPTH + 2)
      .setVisible(false);

    this.hudZdrinkText = this.add.text(30, 101, '', {
      ...hudInfoStyle,
      fontSize: '12px',
      color: '#e879f9'
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);

    // 🎯 Especialista (solo el arma inicial, al máximo: systems/pressure.js).
    this.hudSpecialistText = this.add.text(12, 101, '', {
      ...hudInfoStyle,
      fontSize: '11px',
      color: '#fde047'
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);

    // 📞 Premio de la llamada de Alfonsillo (systems/eventCall.js).
    this.hudCallText = this.add.text(12, 101, '', {
      ...hudInfoStyle,
      fontSize: '11px',
      color: '#4ade80'
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);

    // Bonus de la Sala CRA (cofre del Operador Corrupto, systems/corruptOperator.js → st.craBonuses):
    // lo que dura el resto del turno, p. ej. "BONUS CRA: ❤️+25 ☢️+20% 🍀+8%".
    this.hudCraBonusText = this.add.text(12, 101, '', {
      ...hudInfoStyle,
      fontSize: '11px',
      color: '#c4b5fd'
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);

    // Partes del Inspector activos (uno por línea), debajo de lo anterior.
    this.hudPartesText = this.add.text(12, 122, '', {
      ...hudInfoStyle,
      fontSize: '11px',
      color: '#fca5a5',
      lineSpacing: 2
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);

    this.hordeBannerText = this.add.text(this.scale.width / 2, 92, '⚠️ SE ACERCA UNA HORDA DE ENEMIGOS ⚠️', {
      ...hudInfoStyle,
      fontSize: '14px',
      color: '#ef4444',
      backgroundColor: 'rgba(9, 13, 20, 0.78)',
      padding: { x: 10, y: 5 }
    }).setOrigin(0.5, 0.5).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);

    this.createHudSlots(fontStyle);

    this.bossHudGraphics = this.add.graphics().setScrollFactor(0).setDepth(HUD_BASE_DEPTH);
    // Señal de aviso al aparecer un jefe (showBossWarning), debajo del reloj.
    this.bossWarningGraphics = this.add.graphics().setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 3).setVisible(false);

    this.bossHudNameText = this.add.text(this.scale.width / 2, this.scale.height - 42, '', {
      ...hudInfoStyle,
      fontSize: '12px',
      color: '#e9d5ff'
    }).setOrigin(0.5, 1).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);

    this.bossHudHpText = this.add.text(this.scale.width / 2, this.scale.height - 23, '', {
      ...fontStyle,
      fontSize: '10px',
      color: '#ffffff'
    }).setOrigin(0.5, 0.5).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);

    // Segunda barra (jefes en pareja: el Director de UNION y su esbirro), encima de la primera.
    this.bossHud2NameText = this.add.text(0, 0, '', {
      ...hudInfoStyle,
      fontSize: '12px',
      color: '#e9d5ff'
    }).setOrigin(0.5, 1).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);
    this.bossHud2HpText = this.add.text(0, 0, '', {
      ...fontStyle,
      fontSize: '10px',
      color: '#ffffff'
    }).setOrigin(0.5, 0.5).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);
  },

  // Huecos de armas y pasivas: un Graphics para los marcos y, por hueco, un texto con el icono y
  // otro con el nivel. Solo se redibujan cuando cambia algo (stats.slotVersion, ver syncSlotOrder).
  createHudSlots(fontStyle) {
    this.hudSlotGraphics = this.add.graphics().setScrollFactor(0).setDepth(HUD_BASE_DEPTH);
    // Marco que late en los huecos con la evolución lista (se dibuja cada frame, solo esos huecos).
    this.hudSlotPulseGraphics = this.add.graphics().setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 1);
    this.hudReadySlots = [];
    this.hudSlotItems = [];
    const { x, y, size, gap, rowGap } = HUD_SLOTS;
    const rows = [['weapon', MAX_WEAPON_SLOTS], ['passive', MAX_PASSIVE_SLOTS]];
    rows.forEach(([kind, count], row) => {
      for (let i = 0; i < count; i++) {
        const sx = x + i * (size + gap);
        const sy = y + row * (size + rowGap);
        const icon = this.add.text(sx + size / 2, sy + size / 2, '', {
          fontFamily: 'sans-serif',
          fontSize: '12px',
          resolution: fontStyle.resolution
        }).setOrigin(0.5).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);
        const level = this.add.text(sx + size + 1, sy + size + 2, '', {
          ...fontStyle,
          fontSize: '8px',
          color: '#ffffff'
        }).setOrigin(1, 1).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 3).setVisible(false);
        // Para armas con icono de imagen (iconKey en getWeaponSlotInfo), en lugar del texto.
        const iconImg = this.add.image(sx + size / 2, sy + size / 2, '__DEFAULT')
          .setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2).setVisible(false);
        this.hudSlotItems.push({ kind, sx, sy, icon, iconImg, level });
      }
    });
    this._hudSlotsKey = null;
  },

  updateHudSlots(st) {
    if (!this.hudSlotGraphics) return;
    const show = this.isInActiveRun();
    const key = show ? `${st.slotVersion || 0}|${(st.weaponOrder || []).join(',')}|${(st.passiveOrder || []).join(',')}` : 'hidden';
    // Partida nueva = objeto stats nuevo: se redibuja aunque coincida la clave.
    if (key !== this._hudSlotsKey || this._hudSlotsStats !== st) {
      this._hudSlotsKey = key;
      this._hudSlotsStats = st;
      this.redrawHudSlots(st, show);
    }
    this.drawHudSlotPulse();
  },

  // Marco dorado/morado que late en los huecos de armas con la evolución lista ("busca un cofre").
  drawHudSlotPulse() {
    const g = this.hudSlotPulseGraphics;
    if (!g) return;
    g.clear();
    this.drawHudSlotCooldowns();
    if (!this.hudReadySlots.length) return;
    const t = (this.time.now || 0) / 1000;
    const k = 0.5 + 0.5 * Math.sin(t * 6);
    const color = k > 0.5 ? SLOT_COLORS.readyA : SLOT_COLORS.readyB;
    const size = HUD_SLOTS.size;
    this.hudReadySlots.forEach(it => {
      g.lineStyle(2, color, 0.55 + 0.45 * k);
      g.strokeRect(it.sx - 1, it.sy - 1, size + 2, size + 2);
      g.lineStyle(1, 0xffffff, 0.25 * k);
      g.strokeRect(it.sx - 2.5, it.sy - 2.5, size + 5, size + 5);
    });
  },

  // Espera de las armas que la tienen (ficha con hudCooldown, p. ej. la Torreta): un velo oscuro
  // tapa el hueco desde arriba y baja a medida que se recarga. Por encima de los iconos.
  drawHudSlotCooldowns() {
    const g = this.hudSlotCdGraphics || (this.hudSlotCdGraphics = this.add.graphics().setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 3));
    g.clear();
    if (!this.hudSlotItems || !this.isInActiveRun()) return;
    const st = this.player?.getData('stats');
    const size = HUD_SLOTS.size;
    this.hudSlotItems.forEach(it => {
      if (!it.weaponId) return;
      const w = WEAPON_BY_ID.get(it.weaponId);
      if (!w || typeof w.hudCooldown !== 'function') return;
      const k = w.hudCooldown(this, st);
      if (!(k > 0)) return;
      const h = Math.round(size * k);
      g.fillStyle(0x000000, 0.62);
      g.fillRect(it.sx, it.sy, size, h);
      g.fillStyle(0xf59e0b, 0.9);
      g.fillRect(it.sx, it.sy + h, size, 1); // línea del nivel de carga
    });
  },

  redrawHudSlots(st, show) {
    const g = this.hudSlotGraphics;
    g.clear();
    this.hudReadySlots = [];
    if (!show) {
      this.hudSlotItems.forEach(it => { it.icon.setVisible(false); it.iconImg.setVisible(false); it.level.setVisible(false); });
      return;
    }

    const weapons = (st.weaponOrder || []).map(id => getWeaponSlotInfo(id, st));
    const passives = (st.passiveOrder || []).map(id => getPassiveSlotInfo(id, st));
    let wi = 0;
    let pi = 0;
    const size = HUD_SLOTS.size;
    this.hudSlotItems.forEach(it => {
      const info = it.kind === 'weapon' ? weapons[wi++] : passives[pi++];
      // Arma de este hueco (para el indicador de espera: drawHudSlotPulse)
      it.weaponId = it.kind === 'weapon' && info ? info.id : null;
      const colors = SLOT_COLORS[it.kind];
      // Sombra + fondo
      g.fillStyle(0x000000, 0.55);
      g.fillRect(it.sx + 1, it.sy + 1, size, size);
      g.fillStyle(info ? colors.fill : 0x0b0f17, info ? 0.92 : 0.6);
      g.fillRect(it.sx, it.sy, size, size);
      if (info) {
        if (info.evolved) {
          g.fillStyle(SLOT_COLORS.evolved.fill, 0.95);
          g.fillRect(it.sx, it.sy, size, size);
        }
        const border = info.evolved ? SLOT_COLORS.evolved.border : (info.maxed ? SLOT_COLORS.maxed : colors.border);
        if (info.ready) this.hudReadySlots.push(it);
        g.lineStyle(1, 0x000000, 1);
        g.strokeRect(it.sx - 0.5, it.sy - 0.5, size + 1, size + 1);
        g.lineStyle(1, border, 1);
        g.strokeRect(it.sx + 0.5, it.sy + 0.5, size - 1, size - 1);
        // Brillo arriba a la izquierda (pixel art)
        g.fillStyle(0xffffff, 0.18);
        g.fillRect(it.sx + 1, it.sy + 1, size - 2, 1);
        if (info.iconKey && this.hasValidTexture(info.iconKey)) {
          it.iconImg.setTexture(info.iconKey).setDisplaySize(16, 16).setVisible(true);
          it.icon.setVisible(false);
        } else {
          it.icon.setText(info.icon).setColor(info.iconColor || '#ffffff').setVisible(true);
          it.iconImg.setVisible(false);
        }
        const label = info.evolved ? 'EVO' : (info.maxed ? 'MAX' : String(info.level));
        const labelColor = info.evolved ? '#e9d5ff' : (info.maxed ? '#facc15' : '#ffffff');
        it.level.setText(label).setColor(labelColor).setVisible(true);
      } else {
        // Hueco vacío: marco gris apagado
        g.lineStyle(1, 0x334155, 0.9);
        g.strokeRect(it.sx + 0.5, it.sy + 0.5, size - 1, size - 1);
        it.icon.setVisible(false);
        it.iconImg.setVisible(false);
        it.level.setVisible(false);
      }
    });
  },

  // Placa del panel en pixel art: metal oscuro con degradado tramado, bisel, líneas de escaneo,
  // remaches, huecos hundidos para las dos barras y una franja de peligro amarilla y negra abajo.
  createHudPanelPlate() {
    const KEY = 'hud_panel_plate';
    const { w: W, h: H } = HUD_PANEL;
    if (!this.textures.exists(KEY)) {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const px = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
      const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
      const ramp = ['#2b3a52', '#253247', '#1e293b', '#19222f', '#141b26', '#10161f'];

      // Fondo: degradado vertical tramado + líneas de escaneo cada 2 filas
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const t = y / (H - 1);
          const idx = Math.round(t * (ramp.length - 1) + (bayer[y & 3][x & 3] / 16 - 0.5) * 0.9);
          px(x, y, 1, 1, ramp[Math.max(0, Math.min(ramp.length - 1, idx))]);
        }
        if (y % 2 === 1) { ctx.globalAlpha = 0.18; px(0, y, W, 1, '#000000'); ctx.globalAlpha = 1; }
      }

      // Contorno oscuro con esquinas recortadas y bisel (luz arriba/izquierda, sombra abajo/derecha)
      px(1, 0, W - 2, 1, '#04060a'); px(1, H - 1, W - 2, 1, '#04060a');
      px(0, 1, 1, H - 2, '#04060a'); px(W - 1, 1, 1, H - 2, '#04060a');
      px(2, 1, W - 4, 1, '#64748b'); px(1, 2, 1, H - 4, '#475569');
      px(2, H - 2, W - 4, 1, '#0b0f17'); px(W - 2, 2, 1, H - 4, '#0b0f17');
      // Filete dorado bajo el bisel superior
      px(3, 2, W - 6, 1, '#a16207');
      ctx.clearRect(0, 0, 1, 1); ctx.clearRect(W - 1, 0, 1, 1);
      ctx.clearRect(0, H - 1, 1, 1); ctx.clearRect(W - 1, H - 1, 1, 1);

      // Remaches a la derecha
      [[W - 6, 5], [W - 6, H - 11]].forEach(([rx, ry]) => {
        px(rx, ry, 3, 3, '#0b0f17');
        px(rx, ry, 2, 2, '#94a3b8');
        px(rx, ry, 1, 1, '#e2e8f0');
      });

      // Huecos hundidos para las barras (bisel invertido: sombra arriba/izquierda, luz abajo/derecha)
      const bx = HUD_BAR.x - HUD_PANEL.x;
      [HUD_BAR.hpY, HUD_BAR.xpY].forEach(by0 => {
        const by = by0 - HUD_PANEL.y;
        const bw = HUD_BAR.w + 2;
        const bh = HUD_BAR.h;
        px(bx - 1, by - 1, bw + 2, bh + 2, '#04060a');
        px(bx, by, bw, bh, '#070a10');
        px(bx, by, bw, 1, '#020305');
        px(bx, by, 1, bh, '#020305');
        px(bx, by + bh - 1, bw, 1, '#334155');
        px(bx + bw - 1, by, 1, bh, '#334155');
      });

      // Franja de peligro (amarillo/negro en diagonal) en la parte de abajo, bajo las barras
      const sy = HUD_BAR.xpY - HUD_PANEL.y + HUD_BAR.h + 2;
      const sh = 3;
      for (let y = 0; y < sh; y++) {
        for (let x = bx; x < bx + HUD_BAR.w + 2; x++) {
          px(x, sy + y, 1, 1, ((x + y) >> 2) % 2 === 0 ? '#eab308' : '#111827');
        }
      }
      px(bx, sy + sh, HUD_BAR.w + 2, 1, '#04060a');

      this.textures.addCanvas(KEY, c);
    }
    this.hudPanelPlate = this.add.image(HUD_PANEL.x, HUD_PANEL.y, KEY)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(HUD_BASE_DEPTH - 1);
  },

  // Relleno de una barra del HUD: franjas de color, muescas cada HUD_BAR_SEGMENT px y brillo del borde.
  drawHudBarFill(g, y, fillW, rows, notchColor) {
    const x = HUD_BAR.x + 1;
    for (let r = 0; r < rows.length; r++) {
      g.fillStyle(rows[r], 1);
      g.fillRect(x, y + 1 + r, fillW, 1);
    }
    g.fillStyle(notchColor, 0.5);
    for (let nx = x + HUD_BAR_SEGMENT; nx < x + fillW; nx += HUD_BAR_SEGMENT) {
      g.fillRect(nx, y + 2, 1, rows.length - 2);
    }
    if (fillW < HUD_BAR.w) {
      g.fillStyle(0xffffff, 0.75);
      g.fillRect(x + fillW - 1, y + 1, 1, rows.length);
    }
  },

  // Marco del retrato (48x48, de x/y 7 a 55): halo esmeralda que late por detrás, marco dorado
  // con filete esmeralda por dentro y una gema esmeralda engastada en cada esquina.
  createHudPortraitFrame() {
    const L = 7, T = 7, S = 48; // posición y tamaño del retrato
    const R = L + S, B = T + S;

    // Halo azul fino (por detrás del retrato, asoma 1-2 px alrededor del marco)
    const glow = this.add.graphics().setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 0.5);
    glow.lineStyle(3, 0x3b82f6, 0.3);
    glow.strokeRect(L - 5, T - 5, S + 10, S + 10);
    glow.lineStyle(1, 0x7dd3fc, 0.9);
    glow.strokeRect(L - 4.5, T - 4.5, S + 9, S + 9);
    this.hudPortraitGlow = glow;
    this.tweens.add({
      targets: glow,
      alpha: { from: 0.35, to: 1 },
      duration: 1100,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1
    });

    // Marco pixel-art: textura de 56x56 (4 px por fuera del retrato) generada una sola vez.
    const FRAME_KEY = 'hud_portrait_frame';
    const W = S + 8;
    if (!this.textures.exists(FRAME_KEY)) {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = W;
      const ctx = c.getContext('2d');
      // Rampa dorada de claro a oscuro. El degradado va en diagonal (arriba-izquierda claro,
      // abajo-derecha oscuro) y entre tono y tono se mezcla con tramado Bayer 4x4, como en pixel art.
      const ramp = ['#fffbe0', '#fef08a', '#fde047', '#facc15', '#eab308', '#ca8a04', '#a16207', '#854d0e'];
      const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
      for (let y = 0; y < W; y++) {
        for (let x = 0; x < W; x++) {
          const ring = Math.min(x, y, W - 1 - x, W - 1 - y); // 0 = borde exterior, 3 = pegado al retrato
          if (ring > 3) continue;
          if (ring === 0) {
            // Contorno oscuro; las 4 esquinas se dejan vacías para redondear un poco
            if ((x === 0 || x === W - 1) && (y === 0 || y === W - 1)) continue;
            ctx.fillStyle = '#1c1206';
          } else {
            const t = (x + y) / (2 * (W - 1));
            // Biselado: la banda exterior es más clara y la interior más oscura
            const bevel = ring === 1 ? -1.2 : (ring === 3 ? 1.1 : 0);
            const dither = (bayer[y & 3][x & 3] / 16 - 0.5) * 1.1;
            const idx = Math.round(t * (ramp.length - 1) + bevel + dither);
            ctx.fillStyle = ramp[Math.max(0, Math.min(ramp.length - 1, idx))];
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
      this.textures.addCanvas(FRAME_KEY, c);
    }
    this.hudPortraitFrame = this.add.image(L - 4, T - 4, FRAME_KEY)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(HUD_BASE_DEPTH + 1.5);

    // Destello: un brillo de 5 px recorre el marco en sentido horario cada ~3,5 s.
    const glint = this.add.graphics().setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 1.6);
    this.hudPortraitGlint = glint;
    const x0 = L - 2.5, y0 = T - 2.5, side = S + 5; // recorrido por la banda central del marco
    const pointAt = (d) => {
      d = ((d % (side * 4)) + side * 4) % (side * 4);
      if (d < side) return [x0 + d, y0];
      if (d < side * 2) return [x0 + side, y0 + (d - side)];
      if (d < side * 3) return [x0 + side - (d - side * 2), y0 + side];
      return [x0, y0 + side - (d - side * 3)];
    };
    this.tweens.addCounter({
      from: 0,
      to: side * 4,
      duration: 1400,
      repeatDelay: 2100,
      repeat: -1,
      onUpdate: (tw) => {
        glint.clear();
        const d = tw.getValue();
        if (d >= side * 4 - 0.5) return; // al terminar la vuelta no se queda ningún punto durante la pausa
        for (let k = 0; k < 5; k++) {
          const [gx, gy] = pointAt(d - k * 1.6);
          glint.fillStyle(0xffffff, 0.95 - k * 0.18);
          glint.fillRect(Math.round(gx - 1), Math.round(gy - 1), 2, 2);
        }
      },
      onRepeat: () => glint.clear()
    });
  },

  // Barra del personaje (Frenesí o ¡ASSEMBLE!): se llena con las bajas; el Frenesí activo se vacía
  // con el tiempo y late. fz.kind elige textos y colores (CHARACTER_BARS); fz.flash: parpadeo blanco.
  drawFrenzyBar(g, fz, now) {
    if (!this.hudFrenzyText) {
      this.hudFrenzyText = this.add.text(10, FRENZY_BAR.y - 3, 'FRENESÍ', {
        fontFamily: '"Chakra Petch", "Press Start 2P", monospace',
        fontStyle: 'bold',
        fontSize: '10px',
        color: '#fca5a5',
        stroke: '#000000',
        strokeThickness: 3,
        resolution: getDpr()
      }).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 2);
    }
    this.hudFrenzyText.setVisible(Boolean(fz));
    if (!fz) return;
    const look = CHARACTER_BARS[fz.kind] || CHARACTER_BARS.frenzy;
    if (this.hudFrenzyText.text !== look.label) this.hudFrenzyText.setText(look.label);
    const { x, y, w, h } = FRENZY_BAR;
    g.fillStyle(0x000000, 0.75);
    g.fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle(look.bg, 1);
    g.fillRect(x, y, w, h);
    if (fz.flash) {
      // Recién disparado (¡ASSEMBLE!): la barra entera en blanco un momento.
      g.fillStyle(0xffffff, 0.9);
      g.fillRect(x, y, w, h);
      this.hudFrenzyText.setColor(look.textActive);
      return;
    }
    const fillW = Math.round(w * Math.max(0, Math.min(1, fz.ratio)));
    const pulse = fz.active ? 0.75 + 0.25 * Math.sin(now * 0.02) : (fz.ratio >= 0.85 ? 0.8 + 0.2 * Math.sin(now * 0.012) : 1);
    for (let r = 0; r < h; r++) {
      g.fillStyle(look.rows[Math.min(look.rows.length - 1, r)], fz.active ? pulse : 0.85 * pulse);
      g.fillRect(x, y + r, fillW, 1);
    }
    // Muescas cada 16 px
    g.fillStyle(0x000000, 0.35);
    for (let nx = x + 16; nx < x + fillW; nx += 16) g.fillRect(nx, y, 1, h);
    if (fz.active) {
      g.lineStyle(1, look.border, 0.5 + 0.5 * Math.sin(now * 0.02));
      g.strokeRect(x - 2, y - 2, w + 4, h + 4);
    }
    this.hudFrenzyText.setColor(fz.active ? look.textActive : look.text);
  },

  updateHUD() {
    const st = this.player.getData('stats');
    const g = this.hudGraphics;
    g.clear();

    const now = this.time.now;
    const dt = Math.min(0.1, Math.max(0, (now - (this.hudLastTime || now)) / 1000));
    this.hudLastTime = now;
    const barX = HUD_BAR.x + 1;

    // --- Vida ---
    const hpRatio = Math.max(0, Math.min(1, st.hp / st.maxHp));
    const hpFillW = Math.round(HUD_BAR.w * hpRatio);
    // Estela de daño: al perder vida queda una franja clara que se va vaciando poco a poco.
    if (this.hudHpTrail == null || hpRatio >= this.hudHpTrail) {
      this.hudHpTrail = hpRatio;
    } else {
      this.hudHpTrail = Math.max(hpRatio, this.hudHpTrail - dt * 0.45);
    }
    const trailW = Math.round(HUD_BAR.w * this.hudHpTrail);
    if (trailW > hpFillW) {
      g.fillStyle(0xfde68a, 0.9);
      g.fillRect(barX + hpFillW, HUD_BAR.hpY + 1, trailW - hpFillW, HP_ROWS.length);
    }
    if (hpFillW > 0) this.drawHudBarFill(g, HUD_BAR.hpY, hpFillW, HP_ROWS, 0x450a0a);
    // Poca vida (<30 %): el hueco de la barra late en rojo.
    if (hpRatio > 0 && hpRatio < 0.3) {
      const a = 0.45 + 0.45 * Math.sin(now * 0.012);
      g.lineStyle(2, 0xef4444, a);
      g.strokeRect(HUD_BAR.x - 1, HUD_BAR.hpY - 1, HUD_BAR.w + 4, HUD_BAR.h + 2);
    }

    // --- Experiencia ---
    const xpRatio = Math.max(0, Math.min(1, st.xp / st.xpToNext));
    const xpFillW = Math.min(HUD_BAR.w, Math.round(HUD_BAR.w * xpRatio));
    if (xpFillW > 0) {
      this.drawHudBarFill(g, HUD_BAR.xpY, xpFillW, XP_ROWS, 0x172554);
      // Destello que recorre la barra de XP cada ~2,2 s (franja inclinada de 4 px).
      const period = 2200;
      const sweep = ((now % period) / period) * (HUD_BAR.w + 40) - 20;
      for (let r = 0; r < XP_ROWS.length; r++) {
        const sx = Math.round(sweep + (XP_ROWS.length - r));
        const x0 = Math.max(barX, barX + sx);
        const x1 = Math.min(barX + xpFillW, barX + sx + 4);
        if (x1 > x0) {
          g.fillStyle(0xffffff, 0.45);
          g.fillRect(x0, HUD_BAR.xpY + 1 + r, x1 - x0, 1);
        }
      }
    }

    // --- Frenesí o ¡ASSEMBLE! (personajes con frenzy / assemble en data/characters.js) ---
    // Barra fina bajo el panel; lo que va debajo (bajas, chatarra...) baja FRENZY_ROW px.
    const fz = this.isInActiveRun() ? (this.getFrenzyHudState(st) || this.getAssembleHudState()) : null;
    const yo = fz ? FRENZY_ROW : 0;
    this.drawFrenzyBar(g, fz, now);

    this.hudLevelText.setText(`NV.${st.level}`);
    this.hudHpText.setText(`${Math.ceil(st.hp)}/${st.maxHp}`);
    this.hudXpText.setText(`XP ${st.xp}/${st.xpToNext}`);

    this.hudTimeText.setPosition(this.scale.width / 2, 10).setText(`${formatTime(this.elapsedTime)} / ${formatTime(this.shift ? this.shift.bossAt : 720)}`);
    this.updateOvertimeHud();
    this.hudKillsText.setPosition(10, 62 + yo).setText(`BAJAS: ${this.kills}`);
    if (this.hudChapaIcon) this.hudChapaIcon.setPosition(18, 87 + yo);
    if (this.hudChapaText) this.hudChapaText.setPosition(30, 80 + yo).setText(`${this.runChapasCollected || 0}`);
    if (this.hudReviveText && this.hudReviveText.y !== 101 + yo) {
      this.hudReviveText.setY(101 + yo);
      if (this.hudReviveIcon) this.hudReviveIcon.setY(108 + yo);
    }
    if (this.hudReviveText) {
      const revives = st.revives || 0;
      const showRevives = revives > 0 && this.isInActiveRun();
      if (this.hudReviveText.visible !== showRevives) this.hudReviveText.setVisible(showRevives);
      if (this.hudReviveIcon && this.hudReviveIcon.visible !== showRevives) this.hudReviveIcon.setVisible(showRevives);
      if (showRevives && this.hudReviveText.text !== `x${revives}`) this.hudReviveText.setText(`x${revives}`);
    }

    if (this.hudZdrinkText) {
      const left = st.zdrinkTimer || 0;
      const show = left > 0 && this.isInActiveRun();
      if (this.hudZdrinkText.visible !== show) this.hudZdrinkText.setVisible(show);
      if (this.hudZdrinkIcon.visible !== show) this.hudZdrinkIcon.setVisible(show);
      if (show) {
        const rowY = (this.hudReviveText && this.hudReviveText.visible ? 122 : 101) + yo;
        const label = `ZDRINK ${Math.ceil(left)}s`;
        if (this.hudZdrinkText.text !== label) this.hudZdrinkText.setText(label);
        if (this.hudZdrinkText.y !== rowY) {
          this.hudZdrinkText.setY(rowY);
          this.hudZdrinkIcon.setY(rowY + 7);
        }
        // Parpadea los últimos 3 segundos
        const blink = left < 3 && Math.floor(left * 6) % 2 === 0;
        this.hudZdrinkText.setAlpha(blink ? 0.35 : 1);
        this.hudZdrinkIcon.setAlpha(blink ? 0.35 : 1);
      }
    }

    if (this.hudSpecialistText) {
      const mult = this._specialistMult || 1;
      const show = mult > 1 && this.isInActiveRun();
      if (this.hudSpecialistText.visible !== show) this.hudSpecialistText.setVisible(show);
      if (show) {
        const text = `🎯 ESPECIALISTA +${Math.round((mult - 1) * 100)} % DAÑO`;
        if (this.hudSpecialistText.text !== text) this.hudSpecialistText.setText(text);
        let rowY = 101 + yo;
        if (this.hudReviveText && this.hudReviveText.visible) rowY += 21;
        if (this.hudZdrinkText && this.hudZdrinkText.visible) rowY += 21;
        if (this.hudSpecialistText.y !== rowY) this.hudSpecialistText.setY(rowY);
      }
    }

    // 📞 Premio de la llamada de Alfonsillo (systems/eventCall.js), debajo del Especialista.
    if (this.hudCallText) {
      const cb = this.isInActiveRun() ? this.getCallBuffHud() : null;
      const show = Boolean(cb);
      if (this.hudCallText.visible !== show) this.hudCallText.setVisible(show);
      if (show) {
        if (this.hudCallText.text !== cb.label) this.hudCallText.setText(cb.label);
        const col = cb.bad ? '#f87171' : '#4ade80'; // castigo en rojo
        if (this.hudCallText.style.color !== col) this.hudCallText.setColor(col);
        let rowY = 101 + yo;
        if (this.hudReviveText && this.hudReviveText.visible) rowY += 21;
        if (this.hudZdrinkText && this.hudZdrinkText.visible) rowY += 21;
        if (this.hudSpecialistText && this.hudSpecialistText.visible) rowY += 18;
        if (this.hudCallText.y !== rowY) this.hudCallText.setY(rowY);
        // Parpadea los últimos 5 segundos
        this.hudCallText.setAlpha(cb.left < 5 && Math.floor(cb.left * 6) % 2 === 0 ? 0.35 : 1);
      }
    }

    if (this.hudCraBonusText) {
      const bonuses = st.craBonuses || [];
      const show = bonuses.length > 0 && this.isInActiveRun();
      if (this.hudCraBonusText.visible !== show) this.hudCraBonusText.setVisible(show);
      if (show) {
        const text = `BONUS CRA: ${bonuses.join(' ')}`;
        if (this.hudCraBonusText.text !== text) this.hudCraBonusText.setText(text);
        let rowY = 101 + yo;
        if (this.hudReviveText && this.hudReviveText.visible) rowY += 21;
        if (this.hudZdrinkText && this.hudZdrinkText.visible) rowY += 21;
        if (this.hudSpecialistText && this.hudSpecialistText.visible) rowY += 18;
        if (this.hudCallText && this.hudCallText.visible) rowY += 18;
        if (this.hudCraBonusText.y !== rowY) this.hudCraBonusText.setY(rowY);
      }
    }

    if (this.hudPartesText) {
      const partes = st.partes || {};
      const ids = Object.keys(partes).filter(id => partes[id] > 0 && PARTES[id]);
      const show = ids.length > 0 && this.isInActiveRun();
      if (this.hudPartesText.visible !== show) this.hudPartesText.setVisible(show);
      if (show) {
        const text = ids.map(id => `${PARTES[id].icon} PARTE · ${PARTES[id].short} ${Math.ceil(partes[id])}s`).join('\n');
        if (this.hudPartesText.text !== text) this.hudPartesText.setText(text);
        let rowY = 101 + yo;
        if (this.hudReviveText && this.hudReviveText.visible) rowY += 21;
        if (this.hudZdrinkText && this.hudZdrinkText.visible) rowY += 21;
        if (this.hudSpecialistText && this.hudSpecialistText.visible) rowY += 18;
        if (this.hudCallText && this.hudCallText.visible) rowY += 18;
        if (this.hudCraBonusText && this.hudCraBonusText.visible) rowY += 18;
        if (this.hudPartesText.y !== rowY) this.hudPartesText.setY(rowY);
      }
    }

    this.updateHudSlots(st);
    this.updateBossHUD();
    this.updatePortalArrowHUD();

    this.joyGraphics.clear();
    if (this.joystick.active) {
      const sx = this.joystick.startX;
      const sy = this.joystick.startY;
      const cx = sx + this.joystick.knobX;
      const cy = sy + this.joystick.knobY;
      this.joyGraphics.lineStyle(2, 0xfacc15, 0.5);
      this.joyGraphics.strokeCircle(sx, sy, this.joystick.maxR);
      this.joyGraphics.fillStyle(0xfacc15, 0.8);
      this.joyGraphics.fillCircle(cx, cy, 8);
    }
  },

  getActiveBossForHUD() {
    if (this.lastHitBossSprite && this.lastHitBossSprite.active) {
      const lastData = this.lastHitBossSprite.getData('enemy');
      if (lastData && lastData.isBoss && lastData.hp > 0) {
        return lastData;
      }
    }

    // Se llama en cada frame: se busca el primer jefe vivo sin crear arrays nuevos.
    const children = this.enemies.getChildren();
    for (let i = 0; i < children.length; i++) {
      const e = children[i];
      if (!e.active) continue;
      const d = e.getData('enemy');
      if (d && d.isBoss && d.hp > 0) {
        this.lastHitBossSprite = e;
        return d;
      }
    }

    this.lastHitBossSprite = null;
    return null;
  },

  updateBossHUD() {
    if (!this.bossHudGraphics) return;
    const g = this.bossHudGraphics;
    g.clear();

    const bossData = this.isInActiveRun() ? this.getActiveBossForHUD() : null;
    // Jefes en pareja (systems/shiftBosses.js, duo): si la pareja sigue viva, su barra va encima.
    const partner = bossData?.duoPartner;
    const partnerData = partner && partner.active ? partner.getData('enemy') : null;
    const second = partnerData && partnerData.hp > 0 ? partnerData : null;

    if (!bossData) {
      this.bossHudNameText.setVisible(false);
      this.bossHudHpText.setVisible(false);
      this.bossHud2NameText?.setVisible(false);
      this.bossHud2HpText?.setVisible(false);
      this.updateBossSpeech(null);
      return;
    }

    const barH = 16;
    const barY = this.scale.height - 30;
    // En pareja, orden fijo (duoIndex): la del que salió primero, abajo.
    const [low, high] = second && (bossData.duoIndex || 0) > (second.duoIndex || 0) ? [second, bossData] : [bossData, second];
    this.drawBossHudBar(g, low, barY, barH, this.bossHudNameText, this.bossHudHpText);
    let topY = barY;
    if (high && this.bossHud2NameText) {
      topY = barY - 40;
      this.drawBossHudBar(g, high, topY, barH, this.bossHud2NameText, this.bossHud2HpText);
    } else {
      this.bossHud2NameText?.setVisible(false);
      this.bossHud2HpText?.setVisible(false);
    }
    // Bocadillo de lo que dice el jefe (systems/bossSpeech.js), encima de la barra.
    this.updateBossSpeech(topY);
  },

  // Una barra de vida de jefe (con su nombre encima y la vida dentro). Con el aura encendida
  // (eData.auraColor: dúo final), el marco va de ese color.
  drawBossHudBar(g, bossData, barY, barH, nameText, hpText) {
    const barW = Math.min(440, this.scale.width - 60);
    const barX = Math.round((this.scale.width - barW) / 2);
    const pct = Math.max(0, Math.min(1, bossData.hp / bossData.maxHp));
    const enraged = bossData.empowered;

    g.fillStyle(0x090d14, 0.92);
    g.fillRect(barX - 3, barY - 3, barW + 6, barH + 6);
    g.lineStyle(enraged ? 2.5 : 1.5, enraged ? (bossData.auraColor ?? 0xc084fc) : 0xc084fc, 1);
    g.strokeRect(barX - 3, barY - 3, barW + 6, barH + 6);

    g.fillStyle(0x3b0764, 1);
    g.fillRect(barX, barY, barW, barH);
    // Vida: morada hasta el 50 %; de ahí a la izquierda se va volviendo roja en escalones pixelados
    // (cada bloque de BOSS_BAR_BLOCK px con su color; el borde de cada bloque, tramado con el anterior).
    const fillW = Math.round(barW * pct);
    const half = barW / 2;
    const B = BOSS_BAR_BLOCK;
    for (let x = 0; x < fillW; x += B) {
      const w = Math.min(B, fillW - x);
      if (x >= half) {
        g.fillStyle(BOSS_BAR_PURPLE, 1);
        g.fillRect(barX + x, barY, w, barH);
        continue;
      }
      const k = 1 - (x + B / 2) / half; // 0 junto al 50 %, 1 en el extremo izquierdo
      const step = Math.min(BOSS_BAR_STEPS - 1, Math.floor(k * BOSS_BAR_STEPS));
      g.fillStyle(bossBarColor(step), 1);
      g.fillRect(barX + x, barY, w, barH);
      // Tramado: la columna derecha del bloque, a cuadros con el color del escalón siguiente (más morado).
      if (step > 0 && w >= 2) {
        g.fillStyle(bossBarColor(step - 1), 1);
        for (let y = 0; y < barH; y += 4) g.fillRect(barX + x + w - 2, barY + y, 2, 2);
      }
    }

    g.fillStyle(0xffffff, 0.22);
    g.fillRect(barX, barY, fillW, 4);

    // Marca del 50 % (ahí empieza la fase 2): blanca y, ya en la fase 2, roja.
    const phase2 = bossData.hp <= bossData.maxHp * 0.5;
    g.fillStyle(phase2 ? 0xef4444 : 0xffffff, 0.95);
    g.fillRect(barX + Math.round(half) - 1, barY - 3, 2, barH + 6);

    nameText
      .setPosition(this.scale.width / 2, barY - 5)
      .setText(bossData.name || 'JEFE PERIMETRAL')
      .setVisible(true);

    hpText
      .setPosition(this.scale.width / 2, barY + barH / 2)
      .setText(`${Math.ceil(bossData.hp)} / ${bossData.maxHp}`)
      .setVisible(true);
  },

  // Objetivo al que apunta la brújula: cofre de jefe > puerta de salida > portal.
  // Devuelve { x, y, color, halfH } (halfH: media altura del dibujo, para poner la flecha encima).
  getCompassTarget() {
    if (this.gems) {
      const gems = this.gems.getChildren();
      for (let i = 0; i < gems.length; i++) {
        const gm = gems[i];
        if (!gm || !gm.active) continue;
        const gd = gm.getData('gem');
        if (gd && gd.type === 'boss_chest') {
          return { x: gm.x, y: gm.y, color: 0xfacc15, halfH: gm.displayHeight / 2 };
        }
      }
    }
    if (this.levelCleared && this.exitDoorPos && this.exitDoorSprite && this.exitDoorSprite.active) {
      return { x: this.exitDoorSprite.x, y: this.exitDoorSprite.y, color: 0xfacc15, halfH: this.exitDoorSprite.displayHeight / 2 };
    }
    // Finca (turno de noche): mientras "la puerta roja te está llamando" (systems/run.js, doorCall),
    // flecha ROJA a la caseta. Cuando salen los jefes ya no hace falta: van a por ti.
    const shed = this.forestShed;
    if (this.doorCall && shed && shed.sprite?.active && !this.levelCleared && !this.inCraDimension) {
      return { x: shed.doorX, y: shed.doorY - 60, color: 0xef4444, halfH: 60 };
    }
    const portal = this.dimensionPortalSprite;
    if (this.dimensionPortalSpawned && portal && portal.active && portal.visible) {
      // + 18: la flecha va por encima de la cuenta atrás del portal, no encima de ella.
      return { x: portal.x, y: portal.y, color: 0x38bdf8, halfH: portal.displayHeight / 2 + 18 };
    }
    return null;
  },

  // Brújula: si el objetivo está fuera de la pantalla, una flecha pixel art en el borde, colocada
  // EXACTAMENTE sobre la línea que va del jugador al objetivo y apuntando a él. Si está en pantalla,
  // la flecha se pone encima del objetivo apuntando hacia abajo y dando saltitos.
  // (Antes la flecha iba en una elipse fija alrededor del centro: no quedaba sobre esa línea, y si el
  // objetivo estaba cerca podía quedar incluso más lejos que él, así que señalaba a otro sitio.)
  updatePortalArrowHUD() {
    if (this.portalArrowGraphics) this.portalArrowGraphics.clear();
    if (!this.hudArrow) {
      this.hudArrow = this.add.image(0, 0, 'hud_arrow')
        .setScrollFactor(0)
        .setDepth(HUD_BASE_DEPTH + 4)
        .setVisible(false);
    }
    const arrow = this.hudArrow;

    const target = this.gameState === 'PLAYING' && !this.inCraDimension ? this.getCompassTarget() : null;
    if (!target) {
      arrow.setVisible(false);
      return;
    }

    const cam = this.cameras.main;
    const view = cam.worldView;
    const W = cam.width;
    const H = cam.height;
    // Posiciones en pantalla (la cámara no tiene zoom: pantalla = mundo - esquina de la vista).
    const tx = target.x - view.x;
    const ty = target.y - view.y;
    const ox = this.player.x - view.x;
    const oy = this.player.y - view.y;
    const t = (this.time.now || 0) / 1000;
    const bob = Math.sin(t * 7) * 3;

    arrow.setVisible(true).setTint(target.color);

    // Márgenes: el panel de vida y el reloj arriba, la barra del jefe abajo.
    const M = { left: 26, right: 26, top: 64, bottom: 52 };
    const onScreen = tx >= M.left && tx <= W - M.right && ty >= M.top && ty <= H - M.bottom;

    if (onScreen) {
      // Encima del dibujo, apuntando hacia abajo.
      arrow
        .setRotation(Math.PI / 2)
        .setScale(1)
        .setPosition(Math.round(tx), Math.round(ty - target.halfH - 14 + bob));
      return;
    }

    // Punto donde la línea jugador -> objetivo corta el rectángulo de la pantalla (con márgenes).
    const dx = tx - ox;
    const dy = ty - oy;
    let k = 1;
    if (dx > 0) k = Math.min(k, (W - M.right - ox) / dx);
    else if (dx < 0) k = Math.min(k, (M.left - ox) / dx);
    if (dy > 0) k = Math.min(k, (H - M.bottom - oy) / dy);
    else if (dy < 0) k = Math.min(k, (M.top - oy) / dy);
    k = Math.max(0, k);
    const angle = Math.atan2(dy, dx);
    // Saltito en la dirección a la que apunta, y un pulso de tamaño.
    const ax = ox + dx * k + Math.cos(angle) * bob;
    const ay = oy + dy * k + Math.sin(angle) * bob;
    arrow
      .setRotation(angle)
      .setScale(1.25 + Math.max(0, Math.sin(t * 7)) * 0.15)
      .setPosition(Math.round(ax), Math.round(ay));
  },

  // ---------------------------------------------------------------------------
  // TEXTOS FLOTANTES ("18", "-7", "+1 CHATARRA", "¡SIN SEÑAL!"...)
  //
  // Antes cada llamada creaba un Phaser.Text nuevo (canvas propio + textura nueva en la GPU)
  // y lo destruía a los 650 ms: en hordas eran cientos por segundo y en móvil ralentizaba mucho.
  // Ahora:
  //   1. Cada combinación texto+color se dibuja UNA vez con un Text "sello" y se guarda como
  //      textura (caché limitada; se descartan primero las menos usadas recientemente).
  //   2. Se muestran con Images reutilizables (pool) que se animan a mano, sin crear tweens.
  //   3. Los números de daño tienen un tope en pantalla; si se supera, se recicla el más antiguo.
  //      Los mensajes (jefes, portal, cofres…) nunca se reciclan.
  // El aspecto y la animación son los mismos: 11px negrita con contorno, sube 24 px y se
  // desvanece en 650 ms.
  // ---------------------------------------------------------------------------

  addFloatingText(x, y, text, color) {
    this.spawnFloatingLabel(x, y, text, color, false);
  },

  // Igual que addFloatingText pero para números de daño: cuenta para el tope en pantalla.
  addDamageNumber(x, y, text, color) {
    this.spawnFloatingLabel(x, y, text, color, true);
  },

  initFloatingLabels() {
    this.floatingLabelCache = new Map(); // clave -> { texKey, w, h, uses }
    this.floatingLabelActive = [];       // { img, entry, t, y0, isDamage }
    this.floatingLabelFree = [];         // Images ocultas listas para reutilizar
    this.floatingLabelTexSeq = 0;
    this.floatingLabelFontGen = 0;
    // Si la fuente Chakra Petch termina de cargar después, se regeneran las texturas nuevas con ella.
    if (document.fonts && document.fonts.addEventListener) {
      document.fonts.addEventListener('loadingdone', () => { this.floatingLabelFontGen++; });
    }
    this.floatingLabelStamp = this.add.text(-10000, -10000, '', {
      fontFamily: '"Chakra Petch", sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: getDpr()
    }).setVisible(false).setActive(false);
  },

  getFloatingLabelTexture(text, color) {
    const cache = this.floatingLabelCache;
    const key = `${this.floatingLabelFontGen}|${color}|${text}`;
    let entry = cache.get(key);
    if (entry) {
      // Se mueve al final del Map = usada recientemente.
      cache.delete(key);
      cache.set(key, entry);
      return entry;
    }

    const stamp = this.floatingLabelStamp;
    stamp.setColor(color);
    stamp.setText(String(text));
    const src = stamp.canvas;
    const copy = document.createElement('canvas');
    copy.width = src.width;
    copy.height = src.height;
    copy.getContext('2d').drawImage(src, 0, 0);
    const texKey = `__floatlabel_${this.floatingLabelTexSeq++}`;
    this.textures.addCanvas(texKey, copy);
    entry = { texKey, w: stamp.width, h: stamp.height, uses: 0 };
    cache.set(key, entry);

    // Límite de la caché: se eliminan las texturas más antiguas que no estén en pantalla.
    if (cache.size > FLOATING_LABEL_CACHE_MAX) {
      for (const [k, e] of cache) {
        if (cache.size <= FLOATING_LABEL_CACHE_MAX) break;
        if (e.uses > 0 || e === entry) continue;
        cache.delete(k);
        this.textures.remove(e.texKey);
      }
    }
    return entry;
  },

  // Fuente de mapa de bits para los números de daño (dígitos y "!"), una por color, dibujada con el
  // mismo sello (Chakra Petch 11px negrita con contorno). Antes cada número distinto ("137", "274!")
  // creaba un canvas y una textura nueva en la GPU; con multiplicadores y críticos casi todos eran
  // distintos y en hordas se creaban decenas por segundo. Ahora no se crea ninguna durante la partida.
  getDamageFontKey(color) {
    const key = `__dmgfont_${this.floatingLabelFontGen}_${color}`;
    if (this.cache.bitmapFont.exists(key)) return key;
    const stamp = this.floatingLabelStamp;
    const res = getDpr();
    stamp.setColor(color);
    const glyphs = [];
    let atlasW = 0;
    let atlasH = 0;
    for (const ch of DAMAGE_FONT_CHARS) {
      stamp.setText(ch);
      const src = stamp.canvas;
      const c = document.createElement('canvas');
      c.width = src.width;
      c.height = src.height;
      c.getContext('2d').drawImage(src, 0, 0);
      // Avance: lo que ocupa el carácter en el texto (sin el margen del contorno), en píxeles del lienzo.
      const adv = Math.max(1, Math.round(stamp.context.measureText(ch).width * res));
      glyphs.push({ ch, c, x: atlasW, adv });
      atlasW += c.width + 2;
      atlasH = Math.max(atlasH, c.height);
    }
    const atlas = document.createElement('canvas');
    atlas.width = atlasW;
    atlas.height = atlasH;
    const ag = atlas.getContext('2d');
    glyphs.forEach(gl => ag.drawImage(gl.c, gl.x, 0));
    const texKey = `${key}_tex`;
    if (this.textures.exists(texKey)) this.textures.remove(texKey);
    this.textures.addCanvas(texKey, atlas);
    // Mismo formato que genera Phaser (ParseRetroFont / ParseXMLBitmapFont), con ancho por carácter.
    const data = { retroFont: true, font: key, size: atlasH, lineHeight: atlasH, chars: {} };
    glyphs.forEach(gl => {
      const w = gl.c.width;
      const h = gl.c.height;
      data.chars[gl.ch.charCodeAt(0)] = {
        x: gl.x, y: 0, width: w, height: h,
        centerX: Math.floor(w / 2), centerY: Math.floor(h / 2),
        xOffset: 0, yOffset: 0, xAdvance: gl.adv, data: {}, kerning: {},
        u0: gl.x / atlasW, v0: 1, u1: (gl.x + w) / atlasW, v1: 1 - h / atlasH
      };
    });
    this.cache.bitmapFont.add(key, { data, frame: null, texture: texKey });
    return key;
  },

  // Número de daño: BitmapText reutilizable (pool propio) con la fuente de su color.
  spawnDamageLabel(x, y, text, color) {
    const active = this.floatingLabelActive;
    const fontKey = this.getDamageFontKey(color);
    let item = null;
    let damageCount = 0;
    let oldest = null;
    for (const it of active) {
      if (!it.isDamage) continue;
      damageCount++;
      if (it.isBitmap && (!oldest || it.t > oldest.t)) oldest = it;
    }
    // Tope en pantalla: se recicla el número de daño más antiguo (el que más se ha desvanecido).
    if (damageCount >= MAX_DAMAGE_NUMBERS && oldest) item = oldest;
    if (!item) {
      if (!this.damageLabelFree) this.damageLabelFree = [];
      const bt = this.damageLabelFree.pop() ||
        this.add.bitmapText(0, 0, fontKey, '').setOrigin(0.5).setScale(1 / getDpr());
      item = { img: bt, entry: null, t: 0, y0: 0, isDamage: true, isBitmap: true };
      active.push(item);
    }
    const bt = item.img;
    if (bt.font !== fontKey) bt.setFont(fontKey).setText('');
    // Animación (updateFloatingLabels → animateDamageLabel): 'pop' al aparecer, sube con frenada y se
    // desvía un poco hacia un lado. Los críticos (acaban en '!') son más grandes y tiemblan al salir.
    const crit = String(text).endsWith('!');
    item.t = 0;
    item.y0 = y;
    item.x0 = x;
    item.drift = (Math.random() * 2 - 1) * DAMAGE_ANIM.drift;
    item.crit = crit;
    item.baseScale = (crit ? DAMAGE_ANIM.critScale : 1) / getDpr();
    item.duration = crit ? DAMAGE_ANIM.critDuration : FLOATING_LABEL_DURATION;
    bt.setText(String(text))
      .setScale(item.baseScale * DAMAGE_ANIM.popFrom)
      .setPosition(x, y)
      .setAlpha(1)
      .setVisible(true)
      .setActive(true)
      .setDepth(getWorldEntityDepth(y, 11000));
  },

  // Un número de daño en su instante it.t (ver DAMAGE_ANIM): pop de escala, subida con frenada, desvío
  // lateral, temblor de los críticos al aparecer y desvanecido al final.
  animateDamageLabel(it, dur) {
    const A = DAMAGE_ANIM;
    const p = Math.min(1, it.t / dur);
    const pop = it.t < A.popTime ? A.popFrom + (1 - A.popFrom) * (it.t / A.popTime) : 1;
    const rise = 1 - (1 - p) * (1 - p);
    const shake = it.crit && it.t < A.shakeTime ? Math.sin(it.t * 95) * A.shakePx * (1 - it.t / A.shakeTime) : 0;
    it.img.setScale(it.baseScale * pop);
    it.img.x = it.x0 + it.drift * rise + shake;
    it.img.y = it.y0 - A.rise * rise;
    it.img.alpha = p < A.fadeFrom ? 1 : 1 - (p - A.fadeFrom) / (1 - A.fadeFrom);
  },

  spawnFloatingLabel(x, y, text, color, isDamage) {
    if (!this.floatingLabelCache) this.initFloatingLabels();
    // Solo dígitos y "!": fuente de mapa de bits. Cualquier otro texto, por la vía de siempre.
    if (isDamage && DAMAGE_FONT_TEXT_RE.test(String(text))) {
      this.spawnDamageLabel(x, y, text, color);
      return;
    }
    const entry = this.getFloatingLabelTexture(text, color);
    const active = this.floatingLabelActive;

    let item = null;
    if (isDamage) {
      let damageCount = 0;
      let oldest = null;
      for (const it of active) {
        if (!it.isDamage) continue;
        damageCount++;
        if (!it.isBitmap && (!oldest || it.t > oldest.t)) oldest = it;
      }
      if (damageCount >= MAX_DAMAGE_NUMBERS && oldest) {
        // Se recicla el número de daño más antiguo (el que más se ha desvanecido).
        oldest.entry.uses--;
        item = oldest;
      }
    }

    if (!item) {
      const img = this.floatingLabelFree.pop() || this.add.image(0, 0, entry.texKey).setOrigin(0.5);
      item = { img, entry: null, t: 0, y0: 0, isDamage };
      active.push(item);
    }

    entry.uses++;
    item.entry = entry;
    item.t = 0;
    item.y0 = y;
    item.isDamage = isDamage;
    item.duration = isDamage ? FLOATING_LABEL_DURATION : getMessageDuration(text);
    item.img
      .setTexture(entry.texKey)
      .setDisplaySize(entry.w, entry.h)
      .setPosition(x, y)
      .setAlpha(1)
      .setVisible(true)
      .setActive(true)
      .setDepth(getWorldEntityDepth(y, 11000));
  },

  // Avanza la animación de todos los textos flotantes (se llama desde update()).
  updateFloatingLabels(dt) {
    const active = this.floatingLabelActive;
    if (!active || active.length === 0) return;
    let write = 0;
    for (let i = 0; i < active.length; i++) {
      const it = active[i];
      it.t += dt;
      const dur = it.duration || FLOATING_LABEL_DURATION;
      if (it.t >= dur) {
        this.releaseFloatingLabel(it);
        continue;
      }
      if (it.isBitmap) {
        this.animateDamageLabel(it, dur);
      } else if (it.isDamage) {
        const p = it.t / dur;
        it.img.y = it.y0 - 24 * p;
        it.img.alpha = 1 - p;
      } else {
        // Sube 24 px con frenada, se queda quieto y se desvanece al final.
        const rise = Math.min(1, it.t / MESSAGE_RISE_TIME);
        it.img.y = it.y0 - 24 * (1 - (1 - rise) * (1 - rise));
        it.img.alpha = Math.min(1, (dur - it.t) / MESSAGE_FADE_TIME);
      }
      active[write++] = it;
    }
    active.length = write;
  },

  releaseFloatingLabel(it) {
    if (it.entry) it.entry.uses--;
    it.entry = null;
    it.img.setVisible(false).setActive(false);
    // Números de daño (BitmapText) y demás textos (Image) tienen cada uno su pool.
    if (it.isBitmap) (this.damageLabelFree || (this.damageLabelFree = [])).push(it.img);
    else this.floatingLabelFree.push(it.img);
  },

  clearFloatingLabels() {
    if (!this.floatingLabelActive) return;
    for (const it of this.floatingLabelActive) this.releaseFloatingLabel(it);
    this.floatingLabelActive.length = 0;
  },

  // Aparece un jefe: señal de aviso (triángulo amarillo con "!") arriba en el centro, debajo del
  // reloj, parpadeando unos segundos. Sustituye a los textos de "¡X HA APARECIDO!".
  showBossWarning() {
    const g = this.bossWarningGraphics;
    if (!g) return;
    this.hideBossWarning();
    g.clear().setPosition(Math.round(this.scale.width / 2), 58).setVisible(true).setAlpha(1).setScale(WARN_SCALE);
    // Triángulo pixelado: filas de 2 px cada vez más anchas (contorno oscuro y relleno amarillo).
    const H = 30;
    g.fillStyle(0x1c1003, 1);
    for (let r = 0; r < H; r += 2) {
      const half = Math.round((r / H) * 17) + 2;
      g.fillRect(-half, -H / 2 + r, half * 2, 2);
    }
    g.fillRect(-19, H / 2, 38, 2);
    for (let r = 4; r < H - 1; r += 2) {
      const half = Math.round(((r - 4) / (H - 4)) * 15);
      g.fillStyle(r % 4 === 0 ? 0xfacc15 : 0xfde047, 1);
      g.fillRect(-half, -H / 2 + r, half * 2, 2);
    }
    // "!"
    g.fillStyle(0x1c1003, 1);
    g.fillRect(-2, -H / 2 + 11, 4, 9);
    g.fillRect(-2, -H / 2 + 23, 4, 4);
    const TOTAL = 3.2;
    this._bossWarningTween = this.tweens.addCounter({
      from: 0,
      to: TOTAL,
      duration: TOTAL * 1000,
      onUpdate: (tw) => {
        if (!g.scene) return;
        const t = tw.getValue();
        if (t < TOTAL - 0.5) g.setAlpha(Math.floor(t / 0.25) % 2 === 0 ? 1 : 0.35).setScale(WARN_SCALE * (1 + 0.06 * Math.sin(t * 12)));
        else g.setAlpha(Math.max(0, (TOTAL - t) / 0.5)).setScale(WARN_SCALE);
      },
      onComplete: () => this.hideBossWarning()
    });
  },

  // ¡PARRY! (Sexto Sentido, weapons/baton.js): cartel grande en el centro de la pantalla que salta y se
  // desvanece. Un solo texto que se reutiliza.
  showParryBanner() {
    if (!this._parryText || !this._parryText.scene) {
      this._parryText = this.add.text(0, 0, 'PARRY!', {
        fontFamily: '"Chakra Petch", sans-serif',
        fontStyle: 'bold',
        fontSize: '46px',
        color: '#facc15',
        stroke: '#1c1003',
        strokeThickness: 8,
        resolution: getDpr()
      }).setOrigin(0.5).setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 4);
    }
    const t = this._parryText;
    this.tweens.killTweensOf(t);
    t.setPosition(this.scale.width / 2, this.scale.height * 0.34).setScale(0.6).setAlpha(1).setVisible(true).setAngle(-4);
    // (Con la cámara lenta los tweens van a 0,15: estas duraciones son de tiempo de juego.)
    this.tweens.add({ targets: t, scale: 1.15, angle: 0, duration: 70, ease: 'Back.easeOut', onComplete: () => {
      this.tweens.add({ targets: t, scale: 1, duration: 90, onComplete: () => {
        this.tweens.add({ targets: t, alpha: 0, y: t.y - 14, delay: 260, duration: 280, onComplete: () => t.setVisible(false) });
      } });
    } });
  },

  hideBossWarning() {
    if (this._bossWarningTween) {
      this._bossWarningTween.stop();
      this._bossWarningTween = null;
    }
    if (this.bossWarningGraphics) this.bossWarningGraphics.setVisible(false);
  },

  // HORAS EXTRA (15/12/2026): relojito ámbar junto al tiempo y el tiempo en naranja suave mientras dura.
  updateOvertimeHud() {
    const icon = this.hudOvertimeIcon;
    if (!icon) return;
    const on = Boolean(this.shift?.overtime) && this.isInActiveRun();
    if (icon.visible !== on) icon.setVisible(on);
    const color = on ? '#fdba74' : '#f8fafc';
    if (this._hudTimeColor !== color) {
      this._hudTimeColor = color;
      this.hudTimeText.setColor(color);
    }
    if (on) icon.setPosition(this.hudTimeText.x - this.hudTimeText.width / 2 - 12, this.hudTimeText.y + this.hudTimeText.height / 2);
    if (this._otPill) this._otPill.setX(this.scale.width / 2);
  },

  // Aviso discreto al empezar en Horas extra: una pastilla bajo el reloj que baja, se queda un poco y se
  // desvanece (antes era el cartel grande de las hordas, que parpadeaba).
  showOvertimeNotice() {
    const mult = this.shift?.overtime?.chapasMult || 1;
    if (!this._otPill) {
      const dpr = getDpr();
      const text = this.add.text(0, 0, '', {
        fontFamily: '"Chakra Petch", "Press Start 2P", monospace',
        fontStyle: 'bold',
        fontSize: '11px',
        color: '#fed7aa',
        resolution: dpr
      }).setOrigin(0.5);
      const bg = this.add.graphics();
      this._otPill = this.add.container(this.scale.width / 2, 44, [bg, text])
        .setScrollFactor(0).setDepth(HUD_BASE_DEPTH + 3);
      this._otPillBg = bg;
      this._otPillText = text;
    }
    const text = this._otPillText;
    text.setText(`Horas extra · chatarra ×${mult}`);
    const w = Math.ceil(text.width) + 30;
    const h = 20;
    const bg = this._otPillBg;
    bg.clear();
    bg.fillStyle(0x0f131a, 0.72).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    bg.lineStyle(1, 0xf59e0b, 0.85).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const pill = this._otPill;
    this.tweens.killTweensOf(pill);
    pill.setPosition(this.scale.width / 2, 38).setAlpha(0).setVisible(true);
    this.tweens.add({ targets: pill, y: 44, alpha: 1, duration: 300, ease: 'Cubic.easeOut' });
    this.tweens.add({
      targets: pill, alpha: 0, delay: 2800, duration: 600, ease: 'Sine.easeIn',
      onComplete: () => pill.setVisible(false)
    });
  },

  hideOvertimeNotice() {
    if (!this._otPill) return;
    this.tweens.killTweensOf(this._otPill);
    this._otPill.setVisible(false);
  },

  showHordeBanner(msg, color = '#ef4444') {
    if (!this.hordeBannerText) return;
    this.hideHordeBanner();
    this.hordeBannerText
      .setPosition(this.scale.width / 2, 86)
      .setText(msg)
      .setColor(color)
      .setAlpha(1)
      .setVisible(true);

    // Parpadea 3 veces para llamar la atención, se queda fijo para poder leerlo y se desvanece
    // (unos 4,5 s en total; antes desaparecía a los 2 s parpadeando todo el rato).
    const BLINK = 1.2;
    const HOLD_END = 3.8;
    const TOTAL = 4.5;
    const banner = this.hordeBannerText;
    this._hordeBannerTween = this.tweens.addCounter({
      from: 0,
      to: TOTAL,
      duration: TOTAL * 1000,
      onUpdate: (tw) => {
        if (!banner || !banner.scene) return;
        const t = tw.getValue();
        if (t < BLINK) banner.setAlpha(0.6 + 0.4 * Math.cos((t / 0.4) * Math.PI * 2));
        else if (t < HOLD_END) banner.setAlpha(1);
        else banner.setAlpha(Math.max(0, 1 - (t - HOLD_END) / (TOTAL - HOLD_END)));
      },
      onComplete: () => this.hideHordeBanner()
    });
  },

  hideHordeBanner() {
    if (this._hordeBannerTween) {
      this._hordeBannerTween.stop();
      this._hordeBannerTween = null;
    }
    if (this.hordeBannerText) this.hordeBannerText.setVisible(false).setAlpha(1);
  },

  spawnFireworkBurst() {
    const colors = [0xfacc15, 0x38bdf8, 0xf43f5e, 0xc084fc, 0x4ade80, 0xfb923c];
    const cx = Phaser.Math.Between(Math.round(this.scale.width * 0.15), Math.round(this.scale.width * 0.85));
    const cy = Phaser.Math.Between(Math.round(this.scale.height * 0.14), Math.round(this.scale.height * 0.55));
    const color = colors[Math.floor(Math.random() * colors.length)];
    const count = 26;

    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.15;
      const spd = Phaser.Math.Between(70, 210);
      this.fireworksParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.9 + Math.random() * 0.35,
        maxLife: 1.25,
        color,
        size: Math.random() < 0.4 ? 3.5 : 2.5
      });
    }
    AudioSys.fireworkPop();
  },

  updateFireworks(dt) {
    if (!this.fireworksGraphics) return;
    const g = this.fireworksGraphics;
    g.clear();

    if ((this.gameState === 'LEVELUP' && this._currentTicketHasFireworks) || this.victoryFireworksActive) {
      this.fireworkSpawnTimer -= dt;
      if (this.fireworkSpawnTimer <= 0) {
        this.spawnFireworkBurst();
        this.fireworkSpawnTimer = this.victoryFireworksActive ? 0.38 : 0.65;
      }
    }

    if (!this.fireworksParticles || this.fireworksParticles.length === 0) return;

    const alive = [];
    for (const p of this.fireworksParticles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += 120 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      g.fillStyle(p.color, alpha);
      g.fillCircle(p.x, p.y, p.size);
      alive.push(p);
    }
    this.fireworksParticles = alive;
  },

  clearFireworks() {
    this.fireworksParticles = [];
    if (this.fireworksGraphics) this.fireworksGraphics.clear();
  }
};
