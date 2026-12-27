import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { apronY, type Concourse, threshold } from '@/engine/characters/concourse';
import { surveyDeckY as floor } from '@/engine/characters/peregrineBoarding';
import { streetLink } from '@/engine/characters/settlementWalk';
import { createPanels, HangarPanels } from './HangarPanels';
import { Sign, type SignPanel, Signs } from './Workshop';

const base = '#27384b',
  shell = '#455d71',
  copper = '#cc633c',
  jade = '#73ffd2',
  gold = '#ffbb53',
  glass = '#b5e9ff';

const streetLabels = [
  { title: 'STREETS', small: 'FOLLOW GREEN', color: jade, at: [31.89, apronY + 1.6, 26], width: 3 },
  {
    title: 'CITY ACCESS',
    small: 'STREET LEVEL',
    color: jade,
    at: [30, apronY + 2.7, 48.94],
    width: 3.8,
    front: true,
  },
  {
    title: 'PUBLIC APRON',
    small: 'RETURN TO SHIP',
    color: gold,
    at: [30, apronY + 2.7, 49.06],
    width: 3.8,
    yaw: 0,
  },
] satisfies SignPanel[];

const doorLabels = [
  { title: 'LOUNGE', small: '01  /  OBSERVATION', color: jade, at: [-0.11, 1.16, 0], width: 1.52 },
  {
    title: 'SHIP',
    small: 'RETURN   /   BERTH',
    color: gold,
    at: [0.11, 1.16, 0],
    width: 1.52,
    yaw: Math.PI / 2,
  },
] satisfies SignPanel[];

