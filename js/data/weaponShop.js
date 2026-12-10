// @ts-nocheck
// ARMAS CHANG CHOO YO (pestaña de armas de la Tienda)
// Armas que NO salen en el ticket hasta comprarlas aquí (o salvo que el personaje empiece con ella:
// el Vigilante lleva la Defensa de serie). Se compran una vez y quedan para siempre, también con
// la expendedora apagada ("MEJORAS: OFF"): son contenido desbloqueado, no mejoras de estadísticas.
//   id      id del arma (js/weapons/: su nombre, icono y descripción salen de su ficha)
//   price   chatarra que cuesta (no lleva el recargo del 5 % de la expendedora)
//   blurb   texto de venta de la tienda
//   item    opcional: no es un arma sino un objeto, con su { name, icon } (p. ej. Cambio de cuadrante)
//   character  opcional: id del personaje de esta arma (data/characters.js). Sale BLOQUEADA en la
//              tienda hasta desbloquear a ese personaje con su logro; después hay que comprarla
//              igualmente. Si el logro es oculto o tiene secretReward, sale como "???" mientras tanto.
//              Quien ya la tuviera comprada la conserva. Sin character: a la venta desde el principio.
// Lo comprado se guarda en meta.weapons (js/meta.js). Para vender otra arma, añade otra línea.

export const SHOP_WEAPONS = [
  {
    id: 'baton',
    character: 'vigilante',
    price: 400,
    blurb: 'Porra reglamentaria de importación directa. Golpea en abanico a los que tienes delante y los hace retroceder. Una vez comprada, puede salirte en el ticket de mejoras con cualquier personaje.'
  },
  {
    id: 'turret',
    character: 'tecnico',
    price: 500,
    blurb: 'Prototipo del laboratorio, "caído de un camión". Se planta sola cerca de los enemigos, dispara y, cuando se le acaba la batería, revienta. Una vez comprada, puede salirte en el ticket de mejoras con cualquier personaje.'
  },
  {
    id: 'skeletons',
    character: 'responsable_sala',
    price: 600,
    blurb: 'Contrato de personal "de larga duración" firmado en el sótano. Levanta operadores esqueleto que van a por los enemigos y les pegan; si los rompen, sale otro. Una vez comprada, puede salirte en el ticket de mejoras con cualquier personaje.'
  },
  {
    // Objeto (no arma): 2 vetos por partida en el ticket de mejoras (systems/levelup.js; stats.vetoes).
    id: 'veto',
    item: { name: 'Cambio de cuadrante', icon: '🚫' },
    price: 450,
    blurb: 'Te cambian de cuadrante... y lo que no quieres, no te vuelve a tocar. En cada partida tienes 2 vetos: pulsa 🚫 en una opción del ticket de mejoras y no volverá a salirte en todo el turno.'
  }
];

// Huecos "Próximamente" que se ven después de las armas a la venta.
export const SHOP_WEAPON_SLOTS = 6;

const SHOP_WEAPON_IDS = new Set(SHOP_WEAPONS.map(w => w.id));

// ¿Es un arma que hay que comprar en la tienda para que salga en el ticket?
export function isShopWeapon(weaponId) {
  return SHOP_WEAPON_IDS.has(weaponId);
}
