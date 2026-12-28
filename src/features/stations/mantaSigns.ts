import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three';
import { mantaBay, mantaDepth, mantaPads } from '@/engine/stations/mantaHangar';
import { mantaPlatform } from '@/engine/stations/mantaPlatform';
import { apronGate, mantaLifts, promenadeY, wingGate } from '@/engine/stations/mantaPromenade';
import { radial } from './mantaHull';
import { signCanvas } from './signCanvas';
import type { Point } from './terminalGeometry';

export function mantaSigns() {
  const canvas = signCanvas();
  canvas.width = 2048;
  canvas.height = 1024;
  const c = canvas.getContext('2d');
  if (!c) throw Error('Missing Manta sign canvas');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#38251c';
  c.font = '600 152px sans-serif';
  c.fillText('S O L A R A   O R B I T A L', 1024, 133, 2020);
  c.fillStyle = '#ffdc92';
  c.font = 'bold 142px sans-serif';
  c.shadowBlur = 10;
  c.shadowColor = '#ff8400';
  const position: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const sources: { id: string; start: number }[] = [];
  function label(
    name: string,
    row: number,
    col: number,
    cols: number,
    steps: number,
    at: (u: number, v: number) => Point,
  ) {
    if (import.meta.env.DEV) sources.push({ id: `mantaSigns/${name}`, start: indices.length });
    const rows = steps === 1 ? 1 : 16;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps,
          k = position.length / 3,
          a = k - steps - 1;
        position.push(...at(u, v));
        uv.push((col + u) / cols, 1 - (row + 1 - v) / 4);
        if (i && j) indices.push(a - 1, a, k, a - 1, k, k - 1);
      }
    }
  }
  // Conform the name to the double curvature of the cowling.
  for (const side of [-1, 1])
    label(`Solara Orbital#${side}`, 0, 0, 1, 112, (u, v) => {
      const [x, y] = radial(97 + v * 16, (u - 0.5) * 1.44, 0);
      return [side * x, y, side * (mantaDepth(x, y) + 0.65)];
    });
  for (const [i, lift] of mantaLifts.entries()) {
    const row = i < 6 ? 1 : 3;
    c.fillText(lift.id, (((i % 6) + 0.5) * 2048) / 6, row * 256 + 138, 310);
    label(`Lift ${lift.id} arrivals`, row, i % 6, 6, 1, (u, v) => [
      lift.side * 84.6,
      2.68 + 1.91 * v,
      lift.z - lift.side * 2.7 * (u - 0.5),
    ]);
    for (const upper of [false, true]) {
      const dir = lift.side * (upper ? 1 : -1);
      label(`Lift ${lift.id}${upper ? ' gallery' : ' deck'}`, row, i % 6, 6, 1, (u, v) => [
        lift.side * (upper ? wingGate : apronGate) + dir * 0.52,
        (upper ? promenadeY : mantaBay.deck) + 4.06 + 1.79 * v,
        lift.z - dir * 2.56 * (u - 0.5),
      ]);
    }
  }
  c.shadowBlur = 0;
  c.font = 'bold 158px sans-serif';
  for (const [i, pad] of mantaPads.entries()) {
    const [x, , z] = pad.position;
    c.fillText(pad.number, ((i + 0.5) * 2048) / 12, 644, 166);
    const { radius } = mantaPlatform(pad.id);
    const numberX = x - pad.lift.side * (radius + 9.9);
    label(`Deck number#${pad.id}`, 2, i, 12, 1, (u, v) => [
      numberX + 6.8 * (u - 0.5),
      mantaBay.deck + 0.2,
      z - 5.2 * (v - 0.5),
    ]);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  if (import.meta.env.DEV) geometry.userData.sources = sources;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, geometry };
}
