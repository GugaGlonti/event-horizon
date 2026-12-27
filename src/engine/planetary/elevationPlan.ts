import { Vector3 } from '@/engine/math/linear';
import { padSpacing } from '@/engine/stations/terminalApron';
import { SETTLEMENT_ANCHORS } from '@/engine/world/settlementAnchors';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { surfaceDirection, tangentFrame } from './coordinates';
import type { SettlementDefinition } from './environmentTypes';
import { transitLine } from './urbanTransit';
import { havenShoulder } from './urbanWater';

export type NaturalField = (body: CelestialDefinition, direction: Readonly<Vector3>) => number;
export interface WorksProject {
  name: string;
  stage: number;
  treatment: 'shelf' | 'excavation' | 'terrace' | 'channel';
  x: number;
  z: number;
  width: number;
  depth: number;
  shoulder: number;
}

// All alternatives sample the same rays. Move the tangent plane once, then
// resurvey its precise footprint. Historical elevation is never a running offset.
export function planElevation(
  body: CelestialDefinition,
  city: SettlementDefinition,
  natural: NaturalField,
) {
  const line = transitLine(city);
  if (!line) throw Error('No engineered approach');
  const historic =
    SETTLEMENT_ANCHORS[body.id]?.find((s) => s.id === city.id)?.elevation ?? city.elevation;
  const frame = tangentFrame(surfaceDirection(city.latitude, city.longitude));
  const point = new Vector3();
  const r = body.radius + historic;
  const height = (x: number, z: number) => {
    point.set(x, r, z);
    const cosine = r / point.length();
    return (
      (body.radius + natural(body, point.normalize().applyQuaternion(frame))) * cosine - body.radius
    );
  };
  const marine = line.site === 'haven',
    capital = city.kind === 'capital';
  const ice = (body.climate?.temperature ?? 280) < 253;
  const pad = city.radius * 0.64;
  const projects: WorksProject[] = [
    {
      name: marine ? 'Tidal port cutting' : ice ? 'Reinforced ice shelf' : 'Terminal formation',
      stage: 1,
      treatment: marine ? 'excavation' : ice ? 'shelf' : 'terrace',
      x: 0,
      z: pad - 35,
      width: capital ? 370 : marine ? 272 : 332,
      depth: capital ? 346 : 310,
      shoulder: marine ? 94 : ice ? 60 : 52,
    },
  ];
  if (marine) {
    projects.push(
      {
        name: 'Quay and ferry cutting',
        stage: 1,
        treatment: 'excavation',
        x: -193,
        z: pad - 110,
        width: 242,
        depth: 482,
        shoulder: 92,
      },
      {
        name: 'Eastern sound and foreshore',
        stage: 1,
        treatment: 'channel',
        x: 730,
        z: pad + 206.5,
        width: 1064,
        depth: 529,
        shoulder: havenShoulder,
      },
    );
  } else if (ice)
    projects.push({
      name: 'Heated research terrace',
      stage: 2,
      treatment: 'shelf',
      x: 0,
      z: pad - 285,
      width: 360,
      depth: 206,
      shoulder: 53,
    });
  else
    projects.push({
      name: 'Skyrail interchange',
      stage: 1,
      treatment: 'terrace',
      x: 0,
      z: pad - 295,
      width: 542,
      depth: 114,
      shoulder: 46,
    });
  const apron: number[] = [],
    access: number[] = [],
    approach: number[] = [];
  for (const p of projects) {
    if (p.treatment === 'channel') continue;
    for (let i = -5; i <= 5; i++)
      for (let j = -5; j <= 5; j++)
        apron.push(height(p.x + (p.width * i) / 10, p.z + (p.depth * j) / 10));
  }
  for (let i = 0; i < 9; i++) {
    for (const x of [-240, 0, 240]) access.push(height(x, (pad * i) / 8));
    for (const x of capital ? [-padSpacing, 0, padSpacing] : [-padSpacing / 2, padSpacing / 2])
      approach.push(height(x, pad + 160 + (220 * i) / 8) - ((160 + (220 * i) / 8) * 172) / 380);
  }
  apron.sort((a, b) => a - b);
  const median = Math.round(apron[Math.floor(apron.length / 2)] ?? historic);
  const sea = body.ocean?.level;
  const alternatives = [historic, median - 8, median, median + 4, median + 8, median + 12];
  if (marine && sea !== undefined) alternatives.push(sea, sea + 1, sea + 2, sea + 3, sea + 8);
  const capacity =
    (body.civilization === 'HIGHLY_URBANIZED' ? 1 : 0.8) *
    Math.min(1.4, Math.max(0.7, city.population / 500000));
  const candidates = Array.from(new Set(alternatives), (elevation) => {
    let cut = 0,
      fill = 0;
    for (const h of apron) {
      cut += Math.max(0, h - elevation) / apron.length;
      fill += Math.max(0, elevation - h) / apron.length;
    }
    const peak = Math.max(
      Math.abs((apron[0] ?? 0) - elevation),
      Math.abs((apron.at(-1) ?? 0) - elevation),
    );
    const links =
      access.reduce((a, h) => a + Math.max(0, Math.abs(h - elevation) - 12), 0) / access.length;
    const clearance = elevation - Math.max(...approach);
    const rejection =
      clearance < 10
        ? 'Approach'
        : sea !== undefined && elevation < sea + 1.5
          ? 'Freeboard'
          : marine && sea !== undefined && elevation > sea + 3
            ? 'Outlet drop'
            : ice && elevation < median + 4
              ? 'Thaw margin'
              : peak > (marine ? 90 : 48)
                ? 'Earthwork depth'
                : null;
    // Relative planning costs, not currency. Wet cuts and unbalanced spoil
    // cost more. Disfavor exposed viaducts at the inland connection.
    const score =
      (cut * (1 + (body.climate?.moisture ?? 0) * 0.24) +
        fill * 1.14 +
        Math.abs(cut - fill) * 0.28 +
        peak * 0.22) /
        capacity +
      links * 0.55 +
      (marine && sea !== undefined ? (elevation - sea) ** 2 : 0);
    return { elevation, score, cut, fill, peak, clearance, rejection };
  });
  const selected = candidates.filter((c) => !c.rejection).sort((a, b) => a.score - b.score)[0];
  if (!selected) throw Error(`No suitable formation for ${city.id}`);
  return { historic, median, elevation: selected.elevation, candidates, projects };
}
export type ElevationPlan = ReturnType<typeof planElevation>;
