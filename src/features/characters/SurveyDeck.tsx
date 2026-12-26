import { type RefObject, useMemo } from 'react';
import type { Group } from 'three';
import type { BoardingLayout } from '@/engine/characters/boardingLayout';
import { deckWidth, perimeter, surveyDeckY } from '@/engine/characters/peregrineBoarding';
import { createPanels, HangarPanels } from './HangarPanels';
import { gate } from './hangarVisit';

const amber = '#ffb343',
  mint = '#5ceac4',
  metal = '#425a68',
  dark = '#182e39';

function deckPanels({ seatZ, struts }: BoardingLayout) {
  const { pieces, panel } = createPanels();
  // The workshop stays fixed beyond x=5 as the central platform retracts.
  panel(-1.75, -0.105, 0, deckWidth - 3.5, 0.2, deckWidth, '#324853');
  panel(4.62, 0.007, seatZ, 0.88, 0.006, 0.046, mint, true);
  for (const s of [-1, 1]) {
    for (const x of [-6.8, 4.15]) {
      panel(x, -2.36, s * 6.8, 0.7, 4.48, 0.7, metal);
      panel(x, -0.43, s * 6.8, 1, 0.64, 1, dark);
    }
    panel(s * 4.62, 0.001, 0, 0.045, 0.005, 15.8, mint, true);
    panel(0, 0.001, s * 5, 9.18, 0.005, 0.035, mint, true);
    for (const z of [-4.84, 4.84]) panel(s * 3.82, 0.002, z, 1.14, 0.006, 0.12, amber, true);
    for (let i = -4; i <= 4; i++) panel(s * 4.79, 0.003, i * 0.55, 0.21, 0.006, 0.065, amber, true);
  }
  for (const { center: c } of struts) {
    panel(c.x, -0.008, c.z, 0.7, 0.016, 0.62, dark);
    for (const x of [-0.335, 0.335]) panel(c.x + x, 0, c.z, 0.028, 0.005, 0.62, amber, true);
  }
  for (const { center: c, half: h } of perimeter) {
    const y = c.y - surveyDeckY;
    panel(c.x, y + 0.48, c.z, h.x * 2, 0.08, h.z * 2, metal);
    panel(c.x, y + 0.45, c.z, h.x * 2 + 0.01, 0.024, h.z * 2 + 0.01, mint, true);
    panel(c.x, y - 0.37, c.z, h.x * 2, 0.34, h.z * 2, dark);
    for (const fraction of [-0.94, -0.47, 0, 0.47, 0.94]) {
      panel(
        c.x + (h.x > 1 ? h.x * fraction : 0),
        y,
        c.z + (h.z > 1 ? h.z * fraction : 0),
        0.1,
        1,
        0.1,
        metal,
      );
    }
  }
  return pieces;
}

function liftPanels() {
  const { pieces, panel } = createPanels();
  panel(0, -0.066, 0, 1.6, 0.132, 1.34, dark);
  panel(0, -0.014, 0, 1.48, 0.03, 1.22, '#977148');
  panel(0, -1.23, 0, 0.28, 2.25, 0.28, metal);
  for (const s of [-1, 1]) {
    panel(0, -0.02, s * 0.665, 1.6, 0.043, 0.032, amber, true);
    panel(s * 0.77, -0.02, 0, 0.04, 0.044, 1.34, amber, true);
  }
  return pieces;
}

function bridgePanels() {
  const { pieces, panel } = createPanels();
  panel(0, -0.042, 0, 0.8, 0.084, 1.06, metal);
  for (const z of [-0.52, 0.52]) panel(0, -0.012, z, 0.78, 0.025, 0.032, amber, true);
  return pieces;
}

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
  for (const x of [-0.395, 0.395]) panel(x, -0.01, 0, 0.024, 0.02, 1.09, mint, true);
  return pieces;
}

type NodeRef = RefObject<Group | null>;

export function SurveyDeck({
  field,
  landingY,
  layout,
  lift,
  barrier,
  bridge,
}: {
  field: boolean;
  landingY: number;
  layout: BoardingLayout;
  lift: NodeRef;
  barrier: NodeRef;
  bridge: NodeRef;
}) {
  const { liftX, seatZ, entryX, sillY } = layout;
  const deckItems = useMemo(() => deckPanels(layout), [layout]);
  const liftItems = useMemo(liftPanels, []);
  const bridgeItems = useMemo(bridgePanels, []);
  const barrierItems = useMemo(barrierPanels, []);
  return (
    <>
      <group position-y={landingY}>
        {!field && (
          <>
            <HangarPanels items={deckItems} deck />
            <gridHelper args={[deckWidth, 34, '#5e7d89', '#455f68']} position-y={-0.002} />
          </>
        )}
        <group position={[entryX, field ? 0.035 : 0.009, seatZ]} rotation-x={-Math.PI / 2}>
          <mesh>
            <ringGeometry args={[0.74, 0.78, 48]} />
            <meshBasicMaterial color={amber} />
          </mesh>
          <mesh>
            <ringGeometry args={[0.58, 0.594, 48]} />
            <meshBasicMaterial color={amber} />
          </mesh>
        </group>
      </group>
      <group ref={lift} position={[liftX, landingY, seatZ]}>
        <HangarPanels items={liftItems} deck />
      </group>
      <group ref={bridge} position={[0.8, sillY, seatZ]}>
        <HangarPanels items={bridgeItems} deck />
      </group>
      <group ref={barrier} visible={false}>
        <HangarPanels items={barrierItems} deck />
      </group>
    </>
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
      <group ref={seat}>
        <HangarPanels items={items} deck />
      </group>
    </group>
  );
}
