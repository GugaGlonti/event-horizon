import type { Firearm } from '@/engine/characters/groundWeapons';
import { isSidearm, models } from '@/engine/characters/groundWeapons';
import {
  brass,
  cloth,
  edge,
  fittingsBuilder,
  iron,
  recess,
  rubber,
  steel,
} from './equipmentGeometry';
import { receiverWidth } from './weaponParts';

function cradle(id: Firearm) {
  const side = isSidearm(id);
  const rim = (id === 'outlaw' ? 0.056 : receiverWidth(id) / 2) + 0.005;
  const base = fittingsBuilder(),
    catchArm = fittingsBuilder();
  const z = side ? -0.157 : -0.211;
  const low = id === 'outlaw' ? -0.064 : id === 'cerberus' ? -0.061 : -0.046;
  const d = side ? 0.194 : 0.286;
  // Both carriers use +X toward the animal. Two separated saddles leave
  // the cell bay and centre of the frame open even with the gun seated.
  base.plate(rim + 0.007, 0, z, 0.011, 0.078, d, cloth);
  base.plate(rim + 0.019, 0, z, 0.019, 0.053, d * 0.65, iron);
  base.plate(rim + 0.042, 0, z, 0.035, 0.038, d * 0.41, rubber);
  base.plate(rim + 0.004, 0, z, 0.006, 0.049, d * 0.93, rubber);
  for (const sign of [-1, 1]) {
    const anchor = z + sign * (side ? 0.072 : 0.115);
    base.plate(rim + 0.004, low / 2, anchor, 0.013, 0.086, 0.03, iron);
    base.plate(0, low, anchor, 2 * rim + 0.017, 0.011, 0.028, steel);
    base.plate(0, low + 0.006, anchor, 2 * rim, 0.005, 0.021, rubber);
    base.pin(-rim, low, anchor, 0.018, 0.018, iron);
    base.pin(-rim - 0.0095, low, anchor, 0.004, 0.01, brass);
    base.plate(rim + 0.004, 0.042, anchor, 0.022, 0.035, 0.028, cloth);
    base.strip(rim + 0.004, 0.054, anchor, 0.026, 0.008, 0.031, steel);
    // Thin outer jaws retreat below the receiver before the transfer starts.
    catchArm.plate(-0.004, 0.032, anchor, 0.012, 0.074, 0.022, iron, sign * 0.08);
    catchArm.pin(-0.011, 0.052, anchor, 0.006, 0.012, brass);
    catchArm.plate(0.001, 0.055, anchor, 0.006, 0.019, 0.022, rubber);
    if (!side) catchArm.strip(-0.011, 0.029, anchor, 0.002, 0.013, 0.006, '#62a7a5');
  }
  if (side) {
    catchArm.plate(-0.004, 0.023, z, 0.01, 0.025, 0.146, cloth);
    for (let i = 0; i < 14; i++)
      catchArm.strip(-0.0095, 0.03, z + 0.053 - i * 0.008, 0.002, 0.002, 0.004, edge);
    catchArm.plate(-0.01, 0.018, z, 0.005, 0.033, 0.038, steel);
    catchArm.plate(-0.013, 0.018, z, 0.004, 0.022, 0.027, recess);
    catchArm.strip(-0.016, 0.018, z, 0.003, 0.006, 0.019, brass);
  } else {
    base.plate(rim, 0.018, z, 0.009, 0.03, 0.146, steel);
    for (const sign of [-1, 1])
      base.pin(rim - 0.006, 0.015, z + sign * 0.044, 0.008, 0.024, recess);
  }
  return { base: base.parts, lock: catchArm.parts, rim, low };
}
export const cradles = new Map(models.map((id) => [id, cradle(id)]));

// During the first fraction of a draw the latch travels alone. Holstering
// reverses this sequence, so the receiver is fully seated before closure.
const latchTravel = 0.12;
export const release = (weight: number) => {
  const t = Math.min(1, Math.max(0, weight / latchTravel));
  return t * t * (3 - 2 * t);
};
export const transferWeight = (weight: number, manual: boolean) => {
  const delay = manual ? 0.22 : latchTravel;
  return Math.min(1, Math.max(0, (weight - delay) / (1 - delay)));
};

function grip(long: boolean) {
  const b = fittingsBuilder();
  b.plate(0, -0.091, 0.009, 0.053, 0.18, 0.061, rubber, -0.17);
  for (let i = 0; i < 5; i++)
    b.plate(0, -0.07 - i * 0.02, 0.004 + i * 0.003, 0.056, 0.006, 0.063, cloth, -0.17);
  b.plate(0, -0.179, 0.024, 0.062, 0.021, 0.075, steel);
  if (long) {
    b.plate(0, -0.049, -0.293, 0.077, 0.029, 0.153, rubber);
    for (let i = 0; i < 7; i++) b.plate(0, -0.051, -0.241 - i * 0.017, 0.08, 0.031, 0.006, iron);
  }
  return b.parts;
}
export const handGrips = { rifle: grip(true), pistol: grip(false) };
const insignia = fittingsBuilder();
insignia.plate(0, 0, 0, 0.006, 0.041, 0.061, '#a33925');
for (const z of [-0.008, 0.008])
  insignia.strip(-0.0035, 0, z, 0.0015, 0.022, 0.006, '#f8cb7c', -0.35);
export const factionPatch = insignia.parts;
