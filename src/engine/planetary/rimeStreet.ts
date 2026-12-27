import type { StreetPlan } from './urbanLayout';

// In the local street frame +X faces the tram. The opening between the
// storefronts keeps the diagonal, northbound walk to the platform clear.
export const rimeShops = [
  { id: 'bakery', name: 'Aurora Bakery', back: -10.1, end: -2.34, start: 8.6, door: 3.64 },
  { id: 'post', name: 'Survey Post', back: -8, end: -20.75, start: -13.46, door: -15.27 },
] as const;
export const rimePortals = [-2.25, -12.7, -20.4] as const;
export const benchZ = -0.034;
export const snowCat = { x: 4.54, z: -13.47, yaw: -0.78 };

// Positions measured from the pad in the city tangent frame. The terraced
// compounds sit between seeded lots and leave the radial roads intact.
export const iceLabs = [
  [-117, -192, 25, 11],
  [-50, -175, 19, 7],
  [61, -159, 27, 6],
  [144, -185, 27, 12],
  [-140, -272, 20, 19],
  [-61, -271, 36, 23],
  [65, -249, 30, 17],
  [154, -263, 21, 16],
  [-110, -347, 25, 31],
  [-42, -334, 20, 29],
  [50, -329, 25, 31],
  [121, -337, 19, 29],
  [-86, -459, 31, 44],
  [53, -445, 29, 42],
  [120, -440, 21, 41],
  [-470, -293, 23, 20],
  [-686, -353, 32, 28],
  [-761, -369, 31, 18],
  [-722, -460, 39, 43],
] as const;
export const iceLinks = [
  [0, 1],
  [2, 3],
  [4, 5],
  [5, 6],
  [6, 7],
  [8, 9],
  [9, 10],
  [10, 11],
  [12, 13],
  [13, 14],
  [16, 17],
  [16, 18],
] as const;
export function rimeStreet(s: StreetPlan) {
  const { plan: p } = s;
  s.deck('arcade', 0, 0, -10, 7.6, 40);
  s.deck('underpass', -7, 0, -8, 6.4, 11.46);
  s.deck('lay-by', 6.9, 0, -7.4, 6.2, 32);
  for (const shop of rimeShops) {
    const { id, name, end, start, door, back } = shop;
    const w = -3.8 - back,
      d = start - end,
      x = back + w / 2,
      z = (start + end) / 2;
    s.venue(id, name, [x, 2.7, z], [d, 5.4, w], [-1.85, 0, door], Math.PI / 2);
    s.deck(id, x, 0, z, w, d);
    s.solid(`${id}/wall`, back, 2.4, z, 0.19, 4.8, d);
    for (const at of [end, start]) s.solid(`${id}/side${at}`, x, 2.4, at, w, 4.8, 0.18);
    for (const [a, b] of [
      [end, door - 1.11],
      [door + 1.11, start],
    ] as const)
      s.solid(`${id}/pane${a}`, -3.8, 2.4, (a + b) / 2, 0.23, 4.8, b - a);
    s.solid(`${id}/counter`, back + 1.33, 0.62, z, 1.12, 1.24, d - 2.86);
    s.solid(`${id}/rack`, back + 0.28, 1.46, z, 0.56, 2.92, d - 0.43);
    s.walk(`${id}-service`, [back + 2.56, 0, start - 1.11], [back + 2.56, 0, end + 1.11]);
  }
  for (const z of rimePortals) {
    const wide = z === rimePortals[0];
    s.solid(`portal${z}`, -3.42, 1.94, z, 0.65, 3.88, 0.57);
    if (wide) s.solid('weather', 3.43, 2.14, z, 1.18, 4.28, 0.63);
    p.flight.push({
      id: `arch${z}`,
      center: s.point(0, 2.6, z),
      size: [8.24, 5.2, 0.7],
      yaw: p.yaw,
    });
  }
  for (const [a, b] of [
    [-2.55, 9.3],
    [-21.08, -12.43],
  ] as const)
    p.flight.push({
      id: `eave${a}`,
      center: s.point(-2.01, 4.7, (a + b) / 2),
      size: [4.53, 1, b - a],
      yaw: p.yaw,
    });
  p.flight.push({
    id: 'sheltered-passage',
    center: s.point(-3.26, 4.65, -7.41),
    size: [3.8, 1.14, 10.26],
    yaw: p.yaw,
  });
  s.solid('bench', -3.245, 0.53, benchZ, 0.89, 1.06, 2.84);
  s.solid('pastry', -4.25, 0.6, -1.299, 0.668, 1.26, 1.65);
  s.solid('table', -4.81, 0.59, 0.78, 1.56, 1.18, 2.86);
  const { x, z, yaw } = snowCat;
  s.solid('snowcat', x, 1.14, z, 2.57, 2.28, 4.2, yaw);
  p.flight.push({
    id: 'snowcat',
    center: s.point(x, 1.21, z),
    size: [2.64, 2.42, 4.4],
    yaw: p.yaw + yaw,
  });
  s.walk('arcade-watch', [-1.3, 0, -1.13], [-1.3, 0, -19.94]);
  s.walk('snow-crew', [1.21, 0, -1.12], [1.21, 0, -17.35]);
  s.walk('post-run', [-2.65, 0, -17.54], [-2.65, 0, -4.21]);
  for (const [i, [u, v, r, h]] of iceLabs.entries()) {
    const height = h + r * 1.41;
    const box = {
      id: `ice-lab-${i}`,
      center: [u, height / 2, p.pad + v] as [number, number, number],
      size: [2 * r, height, 2 * r] as [number, number, number],
      yaw: 0,
    };
    p.flight.push(box);
    p.solids.push(box);
  }
  for (const [i, j] of iceLinks) {
    const [u, v, , h] = iceLabs[i],
      [a, b, , k] = iceLabs[j];
    p.flight.push({
      id: `ice-bridge-${i}-${j}`,
      center: [(u + a) / 2, Math.max(h, k) + 3.6, p.pad + (v + b) / 2],
      size: [Math.hypot(u - a, v - b), 6.4, 7],
      yaw: Math.atan2(v - b, a - u),
    });
  }
}
