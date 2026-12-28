import { apronSolids, gallery, padSpacing } from './terminalApron';

// Metres from the middle pad, in the city's tangent frame. The city owns these
// permanent structures just like the existing apron, independently of occupancy.
export const heliosCity = 'pelagos-capital-0';
export const heliosStation = `${heliosCity}-spaceport`;
export const helios = {
  ...gallery,
  site: 'helios',
  name: 'Port Helios',
  waitingRows: [-120, -96, -70, -46, -22, 2, 43, 67, 91, 137],
  waitingZ: -119,
  halfWidth: 140,
  tower: -177,
  yard: 213,
  tugs: [
    [-147, 14],
    [-50, 30],
    [50, -22],
    [145, 6],
  ],
  padX: [-padSpacing, 0, padSpacing],
} as const;

// Arrivals hall, in the same station frame as the galleries and waiting rows.
export const heliosCrew = {
  pip: { name: 'Pip', x: -52, z: -98 },
  socket: { name: 'Socket', x: 0, z: -98 },
  juniper: { name: 'Juniper', x: 52, z: -98 },
} as const;

export function canopyHeight(x: number) {
  const u = Math.abs(x) / 160;
  return 35 - 6 * Math.sin(Math.PI * u) ** 2 + 13 * u ** 5;
}

export function heliosSolids(apronZ: number) {
  const { parts, solid } = apronSolids(apronZ, helios.padX);
  const { tower, yard, front, back, halfWidth } = helios;
  solid(0, 0, (front + back) / 2, halfWidth * 2, 26, front - back);
  for (let x = -150; x < 160; x += 20) {
    solid(x, 24, -103, 20, canopyHeight(x) + 1, 60);
  }
  for (const side of [-1, 1]) {
    solid(side * 90, 0, front + 4, 10, 19, 5);
    solid(side * 90, 0, back - 2, 10, 19, 5);
  }
  for (let i = 0; i < 12; i++) solid(tower - 13 - (i % 2) * 18, 0, -116 + i * 13, 8, 11, 8);
  for (const [x, z] of helios.tugs) solid(x, 2, z, 4.6, 5.9, 8);
  solid(tower, 0, -49, 16, 43, 16);
  solid(tower, 43, -49, 33, 56, 33);
  solid(tower, 56, -49, 2, 65, 2);
  // Open maintenance bay, its repair cradle and the gantry outside it.
  for (const side of [-1, 1]) {
    solid(yard + side * 48, 0, -85, 6, 55, 84);
    solid(yard + side * 43, 0, -24, 5, 64, 9);
  }
  solid(yard, 0, -125, 96, 55, 4);
  solid(yard, 49, -85, 96, 56, 84);
  solid(yard, 0, -74, 51, 26, 34);
  solid(yard, 57, -24, 102, 64, 8);
  solid(yard + 23, 31, -24, 11, 42, 16);
  solid(yard - 21, 0, 12, 41, 8, 14);
  solid(yard + 22, 0, 16, 30, 11, 24);
  return parts;
}
