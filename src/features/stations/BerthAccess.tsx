import { useMemo } from 'react';
import { Matrix4 } from 'three';
import { Concourse } from '@/engine/characters/concourse';
import { streetLink } from '@/engine/characters/settlementWalk';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { orbitalSite, walkingBerth } from '@/engine/characters/walkingPorts';
import { berthLink, junctionZ, passageHalf } from '@/engine/stations/berthLinks';
import type { StationDefinition } from '@/engine/stations/stationTypes';
import { gallery } from '@/engine/stations/terminalApron';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import { concoursePanels } from '@/features/characters/ConcourseScene';
import { createPanels, HangarPanels } from '@/features/characters/HangarPanels';
import { type Panels, portPart } from '@/features/characters/portParts';
import { type SignPanel, Signs, workshopParts } from '@/features/characters/Workshop';

const dark = '#20303e',
  steel = '#486277',
  ivory = '#e1d6b7',
  brass = '#b9733e',
  cyan = '#61f9ee',
  gold = '#ffbd60';
const { gate, mouth } = gallery;
const half = passageHalf;

function passage(station: string, standard: boolean) {
  const { pieces, panel: p } = createPanels();
  const signs: SignPanel[] = [];
  const z = junctionZ(station);
  if (standard) {
    const front = z - 13;
    const depth = mouth - front;
    p(gate, -0.12, mouth - depth / 2, 5.9, 0.24, depth, dark);
    p(gate, 3.04, mouth - depth / 2, 5.9, 0.2, depth, steel);
    p(gate, 1.5, front, 5.9, 3, 0.18, dark);
    for (const s of [-1, 1]) {
      for (const [a, b] of [
        [front, z - half],
        [z + half, mouth],
      ] as const)
        p(gate + s * 2.85, 1.5, (a + b) / 2, 0.18, 3, b - a, steel);
      p(gate + s * 1.12, 0.01, mouth - depth / 2, 0.055, 0.012, depth, cyan, true);
      p(gate + s * 2.61, 1.5, front + 4, 0.22, 2.4, 6, brass);
      for (let j = 0; j < 4; j++)
        p(gate + s * 2.48, 1.4, front + 1.6 + j * 1.6, 0.06, 2.1, 1.42, '#ba7037', true);
    }
    for (let j = 0; j < depth; j += 3) p(gate, 2.9, front + j, 3, 0.07, 0.29, gold, true);
    signs.push({
      at: [gate, 1.54, front + 0.11],
      title: 'EXCHANGE',
      small: 'ARRIVALS  /  TRANSFER',
      color: gold,
      yaw: 0,
      width: 4,
    });
  }
  for (const east of [false, true]) {
    const { spans, offset, dz, rise, side } = berthLink(station, east);
    const x = gate + offset;
    const end = mouth + dz;
    const len = end - z + half;
    const turn = end - len / 2;
    p(x, rise - 0.12, turn, half * 2, 0.24, len, dark);
    p(x, rise + 3, turn, half * 2, 0.2, len, ivory);
    p(x, rise + 1.5, z - half, half * 2, 3, 0.18, steel);
    for (const s of [-1, 1]) {
      const depth = len - (s === side ? 0 : half * 2);
      p(x + s * half, rise + 1.5, end - depth / 2, 0.18, 3, depth, steel);
      p(x + s * 1.24, rise + 0.016, turn, 0.06, 0.02, len, cyan, true);
      p(x + s * 1.33, rise + 2.86, turn, 0.09, 0.08, len, gold, true);
    }
    signs.push({
      at: [x, rise + 1.53, z - half + 0.1],
      title: east
        ? standard
          ? '← EXCHANGE'
          : '← TERMINAL'
        : standard
          ? 'EXCHANGE →'
          : 'TERMINAL →',
      small: east ? 'EAST BERTH' : 'WEST BERTH',
      color: cyan,
      width: 2.86,
      yaw: 0,
    });
    signs.push({
      at: [gate + side * 2.75, 2.65, z],
      title: east ? 'EAST' : 'WEST',
      small: 'SHIP ACCESS',
      color: gold,
      width: 1.75,
      yaw: (-side * Math.PI) / 2,
    });
    for (const span of spans) {
      const n = pieces.length;
      const w = span.width;
      p(0, -0.12, 0, w, 0.24, half * 2, dark);
      p(0, 3.02, 0, w, 0.22, half * 2, ivory);
      for (const s of [-1, 1]) {
        p(0, 1.5, s * half, w, 3, 0.18, steel);
        p(0, 0.3, s * 1.683, w, 0.5, 0.08, dark);
        p(0, 0.014, s * 1.25, w, 0.015, 0.057, cyan, true);
        p(0, 2.68, s * 1.65, w, 0.055, 0.07, gold, true);
        p(0, 1.01, s * 1.57, w, 0.085, 0.09, brass);
      }
      const bays = Math.ceil(w / 5);
      for (let i = 0; i < bays; i++) {
        const u = ((i + 0.5) * w) / bays - w / 2;
        p(u, 2.86, 0, 0.26, 0.1, 3.44, dark);
        p(u, 2.79, 0, 0.12, 0.064, 2.3, gold, true);
        for (const s of [-1, 1]) {
          p(u, 1.43, s * 1.62, 0.24, 2.92, 0.17, ivory);
          p(u, 1.51, s * 1.526, 0.13, 1.12, 0.03, brass);
          p(u, 0.64, s * 1.52, 0.14, 0.12, 0.04, cyan, true);
          p(u, 0.015, 0.22 * s, 0.07, 0.02, 0.56, gold, true, s * side * 0.73);
        }
      }
      // Shear so neighbouring floors, ceilings and thresholds meet exactly.
      const basis = new Matrix4().set(
        1,
        0,
        0,
        span.x,
        span.grade,
        1,
        0,
        span.y,
        0,
        0,
        1,
        z,
        0,
        0,
        0,
        1,
      );
      for (let i = n; i < pieces.length; i++) pieces[i]?.matrix.premultiply(basis);
    }
  }
  return { pieces, signs };
}

