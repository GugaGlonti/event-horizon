import type { StreetPlan } from './urbanLayout';

export const arcades = [
  { id: 'sunroom', name: 'Sunroom patisserie', side: -1 },
  { id: 'meridian', name: 'Meridian travel office', side: 1 },
] as const;
export const palms = [
  [-5.7, -26],
  [-8, -40],
  [8, -35],
  [-13, -62],
  [14, -57],
  [6, 1.8],
  [-5, 2.4],
] as const;
export const blossoms = [
  [-12, -28],
  [-9, -52],
  [9, -42],
  [11, -66],
  [-4.8, -13.8],
  [5.3, -17],
] as const;
export const taxis = [
  [3, -15.8],
  [2, -32.5],
  [-4.8, -36.4],
] as const;
export const arcadeZ = -8.2,
  entranceZ = arcadeZ - 2.5;
export const fountainZ = -49;
export const coffee = { x: -4.74, z: -4.66 };

export function heliosStreet(s: StreetPlan) {
  s.deck('boulevard', 0, 0, -31, 42, 82);
  function obstacle(
    id: string,
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    flight = false,
  ) {
    s.solid(id, x, h / 2, z, w, h, d);
    if (flight)
      s.plan.flight.push({ id, center: s.point(x, h / 2, z), size: [w, h, d], yaw: s.plan.yaw });
  }
  for (const { id, name, side } of arcades) {
    const x = (value: number) => value * side;
    s.venue(
      id,
      name,
      [x(12.5), 6, arcadeZ],
      [20, 12, 13],
      [x(4.5), 0, entranceZ],
      (-side * Math.PI) / 2,
    );
    s.deck(id, x(12.5), 0, arcadeZ, 13, 20);
    const part = (key: string, u: number, z: number, w: number, h: number, d: number) =>
      obstacle(`${id}/${key}`, x(u), z, w, h, d);
    part('rear', 18.85, arcadeZ, 0.3, 12, 20);
    for (const dir of [-1, 1]) part(`return${dir}`, 14, arcadeZ + dir * 9.85, 10, 12, 0.3);
    for (let i = 0; i <= 4; i++) part(`arch${i}`, 6.45, arcadeZ - 10 + i * 5, 0.88, 6, 0.88);
    part('window-north', 9, -15.45, 0.26, 6, 5.5);
    part('window-south', 9, -3.45, 0.26, 6, 10.5);
    part('counter', 14, -4.7, 6, 1.1, 1.15);
    part('shelves', 14, -0.38, 7.4, 3.8, 0.72);
    for (const i of [12, 16]) part(`settee${i}`, i, -16.3, 3, 1.2, 1.08);
    for (const i of [11, 17]) part(`table${i}`, i, -14.5, 1.4, 0.84, 1.1);
    s.walk(`${id}-host`, [x(15), 0, entranceZ], [x(1.38), 0, entranceZ]);
  }
  obstacle('kiosk', coffee.x, coffee.z, 2.67, 3.42, 2.64, true);
  obstacle('central', -2.44, -3.86, 0.75, 3.68, 0.46);
  obstacle('news', 3.97, -3.74, 1.56, 2.46, 0.86);
  obstacle('bench', 3.54, 0.06, 1.06, 1.16, 2.22);
  for (const side of [-1, 1]) obstacle(`flowers${side}`, side * 2.61, 1.23, 2.13, 0.57, 1.13);
  for (const [i, [x, z]] of taxis.entries()) obstacle(`cab${i}`, x, z, 2.16, 1.82, 5.1);
  obstacle('fountain', 0, fountainZ, 9.44, 1.45, 9.44, true);
  for (const [i, [x, z]] of [...palms, ...blossoms].entries()) {
    obstacle(`bed${i}`, x, z, 1.84, 0.68, 1.84);
    obstacle(`tree${i}`, x, z, 0.47, 8, 0.47);
  }
  for (const sgn of [-1, 1]) {
    for (const [i, z] of [-38, -59].entries())
      obstacle(`esplanade-${sgn}-${i}`, sgn * 17, z, 7.8, 12 + i * 7, 15, true);
    for (const z of [-8, -32, -53]) obstacle(`lamp-${sgn}-${z}`, sgn * 5.45, z, 0.36, 5.6, 0.36);
  }
  s.walk('arcade-watch', [-7.72, 0, -16.6], [-7.72, 0, 3.4]);
  s.walk('paper-round', [7.72, 0, -16.6], [7.72, 0, 3.4]);
  s.walk('promenade', [-1.42, 0, -7.2], [-1.42, 0, -30.7]);
}

export const solarRing = { height: 578, radius: 104, tube: 6, tilt: 0.55 };
