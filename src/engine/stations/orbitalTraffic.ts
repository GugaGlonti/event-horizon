import type { Position3, Rotation4 } from '@/engine/world/worldTypes';
import { eclipseDock, eclipseGates, eclipseId, eclipseShield } from './eclipse';
import { craneRails, foundryId, foundryLocks, ironMeridian, oreFeed, oreSocket } from './foundry';
import { mantaFlight } from './mantaFlight';
import { mantaGates, solaraId, upperDeck } from './solara';
import type { StationBox } from './stationTypes';

// A visit owns one non-player lane from the traffic boundary through departure.
// Authority only has to retain the amount of time each lane has been held.
export const ORBITAL_TRAFFIC_RANGE = 12000;
const hulls = {
  liner: [16, 12, 40],
  commuter: [13, 12, 32],
  supply: [34, 26, 68],
  science: [32, 22, 58],
  probe: [10, 8, 18],
  inspection: [16, 12, 26],
  tug: [36, 26, 58],
  tanker: [52, 39, 126],
  freighter: ironMeridian.size,
} as const;
export type OrbitalVesselType = keyof typeof hulls;
type Phase =
  | 'inbound'
  | 'alignment'
  | 'docking'
  | 'turnaround'
  | 'undock'
  | 'reverse'
  | 'pivot'
  | 'outbound';
type Timing = readonly [
  inbound: number,
  alignment: number,
  docking: number,
  turnaround: number,
  undock: number,
  reverse: number,
  pivot: number,
  outbound: number,
];
type Service = readonly [
  type: OrbitalVesselType,
  name: string,
  origin: string,
  destination: string,
];

export interface OrbitalGate {
  readonly stationId: string;
  readonly id: string;
  /** Docked ship centre and fixed end of the telescoping bridge, station metres. */
  readonly position: Position3;
  readonly bridge: Position3;
  readonly yaw: number;
  /** Dock contact time of service zero and recurrence, in world seconds. */
  readonly offset: number;
  readonly period: number;
  readonly timing: Timing;
  readonly services: readonly Service[];
}
export interface OrbitalBoardRow {
  stationId: string;
  id: string;
  gate: string;
  gateIndex: number;
  name: string;
  type: OrbitalVesselType;
  flight: string;
  origin: string;
  destination: string;
  /** Signed time remaining to dock and to disconnect, excluding further holds. */
  eta: number;
  departure: number;
  held: boolean;
  phase: Phase | 'scheduled';
}
export interface OrbitalVessel extends OrbitalBoardRow {
  phase: Phase;
  position: Position3;
  orientation: Rotation4;
  velocity: Position3;
  size: Position3;
  progress: number;
  bridge: number;
  loading: number;
  thrust: number;
}

const passenger: readonly Service[] = [
  ['liner', 'Dawn Express', 'Port Helios', 'Pelagos Haven'],
  ['commuter', 'Mariner', 'Pelagos Reach', 'Port Helios'],
  ['liner', 'Meridian', 'Pelagos Haven', 'Meridian Crown'],
  ['commuter', 'Kite', 'Pelagos Heights', 'Pelagos Reach'],
  ['liner', 'Starlight', 'Meridian Crown', 'Port Helios'],
  ['commuter', 'Swift', 'Port Helios', 'Pelagos Heights'],
];
const science: readonly Service[] = [
  ['supply', 'Winter Stores', 'Boreal Survey', 'Boreal Haven'],
  ['science', 'Aurora', 'Hoarfrost Survey', 'Boreal Reach'],
  ['probe', 'Ice Echo', 'Boreal', 'Hoarfrost'],
  ['inspection', 'Prism', 'Boreal Reach', 'Boreal Survey'],
];
const freight: readonly Service[] = [
  ['freighter', 'Iron Meridian', 'Slag Survey', 'Sirocco Survey'],
  ['tanker', 'Rift Carrier', 'Sirocco Haven', 'Slag Survey'],
  ['tug', 'Copperhead', 'Sirocco Reach', 'Sirocco Haven'],
];

