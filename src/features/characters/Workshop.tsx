import { useEffect, useMemo } from 'react';
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three';
import { contacts, furniture, surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { type OrbitalSite, walkingPorts } from '@/engine/characters/walkingPorts';
import { workshopFit } from '@/engine/stations/portModules';
import { createPanels, HangarPanels } from './HangarPanels';
import { install } from './portParts';

const mint = '#70ffce',
  amber = '#ffb042',
  ice = '#b9e8ef',
  steel = '#476071',
  ink = '#182836';

// The metalwork and the self-lit strips share an instance batch.
export function workshopParts(owners?: string[], site: OrbitalSite = 'orbital') {
  const { pieces, panel } = createPanels();
  const { end, wall } = furniture;
  for (const { center: c, half: h } of [wall, end])
    panel(c.x, h.y, c.z, h.x * 2, h.y * 2, h.z * 2, ink);
  const face = wall.center.x - wall.half.x;
  for (const z of [-1.74, 1.56, 4.27, 6.42]) {
    panel(face - 0.045, 1.21, z, 0.09, 2.42, 0.13, steel);
    panel(face - 0.099, 1.56, z, 0.02, 1.46, 0.026, ice, true);
    panel(face - 0.108, 0.23, z, 0.035, 0.42, 0.14, amber);
  }
  for (const [z, d] of [
    [-0.09, 3.13],
    [2.91, 2.55],
    [5.35, 1.98],
  ] as const) {
    panel(face - 0.016, 1.16, z, 0.03, 2.25, d, '#315162');
    panel(face - 0.04, 1.85, z, 0.03, 0.52, d, ink);
    panel(face - 0.078, 2.22, z, 0.09, 0.043, d * 0.9, ice, true);
    for (let i = 0; i < 5; i++)
      panel(face - 0.044, 0.18 + i * 0.069, z, 0.025, 0.035, d * 0.89, ink);
    panel(face - 0.047, 0.06, z, 0.024, 0.029, d, mint, true);
  }
  for (const x of [5.18, 7.77]) {
    panel(x, 1.19, 6.58, 0.12, 2.38, 0.11, steel);
    panel(x, 1.28, 6.516, 0.048, 1.83, 0.024, mint, true);
  }
  panel(6.47, 2.3, 6.6, 2.58, 0.04, 0.04, mint, true);
  panel(6.47, 0.3, 6.6, 2.58, 0.1, 0.04, amber, true);

  // Return lane and painted standing marks keep the wing approach open.
  panel(5.04, 0.006, 2.13, 0.044, 0.006, 7.16, mint, true);

  for (const { body } of contacts) {
    const z = body.center.z;
    panel(5.35, 0.006, z, 0.63, 0.007, 0.046, mint, true);
    for (const s of [-1, 1])
      panel(5.59, 0.007, z + s * 0.069, 0.19, 0.006, 0.038, mint, true, s * 0.74);
  }
  for (let i = 0; i < 7; i++) panel(5.9, 0.006, 6.13 + i * 0.053, 1.84, 0.007, 0.019, amber, true);
  if (owners) while (owners.length < pieces.length) owners.push('Workshop/Ship service workshop');
  for (const item of workshopFit()) install(pieces, site, item, owners);
  return pieces;
}

export interface SignPanel {
  title: string;
  small: string;
  color: string;
  at: [number, number, number];
  width: number;
  front?: boolean;
  yaw?: number;
}

function paintSign(ctx: CanvasRenderingContext2D, { title, small, color }: SignPanel) {
  ctx.fillStyle = '#0a1a22';
  ctx.fillRect(0, 0, 512, 192);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 8, 192);
  ctx.font = 'bold 30px monospace';
  ctx.fillText(small, 32, 49, 450);
  ctx.fillStyle = '#d5fff4';
  ctx.font = 'bold 82px monospace';
  ctx.fillText(title, 27, 145, 456);
  ctx.fillStyle = color;
  for (let i = 0; i < 7; i++) ctx.fillRect(368 + i * 18, 164, 10, 6);
}

// Static labels in a single frame share an atlas and a draw. Leave a dark
// gutter on either side of every row so minification can't bleed text.
export function Signs({ panels }: { panels: readonly SignPanel[] }) {
  const batch = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = panels.length * 208;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const positions: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    ctx.fillStyle = '#0a1a22';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    panels.forEach((sign, i) => {
      const {
        at: [x, y, z],
        width,
        front,
        yaw = front ? Math.PI : -Math.PI / 2,
      } = sign;
      const top = i * 208 + 8;
      ctx.setTransform(1, 0, 0, 1, 0, top);
      paintSign(ctx, sign);
      for (const v of [0, 1])
        for (const u of [0, 1]) {
          const dx = (u - 0.5) * width;
          positions.push(
            x + Math.cos(yaw) * dx,
            y + (v - 0.5) * width * 0.375,
            z - Math.sin(yaw) * dx,
          );
          uv.push(u, 1 - (top + 192 * (1 - v)) / canvas.height);
        }
      const k = 4 * i;
      indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return { geometry, texture };
  }, [panels]);
  useEffect(
    () => () => {
      batch?.geometry.dispose();
      batch?.texture.dispose();
    },
    [batch],
  );
  return batch ? (
    <mesh>
      <primitive attach="geometry" object={batch.geometry} />
      <meshBasicMaterial map={batch.texture} toneMapped={false} />
    </mesh>
  ) : null;
}

export function Sign({
  title,
  small,
  color,
  at: [x, y, z],
  width,
  front = false,
  yaw = front ? Math.PI : -Math.PI / 2,
}: SignPanel) {
  const panels = useMemo<SignPanel[]>(
    () => [{ title, small, color, at: [x, y, z], width, yaw }],
    [title, small, color, x, y, z, width, yaw],
  );
  return <Signs panels={panels} />;
}

export function workshopSigns(site: OrbitalSite): SignPanel[] {
  return [
    {
      title: 'WORKSHOP',
      small: `01  /  ${walkingPorts[site].name.toUpperCase()}`,
      color: mint,
      at: [6.47, 1.54, 6.604],
      width: 2.39,
      front: true,
    },
    {
      title: 'PIP',
      small: '01  /  FREIGHT',
      color: '#f29daf',
      at: [7.764, 1.83, -0.09],
      width: 1.8,
    },
    {
      title: 'SOCKET',
      small: '02  /  MECHANIC',
      color: amber,
      at: [7.764, 1.83, 2.91],
      width: 1.8,
    },
    {
      title: 'SERVICE',
      small: '03  /  SELF SERVE',
      color: mint,
      at: [7.764, 1.83, 5.35],
      width: 1.8,
    },
    {
      title: 'SHIP',
      small: 'BERTH 01   /   SERVICE',
      color: mint,
      at: [6.512, 0.96, 5.48],
      width: 1.26,
    },
    { title: '↑ ↑', small: 'S-184', color: amber, at: [6.137, 0.45, -0.87], width: 0.5 },
  ];
}

export const workshopLabels = workshopSigns('orbital');

export function Workshop({ site = 'orbital' }: { site?: OrbitalSite }) {
  const labels = useMemo(() => workshopSigns(site), [site]);
  const { items, owners } = useMemo(() => {
    const owners = import.meta.env.DEV ? ([] as string[]) : undefined;
    return { items: workshopParts(owners, site), owners };
  }, [site]);
  return (
    <group position-y={surveyDeckY}>
      <HangarPanels items={items} owners={owners ?? null} />
      <Signs panels={labels} />
    </group>
  );
}
