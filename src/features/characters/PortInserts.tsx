import { useEffect, useMemo } from 'react';
import { BoxGeometry, type BufferGeometry, type Group, Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import type { PortSite } from '@/engine/characters/walkingPorts';
import { haven } from '@/engine/stations/haven';
import { helios } from '@/engine/stations/helios';
import { serviceFit } from '@/engine/stations/portModules';
import { rime } from '@/engine/stations/rime';
import { surveyHall } from '@/engine/stations/solara';
import { Fabricator, paintShop } from '@/features/structures/fabrication';
import { bed, imager } from '@/features/structures/kits/medical';
import { frame } from '@/features/structures/passengerParts';

// Bake the original gallery frame and medical models at the public-room
// clearances. One batch for each finish at the port, independent of occupancy.
export function portInserts(site: PortSite) {
  const port = { helios, haven, rime, orbital: surveyHall }[site];
  const shop = paintShop(
    site === 'orbital' ? 'Solara Orbital' : site === 'haven' ? 'Pelagos Haven' : 'Port Helios',
    'Daylight',
    false,
  );
  const level = surveyDeckY + (site === 'orbital' ? 0 : 8);
  const b = new Fabricator(shop);
  const shell: BufferGeometry[] = [],
    lit: BufferGeometry[] = [],
    glazing: BufferGeometry[] = [];
  const place = (
    g: Group,
    id: string,
    x: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
  ) => {
    for (const obj of g.children) {
      if (!(obj instanceof Mesh)) continue;
      const geo: BufferGeometry = obj.geometry;
      geo.deleteAttribute('profile');
      geo.deleteAttribute('uv');
      geo.scale(sx, sy, sz).translate(x, level, z);
      if (import.meta.env.DEV) geo.userData.owner = id;
      (obj.material === shop.materials.lampBatch ? lit : shell).push(geo);
    }
  };
  try {
    for (const x of port.padX) {
      // The port-facing wall of the observation bay has a continuous seal.
      // Only surface lounges have an open exit to the apron ramp.
      const pane = (w: number, d: number, u: number, z: number) => {
        const g = new BoxGeometry(w, 2.44, d).toNonIndexed().translate(x + u, level + 1.68, z);
        if (import.meta.env.DEV)
          g.userData.owner = `ConcourseScene/Boarding lounge#${site === 'orbital' ? 'survey' : x}`;
        glazing.push(g);
      };
      pane(0.053, 9.3, 22, -4.6);
      if (site === 'orbital') pane(3.8, 0.053, 18, 0);
      place(
        frame(b),
        `passengerParts/Frame#${x}`,
        x + port.gate,
        port.front + 1.6,
        1.04,
        site === 'orbital' ? 0.81 : 0.92,
        1,
      );
    }
    if (site !== 'orbital')
      for (const {
        model,
        key,
        at: [x, , z],
      } of serviceFit(site)) {
        if (model !== 'Diagnostic bed') continue;
        place(bed(b, true), `medical/Scanner bed#${key}`, x, z, 0.69, 0.78, 0.94);
        place(imager(b), `medical/Imager#${key}`, x, z - 0.65, 0.69, 0.78, 0.94);
      }
    return [shell, lit, glazing].map((parts) => {
      const geo = mergeGeometries(parts);
      if (import.meta.env.DEV) {
        let start = 0;
        geo.userData.sources = parts.map((part) => {
          const range = { id: part.userData.owner, start };
          start += part.getAttribute('position').count;
          return range;
        });
      }
      return geo;
    });
  } finally {
    for (const part of [...shell, ...lit, ...glazing]) part.dispose();
    shop.dispose();
  }
}

export function PortInserts({ site }: { site: PortSite }) {
  const batches = useMemo(() => portInserts(site), [site]);
  useEffect(
    () => () => {
      for (const g of batches) g.dispose();
    },
    [batches],
  );
  const [shell, lit, glazing] = batches;
  if (!shell || !lit || !glazing) throw Error('Missing port inserts');
  return (
    <>
      <mesh>
        <primitive attach="geometry" object={shell} />
        <meshStandardMaterial vertexColors roughness={0.37} metalness={0.18} />
      </mesh>
      <mesh>
        <primitive attach="geometry" object={lit} />
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <mesh>
        <primitive attach="geometry" object={glazing} />
        <meshStandardMaterial
          color="#80ccdf"
          transparent
          opacity={0.19}
          depthWrite={false}
          roughness={0.18}
          metalness={0.24}
        />
      </mesh>
    </>
  );
}