// All berths exist before a lease. Only the local pressure leaf and occupants
// follow the active visit. Reuse the production boarding and reception parts.
export function boardingPanels(
  station: StationDefinition,
  world: StarSystemDefinition,
  owners?: string[],
) {
  const { pieces, panel: p } = createPanels();
  const signs: SignPanel[] = [];
  const record = (id: string) => {
    if (owners) while (owners.length < pieces.length) owners.push(id);
  };
  const append = (items: Panels, x: number, y: number, z: number) => {
    const at = new Matrix4().makeTranslation(x, y, z);
    for (const item of items) {
      item.matrix.premultiply(at);
      pieces.push(item);
    }
  };
  for (const [index, port] of station.ports.entries()) {
    const place = walkingBerth(station.id, port.id, world);
    if (!place) continue;
    const [x, y, z] = port.position;
    const level = y + surveyDeckY;
    const standard = !!place.site.standard;
    if (!index && station.type !== 'surface') {
      const span = passage(station.id, standard);
      append(span.pieces, x, level, z);
      record('BerthAccess/Transfer galleries');
      for (const sign of span.signs) {
        const [a, b, c] = sign.at;
        signs.push({ ...sign, at: [x + a, level + b, z + c] });
      }
    }
    if (!standard && (!index || station.type === 'surface')) continue;
    const deck = new Concourse(place.key, 'empty', place.pad, false, undefined, place.site);
    append(portPart('Flight deck', place.key), x, level, z);
    record(`portParts/Flight deck#${port.id}`);
    const labels = owners ? ([] as string[]) : undefined;
    if (deck.surface) deck.floor.push(...streetLink);
    append(concoursePanels(deck, labels, port.id), x, y, z);
    if (labels) owners?.push(...labels);
    const base = deck.surface ? -6 : -9;
    p(x, y + (base + surveyDeckY - 0.3) / 2, z, 16.75, surveyDeckY - 0.3 - base, 16.75, steel);
    p(
      x + 17.5,
      y + (base + surveyDeckY - 0.2) / 2,
      z - 4.6,
      9.1,
      surveyDeckY - 0.2 - base,
      9.3,
      dark,
    );
    p(x + 22, level + 1.66, z - 4.6, 0.1, 2.48, 9.25, steel);
    if (!deck.surface) {
      record(`BerthAccess/Reception#${port.id}`);
      const workshop = owners ? ([] as string[]) : undefined;
      append(workshopParts(workshop, orbitalSite(place.key) ? place.key : 'orbital'), x, level, z);
      if (workshop)
        owners?.push(...workshop.map((id) => `${id}${id.includes('#') ? ':' : '#'}${port.id}`));
      p(x + 18, level + 1.66, z, 0.1, 2.5, 3.8, steel, false, Math.PI / 2);
      signs.push({
        title: 'SERVICE',
        small: deck.berthName.toUpperCase(),
        at: [x + 7.73, level + 1.84, z + 5.35],
        width: 1.75,
        color: gold,
      });
    } else {
      for (const slab of [
        ...deck.floor.filter((t) => t.grade && !streetLink.includes(t)),
        ...streetLink,
      ]) {
        const { width, depth, grade, height } = slab;
        for (const s of [-1, 0, 1])
          p(
            x + slab.x + s * (width / 2 - 0.23),
            y + height + (s ? 0.015 : -0.09),
            z + slab.z,
            s ? 0.06 : width,
            s ? 0.018 : 0.18,
            depth * Math.hypot(1, grade),
            s ? cyan : steel,
            !!s,
            0,
            Math.atan(grade),
          );
      }
    }
    record(`BerthAccess/Reception#${port.id}`);
  }
  return { pieces, signs };
}

export function boardingArea(id: string) {
  return id === 'solara-orbital' ? 'pier' : id === 'kharon-orbital' ? 'dock' : 'berths';
}

export function BerthAccess({
  station,
  world,
}: {
  station: StationDefinition;
  world: StarSystemDefinition;
}) {
  const { pieces, signs, owners } = useMemo(() => {
    const owners = import.meta.env.DEV ? ([] as string[]) : undefined;
    return { ...boardingPanels(station, world, owners), owners };
  }, [station, world]);
  return pieces.length ? (
    <group name={station.type === 'surface' ? 'lab:port' : `lab:${boardingArea(station.id)}`}>
      <HangarPanels items={pieces} deck owners={owners ?? null} />
      <group userData={import.meta.env.DEV ? { owner: 'BerthAccess/Transfer galleries' } : {}}>
        {signs.length > 0 && <Signs panels={signs} />}
      </group>
    </group>
  ) : null;
}
