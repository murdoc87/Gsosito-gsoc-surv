// @ts-nocheck
// ARMAS CHANG CHOO YO (pestaña de armas de la Tienda)
// Armas que NO salen en el ticket hasta comprarlas aquí (o salvo que el personaje empiece con ella:
// el Vigilante lleva la Defensa de serie). Se compran una vez y quedan para siempre, también con
// la expendedora apagada ("MEJORAS: OFF"): son contenido desbloqueado, no mejoras de estadísticas.
//   id      id del arma (js/weapons/: su nombre, icono y descripción salen de su ficha)
//   price   chatarra que cuesta (no lleva el recargo del 5 % de la expendedora)
//   blurb   texto de venta de la tienda
// Lo comprado se guarda en meta.weapons (js/meta.js). Para vender otra arma, añade otra línea.

export const SHOP_WEAPONS = [
  {
    id: 'baton',
    price: 400,
    blurb: 'Porra reglamentaria de importación directa. Golpea en abanico a los que tienes delante y los hace retroceder. Una vez comprada, puede salirte en el ticket de mejoras con cualquier personaje.'
  }
];

// Huecos "Próximamente" que se ven después de las armas a la venta.
export const SHOP_WEAPON_SLOTS = 6;

const SHOP_WEAPON_IDS = new Set(SHOP_WEAPONS.map(w => w.id));

// ¿Es un arma que hay que comprar en la tienda para que salga en el ticket?
export function isShopWeapon(weaponId) {
  return SHOP_WEAPON_IDS.has(weaponId);
}
