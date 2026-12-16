// @ts-nocheck
// Texturas pixel-art generadas por código (y respaldos si falta una imagen).

// --- GENERADOR DE TEXTURAS HI-RES PARA PHASER 4 ---
export function pxRect(g, x, y, w, h, color) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  if (typeof g.fillRect === 'function' && 'fillStyle' in g) {
    g.fillStyle = color;
    g.fillRect(rx, ry, rw, rh);
    return;
  }

  if (typeof g.fillStyle === 'function' && typeof g.fillRect === 'function') {
    const numColor = typeof color === 'string'
      ? parseInt(color.replace('#', ''), 16)
      : color;
    g.fillStyle(numColor, 1);
    g.fillRect(rx, ry, rw, rh);
  }
}

export function registerCanvasTexture(scene, key, w, h, drawFn) {
  if (scene.textures.exists(key)) return;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  drawFn(g, w, h);
  scene.textures.addCanvas(key, c);
}

export function buildAllTextures(scene) {
  // HUESO que lanzan los esqueletos (weapons/skeletons.js, 15/12/2026): 12x6, blanco hueso con contorno, gira al volar.
  // ONDA DE CHOQUE de la Porra de choque (EVO de la Defensa, weapons/baton.js; 16/12/2026): media luna dorada
  // de 14x28 con el lado curvo hacia la derecha (el proyectil gira hacia donde va).
  registerCanvasTexture(scene, 'baton_wave', 14, 28, (g) => {
    const rows = [[3, 5], [4, 7], [5, 8], [6, 9], [7, 10], [7, 11], [8, 11], [8, 12], [9, 12], [9, 12], [9, 13], [9, 13], [9, 13], [9, 13]];
    for (let i = 0; i < 14; i++) {
      const [a, b] = rows[i];
      [i, 27 - i].forEach(y => {
        pxRect(g, a, y, b - a + 1, 1, '#facc15');                                // cuerpo dorado
        pxRect(g, b, y, 1, 1, '#fffbeb');                                        // borde exterior blanco
        if (b - a > 2) pxRect(g, a, y, 1, 1, '#b45309');                       // borde interior
      });
    }
  });
  registerCanvasTexture(scene, 'bone_proj', 12, 6, (g) => {
    const O = '#1c1917';
    pxRect(g, 0, 0, 3, 6, O); pxRect(g, 9, 0, 3, 6, O); pxRect(g, 2, 1, 8, 4, O);
    pxRect(g, 1, 1, 1, 1, '#fafaf9'); pxRect(g, 1, 4, 1, 1, '#fafaf9');
    pxRect(g, 10, 1, 1, 1, '#e7e5e4'); pxRect(g, 10, 4, 1, 1, '#e7e5e4');
    pxRect(g, 2, 2, 8, 2, '#f5f5f4');
    pxRect(g, 3, 2, 6, 1, '#ffffff');
  });

  // OBJETOS ROMPIBLES DEL MAPA (15/12/2026; data/breakables.js → art): uno por turno.
  // Papelera verde de calle (día)
  registerCanvasTexture(scene, 'brk_bin', 16, 24, (g) => {
    const O = '#0b1220';
    pxRect(g, 1, 3, 14, 4, O); pxRect(g, 2, 6, 12, 17, O); pxRect(g, 3, 22, 10, 2, O);
    pxRect(g, 2, 4, 12, 2, '#16a34a'); pxRect(g, 2, 4, 12, 1, '#4ade80');        // borde de arriba
    pxRect(g, 3, 7, 10, 15, '#15803d');                                          // cuerpo
    pxRect(g, 4, 7, 2, 15, '#22c55e');                                           // brillo
    pxRect(g, 11, 7, 2, 15, '#14532d');                                          // sombra
    pxRect(g, 6, 10, 4, 4, '#f8fafc'); pxRect(g, 7, 11, 2, 2, '#15803d');        // pegatina de reciclaje
    pxRect(g, 5, 2, 6, 2, O); pxRect(g, 6, 2, 4, 1, '#94a3b8');                  // asa
    pxRect(g, 6, 0, 3, 3, '#d1d5db'); pxRect(g, 7, 0, 1, 1, '#f8fafc');          // papel que asoma
  });
  // Extintor rojo (tarde)
  registerCanvasTexture(scene, 'brk_ext', 16, 24, (g) => {
    const O = '#0b1220';
    pxRect(g, 4, 5, 8, 18, O); pxRect(g, 5, 4, 6, 2, O); pxRect(g, 5, 22, 6, 2, O);
    pxRect(g, 5, 6, 6, 16, '#dc2626');                                           // cuerpo
    pxRect(g, 6, 6, 1, 16, '#f87171');                                           // brillo
    pxRect(g, 10, 6, 1, 16, '#991b1b');                                          // sombra
    pxRect(g, 5, 11, 6, 4, '#f8fafc'); pxRect(g, 6, 12, 4, 1, '#1f2937');        // etiqueta
    pxRect(g, 6, 1, 4, 4, O); pxRect(g, 7, 2, 2, 2, '#1f2937');                  // válvula
    pxRect(g, 9, 1, 5, 2, O); pxRect(g, 10, 1, 3, 1, '#475569');                 // palanca
    pxRect(g, 2, 3, 3, 2, O); pxRect(g, 1, 4, 2, 10, O); pxRect(g, 1, 5, 1, 8, '#1f2937'); // manguera
  });
  // Farolillo (noche): cristal con una lucecita cálida y su halo pintado alrededor.
  registerCanvasTexture(scene, 'brk_lantern', 16, 24, (g) => {
    const O = '#0b1220';
    g.fillStyle = 'rgba(253, 224, 71, 0.18)';
    g.beginPath(); g.arc(8, 13, 8, 0, Math.PI * 2); g.fill();                    // halo
    pxRect(g, 6, 0, 4, 2, O); pxRect(g, 7, 0, 2, 1, '#78716c');                  // asa
    pxRect(g, 3, 2, 10, 3, O); pxRect(g, 4, 3, 8, 1, '#57534e');                 // tapa
    pxRect(g, 3, 5, 10, 13, O);                                                  // marco
    pxRect(g, 4, 5, 8, 12, '#fde68a');                                           // cristal encendido
    pxRect(g, 6, 8, 4, 6, '#f59e0b'); pxRect(g, 7, 9, 2, 3, '#fffbeb');          // llama
    pxRect(g, 4, 5, 1, 12, '#fef3c7');                                           // brillo del cristal
    pxRect(g, 7, 5, 2, 12, O);                                                   // barrita del marco
    pxRect(g, 3, 18, 10, 3, O); pxRect(g, 4, 18, 8, 1, '#57534e');               // base
    pxRect(g, 5, 21, 6, 3, O);
  });
  // Trébol de 4 hojas (lo sueltan los rompibles: +Suerte)
  registerCanvasTexture(scene, 'clover_drop', 14, 14, (g) => {
    const O = '#052e16';
    [[1, 1], [8, 1], [1, 8], [8, 8]].forEach(([x, y]) => {
      pxRect(g, x, y, 5, 5, O);
      pxRect(g, x + 1, y + 1, 3, 3, '#22c55e');
      pxRect(g, x + 1, y + 1, 1, 1, '#86efac');
    });
    pxRect(g, 5, 5, 4, 4, '#16a34a');
    pxRect(g, 9, 11, 2, 3, O); pxRect(g, 10, 11, 1, 2, '#15803d');               // tallo
  });
  // Relojito de HORAS EXTRA junto al reloj de la partida (systems/hud.js → updateOvertimeHud): 12x12 ámbar.
  registerCanvasTexture(scene, 'hud_overtime_clock', 12, 12, (g) => {
    const O = '#431407';
    pxRect(g, 3, 0, 6, 1, O); pxRect(g, 1, 1, 10, 1, O); pxRect(g, 0, 3, 1, 6, O); pxRect(g, 11, 3, 1, 6, O);
    pxRect(g, 1, 2, 1, 1, O); pxRect(g, 10, 2, 1, 1, O); pxRect(g, 1, 9, 1, 1, O); pxRect(g, 10, 9, 1, 1, O);
    pxRect(g, 1, 10, 10, 1, O); pxRect(g, 3, 11, 6, 1, O);                       // contorno redondo
    pxRect(g, 2, 2, 8, 8, '#f59e0b'); pxRect(g, 1, 3, 10, 6, '#f59e0b');         // esfera ámbar
    pxRect(g, 3, 3, 6, 6, '#fef3c7'); pxRect(g, 2, 4, 8, 4, '#fef3c7');          // cara clara
    pxRect(g, 5, 3, 1, 3, O);                                                    // aguja larga (las 12)
    pxRect(g, 6, 6, 2, 1, O);                                                    // aguja corta (las 3)
    pxRect(g, 5, 6, 1, 1, '#b45309');                                            // eje
  });

  // BARRERA DE OBRA (enemigo 'barrier', 15/12/2026; data/enemies.js): tablón de rayas amarillas y negras
  // en diagonal sobre dos patas, con una lucecita naranja que parpadea (frame 1). Avanza muy despacio en
  // los muros que rodean al jugador (data/shifts → wallEvents). Distinta del obstáculo fijo de la ciudad.
  [0, 1].forEach(frame => {
    registerCanvasTexture(scene, `barrier_${frame}`, 36, 26, (g) => {
      // Patas (con un pie que se adelanta en el frame 1: "anda")
      const step = frame === 1 ? 1 : 0;
      pxRect(g, 6 - step, 14, 3, 10, '#1f2937');
      pxRect(g, 27 + step, 14, 3, 10, '#1f2937');
      pxRect(g, 3 - step, 23, 9, 3, '#111827');
      pxRect(g, 24 + step, 23, 9, 3, '#111827');
      // Tablón con borde oscuro
      pxRect(g, 0, 5, 36, 11, '#111827');
      pxRect(g, 1, 6, 34, 9, '#facc15');
      // Rayas negras en diagonal (de 3 px, cada 7 px)
      for (let x = -10; x < 36; x += 7) {
        for (let y = 0; y < 9; y++) {
          const sx = x + (8 - y);
          for (let w = 0; w < 3; w++) {
            const px = sx + w;
            if (px >= 1 && px < 35) pxRect(g, px, 6 + y, 1, 1, '#111827');
          }
        }
      }
      // Brillo de arriba del tablón y luz de obra
      pxRect(g, 1, 6, 34, 1, '#fde68a');
      pxRect(g, 16, 1, 4, 4, '#111827');
      pxRect(g, 17, 2, 2, 2, frame === 1 ? '#fb923c' : '#9a3412');
    });
  });

  // El águila de la tarde (eagle) usa este mismo dibujo si no carga img/Enemies/eagle.png.
  ['crow', 'eagle'].forEach(prefix => [0, 1].forEach(frame => {
    registerCanvasTexture(scene, `${prefix}_${frame}`, 32, 28, (g) => {
      const flap = frame === 1 ? -3 : 3;
      pxRect(g, 8, 12, 16, 10, '#090d16');
      pxRect(g, 9, 13, 14, 8, '#1e293b');
      pxRect(g, 11, 14, 10, 6, '#334155');
      pxRect(g, 4, 10 + flap, 7, 5, '#090d16');
      pxRect(g, 5, 11 + flap, 5, 3, '#475569');
      pxRect(g, 21, 10 - flap, 7, 5, '#090d16');
      pxRect(g, 22, 11 - flap, 5, 3, '#475569');
      pxRect(g, 22, 17, 6, 4, '#090d16');
      pxRect(g, 23, 18, 4, 2, '#64748b');
      pxRect(g, 4, 8, 9, 9, '#090d16');
      pxRect(g, 5, 9, 7, 7, '#334155');
      pxRect(g, 0, 11, 5, 3, '#facc15');
      pxRect(g, 1, 12, 3, 1, '#fef08a');
      pxRect(g, 7, 10, 2, 2, '#ef4444');
      pxRect(g, 7, 10, 1, 1, '#ffffff');
    });
  }));

  // Gatos: naranja y gris (enemigo 'cat') y el callejero (enemigo 'catStreet', 15/12/2026: marrón oscuro y
  // ojos rojos; la carne de cañón de las avalanchas del día).
  const CAT_PALETTES = {
    orange: { main: '#ea580c', light: '#fb923c', dark: '#9a3412', eye: '#facc15', key: 'catOrange' },
    gray: { main: '#64748b', light: '#94a3b8', dark: '#334155', eye: '#4ade80', key: 'catGray' },
    street: { main: '#4a3426', light: '#7a5a43', dark: '#21150d', eye: '#ef4444', key: 'catStreet' }
  };
  Object.keys(CAT_PALETTES).forEach(variant => {
    const P = CAT_PALETTES[variant];
    const cMain = P.main;
    const cLight = P.light;
    const cDark = P.dark;
    const cEye = P.eye;
    const keyBase = P.key;

    [0, 1].forEach(frame => {
      registerCanvasTexture(scene, `${keyBase}_${frame}`, 32, 28, (g) => {
        const step = frame === 1 ? 1 : -1;
        pxRect(g, 25, 10 - step, 3, 9, '#0f1218');
        pxRect(g, 26, 11 - step, 2, 7, cMain);
        pxRect(g, 27, 8 - step, 3, 4, '#0f1218');
        pxRect(g, 28, 9 - step, 1, 3, cLight);
        pxRect(g, 8, 13, 18, 10, '#0f1218');
        pxRect(g, 9, 14, 16, 8, cMain);
        pxRect(g, 11, 14, 12, 3, cLight);
        pxRect(g, 12, 16, 2, 4, cDark);
        pxRect(g, 17, 16, 2, 4, cDark);
        pxRect(g, 9 + step, 22, 4, 5, '#0f1218');
        pxRect(g, 10 + step, 22, 2, 4, cLight);
        pxRect(g, 20 - step, 22, 4, 5, '#0f1218');
        pxRect(g, 21 - step, 22, 2, 4, cDark);
        pxRect(g, 3, 5, 15, 13, '#0f1218');
        pxRect(g, 4, 2, 4, 4, '#0f1218');
        pxRect(g, 13, 2, 4, 4, '#0f1218');
        pxRect(g, 5, 3, 2, 3, '#fda4af');
        pxRect(g, 14, 3, 2, 3, '#fda4af');
        pxRect(g, 4, 6, 13, 11, cMain);
        pxRect(g, 5, 6, 11, 4, cLight);
        pxRect(g, 5, 10, 4, 2, cEye);
        pxRect(g, 11, 10, 4, 2, cEye);
        pxRect(g, 6, 10, 1, 2, '#090b10');
        pxRect(g, 12, 10, 1, 2, '#090b10');
        pxRect(g, 8, 13, 3, 2, '#fda4af');
        pxRect(g, 7, 15, 1, 2, '#ffffff');
        pxRect(g, 11, 15, 1, 2, '#ffffff');
      });
    });
  });

  [0, 1].forEach(frame => {
    registerCanvasTexture(scene, `forklift_${frame}`, 44, 34, (g) => {
      const step = frame === 1 ? 1 : -1;
      pxRect(g, 8, 28, 32, 4, 'rgba(0,0,0,0.45)');
      pxRect(g, 1, 22, 11, 3, '#090d14');
      pxRect(g, 2, 23, 9, 1, '#cbd5e1');
      pxRect(g, 9, 12, 3, 12, '#090d14');
      pxRect(g, 10, 13, 1, 10, '#94a3b8');
      pxRect(g, 12, 14, 20, 12, '#090d14');
      pxRect(g, 13, 15, 18, 10, '#f59e0b');
      pxRect(g, 13, 15, 18, 3, '#fbbf24');
      pxRect(g, 14, 21, 16, 3, '#1e293b');
      pxRect(g, 28, 4, 3, 11, '#090d14');
      pxRect(g, 29, 5, 1, 9, '#475569');
      pxRect(g, 17, 4, 14, 2, '#090d14');
      pxRect(g, 18, 4, 12, 1, '#64748b');
      pxRect(g, 18, 8, 9, 7, '#090d14');
      pxRect(g, 19, 9, 7, 5, '#1d4ed8');
      pxRect(g, 19, 4, 7, 5, '#090d14');
      pxRect(g, 20, 5, 5, 4, '#fed7aa');
      pxRect(g, 19, 3, 8, 2, '#ef4444');
      pxRect(g, 20, 6, 2, 1, '#0f172a');
      pxRect(g, 13, 24, 7, 7, '#090d14');
      pxRect(g, 14, 25, 5, 5, '#334155');
      pxRect(g, 16, 26 + (step > 0 ? 1 : 0), 2, 2, '#e2e8f0');
      pxRect(g, 24, 24, 7, 7, '#090d14');
      pxRect(g, 25, 25, 5, 5, '#334155');
      pxRect(g, 27, 26 - (step > 0 ? 1 : 0), 2, 2, '#e2e8f0');
    });
  });

  // Las ratas de la tarde (rat2, rat1) usan este mismo dibujo si no cargan img/Enemies/rat_2.png / rat_1.png.
  ['mutantRat', 'rat2', 'rat1'].forEach(prefix => [0, 1].forEach(frame => {
    registerCanvasTexture(scene, `${prefix}_${frame}`, 32, 24, (g) => {
      const step = frame === 1 ? 1 : -1;
      pxRect(g, 20, 13 - step, 6, 2, '#090d14');
      pxRect(g, 21, 13 - step, 5, 1, '#a3e635');
      pxRect(g, 25, 10 - step, 3, 3, '#090d14');
      pxRect(g, 26, 11 - step, 2, 2, '#84cc16');
      pxRect(g, 15 + step, 17, 4, 4, '#090d14');
      pxRect(g, 16 + step, 18, 2, 2, '#a3e635');
      pxRect(g, 8 - step, 17, 4, 4, '#090d14');
      pxRect(g, 9 - step, 18, 2, 2, '#a3e635');
      pxRect(g, 8, 10, 14, 9, '#090d14');
      pxRect(g, 9, 11, 12, 7, '#4d7c0f');
      pxRect(g, 10, 11, 10, 3, '#84cc16');
      pxRect(g, 12, 12, 3, 2, '#bef264');
      pxRect(g, 17, 13, 2, 2, '#a855f7');
      pxRect(g, 2, 8, 10, 8, '#090d14');
      pxRect(g, 3, 9, 8, 6, '#65a30d');
      pxRect(g, 1, 12, 3, 2, '#bef264');
      pxRect(g, 5, 4, 3, 4, '#090d14');
      pxRect(g, 9, 5, 3, 3, '#090d14');
      pxRect(g, 6, 5, 2, 3, '#d9f99d');
      pxRect(g, 10, 6, 1, 2, '#d9f99d');
      pxRect(g, 4, 10, 2, 2, '#ef4444');
      pxRect(g, 4, 10, 1, 1, '#fef08a');
    });
  }));

  // El ladrón de noche (thiefNight) usa este mismo dibujo si no carga img/Enemies/ladron_2.png.
  ['thief', 'thiefNight'].forEach(prefix => [0, 1].forEach(frame => {
    registerCanvasTexture(scene, `${prefix}_${frame}`, 38, 44, (g) => {
      const step = frame === 1 ? 1 : -1;
      pxRect(g, 12, 31, 6, 11, '#0f1218');
      pxRect(g, 13, 31, 4, 9 + step, '#27272a');
      pxRect(g, 20, 31, 6, 11, '#0f1218');
      pxRect(g, 21, 31, 4, 9 - step, '#18181b');
      pxRect(g, 9, 18, 20, 14, '#090b10');
      pxRect(g, 10, 19, 18, 12, '#e2e8f0');
      pxRect(g, 10, 20, 18, 2, '#1e293b');
      pxRect(g, 10, 24, 18, 2, '#1e293b');
      pxRect(g, 10, 28, 18, 2, '#1e293b');
      pxRect(g, 11, 7, 16, 12, '#090b10');
      pxRect(g, 12, 8, 14, 10, '#fdba74');
      pxRect(g, 12, 10, 14, 4, '#0f172a');
      pxRect(g, 14, 11, 2, 2, '#f8fafc');
      pxRect(g, 21, 11, 2, 2, '#f8fafc');
      pxRect(g, 10, 4, 18, 4, '#090b10');
      pxRect(g, 11, 5, 16, 2, '#475569');
      pxRect(g, 24, 6, 6, 2, '#334155');
      pxRect(g, 3, 15, 8, 12, '#090b10');
      pxRect(g, 4, 16, 6, 10, '#b45309');
      pxRect(g, 5, 14, 4, 2, '#facc15');
    });
  }));

  [0, 1].forEach(frame => {
    registerCanvasTexture(scene, `execSuit_${frame}`, 40, 46, (g) => {
      const step = frame === 1 ? 1 : -1;
      pxRect(g, 12, 32, 6, 12, '#090d14');
      pxRect(g, 13, 32, 4, 10 + step, '#1e293b');
      pxRect(g, 20, 32, 6, 12, '#090d14');
      pxRect(g, 21, 32, 4, 10 - step, '#0f172a');
      pxRect(g, 9, 18, 20, 15, '#090d14');
      pxRect(g, 10, 19, 18, 13, '#1e293b');
      pxRect(g, 16, 19, 6, 12, '#f8fafc');
      pxRect(g, 18, 20, 2, 9, '#dc2626');
      pxRect(g, 17, 29, 4, 2, '#dc2626');
      pxRect(g, 12, 6, 14, 12, '#090d14');
      pxRect(g, 13, 7, 12, 10, '#fed7aa');
      pxRect(g, 11, 4, 16, 4, '#090d14');
      pxRect(g, 12, 5, 14, 2, '#334155');
      pxRect(g, 15, 10, 2, 2, '#0f172a');
      pxRect(g, 21, 10, 2, 2, '#0f172a');
      pxRect(g, 27, 23, 11, 10, '#090d14');
      pxRect(g, 28, 24, 9, 8, '#78350f');
      pxRect(g, 28, 24, 9, 2, '#92400e');
      pxRect(g, 30, 21, 5, 3, '#090d14');
      pxRect(g, 31, 22, 3, 1, '#facc15');
    });
  });

  // CAQUITA con patitas (enemigo 'poop' del turno de tarde; lanza barro: systems/mud.js). Tres pisos
  // marrones con la punta en rizo, ojos, sonrisa pícara, patitas que se alternan y una mosca.
  [0, 1].forEach(frame => {
    registerCanvasTexture(scene, `poop_${frame}`, 26, 30, (g) => {
      const O = '#2a1606';
      const ell = (cx, cy, rx, ry, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
      const tier = (cx, cy, rx, ry, col, hi) => {
        ell(cx, cy, rx + 1.2, ry + 1.2, O);
        ell(cx, cy, rx, ry, col);
        ell(cx - rx * 0.32, cy - ry * 0.4, rx * 0.45, ry * 0.32, hi);
      };
      const step = frame === 1 ? 1 : -1;
      // Patitas (se alternan al andar)
      pxRect(g, 7 + step, 22, 4, 6, O); pxRect(g, 8 + step, 22, 2, 5, '#5b3413');
      pxRect(g, 6 + step, 27, 6, 3, O); pxRect(g, 7 + step, 27, 4, 2, '#7c4a1e');
      pxRect(g, 15 - step, 22, 4, 6, O); pxRect(g, 16 - step, 22, 2, 5, '#5b3413');
      pxRect(g, 14 - step, 27, 6, 3, O); pxRect(g, 15 - step, 27, 4, 2, '#7c4a1e');
      // Pisos, de abajo arriba, y la punta en rizo
      tier(13, 19, 10.5, 4.6, '#6b3d16', '#8a5424');
      tier(13, 13, 8, 4.2, '#7c4a1e', '#a0642c');
      tier(13, 8, 5.4, 3.4, '#8a5424', '#b8763a');
      ell(15, 4.2, 2.9, 2.3, O); ell(15, 4.2, 1.9, 1.4, '#a0642c');
      ell(17.6, 2.6, 1.6, 1.3, O); ell(17.6, 2.6, 0.8, 0.6, '#b8763a');
      // Ojos (miran a la izquierda: facingLeftByDefault) y sonrisa pícara con mejillas
      ell(9.5, 13.6, 2.3, 2.7, O); ell(9.5, 13.6, 1.6, 2, '#ffffff');
      ell(15.5, 13.6, 2.3, 2.7, O); ell(15.5, 13.6, 1.6, 2, '#ffffff');
      pxRect(g, 8, 13, 2, 2, '#111827'); pxRect(g, 14, 13, 2, 2, '#111827');
      pxRect(g, 8, 13, 1, 1, '#ffffff'); pxRect(g, 14, 13, 1, 1, '#ffffff');
      pxRect(g, 10, 19, 6, 1, O); pxRect(g, 9, 18, 1, 1, O); pxRect(g, 16, 18, 1, 1, O);
      pxRect(g, 11, 20, 4, 1, '#f87171');
      pxRect(g, 6, 17, 2, 1, '#e58f73'); pxRect(g, 18, 17, 2, 1, '#e58f73');
      // Mosca
      const fx = frame ? 22 : 24;
      const fy = frame ? 3 : 6;
      pxRect(g, fx - 1, fy - 1, 1, 1, '#cbd5e1'); pxRect(g, fx + 1, fy - 1, 1, 1, '#cbd5e1');
      pxRect(g, fx, fy, 1, 1, '#111827');
    });
  });
  // Bola de barro de las caquitas (proyectil; al darte, mancha de barro: systems/mud.js).
  registerCanvasTexture(scene, 'mud_ball', 10, 10, (g) => {
    g.fillStyle = '#2a1606'; g.beginPath(); g.arc(5, 5, 4.8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5b3413'; g.beginPath(); g.arc(5, 5, 3.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#7c4a1e'; g.beginPath(); g.arc(4.2, 4.2, 2.2, 0, Math.PI * 2); g.fill();
    pxRect(g, 3, 3, 1, 1, '#c98a4b');
  });

  [0, 1].forEach(frame => {
    registerCanvasTexture(scene, `logistics_${frame}`, 38, 44, (g) => {
      const step = frame === 1 ? 1 : -1;
      pxRect(g, 12, 31, 6, 11, '#0f1218');
      pxRect(g, 13, 31, 4, 9 + step, '#1e3a8a');
      pxRect(g, 20, 31, 6, 11, '#0f1218');
      pxRect(g, 21, 31, 4, 9 - step, '#172554');
      pxRect(g, 9, 18, 20, 14, '#0f1218');
      pxRect(g, 10, 19, 18, 12, '#eab308');
      pxRect(g, 11, 19, 16, 4, '#facc15');
      pxRect(g, 10, 23, 18, 2, '#e2e8f0');
      pxRect(g, 10, 27, 18, 2, '#e2e8f0');
      pxRect(g, 18, 19, 2, 12, '#1e3a8a');
      pxRect(g, 11, 8, 16, 10, '#0f1218');
      pxRect(g, 12, 9, 14, 8, '#fdba74');
      pxRect(g, 14, 11, 2, 2, '#0f172a');
      pxRect(g, 21, 11, 2, 2, '#0f172a');
      pxRect(g, 9, 3, 20, 7, '#0f1218');
      pxRect(g, 10, 4, 18, 5, '#facc15');
      pxRect(g, 12, 4, 14, 2, '#fef08a');
      pxRect(g, 24, 20, 11, 10, '#0f1218');
      pxRect(g, 25, 21, 9, 8, '#b45309');
      pxRect(g, 25, 21, 9, 2, '#d97706');
      pxRect(g, 28, 21, 3, 8, '#fef08a');
    });
  });

  [0, 1].forEach(frame => {
    registerCanvasTexture(scene, `foreman_${frame}`, 44, 48, (g) => {
      const step = frame === 1 ? 1 : -1;
      pxRect(g, 13, 34, 7, 12, '#0f1218');
      pxRect(g, 14, 34, 5, 10 + step, '#1e3a8a');
      pxRect(g, 24, 34, 7, 12, '#0f1218');
      pxRect(g, 25, 34, 5, 10 - step, '#172554');
      pxRect(g, 8, 18, 28, 17, '#0f1218');
      pxRect(g, 9, 19, 26, 15, '#ea580c');
      pxRect(g, 10, 24, 24, 2, '#f8fafc');
      pxRect(g, 10, 29, 24, 2, '#f8fafc');
      pxRect(g, 13, 8, 18, 10, '#0f1218');
      pxRect(g, 14, 9, 16, 8, '#fdba74');
      pxRect(g, 14, 10, 16, 3, '#38bdf8');
      pxRect(g, 11, 2, 22, 7, '#0f1218');
      pxRect(g, 12, 3, 20, 5, '#f97316');
      pxRect(g, 28, 17, 14, 15, '#0f1218');
      pxRect(g, 29, 18, 12, 13, '#475569');
      pxRect(g, 30, 19, 10, 3, '#94a3b8');
      pxRect(g, 31, 24, 8, 3, '#facc15');
    });
  });

  registerCanvasTexture(scene, 'tolcrap_boss', 112, 64, (g) => {
    pxRect(g, 6, 52, 100, 10, 'rgba(0,0,0,0.5)');
    pxRect(g, 6, 10, 62, 38, '#090b10');
    pxRect(g, 8, 12, 58, 34, '#334155');
    pxRect(g, 8, 12, 58, 6, '#475569');
    pxRect(g, 10, 38, 54, 6, '#eab308');
    pxRect(g, 16, 38, 6, 6, '#0f172a');
    pxRect(g, 28, 38, 6, 6, '#0f172a');
    pxRect(g, 40, 38, 6, 6, '#0f172a');
    pxRect(g, 52, 38, 6, 6, '#0f172a');
    pxRect(g, 13, 20, 48, 15, '#1e293b');
    pxRect(g, 14, 21, 46, 13, '#0f172a');
    pxRect(g, 19, 23, 10, 2, '#facc15');
    pxRect(g, 23, 25, 2, 7, '#facc15');
    pxRect(g, 33, 23, 9, 2, '#ef4444');
    pxRect(g, 33, 25, 2, 5, '#ef4444');
    pxRect(g, 33, 30, 9, 2, '#ef4444');
    pxRect(g, 10, 14, 2, 2, '#94a3b8');
    pxRect(g, 62, 14, 2, 2, '#94a3b8');
    pxRect(g, 66, 4, 4, 22, '#090b10');
    pxRect(g, 67, 5, 2, 20, '#94a3b8');
    pxRect(g, 70, 14, 34, 34, '#090b10');
    pxRect(g, 72, 16, 30, 30, '#b91c1c');
    pxRect(g, 72, 16, 26, 5, '#ef4444');
    pxRect(g, 80, 10, 8, 4, '#090b10');
    pxRect(g, 81, 11, 6, 3, '#facc15');
    pxRect(g, 86, 21, 14, 10, '#0f172a');
    pxRect(g, 88, 22, 10, 8, '#38bdf8');
    pxRect(g, 90, 23, 4, 3, '#e0f2fe');
    pxRect(g, 91, 21, 2, 10, '#1e293b');
    pxRect(g, 96, 21, 2, 10, '#1e293b');
    pxRect(g, 102, 28, 6, 18, '#090d10');
    pxRect(g, 103, 29, 4, 16, '#64748b');
    pxRect(g, 107, 31, 4, 3, '#e2e8f0');
    pxRect(g, 107, 37, 4, 3, '#e2e8f0');
    pxRect(g, 107, 43, 4, 3, '#e2e8f0');
    pxRect(g, 101, 33, 3, 4, '#fef08a');
    [18, 46, 86].forEach(wx => {
      pxRect(g, wx - 7, 44, 14, 14, '#090b10');
      pxRect(g, wx - 5, 46, 10, 10, '#1e293b');
      pxRect(g, wx - 3, 48, 6, 6, '#94a3b8');
      pxRect(g, wx - 1, 50, 2, 2, '#0f172a');
    });
  });

  registerCanvasTexture(scene, 'corrupt_operator_boss', 64, 68, (g) => {
    pxRect(g, 12, 58, 40, 8, 'rgba(15, 23, 42, 0.25)');
    pxRect(g, 18, 40, 10, 18, '#0f172a');
    pxRect(g, 36, 40, 10, 18, '#1e293b');
    pxRect(g, 14, 20, 36, 21, '#090d16');
    pxRect(g, 16, 22, 32, 17, '#1e293b');
    pxRect(g, 28, 22, 8, 17, '#f8fafc');
    pxRect(g, 30, 23, 4, 13, '#ef4444');
    pxRect(g, 18, 4, 28, 16, '#090d16');
    pxRect(g, 20, 6, 24, 12, '#fde68a');
    pxRect(g, 16, 8, 4, 8, '#0284c7');
    pxRect(g, 22, 10, 6, 3, '#ef4444');
    pxRect(g, 36, 10, 6, 3, '#38bdf8');
    pxRect(g, 25, 15, 14, 2, '#0f172a');
    pxRect(g, 6, 24, 8, 12, '#090d16');
    pxRect(g, 8, 26, 4, 8, '#38bdf8');
    pxRect(g, 50, 24, 8, 12, '#090d16');
    pxRect(g, 52, 26, 4, 8, '#ef4444');
  });

  registerCanvasTexture(scene, 'dim_portal', 48, 56, (g) => {
    pxRect(g, 8, 48, 32, 6, 'rgba(14, 165, 233, 0.35)');
    pxRect(g, 10, 4, 28, 44, '#0f172a');
    pxRect(g, 12, 6, 24, 40, '#0284c7');
    pxRect(g, 15, 9, 18, 34, '#38bdf8');
    pxRect(g, 18, 13, 12, 26, '#e0f2fe');
    pxRect(g, 21, 18, 6, 16, '#ffffff');
  });

  registerCanvasTexture(scene, 'exit_door', 52, 64, (g) => {
    pxRect(g, 6, 56, 40, 6, 'rgba(250, 204, 21, 0.45)');
    pxRect(g, 8, 4, 36, 54, '#090d14');
    pxRect(g, 10, 6, 32, 50, '#ca8a04');
    pxRect(g, 12, 8, 28, 46, '#facc15');
    pxRect(g, 15, 11, 22, 42, '#fef08a');
    pxRect(g, 18, 14, 16, 38, '#ffffff');
    pxRect(g, 33, 32, 4, 4, '#b45309');
    pxRect(g, 19, 2, 14, 4, '#22c55e');
  });


  registerCanvasTexture(scene, 'tolcrap_saw', 22, 22, (g) => {
    pxRect(g, 9, 0, 4, 3, '#cbd5e1');
    pxRect(g, 9, 19, 4, 3, '#cbd5e1');
    pxRect(g, 0, 9, 3, 4, '#cbd5e1');
    pxRect(g, 19, 9, 3, 4, '#cbd5e1');
    pxRect(g, 2, 2, 3, 3, '#94a3b8');
    pxRect(g, 17, 2, 3, 3, '#94a3b8');
    pxRect(g, 2, 17, 3, 3, '#94a3b8');
    pxRect(g, 17, 17, 3, 3, '#94a3b8');
    pxRect(g, 4, 4, 14, 14, '#090d14');
    pxRect(g, 5, 5, 12, 12, '#e2e8f0');
    pxRect(g, 6, 6, 10, 10, '#94a3b8');
    pxRect(g, 8, 8, 6, 6, '#ef4444');
    pxRect(g, 10, 10, 2, 2, '#fef08a');
  });

  registerCanvasTexture(scene, 'purple_orb', 16, 16, (g) => {
    pxRect(g, 4, 1, 8, 14, '#090d14');
    pxRect(g, 1, 4, 14, 8, '#090d14');
    pxRect(g, 4, 2, 8, 12, '#7e22ce');
    pxRect(g, 2, 4, 12, 8, '#7e22ce');
    pxRect(g, 4, 3, 8, 10, '#c084fc');
    pxRect(g, 3, 5, 10, 6, '#c084fc');
    pxRect(g, 5, 4, 4, 4, '#f3e8ff');
    pxRect(g, 6, 5, 2, 2, '#ffffff');
  });

  registerCanvasTexture(scene, 'boss_0', 56, 60, (g) => {
    pxRect(g, 12, 4, 32, 30, '#09090b');
    pxRect(g, 10, 8, 36, 24, '#18181b');
    pxRect(g, 6, 28, 44, 24, '#09090b');
    pxRect(g, 8, 30, 40, 20, '#18181b');
    pxRect(g, 14, 50, 10, 9, '#09090b');
    pxRect(g, 32, 50, 10, 9, '#09090b');
    pxRect(g, 14, 14, 12, 9, '#38bdf8');
    pxRect(g, 30, 14, 12, 9, '#38bdf8');
    pxRect(g, 26, 17, 4, 2, '#94a3b8');
    pxRect(g, 16, 16, 8, 5, '#ffffff');
    pxRect(g, 32, 16, 8, 5, '#ffffff');
    pxRect(g, 11, 6, 2, 6, '#a855f7');
    pxRect(g, 43, 10, 2, 8, '#a855f7');
    pxRect(g, 7, 34, 2, 10, '#7e22ce');
  });

  registerCanvasTexture(scene, 'drone', 24, 20, (g) => {
    pxRect(g, 10, 1, 4, 3, '#64748b');
    pxRect(g, 4, 4, 16, 11, '#0f1218');
    pxRect(g, 5, 5, 14, 9, '#94a3b8');
    pxRect(g, 6, 5, 12, 3, '#e2e8f0');
    pxRect(g, 7, 8, 10, 5, '#0f172a');
    pxRect(g, 8, 9, 2, 2, '#38bdf8');
    pxRect(g, 14, 9, 2, 2, '#38bdf8');
    pxRect(g, 11, 11, 2, 1, '#ef4444');
    pxRect(g, 3, 13, 3, 5, '#ef4444');
    pxRect(g, 18, 13, 3, 5, '#ef4444');
  });

  // Dron del Enjambre Autónomo (evolución de los Drones): negro mate con luces y hélices verdes,
  // para que se note que ya es otra arma.
  registerCanvasTexture(scene, 'drone_swarm', 24, 20, (g) => {
    pxRect(g, 10, 0, 4, 2, '#22c55e');
    pxRect(g, 11, 2, 2, 2, '#14532d');
    pxRect(g, 3, 4, 18, 11, '#020304');
    pxRect(g, 4, 5, 16, 9, '#111318');
    pxRect(g, 5, 5, 14, 2, '#2a2f38');
    pxRect(g, 6, 8, 12, 5, '#000000');
    pxRect(g, 7, 9, 3, 2, '#4ade80');
    pxRect(g, 14, 9, 3, 2, '#4ade80');
    pxRect(g, 8, 9, 1, 1, '#dcfce7');
    pxRect(g, 15, 9, 1, 1, '#dcfce7');
    pxRect(g, 11, 12, 2, 1, '#22c55e');
    pxRect(g, 1, 13, 5, 2, '#22c55e');
    pxRect(g, 18, 13, 5, 2, '#22c55e');
    pxRect(g, 2, 15, 3, 3, '#020304');
    pxRect(g, 19, 15, 3, 3, '#020304');
  });

  registerCanvasTexture(scene, 'bolt', 16, 16, (g) => {
    pxRect(g, 5, 1, 6, 14, '#0f1218');
    pxRect(g, 3, 3, 10, 10, '#0f1218');
    pxRect(g, 4, 4, 8, 8, '#cbd5e1');
    pxRect(g, 5, 5, 6, 6, '#f8fafc');
    pxRect(g, 6, 6, 3, 3, '#ffffff');
  });

  // GEMAS DE XP (estilo «Chispa de energía», 12/12/2026): un rayo de cristal con el núcleo brillante,
  // una textura por color (xp_gem_yellow / _blue / _red; antes 'bolt' teñido). El halo que late debajo,
  // el bote y las chispitas los dibuja combat.js → drawGemFx.
  const XP_GEM_SHAPE = [
    '.....oooo.',
    '....owllo.',
    '...ollmo..',
    '..ollmo...',
    '.owllooooo',
    'olllllllmo',
    'oooolllmo.',
    '...olmmo..',
    '..olmmo...',
    '.olmdo....',
    '.omdo.....',
    '.ooo......'
  ];
  const XP_GEM_PAL = {
    yellow: { o: '#3b2300', d: '#b45309', m: '#f59e0b', l: '#fde047', w: '#fffbeb' },
    blue: { o: '#0b1e3b', d: '#1d4ed8', m: '#38bdf8', l: '#a5f3fc', w: '#ffffff' },
    red: { o: '#3b0707', d: '#991b1b', m: '#ef4444', l: '#fca5a5', w: '#fff1f2' }
  };
  Object.entries(XP_GEM_PAL).forEach(([tier, pal]) => {
    registerCanvasTexture(scene, `xp_gem_${tier}`, 10, 12, (g) => {
      XP_GEM_SHAPE.forEach((row, y) => row.split('').forEach((ch, x) => { if (pal[ch]) pxRect(g, x, y, 1, 1, pal[ch]); }));
    });
  });

  // Bala del enemigo dorado: estrella de 4 puntas (gira al volar) con núcleo rojo, para que no se
  // confunda con las gemas de XP (rombos lisos y quietos).
  registerCanvasTexture(scene, 'golden_shot', 18, 18, (g) => {
    const O = '#1c0f02';
    // Contorno oscuro
    pxRect(g, 7, 0, 4, 18, O);
    pxRect(g, 0, 7, 18, 4, O);
    pxRect(g, 4, 4, 10, 10, O);
    // Puntas naranjas
    pxRect(g, 8, 1, 2, 16, '#f97316');
    pxRect(g, 1, 8, 16, 2, '#f97316');
    // Cuerpo dorado
    pxRect(g, 5, 5, 8, 8, '#facc15');
    pxRect(g, 7, 3, 4, 12, '#facc15');
    pxRect(g, 3, 7, 12, 4, '#facc15');
    // Núcleo rojo con brillo
    pxRect(g, 7, 7, 4, 4, '#dc2626');
    pxRect(g, 7, 7, 2, 2, '#fef3c7');
  });

  // ESTRELLA DORADA (16/12/2026): lo que disparan los enemigos dorados (systems/goldenEnemies.js), con brillo y
  // estela. Estrella de 5 puntas de 22x22: contorno oscuro, cuerpo dorado, borde claro y corazón naranja.
  registerCanvasTexture(scene, 'golden_star', 22, 22, (g) => {
    const pts = (R, r) => {
      const out = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const rad = i % 2 ? r : R;
        out.push([11 + Math.cos(a) * rad, 11.5 + Math.sin(a) * rad]);
      }
      return out;
    };
    const fill = (list, color) => {
      g.fillStyle = color;
      g.beginPath();
      list.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fill();
    };
    fill(pts(11, 4.6), '#1c0f02');   // contorno
    fill(pts(9.4, 3.8), '#facc15');  // cuerpo
    fill(pts(5.2, 2.2), '#f97316');  // corazón
    g.fillStyle = '#fffbeb';          // brillo
    g.fillRect(9, 4, 2, 3);
    g.fillRect(5, 9, 2, 1);
  });

  // Icono del HUD para "Protocolo Lázaro": corazón pixel-art con un halo dorado encima
  // (el mismo motivo que el icono de la tienda, que allí se hace con CSS).
  registerCanvasTexture(scene, 'hud_halo_heart', 16, 20, (g) => {
    // Halo (anillo elíptico)
    pxRect(g, 5, 0, 6, 1, '#fef08a');
    pxRect(g, 3, 1, 2, 1, '#facc15');
    pxRect(g, 11, 1, 2, 1, '#facc15');
    pxRect(g, 5, 2, 6, 1, '#eab308');
    // Corazón de 7x6 "píxeles" a escala 2, con contorno oscuro de 1 px
    const heart = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
    const ox = 1, oy = 6;
    const cell = (color, dx, dy) => heart.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === '#') pxRect(g, ox + x * 2 + dx, oy + y * 2 + dy, 2, 2, color);
      }
    });
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy]) => cell('#090d14', dx, dy));
    cell('#ef4444', 0, 0);
    pxRect(g, ox + 2, oy + 2, 2, 2, '#fca5a5');
    pxRect(g, ox + 8, oy + 8, 4, 2, '#b91c1c');
  });

  // Pila de gemas de XP: se forma al juntar muchas gemas fuera de pantalla (ver combat.js).
  registerCanvasTexture(scene, 'xp_pile', 24, 22, (g) => {
    pxRect(g, 3, 18, 18, 3, 'rgba(0,0,0,0.45)');
    // gema izquierda
    pxRect(g, 3, 9, 8, 10, '#0f1218');
    pxRect(g, 4, 10, 6, 8, '#ca8a04');
    pxRect(g, 5, 11, 3, 4, '#fde047');
    // gema derecha
    pxRect(g, 13, 9, 8, 10, '#0f1218');
    pxRect(g, 14, 10, 6, 8, '#ca8a04');
    pxRect(g, 15, 11, 3, 4, '#fde047');
    // gema central (encima)
    pxRect(g, 9, 1, 6, 17, '#0f1218');
    pxRect(g, 7, 4, 10, 11, '#0f1218');
    pxRect(g, 8, 5, 8, 9, '#eab308');
    pxRect(g, 9, 6, 6, 7, '#facc15');
    pxRect(g, 10, 7, 3, 3, '#fef9c3');
  });

  // Cofres que sueltan jefes y dorados (combat.js → spawnBossLootChest): de MADERA si la recompensa
  // es normal y DORADO si trae una evolución (refreshChestKinds).
  registerCanvasTexture(scene, 'chest_wood', 32, 28, (g) => {
    pxRect(g, 4, 22, 24, 5, 'rgba(0,0,0,0.5)');
    pxRect(g, 3, 7, 26, 17, '#090d14');
    pxRect(g, 4, 8, 24, 15, '#7c4a1e');      // madera
    pxRect(g, 4, 8, 24, 2, '#a0642c');       // tapa iluminada
    pxRect(g, 4, 11, 24, 1, '#5b3413');      // vetas
    pxRect(g, 4, 18, 24, 1, '#5b3413');
    pxRect(g, 4, 14, 24, 2, '#090d14');      // junta de la tapa
    pxRect(g, 4, 8, 3, 15, '#6b7280');       // herrajes de hierro
    pxRect(g, 25, 8, 3, 15, '#6b7280');
    pxRect(g, 5, 8, 1, 15, '#9ca3af');
    pxRect(g, 26, 8, 1, 15, '#9ca3af');
    pxRect(g, 13, 12, 6, 7, '#090d14');      // cerradura
    pxRect(g, 14, 13, 4, 5, '#9ca3af');
    pxRect(g, 15, 15, 2, 2, '#1f2937');
  });
  registerCanvasTexture(scene, 'chest_gold', 32, 28, (g) => {
    pxRect(g, 4, 22, 24, 5, 'rgba(0,0,0,0.5)');
    pxRect(g, 3, 7, 26, 17, '#090d14');
    pxRect(g, 4, 8, 24, 15, '#ca8a04');      // oro
    pxRect(g, 5, 9, 22, 5, '#facc15');
    pxRect(g, 4, 8, 24, 2, '#fef08a');
    pxRect(g, 4, 14, 24, 2, '#090d14');
    pxRect(g, 4, 21, 24, 2, '#a16207');
    pxRect(g, 4, 8, 3, 15, '#fde047');       // herrajes claros
    pxRect(g, 25, 8, 3, 15, '#fde047');
    pxRect(g, 7, 10, 2, 2, '#ffffff');       // destellos
    pxRect(g, 22, 17, 2, 2, '#fffbeb');
    pxRect(g, 13, 12, 6, 7, '#090d14');      // cerradura con gema morada (evolución)
    pxRect(g, 14, 13, 4, 5, '#fef08a');
    pxRect(g, 15, 14, 2, 3, '#c026d3');
  });

  // Flecha de brújula del HUD (apunta a la derecha; se gira y se tiñe al usarla). Va en blanco y
  // grises para que el tinte dé el color (portal cian, cofre/puerta dorado) y conserve el volumen.
  // Columnas de la punta: x 11-21, cada una 1 px más baja por arriba y por abajo; cola: x 2-11.
  registerCanvasTexture(scene, 'hud_arrow', 24, 24, (g) => {
    const spans = [];
    for (let x = 2; x <= 10; x++) spans.push([x, 9, 14]);              // cola (6 px de alto)
    for (let x = 11; x <= 21; x++) { const h = 22 - x; spans.push([x, 12 - h, 11 + h]); } // punta
    // Contorno oscuro de 1 px
    spans.forEach(([x, y0, y1]) => pxRect(g, x - 1, y0 - 1, 3, y1 - y0 + 3, '#0b0f17'));
    // Relleno: claro arriba, medio en el centro, sombra abajo
    spans.forEach(([x, y0, y1]) => {
      const mid = Math.round((y0 + y1) / 2);
      pxRect(g, x, y0, 1, mid - y0 + 1, '#ffffff');
      pxRect(g, x, mid + 1, 1, y1 - mid, '#b8bcc6');
    });
    // Brillo en el borde superior de la punta y muesca en la cola
    for (let x = 12; x <= 18; x++) pxRect(g, x, 12 - (22 - x) + 1, 1, 1, '#ffffff');
    pxRect(g, 2, 11, 2, 2, '#0b0f17');
  });

  // Cofre del Operador Corrupto: madera morada, herrajes dorados y cerradura que brilla.
  registerCanvasTexture(scene, 'corrupt_chest', 36, 32, (g) => {
    pxRect(g, 4, 27, 28, 4, 'rgba(0,0,0,0.5)');
    pxRect(g, 2, 7, 32, 22, '#090d14');
    // tapa
    pxRect(g, 3, 8, 30, 7, '#3b0764');
    pxRect(g, 4, 9, 28, 3, '#6b21a8');
    pxRect(g, 4, 8, 28, 1, '#c084fc');
    // cuerpo
    pxRect(g, 3, 16, 30, 12, '#2e1065');
    pxRect(g, 4, 17, 28, 4, '#4c1d95');
    pxRect(g, 3, 15, 30, 1, '#090d14');
    // herrajes
    pxRect(g, 3, 8, 3, 20, '#facc15');
    pxRect(g, 30, 8, 3, 20, '#facc15');
    pxRect(g, 4, 8, 1, 20, '#fef08a');
    pxRect(g, 3, 26, 30, 2, '#ca8a04');
    pxRect(g, 6, 14, 24, 1, '#ca8a04');
    // runas
    pxRect(g, 9, 20, 2, 5, '#e879f9');
    pxRect(g, 8, 22, 4, 1, '#e879f9');
    pxRect(g, 25, 20, 2, 5, '#e879f9');
    pxRect(g, 24, 22, 4, 1, '#e879f9');
    // cerradura
    pxRect(g, 14, 12, 8, 10, '#090d14');
    pxRect(g, 15, 13, 6, 8, '#facc15');
    pxRect(g, 16, 14, 4, 5, '#a21caf');
    pxRect(g, 17, 15, 2, 2, '#f5d0fe');
    pxRect(g, 17, 18, 2, 2, '#090d14');
  });

  // CHATARRA: ENGRANAJE PLATEADO (15/12/2026; antes la imagen img/Items/chapa.png, que ya no se carga).
  // 16x16: rueda de 8 dientes con buje y agujero central, contorno oscuro y luz de arriba a la izquierda (como las
  // gemas de XP). El halo plateado y el destello del suelo los dibuja combat.js → drawGemFx.
  registerCanvasTexture(scene, 'chapa_fallback', 16, 16, (g) => {
    const N = 16;
    const cx = 7.5;
    const cy = 7.5;
    // 0: hueco · 1: diente · 2: cuerpo · 3: buje (anillo alrededor del agujero)
    const part = (x, y) => {
      const dx = x - cx;
      const dy = y - cy;
      const r = Math.hypot(dx, dy);
      if (r <= 1.6) return 0;                          // agujero central
      if (r <= 2.9) return 3;                          // buje
      if (r <= 5.4) return 2;                          // cuerpo
      if (r > 7.6) return 0;
      const a = (Math.atan2(dy, dx) + Math.PI * 2 + Math.PI / 8) % (Math.PI / 4);
      return Math.abs(a - Math.PI / 8) <= 0.27 ? 1 : 0; // 8 dientes anchos y cuadrados
    };
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const k = part(x, y);
        if (k) {
          const dx = x - cx;
          const dy = y - cy;
          const r = Math.max(1, Math.hypot(dx, dy));
          const light = (-dx - dy) / (r * 1.414); // 1 = arriba a la izquierda
          let col;
          if (k === 3) col = light > 0 ? '#e2e8f0' : '#94a3b8';
          else {
            col = '#cbd5e1';                                   // plata
            if (light > 0.5) col = '#ffffff';                  // reflejo
            else if (light > 0.1) col = '#f1f5f9';
            else if (light < -0.5) col = '#64748b';            // sombra
            else if (light < -0.1) col = '#94a3b8';
            if (k === 2 && r > 4.6) col = light > 0 ? '#e2e8f0' : '#7c8aa0'; // canto de la rueda
          }
          pxRect(g, x, y, 1, 1, col);
        } else {
          // Contorno oscuro alrededor de lo sólido (también dentro del agujero)
          const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) => {
            const nx = x + ox;
            const ny = y + oy;
            return nx >= 0 && ny >= 0 && nx < N && ny < N && part(nx, ny);
          });
          if (near) pxRect(g, x, y, 1, 1, '#1e293b');
        }
      }
    }
  });
  registerCanvasTexture(scene, 'medkit', 18, 16, (g) => {
    pxRect(g, 6, 1, 6, 3, '#0f1218');
    pxRect(g, 2, 3, 14, 11, '#0f1218');
    pxRect(g, 3, 4, 12, 9, '#dc2626');
    pxRect(g, 8, 6, 2, 5, '#ffffff');
    pxRect(g, 6, 8, 6, 1, '#ffffff');
  });

  registerCanvasTexture(scene, 'magnet_drop', 20, 20, (g) => {
    pxRect(g, 2, 2, 16, 16, '#090d14');
    pxRect(g, 3, 3, 5, 10, '#ef4444');
    pxRect(g, 12, 3, 5, 10, '#ef4444');
    pxRect(g, 4, 4, 2, 8, '#fca5a5');
    pxRect(g, 13, 4, 2, 8, '#fca5a5');
    pxRect(g, 3, 11, 14, 6, '#dc2626');
    pxRect(g, 7, 9, 6, 4, '#2b303b');
    pxRect(g, 3, 2, 5, 3, '#e2e8f0');
    pxRect(g, 12, 2, 5, 3, '#e2e8f0');
    pxRect(g, 4, 2, 2, 2, '#ffffff');
    pxRect(g, 13, 2, 2, 2, '#ffffff');
  });

  // Bote de ZDRINK: lata magenta con franja cian, una "Z" verde lima y tapa plateada.
  registerCanvasTexture(scene, 'zdrink_drop', 14, 22, (g) => {
    pxRect(g, 2, 1, 10, 20, '#090d14');     // contorno
    pxRect(g, 1, 3, 12, 16, '#090d14');
    pxRect(g, 3, 2, 8, 2, '#cbd5e1');       // tapa
    pxRect(g, 4, 2, 3, 1, '#ffffff');
    pxRect(g, 2, 4, 10, 15, '#c026d3');     // cuerpo
    pxRect(g, 2, 4, 2, 15, '#e879f9');      // brillo izquierdo
    pxRect(g, 10, 4, 2, 15, '#86198f');     // sombra derecha
    pxRect(g, 2, 8, 10, 2, '#22d3ee');      // franja
    pxRect(g, 2, 16, 10, 1, '#22d3ee');
    pxRect(g, 5, 11, 4, 1, '#a3e635');      // Z
    pxRect(g, 7, 12, 2, 1, '#a3e635');
    pxRect(g, 6, 13, 2, 1, '#a3e635');
    pxRect(g, 5, 14, 4, 1, '#a3e635');
    pxRect(g, 3, 19, 8, 1, '#94a3b8');      // base
  });

  registerCanvasTexture(scene, 'bomb_drop', 22, 24, (g) => {
    pxRect(g, 15, 1, 2, 2, '#fef08a');
    pxRect(g, 14, 2, 4, 2, '#f97316');
    pxRect(g, 16, 0, 2, 2, '#ffffff');
    pxRect(g, 13, 3, 2, 2, '#d6b37c');
    pxRect(g, 11, 4, 2, 2, '#b68d52');
    pxRect(g, 9, 5, 6, 3, '#090d14');
    pxRect(g, 10, 6, 4, 2, '#94a3b8');
    pxRect(g, 5, 8, 12, 14, '#090d14');
    pxRect(g, 3, 10, 16, 10, '#090d14');
    pxRect(g, 6, 9, 10, 12, '#1e293b');
    pxRect(g, 4, 11, 14, 8, '#1e293b');
    pxRect(g, 5, 11, 12, 7, '#0f172a');
    pxRect(g, 6, 11, 3, 2, '#64748b');
    pxRect(g, 5, 13, 2, 2, '#475569');
  });

  // Puñito (weapons/punch.js): puño cerrado mirando a la derecha (se gira hacia el objetivo), con el
  // puño de la manga a la izquierda.
  // Más grande que antes (16x12 → 24x18) y con los cuatro dedos marcados, para que se lea como un
  // puño (y en punch.js se dibuja además a escala PUNCH.scale).
  registerCanvasTexture(scene, 'fist', 24, 18, (g) => {
    pxRect(g, 0, 5, 6, 8, '#0f1d33');      // manga (contorno)
    pxRect(g, 0, 6, 5, 6, '#1e3a5f');      // manga
    pxRect(g, 1, 7, 3, 2, '#2f5d8a');
    pxRect(g, 5, 4, 2, 10, '#e5e7eb');     // puño de la camisa
    pxRect(g, 7, 1, 16, 16, '#3b2418');    // contorno de la mano
    pxRect(g, 8, 2, 14, 14, '#f2c09a');    // mano
    pxRect(g, 15, 2, 7, 14, '#eab08a');    // dedos doblados (algo más oscuros)
    pxRect(g, 21, 3, 1, 12, '#c98b62');    // nudillos (sombra)
    pxRect(g, 15, 5, 7, 1, '#9a5f3c');     // separación de los dedos
    pxRect(g, 15, 8, 7, 1, '#9a5f3c');
    pxRect(g, 15, 11, 7, 1, '#9a5f3c');
    pxRect(g, 18, 3, 2, 1, '#fde2c8');     // brillo de los nudillos
    pxRect(g, 18, 6, 2, 1, '#fde2c8');
    pxRect(g, 18, 9, 2, 1, '#fde2c8');
    pxRect(g, 18, 12, 2, 1, '#fde2c8');
    pxRect(g, 9, 11, 7, 3, '#3b2418');     // pulgar (contorno)
    pxRect(g, 10, 11, 6, 2, '#e0a77f');    // pulgar
    pxRect(g, 9, 3, 4, 2, '#fde2c8');      // brillo del dorso
  });

  // Torreta automática (weapons/turret.js): trípode con caja (base), cañón aparte (gira hacia el
  // objetivo; su origen va en la parte de atrás) y la bala.
  registerCanvasTexture(scene, 'turret_base', 22, 18, (g) => {
    pxRect(g, 2, 13, 18, 4, 'rgba(0,0,0,0.35)');   // sombra
    pxRect(g, 3, 9, 2, 7, '#111827');              // patas del trípode
    pxRect(g, 17, 9, 2, 7, '#111827');
    pxRect(g, 10, 10, 2, 7, '#111827');
    pxRect(g, 5, 3, 12, 8, '#111827');             // caja
    pxRect(g, 6, 4, 10, 6, '#f59e0b');
    pxRect(g, 6, 4, 10, 2, '#fcd34d');
    pxRect(g, 7, 7, 3, 1, '#78350f');              // rejilla
    pxRect(g, 12, 7, 3, 1, '#78350f');
    pxRect(g, 10, 1, 2, 3, '#111827');             // antena
    pxRect(g, 10, 0, 2, 1, '#ef4444');
  });
  registerCanvasTexture(scene, 'turret_gun', 16, 6, (g) => {
    pxRect(g, 0, 0, 7, 6, '#111827');
    pxRect(g, 1, 1, 5, 4, '#4b5563');
    pxRect(g, 6, 1, 10, 4, '#111827');
    pxRect(g, 7, 2, 8, 2, '#9ca3af');
    pxRect(g, 14, 1, 2, 4, '#111827');
  });
  registerCanvasTexture(scene, 'turret_bullet', 8, 4, (g) => {
    pxRect(g, 0, 1, 8, 2, 'rgba(250, 204, 21, 0.5)');
    pxRect(g, 3, 0, 5, 4, '#facc15');
    pxRect(g, 5, 1, 3, 2, '#fef9c3');
  });
  // EVO «Ejército Esquirlado» (weapons/turret.js): torretas de DIAMANTE sobre ruedas (te siguen),
  // doble cañón de cristal y balas que son esquirlas. Las estrellitas y las púas de anclaje se dibujan
  // aparte (drawBars / drawPatrolGround en turret.js).
  registerCanvasTexture(scene, 'turret_base_evo', 26, 24, (g) => {
    const OUT = '#0c1a2e';
    pxRect(g, 4, 21, 18, 3, 'rgba(0,0,0,0.35)');           // sombra
    pxRect(g, 7, 17, 12, 2, OUT);                            // eje
    [[2, 16], [19, 16]].forEach(([x, y]) => {                // ruedas con tapacubos plateado
      pxRect(g, x, y, 5, 5, OUT);
      pxRect(g, x + 1, y + 1, 3, 3, '#475569');
      pxRect(g, x + 2, y + 2, 1, 1, '#e2e8f0');
    });
    // Diamante tallado: corona (filas 1-5), cintura (6) y pabellón en punta (7-19). Medio ancho por fila.
    const rows = [];
    for (let y = 1; y <= 5; y++) rows.push([y, 4 + y]);
    rows.push([6, 10]);
    for (let y = 7; y <= 19; y++) rows.push([y, Math.max(0, Math.round(10 - (y - 7) * 0.85))]);
    pxRect(g, 13 - 5, 0, 11, 1, OUT);
    rows.forEach(([y, h]) => pxRect(g, 13 - h - 1, y, 2 * h + 3, 1, OUT));
    pxRect(g, 12, 20, 3, 1, OUT);
    rows.forEach(([y, h]) => {
      if (y <= 5) {
        pxRect(g, 13 - h, y, 3, 1, '#7dd3fc');               // faceta izquierda
        pxRect(g, 13 - h + 3, y, Math.max(1, 2 * h - 5), 1, '#e0f2fe'); // mesa
        pxRect(g, 13 + h - 2, y, 3, 1, '#38bdf8');           // faceta derecha
      } else if (y === 6) {
        pxRect(g, 13 - h, y, 2 * h + 1, 1, '#f0f9ff');       // cintura brillante
      } else {
        const dark = y > 15;
        pxRect(g, 13 - h, y, h, 1, dark ? '#38bdf8' : '#7dd3fc');
        pxRect(g, 13, y, 1, 1, dark ? '#7dd3fc' : '#e0f2fe');
        if (h > 0) pxRect(g, 14, y, h, 1, dark ? '#0c4a6e' : '#0ea5e9');
      }
    });
    // Brillo diagonal en la corona y destellos
    [[9, 2], [10, 3], [11, 4], [8, 9], [9, 10]].forEach(([x, y]) => pxRect(g, x, y, 1, 1, '#ffffff'));
    pxRect(g, 17, 2, 1, 1, '#ffffff');
  });
  registerCanvasTexture(scene, 'turret_gun_evo', 18, 9, (g) => {
    const OUT = '#0c1a2e';
    pxRect(g, 0, 1, 7, 7, OUT);                              // núcleo de cristal
    pxRect(g, 1, 2, 5, 5, '#7dd3fc');
    pxRect(g, 2, 3, 2, 2, '#e0f2fe');
    pxRect(g, 4, 5, 1, 1, '#38bdf8');
    pxRect(g, 6, 0, 12, 3, OUT);                             // cañón de arriba
    pxRect(g, 7, 1, 9, 1, '#e0f2fe');
    pxRect(g, 6, 6, 12, 3, OUT);                             // cañón de abajo
    pxRect(g, 7, 7, 9, 1, '#bae6fd');
    pxRect(g, 16, 0, 2, 3, '#ffffff');                       // bocas
    pxRect(g, 16, 6, 2, 3, '#ffffff');
  });
  registerCanvasTexture(scene, 'turret_bullet_evo', 10, 6, (g) => {
    pxRect(g, 0, 2, 4, 2, 'rgba(224, 242, 254, 0.5)');      // estela
    pxRect(g, 5, 0, 2, 1, '#7dd3fc');                        // esquirla (rombo)
    pxRect(g, 3, 1, 6, 1, '#bae6fd');
    pxRect(g, 2, 2, 8, 2, '#ffffff');
    pxRect(g, 3, 4, 6, 1, '#7dd3fc');
    pxRect(g, 5, 5, 2, 1, '#38bdf8');
  });

  // Señal PCI (weapons/pci.js): llamita de dos fotogramas (se alternan para que parpadee).
  [0, 1].forEach(frame => {
    registerCanvasTexture(scene, `pci_flame_${frame}`, 16, 20, (g) => {
      const s = frame === 1 ? 1 : 0; // la punta se mueve un poco
      pxRect(g, 3, 9, 10, 10, '#7c2d12');     // contorno
      pxRect(g, 5, 5 + s, 6, 5, '#7c2d12');
      pxRect(g, 7 - s, 1 + s, 3, 5, '#7c2d12');
      pxRect(g, 4, 10, 8, 8, '#ea580c');      // fuera
      pxRect(g, 6, 6 + s, 4, 5, '#ea580c');
      pxRect(g, 8 - s, 2 + s, 1, 4, '#f97316');
      pxRect(g, 5, 12, 6, 5, '#f59e0b');      // medio
      pxRect(g, 7, 8 + s, 2, 4, '#f59e0b');
      pxRect(g, 6, 14, 4, 3, '#fde047');      // centro
      pxRect(g, 7, 12, 2, 2, '#fef9c3');
    });
  });

  registerCanvasTexture(scene, 'laser', 22, 6, (g) => {
    pxRect(g, 0, 0, 22, 6, 'rgba(239, 68, 68, 0.45)');
    pxRect(g, 2, 1, 18, 4, '#ef4444');
    pxRect(g, 4, 2, 14, 2, '#ffffff');
  });

  // Disparo del Enjambre Autónomo: láser verde.
  registerCanvasTexture(scene, 'swarm_laser', 22, 6, (g) => {
    pxRect(g, 0, 0, 22, 6, 'rgba(34, 197, 94, 0.5)');
    pxRect(g, 2, 1, 18, 4, '#22c55e');
    pxRect(g, 4, 2, 14, 2, '#dcfce7');
  });

  registerCanvasTexture(scene, 'domo_laser', 24, 8, (g) => {
    pxRect(g, 0, 0, 24, 8, 'rgba(34, 211, 238, 0.4)');
    pxRect(g, 2, 1, 20, 6, '#06b6d4');
    pxRect(g, 4, 2, 16, 4, '#a5f3fc');
    pxRect(g, 6, 3, 12, 2, '#ffffff');
  });

  registerCanvasTexture(scene, 'fusion_laser', 28, 10, (g) => {
    pxRect(g, 0, 0, 28, 10, 'rgba(250, 204, 21, 0.48)');
    pxRect(g, 2, 1, 24, 8, '#ca8a04');
    pxRect(g, 4, 2, 20, 6, '#facc15');
    pxRect(g, 6, 3, 16, 4, '#fef08a');
    pxRect(g, 9, 4, 10, 2, '#ffffff');
  });

  registerCanvasTexture(scene, 'ground_proc', 280, 280, (c) => {
    const blockW = 280;
    const blockH = 280;
    c.fillStyle = '#2b303b';
    c.fillRect(0, 0, blockW, blockH);
    c.fillStyle = '#1b1e26';
    c.fillRect(0, 0, blockW, 54);
    c.fillRect(0, 0, 54, blockH);
    c.fillStyle = '#64748b';
    c.fillRect(0, 54, blockW, 2);
    c.fillRect(54, 0, 2, blockH);
    c.fillStyle = '#0f1218';
    c.fillRect(0, 56, blockW, 2);
    c.fillRect(56, 0, 2, blockH);
    c.fillStyle = '#eab308';
    for (let m = 72; m < blockW - 16; m += 48) {
      c.fillRect(m, 26, 22, 3);
      c.fillRect(26, m, 3, 22);
    }
    c.fillStyle = '#363c4a';
    for (let sx = 58; sx < blockW; sx += 28) c.fillRect(sx, 58, 1, blockH - 58);
    for (let sy = 58; sy < blockH; sy += 28) c.fillRect(58, sy, blockW - 58, 1);
    c.fillStyle = '#14171f';
    c.fillRect(96, 115, 20, 2);
    c.fillRect(114, 117, 10, 2);
    c.fillRect(195, 205, 2, 18);
    c.fillStyle = '#3f6212';
    c.fillRect(62, 60, 4, 3);
    c.fillRect(150, 165, 5, 3);
  });

  registerCanvasTexture(scene, 'prop_barrel', 18, 24, (g) => {
    pxRect(g, 1, 18, 17, 5, 'rgba(0,0,0,0.42)');
    pxRect(g, 1, 0, 16, 20, '#0c0d10');
    pxRect(g, 2, 1, 14, 18, '#b91c1c');
    pxRect(g, 3, 1, 4, 18, '#ef4444');
    pxRect(g, 2, 7, 14, 5, '#facc15');
  });
  registerCanvasTexture(scene, 'prop_crate', 24, 24, (g) => {
    pxRect(g, 1, 18, 23, 5, 'rgba(0,0,0,0.42)');
    pxRect(g, 1, 0, 22, 20, '#0c0d10');
    pxRect(g, 2, 1, 20, 18, '#92400e');
    pxRect(g, 2, 1, 20, 4, '#d97706');
    pxRect(g, 9, 1, 6, 18, '#facc15');
  });
  registerCanvasTexture(scene, 'prop_barrier', 34, 20, (g) => {
    pxRect(g, 1, 14, 33, 6, 'rgba(0,0,0,0.42)');
    pxRect(g, 1, 0, 32, 16, '#0c0d10');
    pxRect(g, 2, 1, 30, 14, '#64748b');
    pxRect(g, 2, 1, 30, 4, '#94a3b8');
    pxRect(g, 7, 7, 5, 6, '#facc15');
    pxRect(g, 21, 7, 5, 6, '#facc15');
  });
  registerCanvasTexture(scene, 'prop_car', 54, 30, (g) => {
    pxRect(g, 1, 21, 53, 8, 'rgba(0,0,0,0.48)');
    pxRect(g, 1, 0, 52, 23, '#0c0d10');
    pxRect(g, 2, 7, 50, 14, '#9a3412');
    pxRect(g, 11, 1, 28, 7, '#475569');
    pxRect(g, 14, 3, 10, 4, '#0f172a');
    pxRect(g, 28, 3, 9, 4, '#0f172a');
    pxRect(g, 6, 10, 9, 5, '#c2410c');
    pxRect(g, 37, 13, 10, 5, '#c2410c');
    pxRect(g, 7, 18, 9, 6, '#090a0d');
    pxRect(g, 38, 18, 9, 6, '#090a0d');
  });
}
