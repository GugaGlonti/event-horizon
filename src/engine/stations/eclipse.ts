import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { Position3 } from '@/engine/world/worldTypes';
import { solarWing } from './solara';
import type { DockingPortDefinition, StationBox } from './stationTypes';

export const eclipseId = 'nivalis-orbital';

// +Z points from the elevator to the tip of each arm. The berth, flight
// corridor, painted marks and walking frame use the same yaw.
const mastX = -89,
  mastZ = -8,
  berth = 86;
export const keel = {
  mastX,
  mastZ,
  berth,
  x: mastX,
  y: -122,
  z: mastZ + berth,
  deck: -1.397,
  thickness: 1.65,
  lobby: 15.6,
  roomX: 0,
  roomZ: 52,
  shoulder: 98,
  tip: 113,
} as const;
export const eclipseDirectory = [-7.2, -18] as const;
export const eclipseMaintenance = [-3.6, -18] as const;
export const eclipseShield = { x: 770, y: -30, z: mastZ, radius: 190 } as const;
// Height of the common hull, rib and glazing axis above the walkable deck.
export const orreryAxisHeight = 4;
// Half extents of the accessible liners. The structural deck wraps around
// the lift head, leaving the central shaft open all the way to the pads.
export const liftGallery = { end: 38, side: 12.4, core: 3.2 } as const;
export const orrerySide = 5.38;
export const eclipseRoom = [
  mastX + keel.roomX,
  eclipseShield.y - orreryAxisHeight,
  mastZ + keel.roomZ,
] as const;
// The bridge enters forward of the midpoint of the 62 m orrery hull.
export const orreryMidX = -11;
export function orreryEndX(x: number, aft: boolean) {
  return aft ? 2 * orreryMidX - x : x;
}
export const eclipseLevel = eclipseRoom[1] - keel.y;
export const eclipseGates = [eclipseShield.y + 60, eclipseShield.y - 60] as const;
export const eclipseDock = eclipseShield.z + 210;
export const eclipsePads = ['berth-1', 'port-west', 'port-east'] as const;
export function armYaw(pad: string) {
  return (pad === 'port-west' ? -1 : pad === 'port-east' ? 1 : 0) * ((2 * Math.PI) / 3);
}
export function armPoint(yaw: number, x: number, z: number, height = 0): Position3 {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [mastX + c * x + s * z, keel.y + height, mastZ - s * x + c * z];
}
export const eclipsePorts: DockingPortDefinition[] = eclipsePads.map((id, i) => {
  const yaw = armYaw(id);
  return {
    id,
    name: i === 0 ? 'Survey Berth' : i === 1 ? 'West Berth' : 'East Berth',
    kind: 'external',
    position: armPoint(yaw, 0, berth),
    approach: armPoint(yaw, 0, berth + 330),
    orientation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
  };
});

