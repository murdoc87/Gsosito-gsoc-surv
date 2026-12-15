// @ts-nocheck
// OBJETOS ROMPIBLES DEL MAPA (15/12/2026), como las antorchas y candelabros de Vampire Survivors: están
// repartidos por el mapa (aparecen FUERA DE LA VISTA, nunca delante del jugador) y, al romperlos con un
// disparo o un golpe (pisarlos no los rompe), sueltan un objeto. El autoapuntado los elige primero.
// Desde entonces los enemigos ya NO sueltan botiquines, ZDRINK, imanes ni bombas (solo XP y algo de
// chatarra): salen de aquí. Código: scenes/systems/breakables.js.
//
//   initial    cuántos hay ya repartidos al empezar la partida (y al salir de la sala CRA)
//   chance     probabilidad de que aparezca uno más cada `every` s (× la Suerte, como en VS)
//   max        como mucho tantos a la vez (al llegar, no aparecen más)
//   minDist / maxDist   a qué distancia del jugador aparecen (px; la pantalla mide ~850x480: siempre fuera
//              de la vista, con `viewMargin` px de margen)
//   farDist    los que se quedan más lejos que esto desaparecen (así van apareciendo por donde vas)
//   scale      tamaño del dibujo (16x24 px; × 1,6 ≈ 38 px de alto, el personaje mide 48)
//   art        dibujo de cada mapa (data/shifts → map): textura generada en js/textures.js. Para usar un
//              dibujo propio, cárgalo en SurvivorScene.preload() con esa misma clave.
//   drops      qué sueltan, con su peso (más peso = más a menudo). luck: true = la Suerte lo hace más
//              probable (como los objetos de VS); los demás, no.
//                type: el del suelo (combat.js → onCollectGem) · value: chatarra · tex: dibujo
//                minLevel: no sale hasta ese nivel del jugador (como el Rosario o el Vacuum de VS)
//   (VS, Mad Forest: aparece uno con un 10 % cada segundo, como mucho 10; sueltan sobre todo monedas
//   (peso 50) y bolsas (10), y el pollo (12), el reloj, el imán, el rosario o el trébol con poco peso.)
export const BREAKABLES = {
  initial: 6,
  chance: 0.1,
  every: 1,
  max: 10,
  minDist: 520,
  maxDist: 950,
  viewMargin: 60,
  farDist: 1400,
  scale: 1.6,
  art: { city: 'brk_bin', factory: 'brk_ext', forest: 'brk_lantern' },
  drops: [
    { type: 'scrap_chapa', weight: 40, value: 2 },               // chatarra
    { type: 'scrap_chapa', weight: 8, value: 10, big: true },    // saco de chatarra
    { type: 'medkit', weight: 14, tex: 'medkit', luck: true },   // botiquín (+30 PS)
    { type: 'zdrink', weight: 6, tex: 'zdrink_drop', luck: true },
    { type: 'magnet_drop', weight: 3, tex: 'magnet_drop', luck: true, minLevel: 8 }, // como el Vacuum de VS: no al principio
    { type: 'bomb_drop', weight: 2, tex: 'bomb_drop', luck: true, minLevel: 8 },
    { type: 'clover', weight: 1, tex: 'clover_drop', luck: true } // trébol: +0,1 de Suerte en la partida
  ]
};

// Suerte que da el trébol al recogerlo (como el Little Clover de VS: +10 %).
export const CLOVER_LUCK = 0.1;
