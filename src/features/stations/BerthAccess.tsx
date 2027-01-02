import { useMemo, useRef } from 'react';
import { type Group, Matrix4 } from 'three';
import { apron, Concourse } from '@/engine/characters/concourse';
import { surveyDeckY } from '@/engine/characters/deck';
import { cityFloor, pierFloor } from '@/engine/characters/nativeApron';
import { streetLink } from '@/engine/characters/settlementWalk';
import { useFixtureBank } from '@/engine/rendering/useFixtureBank';
import { berthLink, junctionZ, passageHalf } from '@/engine/stations/berthLinks';
import { gateFreight, mantaOrigin } from '@/engine/stations/mantaLounge';
import { installation } from '@/engine/stations/portModules';
import type { StationDefinition } from '@/engine/stations/stationTypes';
import { gallery } from '@/engine/stations/terminalApron';
import { concoursePanels } from '@/features/characters/ConcourseScene';
import { createPanels, HangarPanels } from '@/features/characters/HangarPanels';
import { install, type Panels } from '@/features/characters/portParts';
import { type SignPanel, Signs } from '@/features/characters/StationSigns';
import { trainingLights, trainingPanels } from './trainingPanels';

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

// Station architecture is built once, including entrances with no assigned flight spot.
export function boardingPanels(station: StationDefinition, owners?: string[]) {
  const { pieces, panel: p } = createPanels();
  const signs: SignPanel[] = [];
  const record = (id: string) => {
    if (owners) while (owners.length < pieces.length) owners.push(id);
  };
  const append = (items: Panels, x: number, y: number, z: number, yaw = 0) => {
    const at = new Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    for (const item of items) {
      item.matrix.premultiply(at);
      pieces.push(item);
    }
  };
  if (!station.walkways) return { pieces, signs };
  const { design, entrances } = station.walkways;
  if (design === 'orbital') {
    install(
      pieces,
      'orbital',
      installation('Parts case', 'gate-01', ...gateFreight.case, -Math.PI / 2, mantaOrigin[1]),
      owners,
    );
    return { pieces, signs };
  }
  if (design === 'training') {
    const plan = trainingPanels();
    if (owners) for (const _part of plan.pieces) owners.push('BerthAccess/Training facility');
    return plan;
  }
  const standard = design === 'exchange';
  if (design === 'helios' || design === 'haven' || design === 'rime') return { pieces, signs }; // TerminalGates
  for (const [index, port] of entrances.entries()) {
    const [x, y, z] = port.position;
    const level = y + surveyDeckY;
    const yaw = 2 * Math.atan2(port.orientation[1], port.orientation[3]);
    if ((standard || design === 'foundry') && !index) {
      const span = passage(station.id, standard);
      append(span.pieces, x, level, z);
      record('BerthAccess/Transfer galleries');
      for (const sign of span.signs) {
        const [a, b, c] = sign.at;
        signs.push({ ...sign, at: [x + a, level + b, z + c] });
      }
    }
    if (standard || design === 'city') {
      const bottom = standard ? -9 : 2;
      for (const slab of standard ? pierFloor() : cityFloor())
        p(
          x + slab.x,
          (bottom + level) / 2,
          z + slab.z,
          slab.width,
          level - bottom,
          slab.depth,
          standard ? steel : '#505e6d',
        );
      record('BerthAccess/Station floor');
      if (!standard) {
        for (const slab of [...apron, ...streetLink]) {
          const { width, depth, grade, height } = slab;
          p(
            x + slab.x,
            y + height - 0.09,
            z + slab.z,
            width,
            0.18,
            depth * Math.hypot(1, grade),
            steel,
            false,
            0,
            Math.atan(grade),
          );
        }
        record(`BerthAccess/Street ramp#${port.id}`);
      }
      continue;
    }
    const deck = new Concourse(design, 'empty', port.id);
    const labels = owners ? ([] as string[]) : undefined;
    append(concoursePanels(deck, labels, port.id), x, y, z, yaw);
    if (labels) owners?.push(...labels);
  }
  return { pieces, signs };
}

export function boardingArea(id: string) {
  return id === 'solara-orbital' ? 'hangar' : id === 'kharon-orbital' ? 'dock' : 'berths';
}

function TrainingLights() {
  const root = useRef<Group>(null);
  const bank = useMemo(trainingLights, []);
  useFixtureBank(bank, root);
  return <group ref={root} />;
}

export function BerthAccess({ station }: { station: StationDefinition }) {
  const { pieces, signs, owners } = useMemo(() => {
    const owners = import.meta.env.DEV ? ([] as string[]) : undefined;
    return { ...boardingPanels(station, owners), owners };
  }, [station]);
  return pieces.length ? (
    <group name={station.type === 'surface' ? 'lab:port' : `lab:${boardingArea(station.id)}`}>
      {station.walkways?.design === 'training' && <TrainingLights />}
      <HangarPanels items={pieces} deck owners={owners ?? null} />
      <group userData={import.meta.env.DEV ? { owner: 'BerthAccess/Transfer galleries' } : {}}>
        {signs.length > 0 && <Signs panels={signs} />}
      </group>
    </group>
  ) : null;
}
