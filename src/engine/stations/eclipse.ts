import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { Position3 } from '@/engine/world/worldTypes';
import type { DockingPortDefinition, StationBox } from './stationTypes';

export const eclipseId = 'nivalis-orbital';

// Station +X points along the truss, -Z out of the three arrival gates.
// All occupied floors meet the gear at the same height.
const mastX = -89,
  mastZ = -8;
export const arrivals = {
  gates: [-22, 0, 22],
  halfWidth: 25.8,
  halfDoor: 2.12,
  front: -24,
  rear: -18,
  landing: 50,
  shoulder: 59,
  tip: 74,
} as const;
const berth = arrivals.front - arrivals.landing;
export const eclipseDeck = {
  mastX,
  mastZ,
  berth,
  x: mastX,
  y: -34 + 1.397,
  z: mastZ + berth,
  deck: -1.397,
  thickness: 0.89,
  roomX: 0,
  roomZ: 52,
} as const;
export const eclipseShield = { x: 770, y: -30, z: mastZ, radius: 190 } as const;
// Height of the common hull, rib and glazing axis above the walkable deck.
export const orreryAxisHeight = 4;
export const structuralPod = { end: 38, side: 12.4 } as const;
export const orrerySide = 5.38;
export const eclipseRoom = [
  mastX + eclipseDeck.roomX,
  eclipseShield.y - orreryAxisHeight,
  mastZ + eclipseDeck.roomZ,
] as const;
// The bridge enters forward of the midpoint of the 62 m orrery hull.
export const orreryMidX = -11;
export function orreryEndX(x: number, aft: boolean) {
  return aft ? 2 * orreryMidX - x : x;
}
export const eclipsePads = ['berth-1', 'port-west', 'port-east'] as const;
export function armSide(pad: string) {
  return pad === 'port-west' ? -1 : pad === 'port-east' ? 1 : 0;
}
export function armYaw(pad: string) {
  return (-armSide(pad) * Math.PI) / 6;
}
export function armRoot(pad: string) {
  return armSide(pad) * arrivals.gates[2];
}
// Arm coordinates measure reach from the lip of the gallery and lateral
// offset to the pilot's right. The first transverse edge sits flush on the lip.
export function armPlan(pad: string, x: number, reach: number) {
  const a = armYaw(pad),
    c = Math.cos(a),
    s = Math.sin(a);
  const t = reach === 0 ? (-s * x) / c : reach;
  return { x: armRoot(pad) + c * x - s * t, z: arrivals.front - s * x - c * t };
}
export function armPoint(pad: string, x: number, reach: number, height = 0): Position3 {
  const p = armPlan(pad, x, reach);
  return [mastX + p.x, eclipseDeck.y + height, mastZ + p.z];
}
export const eclipsePorts: DockingPortDefinition[] = eclipsePads.map((id, i) => {
  const yaw = armYaw(id);
  return {
    id,
    name: ['Survey Berth', 'West Berth', 'East Berth'][i] ?? id,
    kind: 'external',
    position: armPoint(id, 0, arrivals.landing),
    approach: armPoint(id, 0, arrivals.landing + 330),
    orientation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
  };
});
export const armEdge = [
  [0, 2.65],
  [8, 3.8],
  [34, 6.1],
  [42, 6.6],
  [arrivals.shoulder, 6.6],
  [arrivals.tip, 0.12],
] as const;
export function armWidth(reach: number) {
  for (let i = 1; i < armEdge.length; i++) {
    const a = armEdge[i - 1],
      b = armEdge[i];
    if (a && b && reach <= b[0]) return a[1] + ((b[1] - a[1]) * (reach - a[0])) / (b[0] - a[0]);
  }
  return 0;
}
// The level passage follows the structural tube axis.
export const eclipseCupola = [-180, eclipseShield.y, mastZ] as const;
export const listeningDome = {
  x: eclipseCupola[0] - mastX,
  radius: 25.45,
  panes: 20,
  passage: 3.85,
  plotter: 4.7,
} as const;
export const eclipseFlangeX = mastX - 44;
// Site coordinates in metres, shared by every truss bay and flight envelope.
export function eclipseAxis(x: number): Position3 {
  return [x, eclipseShield.y, eclipseShield.z];
}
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
  section = 'spine';
  strut(eclipseAxis(-46), eclipseAxis(739), 22);
  box(eclipseAxis(mastX), [90, 30, 30]);
  const [cx, cy, cz] = eclipseCupola;
  box(eclipseCupola, [53, 26, 53]);
  box([cx, cy + 20, cz], [10, 15, 10], 'arm');
  box([cx, cy - 16, cz], [10, 7, 10], 'arm');
  // The transfer neck and its flared joint are the only solids between the pods.
  strut(eclipseCupola, eclipseAxis(eclipseFlangeX), 17);
  box(eclipseAxis(eclipseFlangeX - 2), [4, 29.4, 29.4], 'arm');

  section = 'observatory';
  box([eclipseRoom[0] + orreryMidX, y, eclipseRoom[2]], [63, 17, 17]);
  box([mastX, y - 2, mastZ + eclipseDeck.roomZ / 2], [9, 9, eclipseDeck.roomZ], 'arm');
  section = 'berths';
  const { front, rear, halfWidth, landing, shoulder, tip } = arrivals;
  const { deck, thickness } = eclipseDeck;
  box(
    [mastX, eclipseRoom[1] + 2.1, mastZ + (front + rear) / 2],
    [2 * halfWidth, 6, rear - front],
    'hangar',
  );
  for (const x of arrivals.gates)
    box([mastX + x, eclipseRoom[1] + 2, mastZ - 16], [4.8, 5.6, 5], 'arm');
  for (const port of eclipsePorts) {
    // The thin landing surface is recessed in the flight proxy so the
    // 8.5 m clearance sphere can sweep the whole outer approach.
    const strip = (a: number, b: number, w: number, h: number = deck) =>
      box(
        armPoint(port.id, 0, (a + b) / 2, h - thickness / 2),
        [w, thickness, b - a],
        'arm',
        port.orientation,
      );
    strip(0, 8, 6.4);
    strip(8, 25, 9);
    strip(25, landing - 9, 11.9);
    strip(landing - 9, shoulder, 13.2, -9);
    strip(shoulder, tip - 6, 9, -9);
    strip(tip - 6, tip, 3, -9);
  }
  return parts;
}
