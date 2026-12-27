import { box } from '@/engine/characters/boardingLayout';
import type { Mass } from '@/engine/stations/destination';
import { orientedBox } from '@/engine/stations/structureFrame';
import { type KitPlan, kitPlan, type Point, tread } from '@/engine/stations/structureKit';

export const layouts = ['Boarding bridge', 'Habitation wheel'] as const;
export const halfAngle = Math.PI / 8;
export const chord = 20;
export const mid = 2 - chord / 2;
export const radius = chord / 2 / Math.sin(halfAngle);
export const apothem = chord / 2 / Math.tan(halfAngle);

// Local Z parameter runs from -10 to 10 along a member, at any radial offset X.
// Its planar endpoints are therefore the same thresholds as the straight bridge.
export function sectorPoint(x: number, y: number, z: number, arc: boolean): Point {
  const a = arc ? (z * halfAngle) / (chord / 2) : 0;
  return arc ? [(radius + x) * Math.cos(a) - apothem, y, (radius + x) * Math.sin(a)] : [x, y, z];
}

function pressureHull(p: KitPlan, arc: boolean, masses: Mass[]) {
  if (arc) {
    // Each half-metre strip encloses the *entire* curved floor at that interval.
    // The overlap across a mitre keeps all four probes supported during a turn.
    const tip = (radius + 6) * Math.sin(halfAngle);
    for (const s of [-1, 1]) {
      for (let lo = 0; lo < tip; lo += 0.5) {
        const hi = Math.min(lo + 0.5, tip);
        const outer = Math.sqrt((radius + 6) ** 2 - lo * lo);
        const inner = Math.max(Math.sqrt((radius - 6) ** 2 - hi * hi), lo / Math.tan(halfAngle));
        p.floor.push(
          tread(
            (inner + outer) / 2 - apothem,
            0,
            mid + (s * (lo + hi)) / 2,
            outer - inner,
            hi - lo,
          ),
        );
      }
    }
  } else p.floor.push(tread(0, 0, mid, 12, chord));
  const slices = arc ? 12 : 1;
  for (let i = 0; i < slices; i++) {
    const z = chord * ((i + 0.5) / slices - 0.5);
    const turn = arc ? (-z * halfAngle) / (chord / 2) : 0;
    for (const side of [-1, 1]) {
      const [x, , d] = sectorPoint(side * 5.79, 0, z, arc);
      const depth = arc ? 2 * (radius + side * 5.79) * Math.tan(halfAngle / slices) : chord;
      p.obstacles.push(
        orientedBox(box(0, 2.4, 0, 0.42, 4.8, depth + 0.015), { x, y: 0, z: mid + d, turn }),
      );
    }
    const [x, , d] = sectorPoint(0, 0, z, arc);
    const depth = arc ? 2 * (radius + 6) * Math.tan(halfAngle / slices) : chord;
    p.obstacles.push(orientedBox(box(0, 4.79, 0, 12, 0.42, depth), { x, y: 0, z: mid + d, turn }));
  }
  for (let i = 0; i < (arc ? 4 : 1); i++) {
    const z = arc ? i * 5 - 7.5 : 0;
    const [x, y, d] = sectorPoint(0, 2.25, z, arc);
    masses.push({
      id: `hull-${i}`,
      at: [x, y, d + mid],
      turn: arc ? (-z * halfAngle) / 10 : 0,
      size: [12, 5.6, arc ? 6.31 : chord],
    });
  }
}

