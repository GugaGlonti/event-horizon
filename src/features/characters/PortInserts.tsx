import { useEffect, useMemo } from 'react';
import { type BufferGeometry, type Group, Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { haven } from '@/engine/stations/haven';
import { helios } from '@/engine/stations/helios';
import { serviceFit } from '@/engine/stations/portModules';
import type { SurfaceSite } from '@/engine/stations/portServices';
import { rime } from '@/engine/stations/rime';
import { Fabricator, paintShop } from '@/features/structures/fabrication';
import { bed, imager } from '@/features/structures/kits/medical';
import { frame } from '@/features/structures/passengerParts';

// Bake the original gallery frame and medical models at the public-room
// clearances. One batch for each finish at the port, independent of occupancy.
export function portInserts(site: SurfaceSite) {
  const port = { helios, haven, rime }[site];
  const shop = paintShop(site === 'haven' ? 'Pelagos Haven' : 'Port Helios', 'Daylight', false);
  const level = surveyDeckY + 8;
  const b = new Fabricator(shop);
  const shell: BufferGeometry[] = [],
    lit: BufferGeometry[] = [];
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
      place(frame(b), `passengerParts/Frame#${x}`, x + port.gate, port.front + 1.6, 1.04, 0.92, 1);
    }
    for (const {
      model,
      key,
      at: [x, , z],
    } of serviceFit(site)) {
      if (model !== 'Diagnostic bed') continue;
      place(bed(b, true), `medical/Scanner bed#${key}`, x, z, 0.69, 0.78, 0.94);
      place(imager(b), `medical/Imager#${key}`, x, z - 0.65, 0.69, 0.78, 0.94);
    }
    return [shell, lit].map((parts) => {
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
    for (const part of [...shell, ...lit]) part.dispose();
    shop.dispose();
  }
}

export function PortInserts({ site }: { site: SurfaceSite }) {
  const batches = useMemo(() => portInserts(site), [site]);
  useEffect(
    () => () => {
      for (const g of batches) g.dispose();
    },
    [batches],
  );
  const [shell, lit] = batches;
  if (!shell || !lit) throw Error('Missing port inserts');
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
    </>
  );
}
