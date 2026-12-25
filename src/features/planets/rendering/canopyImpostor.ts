import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';

const ROWS = [0, 0.14, 0.3, 0.46, 0.62, 0.76, 0.9, 0.98, 1] as const;

/** Slice the authored crown into two crossed silhouettes and an overhead canopy. */
export function canopyImpostor(source: BufferGeometry) {
  const vertices = source.getAttribute('position');
  const pigment = source.getAttribute('color');
  const surface = source.getAttribute('scenerySurface');
  const index = source.index;
  const count = index?.count ?? vertices.count;
  source.computeBoundingBox();
  const height = source.boundingBox?.max.y ?? 1;
  const xyz: number[] = [];
  const rgb: number[] = [];
  const properties: number[] = [];
  const indices: number[] = [];
  const crownColor = new Color(0, 0, 0);
  const crownCenter = new Vector3();
  const begin = new Vector3();
  const end = new Vector3();
  let crownCount = 0;
  let roughness = 0;
  let emission = 0;
  let upperWidth = 0;
  let upperDepth = 0;

  for (let i = 0; i < vertices.count; i++) {
    const y = vertices.getY(i);
    if (y < height * 0.38) continue;
    crownCenter.add(begin.fromBufferAttribute(vertices, i));
    crownColor.r += pigment.getX(i);
    crownColor.g += pigment.getY(i);
    crownColor.b += pigment.getZ(i);
    roughness += surface?.getX(i) ?? 0.85;
    emission += surface?.getY(i) ?? 0;
    upperWidth = Math.max(upperWidth, Math.abs(begin.x));
    upperDepth = Math.max(upperDepth, Math.abs(begin.z));
    crownCount++;
  }
  const weight = 1 / Math.max(1, crownCount);
  crownCenter.multiplyScalar(weight);
  crownColor.multiplyScalar(weight);

  for (const [x, z] of [
    [1, 0],
    [0, 1],
  ] as const) {
    const base = xyz.length / 3;
    for (const fraction of ROWS) {
      const slice = Math.min(height - 0.00005, fraction * height);
      let minimum = Infinity;
      let maximum = -Infinity;
      let r = 0,
        g = 0,
        b = 0,
        samples = 0;
      for (let i = 0; i < count; i += 3) {
        for (let k = 0; k < 3; k++) {
          const a = index?.getX(i + k) ?? i + k;
          const next = i + ((k + 1) % 3);
          const c = index?.getX(next) ?? next;
          begin.fromBufferAttribute(vertices, a);
          end.fromBufferAttribute(vertices, c);
          if ((slice < begin.y && slice < end.y) || (slice > begin.y && slice > end.y)) continue;
          const t = Math.abs(end.y - begin.y) < 1e-5 ? 0 : (slice - begin.y) / (end.y - begin.y);
          const at = begin.lerp(end, t);
          const projected = at.x * x + at.z * z;
          minimum = Math.min(minimum, projected);
          maximum = Math.max(maximum, projected);
          r += pigment.getX(a) * (1 - t) + pigment.getX(c) * t;
          g += pigment.getY(a) * (1 - t) + pigment.getY(c) * t;
          b += pigment.getZ(a) * (1 - t) + pigment.getZ(c) * t;
          samples++;
        }
      }
      const middle = x * crownCenter.x + z * crownCenter.z;
      const left = Number.isFinite(minimum) ? minimum : middle - 0.01;
      const right = Number.isFinite(maximum) ? maximum : middle + 0.01;
      xyz.push(left * x, slice, left * z, right * x, slice, right * z);
      for (let i = 0; i < 2; i++) {
        rgb.push(
          samples ? r / samples : crownColor.r,
          samples ? g / samples : crownColor.g,
          samples ? b / samples : crownColor.b,
        );
        properties.push(roughness * weight, emission * weight);
      }
    }
    for (let j = 0; j + 1 < ROWS.length; j++) {
      const a = base + j * 2;
      indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }

  // Overhead coverage keeps card silhouettes readable during a steep descent.
  const cap = xyz.length / 3;
  xyz.push(crownCenter.x, crownCenter.y + 0.09, crownCenter.z);
  rgb.push(crownColor.r, crownColor.g, crownColor.b);
  properties.push(roughness * weight, emission * weight);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    xyz.push(
      crownCenter.x + upperWidth * 0.92 * Math.cos(angle),
      crownCenter.y,
      crownCenter.z + upperDepth * 0.92 * Math.sin(angle),
    );
    rgb.push(crownColor.r * 0.85, crownColor.g * 0.85, crownColor.b * 0.85);
    properties.push(roughness * weight, emission * weight);
    indices.push(cap, cap + 1 + ((i + 1) % 8), cap + 1 + i);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(xyz), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(rgb), 3));
  geometry.setAttribute('scenerySurface', new BufferAttribute(new Float32Array(properties), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
