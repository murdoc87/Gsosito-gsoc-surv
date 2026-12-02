// @ts-nocheck
// Multiplicador de daño de un arma según su tipo (campo `kind` de cada ficha de js/weapons/):
//   'melee'   cuerpo a cuerpo (Defensa)           → × meleeDamageMult del personaje
//   'ranged'  a distancia (Láser, Domo-Fish, Tamper) → × rangedDamageMult del personaje
//   'aura'    alrededor del jugador (Drones, Voceo) → sin ajuste de personaje
// Siempre se aplica el daño global (pasivas, Operador Corrupto...) y el Frenesí mientras dura.
// Los ajustes de cada personaje están en data/characters.js (mods).
export function getWeaponDamageMult(st, kind) {
  if (!st) return 1;
  let mult = st.globalDamageMult || 1;
  if (kind === 'melee') mult *= st.meleeDamageMult || 1;
  else if (kind === 'ranged') mult *= st.rangedDamageMult || 1;
  if (st.frenzyTimer > 0) mult *= st.frenzyDamageMult || 1;
  return mult;
}
