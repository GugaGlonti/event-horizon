import { BufferGeometry, Float32BufferAttribute } from 'three';
import { smoothLod } from '@/engine/rendering/renderLod';

const turn = Math.PI * 2;
const ridge = (x: number) => 1 - 4 * Math.abs(x - Math.round(x));

/** Angular profile. The valley opens west of the mast, with a second pass facing the lounge. */
function profile(a: number, layer: number) {
  const pass = smoothLod(0.916, 1, Math.cos(a - 2.055));
  const x = Math.sin(a) + 0.05 * layer;
  const upland = smoothLod(-0.3, 0.22, x);
  const relief =
    0.055 -
    pass * 0.059 +
    0.065 * upland +
    0.018 * Math.sin(4 * a) +
    smoothLod(0.35, 0.93, Math.cos(a)) * (0.036 - 0.008 * upland);
  const cycle =
    (a +
      0.014 * Math.sin(23 * a + layer * 3) +
      0.008 * Math.cos(39 * a) +
      0.019 * Math.sin(7 * a)) /
    turn;
  const teeth =
    ridge(69 * cycle + layer * 0.35) * 0.007 +
    ridge(29 * cycle - 0.29 * layer) * 0.011 +
    ridge(14 * cycle) * 0.009 +
    ridge(239 * cycle + 0.31 * layer) * 0.005 +
    ridge(697 * cycle) * 0.002;
  if (layer === 0) return relief + teeth + 0.011;
  if (layer === 1) return relief * 0.84 + teeth;
  const cut = smoothLod(0.68, 0.995, Math.cos(29 * a + 1.6 * Math.sin(a * 7)));
  const glacier = smoothLod(-0.15, 0.42, -Math.cos(a));
  return (
    0.016 +
    0.031 * upland +
    0.005 * ridge(25 * cycle) +
    0.002 * ridge(145 * cycle) -
    glacier * (0.015 + 0.014 * cut + 0.009 * pass)
  );
}

/** Far-to-near strips, followed by the distant settlement's silhouettes. All dimensions in metres. */
export function glacierGeometry() {
  const vertices: number[] = [];
  const details: number[] = [];
  const indices: number[] = [];
  function point(a: number, r: number, y: number, kind: number, u: number, v: number) {
    vertices.push(Math.sin(a) * r, y, -Math.cos(a) * r);
    details.push(kind, u, v);
  }

  for (const [layer, radius] of [4180, 3380, 2630].entries()) {
    const shelf = layer === 2;
    const steps = shelf ? 560 : 1250;
    const rows = shelf ? 4 : 7;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * turn - Math.PI;
        const jag = Math.sin(327 * a + 0.8 * j) * 0.0016 + Math.sin(81 * a + j * 0.8) * 0.004;
        const sweep =
          layer === 0 ? 0.161 + 0.048 * Math.sin(a * 12) : 0.074 + 0.043 * Math.sin(14 * a);
        const angular = a - (shelf ? 0.005 : sweep) * t + jag * t * 0.47;
        const glacier = smoothLod(-0.15, 0.42, -Math.cos(a));
        const cut = smoothLod(0.68, 0.995, Math.cos(29 * a + 1.6 * Math.sin(a * 7)));
        const passDepth = shelf ? 0.93 + 0.068 * cut : layer === 0 ? 0.81 : 0.86;
        const radiusScale =
          (1 - (shelf ? 0.045 : 0.21) * t + jag * 1.55) * (1 + glacier * (passDepth - 1));
        const crown = profile(a, layer);
        const shoulder = profile(angular, layer);
        const height = shelf
          ? crown
          : crown +
            (shoulder - crown) * smoothLod(0.02, 0.58, t) * 0.68 +
            Math.sin(t * Math.PI) *
              (0.012 * Math.cos(48 * a + t * 3) + 0.008 * Math.sin(95 * a + t * 4));
        const grade = shelf ? ([0, 0.001, 0.009, 0.032, 0.08][j] ?? 0) : t * (height * 0.7 + 0.064);
        const start = vertices.length / 3;
        point(angular, radius * radiusScale, radius * (height - grade + jag * t), layer, t, height);
        if (j && i) {
          const prev = start - steps - 1;
          indices.push(prev - 1, start - 1, prev, prev, start - 1, start);
        }
      }
    }
  }

  // Small pressure domes and light bands on the opposite escarpment. No flight-scale detail.
  const stations = [
    -0.105, -0.079, -0.058, -0.021, 0.012, 0.045, 0.069, 0.094, 0.157, 0.191, 0.218, 0.249, 0.285,
    0.33, 0.367, 0.406, 0.586, 0.63,
  ];
  for (const [i, a] of stations.entries()) {
    const dome = i % 4 === 1;
    const height = dome ? 23 : 45 + ((i * 37) % 85);
    const width = dome ? 63 : 27 + ((i * 31) % 36);
    const r = 2600 - i * 4;
    const y = profile(a, 2) * 2630;
    const sides = 14;
    const ring = (w: number, h: number, kind: number, v: number, connect = true) => {
      for (let j = 0; j <= sides; j++) {
        const angle = (j * turn) / sides;
        const start = vertices.length / 3;
        point(a + (Math.sin(angle) * w) / r, r - Math.cos(angle) * w, y + h, kind, j / sides, v);
        if (j && connect) {
          const prev = start - sides - 1;
          indices.push(prev - 1, start - 1, prev, prev, start - 1, start);
        }
      }
    };
    ring(width, -19, 3, -19, false);
    ring(width, height, 3, height);
    ring(width, height, 4, 0, false);
    if (dome) {
      for (let j = 1; j <= 5; j++) {
        const angle = (j * Math.PI) / 10;
        ring(width * Math.cos(angle), height + width * 0.52 * Math.sin(angle), 4, j / 5);
      }
    } else {
      ring(width * 0.9, height + 8, 4, 0);
      ring(2, height + 12, 4, 0);
      ring(1.2, height + 30 + ((i * 31) % 19), 4, 0);
      ring(0, height + 34 + ((i * 31) % 19), 4, 0);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geo.setAttribute('detail', new Float32BufferAttribute(details, 3));
  geo.setIndex(indices);
  return geo;
}