const manta: OrbitalGate[] = mantaGates.map(({ x, z, side }, i) => ({
  stationId: solaraId,
  id: `0${i + 1}`,
  position: [x, 0, z],
  bridge: [side * upperDeck.wall, 0, z],
  yaw: z < 0 ? Math.PI : 0,
  offset: [-17, 27, 83, 131][i] ?? 0,
  period: 200,
  timing: [46, 16, 10, 42, 7, 15, 10, 43],
  services: passenger,
}));
const eclipse: OrbitalGate[] = eclipseGates.map((y, i) => ({
  stationId: eclipseId,
  id: `S${i + 1}`,
  position: [eclipseShield.x, y, eclipseDock + 50],
  bridge: [eclipseShield.x, y, eclipseDock],
  yaw: 0,
  offset: i === 0 ? -40 : 380,
  period: 900,
  timing: [62, 21, 12, 152, 8, 24, 15, 65],
  services: science,
}));
const foundry: OrbitalGate[] = foundryLocks.map((x, i) => ({
  stationId: foundryId,
  id: `F${i + 1}`,
  position: [x, 14, i === 0 ? ironMeridian.z : 39],
  bridge: [x, 14, i === 0 ? -96 : -53],
  yaw: 0,
  offset: [-46, 56, 177][i] ?? 0,
  period: 360,
  timing: [62, 21, 13, 128, 8, 27, 17, i === 0 ? 84 : 62],
  services: freight,
}));
const empty: readonly OrbitalGate[] = [];
export function orbitalGates(stationId: string): readonly OrbitalGate[] {
  switch (stationId) {
    case 'solara-orbital':
      return manta;
    case 'nivalis-orbital':
      return eclipse;
    case 'kharon-orbital':
      return foundry;
    default:
      return empty;
  }
}
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const phases: readonly Phase[] = [
  'inbound',
  'alignment',
  'docking',
  'turnaround',
  'undock',
  'reverse',
  'pivot',
  'outbound',
];

