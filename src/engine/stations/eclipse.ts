import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { Position3 } from '@/engine/world/worldTypes';
import { solarWing, surveyHall } from './solara';
import type { StationBox } from './stationTypes';

export const eclipseId = 'nivalis-orbital';
export const eclipseShield = { x: 770, y: 120, z: 44, radius: 190 } as const;
export const eclipseRoom = [19.8, -1.397, 44] as const;
export const eclipseGates = [180, 60] as const;
export const eclipseBerths = [-140, 0, 140] as const;
export const eclipseSpan = [
  19.8,
  -1.397,
  110 + (surveyHall.front + surveyHall.mouth) * 0.5,
] as const;

// Site coordinates in metres, shared by every truss bay and flight envelope.
export function eclipseAxis(x: number): Position3 {
  return [x, -30 + (150 * x) / eclipseShield.x, -8 + (52 * x) / eclipseShield.x];
}
export const eclipseArrays: readonly Position3[] = [
  [385, -24, -162],
  [449, -24, -162],
  [385, -42, -122],
  [449, -42, -122],
  [28, 22, -85],
  [28, 4, -45],
];
export const eclipsePods: readonly Position3[] = [
  [-89, -12, -8],
  [-89, -48, -8],
  [-89, -30, -26],
  [-89, -30, 10],
  [74, -1, -3],
  [74, -32, -14],
  [74, -32, 7],
];
export function eclipseSolids(): StationBox[] {
  const parts: StationBox[] = [];
  let section = 'shield';
  const box = (
    center: Position3,
    size: Position3,
    role: StationBox['role'] = 'hull',
    orientation?: StationBox['orientation'],
  ) => parts.push({ section, center, size, role, ...(orientation ? { orientation } : {}) });
  function strut(a: Position3, b: Position3, width: number) {
    const d = new Vector3().fromArray(b).sub(new Vector3().fromArray(a));
    const length = d.length();
    const rot = new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), d.normalize());
    box(
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      [length, width, width],
      'arm',
      rot.toArray(),
    );
  }
  const { x, y, z, radius } = eclipseShield;
  // Parallel slices live inside a raised toroidal rim. The rim covers the short
  // chord segments at the outer edge without closing the space surrounding it.
  for (let i = -16; i < 16; i++) {
    const dy = ((i + 0.5) * radius) / 16;
    box([x, y + dy, z], [7, radius / 16, 2 * Math.sqrt(radius * radius - dy * dy)]);
  }
  for (let i = 0; i < 56; i++) {
    const a = (i * Math.PI) / 28;
    box([x, y + radius * Math.cos(a), z + radius * Math.sin(a)], [12, 11, 22], 'arm', [
      Math.sin(a / 2),
      0,
      0,
      Math.cos(a / 2),
    ]);
  }
  box([x - 9, y, z], [81, 52, 52]);
  section = 'service';
  for (const height of eclipseGates) {
    box([x, height, 230], [27, 27, 48], 'hangar');
    box([x, height, 197], [21, 21, 30], 'arm');
  }
  box([x, y, 236], [18, 120, 14], 'arm');
  section = 'spine';
  strut(eclipseAxis(0), eclipseAxis(739), 22);
  for (const c of eclipseArrays)
    box(c, [62, 2, 41], 'arm', [
      Math.sin(solarWing.pitch / 2),
      0,
      0,
      Math.cos(solarWing.pitch / 2),
    ]);
  strut(eclipseAxis(417), [417, -33, -142], 6);
  strut(eclipseAxis(28), [28, 13, -65], 5);
  box([-43, -30, -8], [183, 32, 32]);
  strut(eclipseAxis(170), [170, -4, -93], 5);
  box([170, 22, -93], [6, 55, 6], 'arm');
  box([170, 73, -93], [3, 86, 66], 'arm');
  box([-160, 14, -8], [51, 27, 51]);
  box([-160, 34, -8], [6, 22, 6], 'arm');
  strut([-160, 5, -8], [-122, -30, -8], 16);
  box([-124, -30, -8], [13, 68, 68]);
  for (const c of eclipsePods) box(c, [61, 16, 16]);
  section = 'observatory';
  box([19.8, 2, 44], [44, 17, 28], 'hangar');
  box([19.8, -16, 44], [15, 29, 18], 'arm');
  section = 'berths';
  box([0, -30, 44], [283, 12, 16], 'arm');
  box([0, -30, 16], [22, 14, 54], 'arm');
  box(eclipseSpan, [6.7, 9, 44.75], 'hangar');
  box([17.5, -1.7, 105.4], [9, 7.8, 9.4], 'hangar');
  for (const px of eclipseBerths) {
    box([px, -17, 124], [61, 16, 95], 'hangar');
    box([px, -23, 44], [23, 19, 24], 'arm');
    box([px, -23, 65], [21, 10, 42], 'arm');
    for (const side of [-1, 1]) box([px + side * 28, -3, 125], [4, 13, 81], 'arm');
  }
  return parts;
}
