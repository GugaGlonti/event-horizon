import { BufferAttribute, Matrix4, Triangle, type TypedArray, Vector3 } from 'three';

export interface ArmourPart {
  transform: number[];
  index: TypedArray | undefined;
  attributes: {
    [key: string]: {
      array: TypedArray;
      stride: number;
      offset: number;
      size: number;
      normalized: boolean;
      count: number;
    };
  };
}
export interface ArmourJob {
  parts: ArmourPart[];
  sites: { x: number; y: number; z: number; radius: number }[];
}
export interface RefinedPart {
  index: Uint32Array;
  attributes: Record<string, Float32Array>;
}

// Per hull, independent of burst length. Always rebuild from pristine triangles
// so overlapping rounds cannot recursively subdivide the last result.
export const extraVertexLimit = 18000;
export function refineArmour(job: ArmourJob) {
  let remaining = extraVertexLimit;
  // Trade a little rim detail for coverage across multiple distinct craters.
  const step = 0.047 * Math.sqrt(Math.max(1, job.sites.length));
  const sites = job.sites.map((s) => ({ point: new Vector3(s.x, s.y, s.z), radius: s.radius }));
  return job.parts.map((part): RefinedPart | null => {
    const position = part.attributes.position;
    if (!position || remaining <= 0) return null;
    const transform = new Matrix4().fromArray(part.transform);
    const input = new BufferAttribute(position.array, position.stride, position.normalized);
    const vertices: Vector3[] = [];
    for (let i = 0; i < position.count; i++) {
      const n = position.offset;
      vertices.push(
        new Vector3(
          input.getComponent(i, n),
          input.getComponent(i, n + 1),
          input.getComponent(i, n + 2),
        ).applyMatrix4(transform),
      );
    }
    const pairs: number[] = [],
      indices: number[] = [];
    const midpoints = new Map<number, number>();
    function split(i: number, j: number) {
      const key = Math.min(i, j) * 0x1000000 + Math.max(i, j);
      const old = midpoints.get(key);
      if (old !== undefined) return old;
      const a = vertices[i],
        b = vertices[j];
      if (!a || !b) throw Error('Missing armour vertex');
      const k = vertices.length;
      midpoints.set(key, k);
      vertices.push(a.clone().lerp(b, 0.5));
      pairs.push(i, j);
      remaining--;
      return k;
    }
    const tri = new Triangle(),
      nearest = new Vector3();
    function face(i: number, j: number, k: number, level: number) {
      const a = vertices[i],
        b = vertices[j],
        c = vertices[k];
      if (!a || !b || !c) return;
      const ab = a.distanceToSquared(b),
        bc = b.distanceToSquared(c),
        ca = c.distanceToSquared(a);
      const edge = Math.max(ab, bc, ca);
      if (level < 24 && remaining > 0) {
        tri.a = a;
        tri.b = b;
        tri.c = c;
        for (const site of sites) {
          const radius = site.radius;
          if (edge < (step * radius) ** 2) continue;
          tri.closestPointToPoint(site.point, nearest);
          const fraction = nearest.distanceToSquared(site.point) / (radius * radius);
          if (
            fraction > 0.76 ** 2 ||
            edge < (radius * (step + Math.max(0, fraction - 0.2) * 0.44)) ** 2
          )
            continue;
          // Bisect the longest edge, interpolating both sides of UV seams
          // independently in the source material's coordinate system.
          if (edge === ab) {
            const m = split(i, j);
            face(i, m, k, level + 1);
            face(m, j, k, level + 1);
          } else if (edge === bc) {
            const m = split(j, k);
            face(j, m, i, level + 1);
            face(m, k, i, level + 1);
          } else {
            const m = split(k, i);
            face(k, m, j, level + 1);
            face(m, i, j, level + 1);
          }
          return;
        }
      }
      indices.push(i, j, k);
    }
    const at = (i: number) => part.index?.[i] ?? i;
    for (let i = 0; i < (part.index?.length ?? position.count); i += 3)
      face(at(i), at(i + 1), at(i + 2), 0);
    if (pairs.length === 0) return null;
    const attributes: RefinedPart['attributes'] = {};
    for (const [name, attr] of Object.entries(part.attributes)) {
      const buffer = new BufferAttribute(attr.array, attr.stride, attr.normalized);
      const values = new Float32Array(vertices.length * attr.size);
      let index = 0;
      for (let i = 0; i < attr.count; i++)
        for (let j = 0; j < attr.size; j++)
          values[index++] = buffer.getComponent(i, j + attr.offset);
      for (let p = 0; p < pairs.length; p += 2) {
        const left = (pairs[p] ?? 0) * attr.size,
          right = (pairs[p + 1] ?? 0) * attr.size;
        for (let j = 0; j < attr.size; j++)
          values[index++] = ((values[left + j] ?? 0) + (values[right + j] ?? 0)) * 0.5;
      }
      attributes[name] = values;
    }
    return { attributes, index: new Uint32Array(indices) };
  });
}
