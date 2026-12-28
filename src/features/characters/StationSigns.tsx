import { useEffect, useMemo } from 'react';
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three';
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