export function concoursePanels(site: Concourse) {
  const { pieces, panel } = createPanels();
  if (site.surface) {
    panel(6.75, floor - 0.105, 0, 3.5, 0.2, 17, '#324853');
    for (const z of [-6.8, 0, 6.8]) panel(6.75, floor - 2.36, z, 1.15, 4.48, 1.15, shell);
  }
  for (const slab of site.floor.slice(1)) {
    if (site.terminal && slab.z < site.terminal.mouth) continue;
    if (slab.grade || slab.z > 32 || streetLink.includes(slab)) continue;
    panel(slab.x, slab.height - 0.1, slab.z, slab.width, 0.2, slab.depth, base);
    if (slab.height === apronY) continue;
    panel(slab.x, floor + 2.94, slab.z, slab.width, 0.12, slab.depth, base);
    for (let i = 1; i < slab.width; i += 1) {
      panel(slab.x - slab.width / 2 + i, floor + 0.002, slab.z, 0.018, 0.004, slab.depth, shell);
    }
  }
  for (const { center: c, half: h } of site.walls) {
    for (const side of [-1, 1]) {
      panel(c.x + side * 0.52, floor + 0.008, -6.3, 0.045, 0.008, 1.65, gold, true);
      panel(c.x + side * 0.16, floor + 0.009, -6.88, 0.4, 0.008, 0.055, gold, true, -side * 0.65);
    }
    panel(c.x, c.y, c.z, h.x * 2, h.y * 2, h.z * 2, shell);
    panel(
      c.x,
      c.y + h.y - 0.14,
      c.z,
      h.x * 2 + 0.016,
      0.04,
      h.z * 2 + 0.016,
      h.y < 1 ? gold : glass,
      true,
    );
    panel(c.x, c.y - h.y + 0.22, c.z, h.x * 2 + 0.024, 0.24, h.z * 2 + 0.024, base);
  }
  for (const x of [9.25, 10.75, 12.25, 14.2, 16.3, 18.4, 20.5]) {
    const corridor = x < 13;
    panel(x, floor + 2.8, -4.6, 0.3, 0.16, corridor ? 3.3 : 9.1, base);
    panel(x, floor + 2.705, -4.6, 0.145, 0.038, corridor ? 2.45 : 5.7, glass, true);
    for (const z of corridor ? [-6.16, -3.04] : [-9.11]) {
      if (site.terminal && x === 20.5) continue;
      panel(x, floor + 1.4, z, 0.24, 2.8, 0.13, copper);
      panel(x, floor + 1.51, z, 0.09, 1.47, 0.14, glass, true);
    }
  }
  for (const z of [-9, -6.8, -4.6, -2.4, -0.2]) {
    panel(21.94, floor + 1.86, z, 0.22, 2.04, 0.16, base);
    panel(21.81, floor + 1.86, z, 0.05, 1.2, 0.04, jade, true);
  }
  // The viewing sill stays below a standing pilot's eyes.
  for (const z of [-9, -6.8, -4.6, -2.4, -0.2])
    panel(21.94, floor + 0.69, z, 0.22, 0.5, 0.16, base);
  for (const x of [13.35, 15.79, 18, 20.18, 21.64]) {
    if (site.surface && x === 18) continue;
    panel(x, floor + 1.4, -0.106, 0.19, 2.8, 0.09, copper);
    panel(x, floor + 1.42, -0.17, 0.032, 2, 0.045, jade, true);
  }
  for (const x of [14.55, 20.98]) {
    panel(x, floor + 1.3, -0.13, 1.81, 1.23, 0.07, base);
    panel(x, floor + 1.31, -0.19, 1.62, 1.07, 0.06, '#193043');
    for (let i = 0; i < 7; i++) {
      panel(x - 0.18, floor + 1.61 - i * 0.097, -0.23, 0.8 - 0.025 * i, 0.026, 0.015, shell, true);
      panel(
        x + 0.5,
        floor + 1.61 - i * 0.097,
        -0.23,
        0.16,
        0.032,
        0.016,
        i === 2 ? gold : jade,
        true,
      );
    }
  }
  for (const z of [-5.47, -3.73]) {
    panel(12, floor + 0.007, z, 13.8, 0.009, 0.042, jade, true);
  }
  for (let i = 0; i < 12; i++) {
    const x = 5.6 + i * 1.1;
    for (const s of [-1, 1])
      panel(x, floor + 0.008, -4.6 + 0.078 * s, 0.27, 0.008, 0.042, gold, true, 0.72 * s);
  }
  const { center: c, half: h } = site.service;
  for (const side of [-1, 1]) {
    panel(c.x + side * 0.52, floor + 0.008, -6.3, 0.045, 0.008, 1.65, gold, true);
    panel(c.x + side * 0.16, floor + 0.009, -6.88, 0.4, 0.008, 0.055, gold, true, -side * 0.65);
  }
  panel(c.x, c.y, c.z, h.x * 2, h.y * 2, h.z * 2, copper);
  panel(c.x, c.y + 0.265, c.z, 3.86, 0.075, 1.05, base);
  for (let i = 0; i < 3; i++) {
    const x = c.x + 1.14 * (i - 1);
    panel(x, c.y, c.z + 0.5, 1.04, 0.36, 0.05, base);
    panel(x, c.y + 0.08, c.z + 0.54, 0.7, 0.03, 0.035, gold, true);
    panel(x, c.y + 0.5, c.z, 0.65, 0.38, 0.09, base);
    panel(x, c.y + 0.5, c.z + 0.05, 0.57, 0.31, 0.03, '#27637b', true);
    for (let j = 0; j < 3; j++)
      panel(x - 0.04, c.y + 0.57 - 0.07 * j, c.z + 0.07, 0.34 - j * 0.06, 0.024, 0.01, jade, true);
  }
  if (site.surface) {
    if (site.floor.some((slab) => streetLink.includes(slab))) {
      for (const side of [-1, 1]) {
        panel(31.95, apronY + 0.8, 26 + side * 1.35, 0.09, 1.6, 0.09, shell);
        panel(30 + side * 1.95, apronY + 1.35, 49, 0.09, 2.7, 0.09, shell);
      }
      panel(31.95, apronY + 1.6, 26, 0.1, 0.96, 3.04, base);
      panel(30, apronY + 2.7, 49, 4, 1.2, 0.1, base);
    }
    for (const x of [16.4, 19.6]) {
      panel(x, floor + 0.012, -2.29, 0.048, 0.01, 4.6, gold, true);
      panel(x, apronY + 0.014, 25.9, 0.05, 0.01, 11.8, gold, true);
    }
    for (const x of [11.65, 24.35]) {
      panel(x, apronY + 0.035, 26, 0.2, 0.07, 12, copper);
      for (const z of [20.4, 23.2, 26, 28.8, 31.6]) {
        panel(x, apronY + 0.09, z, 0.22, 0.14, 0.64, gold, true);
      }
    }
    for (const z of [21, 31]) panel(18, apronY + 0.02, z, 12, 0.02, 0.06, jade, true);
  }
  return pieces;
}

