import { type RefObject, useMemo } from 'react';
import type { Group } from 'three';
import type { BoardingLayout } from '@/engine/characters/boardingLayout';
import { createPanels, HangarPanels } from './HangarPanels';
import { gate } from './hangarVisit';

const amber = '#ffb343',
  mint = '#5ceac4',
  metal = '#425a68',
  dark = '#182e39';

function barrierPanels() {
  const { pieces, panel } = createPanels();
  const { x, y, z } = gate.center;
  panel(x, y, z, 0.12, 0.84, 1.26, '#96301c');
  for (const dy of [-0.29, 0.29]) panel(x, y + dy, z, 0.126, 0.064, 1.27, amber, true);
  return pieces;
}

function seatPanels() {
  const { pieces, panel } = createPanels();
  panel(0, -0.039, 0, 0.81, 0.078, 1.09, '#203746');
  panel(0, -0.238, 0, 0.32, 0.4, 0.34, metal);
  // Recessed backrest and paw controls, in the same frame as the Controls clip.
  panel(0, 0.16, 0.44, 0.59, 0.45, 0.11, '#162732', false, 0, 0.16);
  panel(0, 0.18, 0.38, 0.46, 0.36, 0.06, '#305260', false, 0, 0.16);
  for (const s of [-1, 1]) {
    panel(s * 0.34, 0.062, 0.12, 0.09, 0.13, 0.68, metal);
    panel(s * 0.1, 0.08, -0.46, 0.17, 0.14, 0.19, '#13202a');
    panel(s * 0.1, 0.151, -0.53, 0.115, 0.007, 0.022, amber, true);
  }
  for (const x of [-0.395, 0.395]) panel(x, -0.01, 0, 0.024, 0.02, 1.09, mint, true);
  return pieces;
}

type NodeRef = RefObject<Group | null>;

export function TestBarrier({ barrier }: { barrier: NodeRef }) {
  const items = useMemo(barrierPanels, []);
  return (
    <group ref={barrier} visible={false}>
      <HangarPanels items={items} deck />
    </group>
  );
}

export function SeatCradle({ seat, layout }: { seat: NodeRef; layout: BoardingLayout }) {
  const items = useMemo(seatPanels, []);
  return (
    <group position-x={layout.seatX} position-z={layout.seatZ}>
      <mesh position-y={layout.seatY - 0.047}>
        <boxGeometry args={[0.88, 0.072, 1.22]} />
        <meshStandardMaterial
          color={dark}
          roughness={0.72}
          emissive={dark}
          emissiveIntensity={0.19}
        />
      </mesh>
      <group ref={seat} position-y={layout.seatY}>
        <HangarPanels items={items} deck />
      </group>
    </group>
  );
}
