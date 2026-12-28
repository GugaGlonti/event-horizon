import { box } from '@/engine/characters/boardingLayout';
import { addElevator } from '../elevator';
import { kitPlan, type Point, tread } from '../structureKit';
import { addCargoLift, cargoLayouts, cargoLift, depot } from './cargo';
import { stationElevator, stationElevators, stationGate } from './stationElevators';
import { addVerticalLift, galleryHeight, verticalLift } from './vertical';

export const kitLifts = [
  { name: 'Vertical Access', drive: verticalLift, height: galleryHeight, place: addVerticalLift },
  { name: 'Cargo', drive: cargoLift, height: depot.height, place: addCargoLift },
] as const;
export const coldCargo = `Cargo · ${cargoLayouts[1]}`;
export function kitLift(name: string) {
  const preset = name === coldCargo ? 'Cargo' : name;
  return kitLifts.find((lift) => lift.name === preset);
}

export const variants = [
  'Panoramic',
  'Passenger',
  'Industrial',
  'Freight',
  'Platform',
  'Express',
  ...stationElevators.map((site) => site.name),
  ...kitLifts.map((lift) => lift.name),
] as const;
export const exits = ['Opposite', 'Same side', 'Adjacent'] as const;
export interface ElevatorOptions {
  size: number;
  floors: number;
  spacing: number;
  seconds: number;
  easing: number;
  exit: (typeof exits)[number];
  automatic: boolean;
  topStart: boolean;
  coldStorage?: boolean;
}

const defaults: ElevatorOptions = {
  size: 4,
  floors: 2,
  spacing: 6,
  seconds: 3,
  easing: 1,
  exit: 'Opposite',
  automatic: false,
  topStart: false,
};
const presets: Partial<ElevatorOptions>[] = [
  {},
  { floors: 3, exit: 'Same side' },
  { spacing: 8, seconds: 4, exit: 'Adjacent', automatic: true },
  { size: 6, seconds: 5, easing: 0.5 },
  { size: 5, exit: 'Adjacent' },
  { floors: 4, spacing: 10, seconds: 2, exit: 'Same side' },
];

export const portalWidth = 2.4;
export const portalHeight = 2.5;
export const apron = 3.5;

export function optionsFor(variant: number): ElevatorOptions {
  const name = variants[variant] ?? '';
  const lift = kitLift(name);
  if (lift) {
    const { platform, seconds } = lift.drive;
    return { ...defaults, size: platform.depth, spacing: platform.rise, seconds, easing: 0 };
  }
  const site = stationElevator(name);
  if (site)
    return {
      ...defaults,
      size: site.depth,
      exit: site.exit,
      automatic: true,
      spacing: site.schedule.top - site.schedule.bottom,
      seconds: site.schedule.travel,
    };
  if (!presets[variant]) throw RangeError('Unknown elevator layout');
  return { ...defaults, ...presets[variant] };
}