// One half-outline. The rounded root meets the neighbouring arm at 60°.
export const armEdge = [
  [10.75, 10.75 * Math.sqrt(3)],
  [13, 17.38],
  [15.5, 16.11],
  [18, 14.9],
  [21, 13.69],
  [24, 12.8],
  [27, 12.35],
  [keel.shoulder, 10.2],
  [keel.tip, 0.22],
] as const;
export const eclipseCupola = [-180, -25, 0] as const;
export const eclipseReflector = [-122, -30, -8] as const;
export const reflectorRadius = 41;
// Site coordinates in metres, shared by every truss bay and flight envelope.
export function eclipseAxis(x: number): Position3 {
  return [x, eclipseShield.y, eclipseShield.z];
}
export const eclipseArrays: readonly Position3[] = [
  [385, -24, -162],
  [449, -24, -162],
  [385, -42, -122],
  [449, -42, -122],
  [28, 22, -85],
  [28, 4, -45],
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
    box([x, height, eclipseDock - 24], [27, 27, 48], 'hangar');
    box([x, height, eclipseDock - 57], [21, 21, 30], 'arm');
  }
  box([x, y, eclipseDock - 18], [18, 120, 14], 'arm');
  section = 'spine';
  strut(eclipseAxis(-46), eclipseAxis(739), 22);
  for (const c of eclipseArrays)
    box(c, [62, 2, 41], 'arm', [
      Math.sin(solarWing.pitch / 2),
      0,
      0,
      Math.cos(solarWing.pitch / 2),
    ]);
  strut(eclipseAxis(417), [417, -33, -142], 6);
  strut(eclipseAxis(28), [28, 13, -65], 5);
  box(eclipseAxis(mastX), [90, 30, 30]);
  strut(eclipseAxis(170), [170, -4, -93], 5);
  box([170, 22, -93], [6, 55, 6], 'arm');
  box([170, 73, -93], [3, 86, 66], 'arm');
  const [cx, cy, cz] = eclipseCupola;
  box(eclipseCupola, [53, 26, 53]);
  box([cx, cy + 20, cz], [10, 15, 10], 'arm');
  box([cx, cy - 16, cz], [10, 7, 10], 'arm');
  strut(eclipseCupola, eclipseReflector, 17);
  const [rx, ry, rz] = eclipseReflector;
  for (let i = -3; i <= 3; i++) {
    const height = (2 * reflectorRadius) / 7;
    const radius = Math.max(0, Math.abs(i) - 0.5) * height;
    box(
      [rx - 11, ry + i * height, rz],
      [24, height, 2 * Math.sqrt(reflectorRadius ** 2 - radius ** 2)],
    );
  }

  section = 'observatory';
  box([eclipseRoom[0] + orreryMidX, y, eclipseRoom[2]], [63, 17, 17]);
  box([mastX, y - 2, mastZ + keel.roomZ / 2], [9, 9, keel.roomZ], 'arm');
  const { y: level, thickness, deck, shoulder, tip } = keel;
  box([mastX, level + 3.8, mastZ], [27, 14, 27], 'hangar');
  section = 'berths';
  strut([mastX, y - 11, mastZ], [mastX, level + 9, mastZ], 12);
  for (const port of eclipsePorts) {
    const yaw = armYaw(port.id);
    const solid = (
      x: number,
      z: number,
      w: number,
      d: number,
      h = deck - thickness / 2,
      t: number = thickness,
    ) => box(armPoint(yaw, x, z, h), [w, t, d], 'arm', port.orientation);
    if (port.id === 'berth-1')
      for (const [x, z] of [eclipseDirectory, eclipseMaintenance])
        solid(x, berth + z, 1.48, 0.86, deck + 0.72, 1.44);
    // Keep the 8.5 m flight sphere clear on the centreline through departure.
    solid(0, 18, 28, 12);
    solid(0, 50.5, 22.4, 53);
    for (const d of [-1, 1]) solid(d * 9.7, (77 + shoulder) / 2, 1.6, shoulder - 77);
    solid(0, (77 + shoulder) / 2, 17.8, shoulder - 77, -9 - thickness / 2);
    solid(0, (shoulder + tip) / 2, 10, tip - shoulder, -9 - thickness / 2);
  }
  return parts;
}

// Both landings face the orrery. Leave a second at each end for the doors.
export const liftHalf = 3;
export const liftStop = 7;
const travel = 7;
const halfCycle = liftStop + travel;
function liftProgress(time: number) {
  const phase = ((time % (2 * halfCycle)) + 2 * halfCycle) % (2 * halfCycle);
  return phase < halfCycle ? phase : 2 * halfCycle + liftStop - phase;
}
export function eclipseCar(time: number) {
  const t = Math.min(1, Math.max(0, (liftProgress(time) - liftStop) / travel));
  return keel.deck + (eclipseLevel - keel.deck) * t * t * (3 - 2 * t);
}
export function eclipseDoor(time: number, upper: boolean) {
  const t = liftProgress(time) - (upper ? halfCycle : 0);
  return Math.max(0, Math.min(1, t, liftStop - t));
}
