import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
} from 'three';
import { havenBands, havenBanks, havenSurface } from '@/engine/planetary/urbanWater';
import { clipHaven } from '@/features/planets/rendering/havenWater';
import { divisions, type Field, type SurveyGrid, stride, threshold } from './terrainSurveyField';

export const ink = {
  low: '#375d53',
  high: '#e4caa2',
  unchanged: '#38464c',
  cut: '#ff733d',
  fill: '#42d9c8',
  water: '#127db1',
  shore: '#95edff',
  slab: '#b78255',
  roof: '#f2dcaa',
  street: '#f9a55a',
  transit: '#ffee99',
  park: '#69914c',
  crown: '#ade57c',
};
const low = new Color(ink.low),
  mid = new Color('#91a76a'),
  high = new Color(ink.high);
const dark = new Color(ink.unchanged),
  cut = new Color(ink.cut),
  fill = new Color(ink.fill);

function faceMaterial(quay: number | undefined) {
  const mat = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  // Contours use interpolated physical heights, so they follow the surface
  // even when the camera is below the opposite rim of the survey.
  mat.customProgramCacheKey = () => `survey/${quay ?? 'land'}`;
  mat.onBeforeCompile = (shader) => {
    if (quay !== undefined) clipHaven(shader, false, quay);
    shader.vertexShader =
      'varying float vHeight;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvHeight=uv.x;',
      );
    shader.fragmentShader =
      'varying float vHeight;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float stepPx = max(fwidth(vHeight),.00001);
      float contour = 1. - smoothstep(.22,1.,abs(fract(vHeight)-.5)/stepPx);
      diffuseColor.rgb *= 1.-.39*contour*(1.-smoothstep(.17,.65,stepPx));
      `,
      );
  };
  return mat;
}

export function relief(
  grid: SurveyGrid,
  style: 'natural' | 'engineered' | 'changes' | 'base' | 'dry',
) {
  const f = style === 'natural' ? grid.natural : grid.engineered;
  const { radius, spacing, delta, peak } = grid;
  const span = Math.max(0.1, f.high - f.low);
  const interval = 2 ** Math.ceil(Math.log2(span / 36));
  const points: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  const paint = new Color();
  function vertex(x: number, y: number, z: number) {
    points.push(x, y, z);
    colors.push(paint.r, paint.g, paint.b);
    uv.push(y / interval, 0);
  }
  for (let i = 0; i < f.height.length; i++) {
    const u = i % stride,
      v = Math.floor(i / stride);
    const y = f.height[i] ?? 0,
      change = delta[i] ?? 0;
    const t = (y - f.low) / span;
    if (style === 'changes') {
      paint.copy(dark);
      if (Math.abs(change) > threshold)
        paint.lerp(change < 0 ? cut : fill, 0.28 + 0.72 * Math.sqrt(Math.abs(change) / peak));
    } else {
      if (t < 0.57) paint.copy(low).lerp(mid, t / 0.57);
      else paint.copy(mid).lerp(high, (t - 0.57) / 0.43);
      if (style === 'base' || style === 'dry') paint.lerp(dark, 0.94);
    }
    vertex(u * spacing - radius, y, v * spacing - radius);
    if (u && v) idx.push(i - stride - 1, i - 1, i, i, i - stride, i - stride - 1);
  }
  // Drop a continuous section down to a common base, with unshared edge
  // vertices so the vertical wall can't bend the normals on the top face.
  const base = Math.min(grid.natural.low, grid.engineered.low) - radius * 0.054;
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i <= divisions; i++) {
      const u = [i, divisions, divisions - i, 0][side] ?? 0;
      const v = [0, i, divisions, divisions - i][side] ?? 0;
      const x = u * spacing - radius,
        z = v * spacing - radius;
      const j = points.length / 3;
      paint.set('#435154');
      vertex(x, f.height[v * stride + u] ?? 0, z);
      paint.set('#17242b');
      vertex(x, base, z);
      if (i) idx.push(j - 2, j, j + 1, j + 1, j - 1, j - 2);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new Mesh(
    geo,
    faceMaterial(style === 'engineered' || style === 'base' ? grid.quay : undefined),
  );
  mesh.name = `${style} relief`;
  return mesh;
}

function positionGeometry(positions: number[]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return g;
}

// Clip each of the ground triangles to the part submerged in open water.
// Don't interpolate between the levels of two disconnected basins.
export function shoreline(grid: SurveyGrid, field: Field) {
  const layer = new Group();
  const { radius, spacing } = grid;
  const points: number[] = [],
    shore: number[] = [];
  const depth = field.water.map((w, i) => w - (field.height[i] ?? 0));
  const x = (i: number) => (i % stride) * spacing - radius;
  const z = (i: number) => Math.floor(i / stride) * spacing - radius;
  function triangle(a: number, b: number, c: number) {
    if ((depth[a] ?? 0) <= 0 && (depth[b] ?? 0) <= 0 && (depth[c] ?? 0) <= 0) return;
    const poly: number[] = [];
    for (const [i, j] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const di = depth[i] ?? 0,
        dj = depth[j] ?? 0;
      const y = field.water[i] ?? 0;
      const wet = di > 0,
        nextWet = dj > 0;
      if (wet) poly.push(x(i), y, z(i));
      if (wet === nextWet) continue;
      const next = field.water[j] ?? 0;
      const jump = Math.abs(y - next) > spacing * 0.25 || !Number.isFinite(y + next);
      const t = jump ? 0.5 : di / (di - dj);
      const level = jump ? (wet ? y : next) : y + t * (next - y);
      const px = x(i) + t * (x(j) - x(i)),
        pz = z(i) + t * (z(j) - z(i));
      poly.push(px, level, pz);
      shore.push(px, level + 0.25, pz);
    }
    points.push(...poly.slice(0, 9));
    if (poly.length === 12) points.push(...poly.slice(0, 3), ...poly.slice(6));
  }
  for (let i = stride + 1; i < depth.length; i++)
    if (i % stride) {
      triangle(i - stride - 1, i - 1, i);
      triangle(i, i - stride, i - stride - 1);
    }
  // The ferry cut is narrower than one terrain interval. Use the same exact
  // polygon boundary and water datum as the rendered city and walking model.
  if (field === grid.engineered && grid.quay !== undefined) {
    const pad = grid.quay;
    for (const band of havenBands)
      for (const [i, [x, n, s]] of band.entries()) {
        const b = band[i + 1];
        if (!b) continue;
        const [u, a, d] = b;
        points.push(
          x,
          havenSurface(grid.datum, x, pad + n),
          pad + n,
          x,
          havenSurface(grid.datum, x, pad + s),
          pad + s,
          u,
          havenSurface(grid.datum, u, pad + d),
          pad + d,
          x,
          havenSurface(grid.datum, x, pad + n),
          pad + n,
          u,
          havenSurface(grid.datum, u, pad + d),
          pad + d,
          u,
          havenSurface(grid.datum, u, pad + a),
          pad + a,
        );
      }
    for (const [x, z, u, v] of havenBanks)
      shore.push(
        x,
        havenSurface(grid.datum, x, z + pad) + 1.1,
        z + pad,
        u,
        havenSurface(grid.datum, u, v + pad) + 1.1,
        v + pad,
      );
  }
  if (points.length) {
    const material = new MeshBasicMaterial({
      color: ink.water,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    layer.add(new Mesh(positionGeometry(points), material));
  }
  if (shore.length)
    layer.add(
      new LineSegments(positionGeometry(shore), new LineBasicMaterial({ color: ink.shore })),
    );
  layer.name = 'Shoreline';
  return layer;
}