export function plan(variant = 0, options = optionsFor(variant)) {
  const name = variants[variant];
  const site = stationElevator(name ?? '');
  const lift = kitLift(name ?? '');
  const fixed = site ?? lift;
  const { automatic, topStart } = options;
  // Replica dimensions and motion are fixed by their source kits.
  const { size, floors, spacing, seconds, easing, exit } = fixed ? optionsFor(variant) : options;
  if (
    !name ||
    !exits.includes(exit) ||
    !Number.isInteger(floors) ||
    floors < 2 ||
    floors > 4 ||
    (!fixed &&
      !(
        size >= 4 &&
        size <= 6 &&
        spacing >= 6 &&
        spacing <= 10 &&
        seconds >= 2 &&
        seconds <= 5 &&
        easing >= 0 &&
        easing <= 1
      ))
  )
    throw RangeError('Invalid elevator layout');
  const rise = (floors - 1) * spacing;
  const width = site?.width ?? lift?.drive.platform.width ?? size;
  const opening = site?.opening ?? portalWidth;
  const clearance = site?.height ?? portalHeight;
  const schedule = site?.schedule;
  const doorSeconds = schedule?.doorSeconds ?? 0.7;
  const dwell = schedule ? schedule.dwell - 2 * doorSeconds : 5;
  // Allow for the enclosed passage outside Solara's upper doors.
  const landingDepth = site?.name === 'Solara Orbital' ? 6 : apron;
  const span = size + landingDepth * 2;
  const landingWidth = (span - width) / 2;
  const z = 2 - span / 2;
  const half = size / 2;
  const headroom = site?.headroom ?? spacing;
  const height = lift?.height ?? (site ? Number((rise + headroom).toFixed(3)) : rise + headroom);
  const title = lift?.name === 'Cargo' && options.coldStorage ? coldCargo : fixed?.name;
  const p = kitPlan('26', title ?? 'Elevators', span, height, span, rise);
  if (fixed) p.endProfile = { width: span, height: height - rise };
  p.spawn = [0, 0, z];
  if (site?.exit === 'Same side') p.spawnYaw = Math.PI;
  if (lift) {
    lift.place(p, 0, z);
    // Separate both pieces from the wider test landings in exploded view.
    for (const piece of p.pieces)
      piece.explode = piece.drive ? [-span * 0.82, rise / 2, 0] : [span * 0.86, 0, 0];
  } else {
    const at: Point = [0, 0, z];
    addElevator(
      p,
      {
        id: 'cab',
        label: name,
        at,
        seconds,
        range: half + 1.65,
        platform: {
          width,
          depth: size,
          rise,
          stops: floors,
          easing,
          doorSeconds,
          ...(schedule ? { doorEasing: schedule.doorEasing } : {}),
          ...(automatic ? { dwell } : {}),
        },
      },
      {
        model: 'Cabin',
        explode: [-span * 0.82, rise / 2, 0],
        ...(name === 'Platform'
          ? {}
          : {
              solid: [width - 0.18, 0.15, size - 0.18] as Point,
              solidOffset: [0, site?.roof ?? 2.92, 0] as Point,
            }),
      },
    );
    // The closed sides and corner posts occupy these lanes for the entire
    // stroke. Keep the pilot and camera inside the handrails and light strips.
    const lining = (x: number, dz: number, w: number, d: number) =>
      p.obstacles.push(box(x, height / 2, z + dz, w, height, d));
    if (site) {
      for (const s of [-1, 1]) {
        const inset = site.sideInset;
        lining((s * (width - inset)) / 2, 0, inset, size);
        for (const end of [-1, 1]) {
          if (end < 0 && site.exit === 'Same side') continue;
          lining(
            (s * (width + opening)) / 4,
            end * (half - site.jamb / 2),
            (width - opening) / 2,
            site.jamb,
          );
        }
      }
      if (site.exit === 'Same side') lining(0, -half + 0.24, width, 0.48);
    } else {
      lining(-half + 0.18, 0, 0.36, size);
      for (const side of [-1, 1]) lining(half - 0.17, side * (half - 0.17), 0.34, 0.34);
    }
    if (site) p.pieces.push({ model: 'Shaft', at, explode: [span * 0.86, 0, 0] });
    else
      p.pieces.push(
        {
          model: 'Indicator',
          at: [-half + 0.325, 1.2, 0.12 + z],
          drive: 'cab',
          travel: [0, rise + (floors - 1) * 0.12, 0],
          explode: [-span * 0.82, rise / 2, 0],
        },
        { model: 'Guides', at, explode: [0, 0, -2] },
        { model: 'Drive', at: [0, p.height, z], layer: 'roof', explode: [0, 2, 0] },
      );
  }
  for (let i = 0; i < floors; i++) {
    const y = i * spacing;
    const face = i === 0 || exit === 'Same side' ? 0 : exit === 'Adjacent' ? 1 : 2;
    const turn = (face * Math.PI) / 2;
    const x = face === 1 ? half : 0;
    const dz = face === 0 ? half : face === 2 ? -half : 0;
    if (topStart && i === floors - 1) {
      // Start within reach of the original platform switch, clear of the sill.
      const offset = lift ? 0.65 : 1;
      p.spawn = [x + Math.sign(x) * offset, y, z + dz + Math.sign(dz) * offset];
      p.spawnYaw = turn;
    }
    p.pieces.push({ model: 'Landing', at: [0, y, z], layer: 'deck', explode: [0, i * 0.4, 0] });
    for (const side of [-1, 1]) {
      p.floor.push(
        tread(0, y, z + side * (half + landingDepth / 2), span, landingDepth),
        tread((side * (width + landingWidth)) / 2, y, z, landingWidth, size),
      );
      p.obstacles.push(box(side * (span / 2 - 0.06), y + 0.58, z, 0.12, 1.16, span));
      // Leave the two assembly sockets clear. The host supplies their end caps.
      if ((side === 1 && i === 0) || (side === -1 && i === floors - 1)) continue;
      const edge = z + side * (span / 2 - 0.06);
      p.pieces.push({ model: 'Balustrade', at: [0, y, edge], explode: [0, i * 0.4, side] });
      p.obstacles.push(box(0, y + 0.58, edge, span, 1.16, 0.12));
    }
    if (i > 0) {
      for (const s of [-1, 1]) {
        p.obstacles.push(
          box(0, y - 0.14, z + s * (half + landingDepth / 2), span, 0.28, landingDepth),
          box((s * (width + landingWidth)) / 2, y - 0.14, z, landingWidth, 0.28, size),
        );
      }
    }
    // Ungated kit lifts bring their own shaft collision and reversible drive.
    if (lift) continue;
    if (site) stationGate(p, site, i, y, z + dz);
    else {
      p.pieces.push(
        { model: 'Enclosure', at: [0, y, z], turn, explode: [span * 0.86, 0, 0] },
        {
          model: 'Shutter',
          at: [x, y, z + dz],
          turn,
          drive: 'cab',
          landing: i,
          travel: [0, portalHeight + 0.08, 0],
          explode: [x * 1.4, 0, dz * 1.4],
          solid: face === 1 ? [0.12, portalHeight, portalWidth] : [portalWidth, portalHeight, 0.12],
          solidOffset: [0, portalHeight / 2, 0],
        },
      );
      p.signs.push({
        text: `${name} · 0${i + 1}`,
        turn,
        width: 2.6,
        at: [1.12 * x, y + 2.94, z + 1.12 * dz],
      });
    }
    if (site?.name === 'Solara Orbital' && i === 1) {
      for (const side of [-1, 1])
        p.obstacles.push(box((side * width) / 2, y + 4, z - half - 2.25, 0.24, 8, 4.5));
    }
    // Continuous shaft glass except at the actual opening for this landing.
    const height = i === floors - 1 ? headroom : spacing;
    for (let wall = 0; wall < 4; wall++) {
      const alongX = wall % 2 === 0;
      const sign = wall < 2 ? 1 : -1;
      const length = alongX ? width : size;
      const pane = (offset: number, extent: number, bottom = 0) => {
        // Cover the return all the way to the face of the lamp or call button.
        const thickness = wall === face ? 2 * (site?.jamb ?? 0.31) : 0.12;
        p.obstacles.push(
          box(
            alongX ? offset : (sign * width) / 2,
            y + (height + bottom) / 2,
            z + (alongX ? sign * half : offset),
            alongX ? extent : thickness,
            height - bottom,
            alongX ? thickness : extent,
          ),
        );
      };
      if (wall !== face) pane(0, length);
      else {
        pane(0, opening, clearance);
        for (const side of [-1, 1]) pane((side * (length + opening)) / 4, (length - opening) / 2);
      }
    }
  }
  return p;
}
