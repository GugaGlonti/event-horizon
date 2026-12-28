import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  SRGBColorSpace,
} from 'three';
import { shuttleSpec } from './mantaShuttles';
import { signCanvas } from './signCanvas';

// The forward cabin carries the line name, the aft cabin its sunrise emblem.
function decals(local: boolean) {
  const { beam, length } = shuttleSpec(local);
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (const s of [-1, 1]) {
    for (const row of [0, 1]) {
      const z = row ? length * 0.31 - 2.46 : -(length * 0.31 + 3.12) / 2 + 0.25;
      const w = row ? 1.65 : length * 0.31 - 5.76;
      const k = vertices.length / 3;
      for (const u of [0, 1])
        for (const v of [0, 1]) {
          vertices.push(
            s * (beam + 0.022),
            1.61 + (v - 0.5) * (local ? 1.23 : 1.42),
            z - s * (u - 0.5) * w,
          );
          uv.push(u * (row ? 0.25 : 1), 1 - (row + 1 - v) / 2);
        }
      indices.push(k, k + 1, k + 2, k + 1, k + 2, k + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  return g;
}

export function mantaLivery() {
  const canvas = signCanvas();
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d');
  if (!c) throw Error('Missing Solara paint atlas');
  c.fillStyle = '#41291f';
  c.font = 'bold 180px sans-serif';
  c.fillText('S O L A R A', 237, 202, 762);
  for (const y of [0, 256]) {
    c.fillStyle = '#cc8436';
    c.beginPath();
    c.arc(143, 124 + y, 74, Math.PI, Math.PI * 2);
    c.fill();
    c.fillStyle = '#6e4630';
    for (let k = 0; k < 3; k++) {
      const h = 125 + y + k * 29;
      c.beginPath();
      c.moveTo(6 + k * 35, h);
      c.lineTo(232 - k * 11, h);
      c.lineTo(209 - k * 11, h + 21);
      c.lineTo(29 + k * 35, h + 21);
      c.fill();
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const material = new MeshBasicMaterial({
    map,
    side: DoubleSide,
    alphaTest: 0.32,
    toneMapped: false,
  });
  const liner = decals(false),
    commuter = decals(true);
  return {
    material,
    liner,
    commuter,
    dispose() {
      material.dispose();
      map.dispose();
      liner.dispose();
      commuter.dispose();
    },
  };
}
