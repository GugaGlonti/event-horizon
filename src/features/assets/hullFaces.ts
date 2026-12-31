import {
  Box3,
  type BufferGeometry,
  DoubleSide,
  FrontSide,
  Matrix4,
  type MeshStandardMaterial,
  PerspectiveCamera,
  Vector3,
} from 'three';

const closed = new WeakMap<BufferGeometry, Box3[] | null>();

// The exporter splits vertices at normal/UV seams. Weld exact positions only.
// Require paired opposite edges and positive signed volume for every shell.
// A thin panel, an open cut or an inverted part keeps both faces.
function checkShells(geometry: BufferGeometry): Box3[] | null {
  const index = geometry.index;
  const position = geometry.getAttribute('position');
  if (!index || !position || !index.count || index.count % 3 || position.count > 65535) return null;
  interface Vertex {
    position: Vector3;
    id: number;
    parent?: Vertex;
    volume: number;
  }
  const unique = new Map<string, Vertex>();
  const weld: Vertex[] = [];
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    const key = `${point.x}/${point.y}/${point.z}`;
    let vertex = unique.get(key);
    if (!vertex) {
      vertex = { position: point.clone(), id: unique.size, volume: 0 };
      unique.set(key, vertex);
    }
    weld.push(vertex);
  }
  function root(v: Vertex) {
    while (v.parent) {
      v.parent = v.parent.parent ?? v.parent;
      v = v.parent;
    }
    return v;
  }
  const edges = new Set<number>();
  function pair(a: Vertex, b: Vertex) {
    if (!edges.delete(b.id * 65536 + a.id)) {
      const key = a.id * 65536 + b.id;
      if (edges.has(key)) return false;
      edges.add(key);
    }
    const p = root(a),
      q = root(b);
    if (p !== q) {
      q.parent = p;
      p.volume += q.volume;
    }
    return true;
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = weld[index.getX(i)],
      b = weld[index.getX(i + 1)],
      c = weld[index.getX(i + 2)];
    if (!a || !b || !c) return null;
    if (a === b || b === c || a === c) continue;
    if (!pair(a, b) || !pair(b, c) || !pair(c, a)) return null;
    root(a).volume += a.position.dot(point.crossVectors(b.position, c.position));
  }
  if (edges.size || !unique.size) return null;
  const bounds = new Map<Vertex, Box3>();
  for (const vertex of unique.values()) {
    const shell = root(vertex);
    if (!(shell.volume > 1e-10)) return null;
    let box = bounds.get(shell);
    if (!box) {
      box = new Box3();
      bounds.set(shell, box);
    }
    box.expandByPoint(vertex.position);
  }
  return [...bounds.values()];
}

export function hullShells(geometry: BufferGeometry) {
  let result = closed.get(geometry);
  if (result === undefined) {
    result = checkShells(geometry);
    closed.set(geometry, result);
  }
  return result;
}

/** Only for the rigid, opaque exterior. Test the actual eye after gear
 * animation and origin shifts. Near clips can expose the inside of a panel. */
export function cullHullFaces(material: MeshStandardMaterial) {
  if (
    material.side !== DoubleSide ||
    material.transparent ||
    material.alphaTest ||
    material.alphaHash ||
    material.wireframe ||
    !material.depthWrite
  )
    return;
  const inverse = new Matrix4(),
    eye = new Vector3();
  material.shadowSide = DoubleSide;
  material.onBeforeRender = (_, __, camera, geometry, object) => {
    let side: typeof DoubleSide | typeof FrontSide = DoubleSide;
    if (
      camera instanceof PerspectiveCamera &&
      geometry.drawRange.start === 0 &&
      geometry.drawRange.count === Infinity &&
      !material.clippingPlanes?.length &&
      !material.wireframe &&
      !material.transparent &&
      material.depthWrite
    ) {
      const shells = hullShells(geometry);
      if (shells) {
        const p = camera.projectionMatrix.elements;
        const radius =
          camera.near * Math.hypot(1, (1 + Math.abs(p[8])) / p[0], (1 + Math.abs(p[9])) / p[5]);
        inverse.copy(object.matrixWorld).invert();
        eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
        // Each inverse row projects a world-space sphere onto one local axis.
        const m = inverse.elements;
        const x = radius * Math.hypot(m[0], m[4], m[8]);
        const y = radius * Math.hypot(m[1], m[5], m[9]);
        const z = radius * Math.hypot(m[2], m[6], m[10]);
        side = FrontSide;
        for (const box of shells) {
          if (
            eye.x < box.min.x - x ||
            eye.x > box.max.x + x ||
            eye.y < box.min.y - y ||
            eye.y > box.max.y + y ||
            eye.z < box.min.z - z ||
            eye.z > box.max.z + z
          )
            continue;
          side = DoubleSide;
          break;
        }
      }
    }
    if (material.side !== side) {
      material.side = side;
      material.needsUpdate = true;
    }
  };
}
