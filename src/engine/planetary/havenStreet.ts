import type { StreetPlan } from './urbanLayout';

export const quayShops = [
  { id: 'sunrise', name: 'Sunrise Bakery', z: 0 },
  { id: 'reef', name: 'Reef Florist', z: 10.4 },
] as const;
export const quayChairs = [
  [-1.95, -0.04],
  [-2.38, 4.52],
  [-2.35, 7.89],
  [-6.43, -2.62],
  [-9.74, -2.62],
] as const;
export const quayTrees = [
  [-2.97, -10.65],
  [-4.5, -15.71],
  [-10.8, -7.3],
  [-13.76, -13.6],
  [-16.87, -17.1],
  [-3.4, 17.1],
] as const;
export const coralGardens = [
  [-347, 211, 27],
  [-412, 247, 24],
  [-512, 224, 43],
  [-608, 221, 24],
  [-690, 251, 28],
] as const;
export const pens = [
  [-384, 190],
  [-446, 213],
  [-473, 252],
  [-558, 268],
  [-593, 269],
  [-638, 222],
  [-673, 189],
  [-719, 207],
] as const;

export function havenStreet(s: StreetPlan) {
  const { plan: p } = s;
  s.deck('quay', -9.5, 0, 2.5, 23, 41);
  s.solid('quay-rail', 1.92, 0.55, 2.5, 0.16, 1.1, 41);
  s.walk('seafront', [-1.895, 0, -2.95], [0.38, 0, -14.5]);
  p.flight.push(
    { id: 'quay-boardwalk', center: s.point(-9.5, -0.69, 2.5), size: [23, 1.42, 41], yaw: p.yaw },
    { id: 'seafront-rail', center: s.point(1.92, 0.55, 2.5), size: [0.2, 1.1, 41], yaw: p.yaw },
  );
  for (const shop of quayShops) {
    const { id, z } = shop;
    // The local storefront faces +X. Each shop opens between z + .68 and z + 3.88.
    s.venue(id, shop.name, [-8, 4.3, z], [10, 8.6, 8.2], [-1.28, 0, z + 2.28], Math.PI / 2);
    s.walk(`${id}-service`, [-8.75, 0, z + 2.28], [0.52, 0, z + 2.28]);
    for (const dir of [-1, 1]) s.solid(`${id}-end${dir}`, -8, 2, z + dir * 4.9, 8, 4, 0.2);
    s.solid(`${id}-rear`, -11.9, 2, z, 0.2, 4, 10);
    s.solid(`${id}-window`, -4.1, 2, z - 2.16, 0.2, 4, 5.68);
    s.solid(`${id}-jamb`, -4.1, 2, z + 4.44, 0.2, 4, 1.12);
    s.solid(`${id}-display`, -4.64, 0.59, z - 2.17, 1.32, 1.18, 5.1);
    s.solid(`${id}-cabinet`, -11.41, 1.4, z, 1.06, 2.8, 9.24);
    s.solid(`${id}-counter`, -8.1, 0.55, z + 4.05, 4.25, 1.1, 1.32);
    s.solid(`${id}-ceiling`, -8, 5.9, z, 8, 4.2, 10);
    for (const dz of [-4.3, 0.52, 3.92])
      s.solid(`${id}-planter-${dz}`, -3.523, 0.32, z + dz, 0.55, 0.64, 0.55);
    s.deck(`${id}-tile`, -8, 0.012, z, 8, 10);
    p.flight.push({
      id: `${id}-shade`,
      center: s.point(-2.87, 3.3, z),
      size: [2.44, 1.55, 10],
      yaw: p.yaw,
    });
  }
  s.solid('florist-bench', -8, 0.7, 8, 3.8, 1.4, 2.53);
  s.solid('menu', -2.79, 0.57, -1.38, 0.69, 1.14, 0.42);
  s.solid('quay-sign', -1.95, 2.68, -4.06, 3.52, 0.83, 0.2);
  for (const [i, [x, z]] of quayChairs.entries()) s.solid(`bistro-${i}`, x, 0.5, z, 1.42, 1, 2.05);
  for (const [i, [x, z]] of quayTrees.entries()) {
    s.solid(`palm-${i}`, x, 0.8, z, 1.85, 1.6, 1.85);
    p.flight.push({ id: `palm-${i}`, center: s.point(x, 3.6, z), size: [2.9, 7.2, 2.9], yaw: 0 });
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const x = side * (124 + i * 21),
        z = p.pad + 105 + (i % 2) * 6,
        id = `coast-palm-${side}-${i}`;
      p.solids.push({ id, center: [x, 0.8, z], size: [3, 1.6, 3], yaw: 0 });
      p.flight.push({ id, center: [x, 4, z], size: [3, 8, 3], yaw: 0 });
    }
  // Axis-aligned inner wharf runs from the public bridge to the moored yellow launch.
  const block = (id: string, x: number, z: number, w: number, h: number, d: number, base = 0) => ({
    id,
    center: [x, 0.4 + base + h / 2, p.pad + z] as const,
    size: [w, h, d] as const,
    yaw: 0,
  });
  for (const [id, x, z, width, depth] of [
    ['west-wharf', -200.5, 121.75, 36, 15.5],
    ['quay-stop', -179.5, 126.5, 7, 13],
  ] as const) {
    p.decks.push({ id, center: [x, 0.4, p.pad + z], width, depth, yaw: 0, grade: 0 });
  }
  p.solids.push(
    block('bridge-south', -169.255, 119.887, 13.21, 1.1, 0.14),
    block('bridge-north', -173.325, 114.113, 21.35, 1.1, 0.14),
    block('wharf-lip', -182.74, 131.25, 0.18, 1.06, 3.5),
    block('turn-rail', -183.62, 129.39, 2.1, 1.06, 0.18),
    block('stop-lip', -179.5, 132.82, 7, 1.06, 0.18),
    block('stop-end', -176.16, 126.5, 0.18, 1.06, 13),
    block('landing-bench', -177.02, 127.6, 1.08, 1.21, 6.32),
    block('landing-roof', -179.5, 127, 6, 0.84, 11.4, 2.57),
  );
  for (const x of [-181.83, -177.17])
    for (const z of [122.24, 131.76])
      p.solids.push(block(`wharf-post-${x}-${z}`, x, z, 0.27, 3.3, 0.27));
  p.walks.push({ id: 'pier', from: [-179.5, 0.4, p.pad + 130], to: [-179.5, 0.4, p.pad + 116] });
  p.flight.push(
    block('canal-bridge', -173.325, 117, 21.35, 2.5, 6, -1.4),
    block('quay-landing', -179.5, 127, 6.8, 4.31, 11.6),
    block('quay-launch', -175.5, 135.34, 9.65, 2.93, 3.62, -1.4),
  );
  for (const [i, [x, z, r]] of coralGardens.entries())
    p.flight.push(block(`reef-${i}`, x, z, r * 2, 22, r * 2, -1.4));
  for (const [i, [x, z]] of pens.entries())
    p.flight.push(block(`mariculture-${i}`, x, z, 31, 2.6, 31, -1.4));
}
