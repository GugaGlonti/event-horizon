// Station frame, independent of the Survey Hangar berth offset. In the
// lounge, -Z is the boarding pier and +X the panorama over the wing.
export const mantaOrigin = [19.8, -35.397, -8] as const;
export const mantaBoard = {
  at: [-7, 4.96, -9] as const,
  yaw: 0.64,
  width: 5.2,
  height: 2.86,
};
export const mantaColumns = [-19.5, -7.5, 4.5, 16.5].flatMap(
  (z) =>
    [
      [z === -7.5 ? -10.12 : -7.6, z],
      [9.8, z],
    ] as const,
);
export const cafe = { x: -8.7, z: 10.7, radius: 4.5 };
export const salon = { x: 6, z: 8.7, radius: 4.65 };
export const tables = [
  [4.2, 8.45],
  [6.8, 7.25],
  [7.85, 10.4],
] as const;
export const pots = [
  [3.5, 2.6],
  [10, 13.4],
  [-5.5, 4.4],
  [-5.6, -10.7],
  [6, -19.5],
  [-8, 20.2],
  [6, 20],
  [-9.6, -18],
] as const;
export const benches = [
  [-6.1, -5.7, 1.38],
  [6.9, -8, -1.34],
  [-6.9, -15.7, 1.18],
  [6.8, 16.9, -1.87],
  [-6.9, 17.4, 1.9],
] as const;

// Angles in plan run from +X towards +Z. The break in the brass rim and
// upholstery on the approach side gives access to the recessed carpet.
export const salonArc = { start: 1.74, end: 7.33, segments: 32 };
export const stoolAngles = [-0.86, -0.61, -0.36, -0.11, 0.14, 0.39, 0.64, 0.89];

type Blocker = [x: number, z: number, width: number, depth: number, height: number, yaw: number];
function loungeObstacles() {
  const boxes: Blocker[] = [
    [0, -23.9, 26, 0.2, 9, 0], // sealed boarding gate
    [-7.925, 23.9, 10.15, 0.2, 9, 0],
    [7.925, 23.9, 10.15, 0.2, 9, 0],
    [11.77, 0, 0.4, 48, 9, 0],
    [-12.87, 0, 0.26, 48, 9, 0],
  ];
  for (const [x, z] of mantaColumns) boxes.push([x, z, 0.83, 0.83, 8, 0]);
  for (const [x, z] of pots) boxes.push([x, z, 1.05, 1.05, 1.16, 0]);
  for (const [x, z] of tables) boxes.push([x, z, 1.17, 1.17, 0.72, 0]);
  for (const [x, z, yaw] of benches) {
    boxes.push([x, z, 5.5, 0.9, 1.08, yaw]);
    for (const k of [-3.1, 3.1])
      boxes.push([x + k * Math.cos(yaw), z - k * Math.sin(yaw), 0.42, 0.42, 2.1, 0]);
  }
  for (const a of stoolAngles) {
    const r = cafe.radius + 0.66;
    boxes.push([cafe.x + r * Math.cos(a), cafe.z + r * Math.sin(a), 0.53, 0.53, 0.85, -a]);
  }
  // Sliced footprints follow the curved bar without blocking the surrounding aisle.
  for (let k = 0; k < 16; k++) {
    const dz = ((k - 7.5) * cafe.radius) / 8;
    const w = 2 * Math.sqrt(cafe.radius ** 2 - dz * dz);
    boxes.push([cafe.x, cafe.z + dz, w, cafe.radius / 8, 1.22, 0]);
  }
  const span = (salonArc.end - salonArc.start) / salonArc.segments;
  for (let k = 0; k < salonArc.segments; k++) {
    const a = salonArc.start + span * (k + 0.5),
      r = salon.radius - (a < 3.08 ? 0.38 : 0.74);
    boxes.push([
      salon.x + r * Math.cos(a),
      salon.z + r * Math.sin(a),
      a < 3.08 ? 0.76 : 1.48,
      salon.radius * span,
      a < 2.73 ? 0.254 : 1.08,
      -a,
    ]);
  }
  return boxes;
}
export const mantaBlockers = loungeObstacles();