function visit(
  gate: OrbitalGate,
  index: number,
  time: number,
  held: boolean,
  board: boolean,
): OrbitalVessel | OrbitalBoardRow | undefined {
  const [approach, align, dock, stay, , reverse, , depart] = gate.timing;
  const lead = approach + align + dock;
  const cycle = Math.floor((time - gate.offset + lead) / gate.period);
  const elapsed = time - gate.offset - cycle * gate.period;
  let t = elapsed + lead,
    step = 0;
  for (const duration of gate.timing) {
    if (t < duration) break;
    t -= duration;
    step++;
  }
  const phase = phases[step];
  if (!phase && !board) return;
  const run = phase ? cycle : cycle + 1;
  const slot =
    (((run * orbitalGates(gate.stationId).length + index) % gate.services.length) +
      gate.services.length) %
    gate.services.length;
  const service = gate.services[slot];
  if (!service) return;
  const [type, name, origin, destination] = service;
  const eta = (phase ? 0 : gate.period) - elapsed;
  const row: OrbitalBoardRow = {
    stationId: gate.stationId,
    id: `${gate.stationId}/${gate.id}/${run}`,
    gate: gate.id,
    gateIndex: index,
    type,
    name,
    flight:
      (gate.stationId === 'solara-orbital'
        ? 'MX'
        : gate.stationId === 'nivalis-orbital'
          ? 'NV'
          : 'KF') +
      (100 + 100 * index + (((run % 100) + 100) % 100)),
    origin,
    destination,
    eta,
    departure: eta + stay,
    phase: phase ?? 'scheduled',
    held,
  };
  if (!phase || board) return row;

  const progress = clamp(t / (gate.timing[step] ?? 1));
  const sign = gate.yaw === 0 ? 1 : -1;
  let distance = 0,
    speed = 0,
    yaw = gate.yaw,
    bridge = 0,
    loading = 0,
    thrust = 0;
  // Match speed and position across braking legs. Regional services
  // ease out of braking as they settle vertically onto the platform.
  const outer = ORBITAL_TRAFFIC_RANGE + 500;
  const turn = 720,
    final = 80;
  const regional = gate.stationId === solaraId;
  const capturePower = regional ? 3 : 2;
  const captureSpeed = (capturePower * final) / dock;
  const alignSpeed = (2 * (turn - final)) / align - captureSpeed;
  switch (phase) {
    case 'inbound': {
      const remaining = approach - t;
      const brake = (outer - turn - alignSpeed * approach) / (approach * approach);
      distance = turn + remaining * (alignSpeed + brake * remaining);
      speed = -alignSpeed - 2 * brake * remaining;
      break;
    }
    case 'alignment': {
      const remaining = align - t;
      const brake = (alignSpeed - captureSpeed) / (2 * align);
      distance = final + remaining * (captureSpeed + brake * remaining);
      speed = -captureSpeed - 2 * brake * remaining;
      break;
    }
    case 'docking':
      distance = final * (1 - progress) ** capturePower;
      speed = -captureSpeed * (1 - progress) ** (capturePower - 1);
      break;
    case 'turnaround': {
      bridge = ease(clamp(t / 6));
      // Repeated handling strokes are keyed to the same clock as the bridge.
      if (t >= 6 && t < stay - 2) {
        const passes = gate.services === freight ? 8 : 4;
        const u = ((t - 6) / (stay - 8)) * passes;
        loading = Math.sin(u * Math.PI) ** 2;
      }
      break;
    }
    case 'undock':
      bridge = 1 - ease(progress);
      break;
    case 'reverse':
      if (regional) break;
      distance = turn * ease(progress);
      speed = (turn * 6 * progress * (1 - progress)) / reverse;
      // Fire the main drives to arrest reverse motion, fading before pivot.
      thrust = Math.sin(Math.PI * clamp(progress * 2 - 1)) ** 2;
      break;
    case 'pivot':
      if (regional) break;
      distance = turn;
      yaw += Math.PI * ease(progress);
      break;
    case 'outbound':
      if (regional) break;
      yaw += Math.PI;
      distance = turn + (outer - turn) * progress ** 2;
      speed = (2 * (outer - turn) * progress) / depart;
      thrust = ease(clamp(progress * 6));
      break;
  }
  const [x, y, z] = gate.position;
  const u = clamp((distance - final) / (turn - final));
  const height = phase === 'inbound' || phase === 'alignment' ? 28 : 0;
  const vy = (height * 6 * u * (1 - u) * speed) / (turn - final);
  const motion = regional
    ? mantaFlight(gate, phase, progress, distance, speed, outer)
    : {
        position: [x, y + height * ease(u), z + sign * distance] as const,
        velocity: [0, vy, sign * speed] as const,
        orientation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] as const,
        thrust,
      };
  return {
    ...row,
    phase,
    progress,
    position: motion.position,
    size: hulls[type],
    orientation: motion.orientation,
    velocity: held ? [0, 0, 0] : motion.velocity,
    bridge,
    loading,
    thrust: held ? 0 : motion.thrust,
  };
}

// Sample a single held lane for a station inspection camera.
export function trackedService(gate: OrbitalGate, index: number, time: number) {
  const v = visit(gate, index, time, false, false);
  return v && 'position' in v ? v.position : undefined;
}

export function orbitalTraffic(
  stationId: string,
  time: number,
  delays: readonly number[] = [],
  heldMask = 0,
) {
  const vessels: OrbitalVessel[] = [];
  for (const [i, g] of orbitalGates(stationId).entries()) {
    const v = visit(g, i, time - (delays[i] ?? 0), !!(heldMask & (1 << i)), false);
    if (v && 'position' in v) vessels.push(v);
  }
  return vessels;
}

export function orbitalBoard(
  stationId: string,
  time: number,
  delays: readonly number[] = [],
  heldMask = 0,
) {
  const rows: OrbitalBoardRow[] = [];
  for (const [i, g] of orbitalGates(stationId).entries()) {
    const row = visit(g, i, time - (delays[i] ?? 0), !!(heldMask & (1 << i)), true);
    if (row) rows.push(row);
  }
  return rows;
}

