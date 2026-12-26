import { useEffect, useMemo } from 'react';
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three';
import { contacts, furniture, surveyDeckY } from '@/engine/characters/surveyWorkshop';
import type { Box } from '@/engine/physics/capsule';

import { createPanels, HangarPanels } from './HangarPanels';

const mint = '#70ffce',
  amber = '#ffb042',
  ice = '#b9e8ef',
  steel = '#476071',
  ink = '#182836';
const [, , terminal] = contacts;

// The metalwork and the self-lit strips share an instance batch.
function parts() {
  const { pieces, panel } = createPanels();
  function solid({ center: c, half: h }: Box, paint: string) {
    panel(c.x, c.y - surveyDeckY, c.z, h.x * 2, h.y * 2, h.z * 2, paint);
  }
  const { bench, crate, end, wall } = furniture;
  panel(6.75, -0.105, 0, 3.5, 0.2, 17, '#324853');
  for (const z of [-6.8, 0, 6.8]) panel(6.75, -2.36, z, 1.15, 4.48, 1.15, steel);
  solid(wall, ink);
  solid(end, ink);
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

  // Freight container with a recessed door, corner guards and ratchet bands.
  solid(crate, '#7d3540');
  const { x: cx, z: cz } = crate.center;
  panel(cx - 0.496, 0.39, cz, 0.016, 0.58, 0.83, '#b15641');
  for (const sign of [-1, 1]) {
    panel(cx, 0.4, cz + sign * 0.31, 1.028, 0.81, 0.064, ink);
    panel(cx - 0.52, 0.47, cz + sign * 0.31, 0.022, 0.13, 0.09, amber, true);
    for (const dir of [-1, 1])
      panel(cx, 0.39 + dir * 0.36, cz + sign * 0.42, 1.02, 0.09, 0.21, steel);
  }
  // Low cabinet, pegboard, tools, parts bins and calibration lights.
  solid(bench, steel);
  const { x: bx, z: bz } = bench.center;
  panel(bx, 0.385, bz, 0.78, 0.05, 2.38, '#db9247');
  for (const z of [bz - 0.79, bz, bz + 0.79]) {
    panel(bx - 0.387, 0.19, z, 0.022, 0.27, 0.74, ink);
    panel(bx - 0.401, 0.22, z, 0.013, 0.03, 0.32, ice);
  }
  panel(face - 0.048, 0.99, bz, 0.034, 0.86, 2.28, ink);
  for (let i = 0; i < 8; i++) {
    const z = bz - 0.89 + 0.25 * i;
    const h = 0.25 + 0.06 * (i % 4);
    panel(face - 0.082, 1.25 - h / 2, z, 0.046, h, 0.034, ice);
    panel(face - 0.083, 1.23 - h, z, 0.065, 0.14, 0.061, i % 2 ? amber : '#49938d');
    panel(face - 0.094, 1.24, z, 0.07, 0.069, 0.115, steel);
  }
  for (let i = 0; i < 3; i++) {
    panel(bx, 0.49, bz - 0.86 + i * 0.38, 0.34, 0.17, 0.29, '#23706d');
    panel(bx - 0.18, 0.5, bz - 0.86 + i * 0.38, 0.015, 0.042, 0.14, mint, true);
  }
  const { x: tx, z: tz } = terminal.body.center;
  panel(tx + 0.1, 0.67, tz, 0.62, 1.34, 1.28, ink);
  panel(tx - 0.18, 0.95, tz, 0.22, 0.83, 1.43, steel);
  panel(tx - 0.15, 0.47, tz, 0.55, 0.105, 1.48, '#30645f');
  for (const s of [-1, 1]) {
    panel(tx - 0.22, 0.95, tz + s * 0.688, 0.18, 0.8, 0.05, mint, true);
    panel(tx - 0.33, 0.53, tz + s * 0.26, 0.14, 0.04, 0.29, s === 1 ? amber : mint, true);
  }
  panel(tx - 0.438, 0.46, tz, 0.02, 0.026, 1.37, mint, true);
  // Return lane and painted standing marks keep the wing approach open.
  panel(5.04, 0.006, 2.13, 0.044, 0.006, 7.16, mint, true);

  for (const { body } of contacts) {
    const z = body.center.z;
    panel(5.35, 0.006, z, 0.63, 0.007, 0.046, mint, true);
    for (const s of [-1, 1])
      panel(5.59, 0.007, z + s * 0.069, 0.19, 0.006, 0.038, mint, true, s * 0.74);
  }
  for (let i = 0; i < 7; i++) panel(5.9, 0.006, 6.13 + i * 0.053, 1.84, 0.007, 0.019, amber, true);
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

const labels: SignPanel[] = [
  {
    title: 'WORKSHOP',
    small: '01  /  SOLARA ORBITAL',
    color: mint,
    at: [6.47, 1.54, 6.604],
    width: 2.39,
    front: true,
  },
  { title: 'PIP', small: '01  /  FREIGHT', color: '#f29daf', at: [7.764, 1.83, -0.09], width: 1.8 },
  { title: 'SOCKET', small: '02  /  MECHANIC', color: amber, at: [7.764, 1.83, 2.91], width: 1.8 },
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

export function Workshop() {
  const items = useMemo(parts, []);
  return (
    <group position-y={surveyDeckY}>
      <HangarPanels items={items} />
      <Signs panels={labels} />
    </group>
  );
}