export function plan(variant = 0): KitPlan {
  if (!layouts[variant]) throw new RangeError('Unknown orbital layout');
  const arc = variant === 1;
  const p = kitPlan('20', 'Orbital Construction', 44, 8, chord);
  p.endProfile = { width: 12, height: 5 };
  const shift = arc ? radius - apothem : 0;
  const masses: Mass[] = [];
  pressureHull(p, arc, masses);
  const spoke = arc ? radius - 10 : 11;
  const spokeRoot = shift - 6;
  const platform = shift + 6;
  p.pieces.push(
    { model: 'Pressure deck', at: [0, 0, mid], layer: 'deck', explode: [0, -1.2, 0] },
    { model: 'Habitat', at: [0, 0, mid] },
    { model: 'Observation dome', at: [0, 0, mid], layer: 'roof', explode: [0, 3.8, 0] },
    { model: 'Spoke', at: [spokeRoot, 0, mid], explode: [-3, 0, 0] },
    { model: 'Docking collar', at: [spokeRoot - spoke, 2.1, mid], explode: [-6, 0, 0] },
    { model: 'Solar wing', at: [platform, 0, mid], explode: [3, 0, 0] },
    { model: 'EVA platform', at: [platform, 0, mid], explode: [3, -1.6, 0] },
  );
  masses.push(
    { id: 'observation', at: [shift, 6.25, mid], size: [5.6, 2.6, 5.6], landmark: true },
    { id: 'tube', at: [spokeRoot - spoke / 2, 2.1, mid], size: [spoke, 4.1, 4.1] },
    { id: 'joint', at: [spokeRoot - spoke - 0.55, 2.1, mid], size: [1.14, 4.6, arc ? 2.7 : 4.6] },
    { id: 'service', at: [platform + 1.6, 0.55, mid], size: [3.2, 2.12, 4.6] },
    { id: 'fins', at: [spokeRoot - 3.76, 0.89, mid], size: [6.85, 0.18, 7.44] },
    { id: 'spars', at: [platform + 6.6, 2.6, mid], size: [13.2, 0.52, 0.52] },
  );
  for (const s of [-1, 1]) {
    masses.push({
      id: s === 1 ? 'north' : 'south',
      at: [platform + 7.13, 2.6, mid + s * 4.85],
      size: [11.68, 0.41, 8.35],
      landmark: true,
    });
  }
  p.obstacles.push(box(shift - 5.51, 2.12, mid, 0.498, 3.62, 3.66));
  const [sx, , sz] = sectorPoint(0, 0, -4, arc);
  const turn = arc ? halfAngle * 0.4 : 0;
  const arch = { x: sx, y: 0, z: mid + sz, turn };
  p.obstacles.push(orientedBox(box(0, 3.918, 0, 4.1, 1.226, 0.297), arch));
  p.signs.push({
    text: arc ? 'RING HABITAT' : 'BOARDING BRIDGE',
    at: [sx + Math.sin(turn) * 0.174, 3.719, mid + sz + Math.cos(turn) * 0.174],
    width: 3.88,
    turn,
  });
  const [ux, , uz] = sectorPoint(-2.39, 0, 6.6, arc);
  p.pieces.push({
    model: 'Reader',
    at: [ux, 0, mid + uz],
    solid: [0.67, 1.36, 0.63],
    solidOffset: [0, 0.68, 0],
    explode: [-1, 1.3, 1.1],
  });
  p.anchors.push({
    id: 'seal-check',
    kind: 'use',
    label: 'Check bridge seals',
    range: 1.55,
    at: [ux + 1.125, 0, mid + uz + 0.235],
    needs: ['power', 'air'],
    result: 'Pressure stable · seals seated',
  });
  p.pieces.push({
    model: 'Bench',
    at: [shift + 4.65, 0, mid],
    solid: [1, 0.97, 2.52],
    solidOffset: [0, 0.485, 0],
    explode: [1.1, 1.4, 0],
  });
  p.anchors.push({
    id: 'view',
    kind: 'sit',
    label: 'Observe the dome',
    range: 1.11,
    at: [shift + 3.36, 0, mid],
    pose: [shift + 4.65, 0.47, mid],
    yaw: Math.PI / 2,
  });
  p.site = {
    environment: 'orbit',
    masses,
    ...(arc
      ? {
          openings: [
            { id: 'entry', at: [0, 0, 2] as Point, turn: -halfAngle, span: 12, height: 5 },
            {
              id: 'exit',
              at: [0, 0, 2 - chord] as Point,
              turn: Math.PI + halfAngle,
              span: 12,
              height: 5,
            },
          ],
        }
      : {}),
    marks: [
      { id: 'arrivals', kind: 'entrance', at: [0, 0, 1.3] },
      { id: 'lock', kind: 'boarding', at: [shift - 4.58, 0, mid], turn: Math.PI / 2 },
      { id: 'wayback', kind: 'return', at: [shift - 3.52, 0, mid] },
      { id: 'zenith', kind: 'camera', at: [shift, 1.22, mid] },
      { id: 'handover', kind: 'route', at: [0, 0, 3 - chord] },
      { id: 'tether', kind: 'eva', at: [platform + 1.69, 0, mid], turn: -Math.PI / 2 },
    ],
  };
  return p;
}