// Pause the entire reservation, including all following visits in this lane.
// A late departure cannot be replaced by an on-time arrival. Only the same
// visit is swept, never a segment from a retired ship to its replacement.
export function advanceOrbitalTraffic(
  stationId: string,
  time: number,
  dt: number,
  delays: number[],
  blocked: (current: OrbitalVessel, next: OrbitalVessel) => boolean,
) {
  let mask = 0;
  for (const [i, g] of orbitalGates(stationId).entries()) {
    const delay = delays[i] ?? 0;
    const next = visit(g, i, time - delay, false, false);
    if (!next || !('position' in next)) continue;
    const previous = visit(g, i, time - dt - delay, false, false);
    const from = previous && 'position' in previous && previous.id === next.id ? previous : next;
    if (blocked(from, next)) {
      delays[i] = delay + dt;
      mask |= 1 << i;
    }
  }
  return mask;
}

// The rail-mounted hoist moves high between pickup and drop. Its head
// stays parked beneath the rail when a ship isn't receiving containers.
export function foundryHoist(v: OrbitalVessel) {
  if (v.stationId !== foundryId || v.gateIndex !== 0 || v.type !== 'freighter') return null;
  const stay = foundry[0]?.timing[3] ?? 128;
  const strokes = clamp((-v.eta - 6) / (stay - 8)) * 8;
  const index = Math.min(7, Math.floor(strokes)),
    t = strokes - index;
  const leg = (start: number, end: number) => ease(clamp((t - start) / (end - start)));
  const cross = leg(0.26, 0.55) - leg(0.8, 1);
  const lower = leg(0, 0.12) - leg(0.14, 0.26) + leg(0.55, 0.67) - leg(0.68, 0.8);
  const target = oreSocket(index);
  const carrying = t >= 0.12 && t < 0.67;
  return {
    x: oreFeed.x + (target.x - oreFeed.x) * cross,
    y: 40 - (40 - (t < 0.5 ? oreFeed.y : target.y)) * lower,
    z: oreFeed.z + (target.z - oreFeed.z) * cross,
    loaded: index + (t >= 0.67 ? 1 : 0),
    carrying,
  };
}

export function orbitalBoxes(v: OrbitalVessel): StationBox[] {
  const boxes: StationBox[] = [
    { center: v.position, size: v.size, orientation: v.orientation, role: 'hull' },
  ];
  const gate = orbitalGates(v.stationId)[v.gateIndex];
  const hoist = foundryHoist(v);
  if (!gate || (!hoist && v.bridge < 0.001)) return boxes;
  const [x, y, z] = gate.bridge;
  const side = Math.sign(gate.position[0] - x);
  const length = Math.max(
    0.01,
    (side
      ? Math.abs(gate.position[0] - x) - v.size[0] * 0.32
      : gate.position[2] - z - v.size[2] / 2) * v.bridge,
  );
  const at = (d: number, offset: number): Position3 => [
    x + side * d,
    y + offset,
    z + (side ? 0 : d),
  ];
  boxes.push({
    center: at(length / 2, 0),
    size: side ? [length, 5, 6] : [6, 5, length],
    role: 'arm',
  });
  if (hoist) {
    const base = hoist.y - 5;
    const { left, right, y: rail } = craneRails;
    boxes.push({
      center: [hoist.x, (rail + base) / 2, hoist.z],
      size: [14, rail - base, 19],
      role: 'arm',
    });
    boxes.push({
      center: [(left + right) / 2 - 1.5, rail + 2, hoist.z],
      size: [right - left + 20, 20, 22],
      role: 'arm',
    });
    for (const x of [left, right]) {
      const rise = x === right ? craneRails.eastRise : 0;
      boxes.push({ center: [x, 22 + rise / 2, hoist.z], size: [9.6, 60 - rise, 38], role: 'arm' });
    }
  } else if (!side && v.loading > 0)
    boxes.push({
      center: at(2 + (length - 4) * v.loading, -4.5),
      size: [3.8, 4, 3.8],
      role: 'arm',
    });
  return boxes;
}
