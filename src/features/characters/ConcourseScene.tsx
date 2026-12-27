import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { apronY, type Concourse, threshold } from '@/engine/characters/concourse';

import { surveyDeckY as floor } from '@/engine/characters/peregrineBoarding';
import { streetLink } from '@/engine/characters/settlementWalk';
import { freightCrate } from '@/engine/characters/surveyWorkshop';
import { installation } from '@/engine/stations/portModules';
import { createPanels, HangarPanels } from './HangarPanels';
import { install, portPart } from './portParts';
import { Sign, type SignPanel, Signs } from './Workshop';

const base = '#27384b',
  shell = '#455d71',
  jade = '#73ffd2',
  gold = '#ffbb53';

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
  { title: 'SHELTER', small: 'RIME  /  SURVEY', color: jade, at: [-0.11, 1.16, 0], width: 1.52 },
  {
    title: 'SHIP',
    small: 'RETURN   /   BERTH',
    color: gold,
    at: [0.11, 1.16, 0],
    width: 1.52,
    yaw: Math.PI / 2,
  },
] satisfies SignPanel[];

export function concoursePanels(site: Concourse, owners?: string[], key = 'survey') {
  const { pieces, panel } = createPanels();
  if (!site.site) return pieces;
  const c = site.service?.center;
  const { plan } = site;
  if (site.street) {
    if (site.floor.some((slab) => streetLink.includes(slab))) {
      for (const side of [-1, 1]) {
        panel(31.95, apronY + 0.8, 26 + side * 1.35, 0.09, 1.6, 0.09, shell);
        panel(30 + side * 1.95, apronY + 1.35, 49, 0.09, 2.7, 0.09, shell);
      }
      panel(31.95, apronY + 1.6, 26, 0.1, 0.96, 3.04, base);
      panel(30, apronY + 2.7, 49, 4, 1.2, 0.1, base);
    }
  }
  if (owners) while (owners.length < pieces.length) owners.push(`ConcourseScene/Walkway#${key}`);
  if (c) install(pieces, site.site, installation('Directory', key, c.x, c.z, 0, floor), owners);
  if (plan.maintenance)
    install(
      pieces,
      site.site,
      installation('Repair station', key, ...plan.maintenance, 0, floor),
      owners,
    );
  if (site.crate)
    install(
      pieces,
      site.site,
      installation(
        'Parts case',
        key,
        freightCrate.body.center.x,
        freightCrate.body.center.z,
        -Math.PI / 2,
        floor,
      ),
      owners,
    );
  if (site.door.installed)
    install(
      pieces,
      site.site,
      installation('Pressure frame', key, threshold.x, threshold.z, Math.PI / 2, floor),
      owners,
    );
  return pieces;
}

// These restrictions are relative to the viewer's lease. Never mount
// another pilot's return lock over our own passage in multiplayer.
function ReturnLocks({ site }: { site: Concourse }) {
  const signs = useMemo(() => {
    const c = site.connection;
    const labels: SignPanel[] = [];
    if (!c) return labels;
    const y = floor - c.dy + 1.35;
    const destination =
      site.design === 'exchange'
        ? 'EXCHANGE'
        : site.site === 'orbital'
          ? 'GATE 01'
          : site.site === 'foundry'
            ? 'CANTEEN'
            : 'OBSERVATORY';
    for (const side of [-1, 1]) {
      if (c.link?.side === side) continue;
      labels.push({
        title: c.link ? (side === 1 ? `← ${destination}` : `${destination} →`) : 'RESERVED',
        small: `${side === 1 ? 'EAST' : 'WEST'} BERTH${c.link ? '  /  RESERVED' : ''}`,
        color: c.link ? jade : gold,
        at: [c.hub + side * 2.7, y, c.junction],
        yaw: (-side * Math.PI) / 2,
        width: 2.55,
      });
    }
    if (c.link)
      labels.push({
        title: 'RESERVED',
        small: 'CENTRAL BERTH',
        color: gold,
        at: [c.hub, y, -9.41 - c.dz],
        yaw: Math.PI,
        width: 2.55,
      });
    return labels;
  }, [site]);
  return (
    <>
      <Signs panels={signs} />
      {signs.map((label) => (
        <mesh key={label.small} position={label.at} rotation-y={label.yaw ?? 0}>
          <planeGeometry args={[3.5, 2.7]} />
          <meshBasicMaterial color="#ea9136" transparent opacity={0.16} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

export function ConcourseScene({ site, local = false }: { site: Concourse; local?: boolean }) {
  const door = useMemo(
    () => (site.site && site.door.installed ? portPart('Pressure leaf', site.site) : []),
    [site],
  );
  const leaf = useRef<Group>(null);
  useFrame(() => {
    if (leaf.current) leaf.current.position.y = floor + 2.54 * site.door.fraction;
  });

  return (
    <>
      {local && site.connection && <ReturnLocks site={site} />}
      {site.door.installed && (
        <group ref={leaf} position={[threshold.x, floor, threshold.z]}>
          <group rotation-y={Math.PI / 2}>
            <HangarPanels items={door} deck />
          </group>
          <Signs panels={doorLabels} />
        </group>
      )}
      {site.service && (
        <Sign
          title="DIRECTORY"
          small={`${site.port.name.toUpperCase()}   /   INFO`}
          color={gold}
          at={[site.service.center.x, floor + 1.06, site.service.center.z + 0.35]}
          width={1.31}
          yaw={0}
        />
      )}
      {site.wing && site.floor.some((slab) => streetLink.includes(slab)) && (
        <Signs panels={streetLabels} />
      )}
    </>
  );
}