function shutter() {
  const { panel, pieces } = createPanels();
  panel(0, 1.2, 0, 0.18, 2.4, 2, base);
  for (let i = 0; i < 8; i++) panel(0, 0.15 + 0.29 * i, 0, 0.193, 0.26, 1.88, shell);
  for (const z of [-0.88, 0.88]) panel(0, 1.2, z, 0.206, 2.28, 0.036, gold, true);
  for (const y of [0.2, 0.26, 1.64]) panel(0, y, 0, 0.21, 0.035, 1.54, jade, true);
  return pieces;
}

export function ConcourseScene({ site }: { site: Concourse }) {
  const items = useMemo(() => (site.terminal ? null : concoursePanels(site)), [site]);
  const door = useMemo(shutter, []);
  const leaf = useRef<Group>(null);
  useFrame(() => {
    if (leaf.current) leaf.current.position.y = floor + 2.54 * site.door.fraction;
  });
  const ramp = site.floor.find((s) => s.grade);
  return (
    <>
      {items && <HangarPanels items={items} deck />}
      <group ref={leaf} position={[threshold.x, floor, threshold.z]}>
        <HangarPanels items={door} deck />
        <Signs panels={doorLabels} />
      </group>
      <Sign
        title="DIRECTORY"
        small={`${site.port.name.toUpperCase()}   /   INFO`}
        color={gold}
        at={[site.service.center.x, floor + 1.46, -9.01]}
        width={2.46}
        yaw={0}
      />
      {site.surface && (
        <Sign
          title="PUBLIC APRON"
          small={site.wing?.name.toUpperCase() ?? 'RETURN'}
          color={jade}
          at={[18, floor + 2.32, -0.14]}
          width={2.56}
          front
        />
      )}
      {site.floor.some((slab) => streetLink.includes(slab)) && (
        <>
          {!site.terminal &&
            streetLink.map((slab) => (
              <group
                key={slab.z}
                position={[slab.x, slab.height, slab.z]}
                rotation-x={Math.atan(slab.grade)}
              >
                <mesh position-y={-0.09}>
                  <boxGeometry args={[slab.width, 0.18, slab.depth * Math.hypot(1, slab.grade)]} />
                  <meshStandardMaterial color="#364960" emissive="#162536" />
                </mesh>
                {[-1, 1].map((side) => (
                  <mesh
                    key={side}
                    position={[
                      slab.z === 26 ? 0 : side * 1.77,
                      0.005,
                      slab.z === 26 ? side * 1.77 : 0,
                    ]}
                  >
                    <boxGeometry
                      args={[
                        slab.z === 26 ? slab.width : 0.08,
                        0.01,
                        slab.z === 26 ? 0.08 : slab.depth * Math.hypot(1, slab.grade),
                      ]}
                    />
                    <meshBasicMaterial color={jade} />
                  </mesh>
                ))}
              </group>
            ))}
          <Signs panels={streetLabels} />
        </>
      )}
      {ramp && !site.terminal && (
        <group position={[ramp.x, ramp.height, ramp.z]} rotation-x={Math.atan(ramp.grade)}>
          <mesh position-y={-0.09}>
            <boxGeometry args={[ramp.width, 0.18, ramp.depth * Math.hypot(1, ramp.grade)]} />
            <meshStandardMaterial color="#364960" emissive="#162536" />
          </mesh>
          <gridHelper
            args={[ramp.depth * Math.hypot(1, ramp.grade), 22, '#d7ab77', '#8da6b6']}
            scale-x={0.18}
            position-y={0.005}
          />
        </group>
      )}
    </>
  );
}
