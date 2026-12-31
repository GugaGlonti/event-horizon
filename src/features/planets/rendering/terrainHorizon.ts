import { type Camera, type Mesh, type Object3D, type Sphere, Vector3 } from 'three';

// Length of the sea tangent from the highest vertex. Every stitched edge,
// morph and triangle is a convex combination of the two endpoint meshes.
// Allow a metre for position quantization and the walking surface offset.
export function patchTangent(
  anchor: { x: number; y: number; z: number },
  positions: Float32Array,
  sea: number,
) {
  let squared = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const x = anchor.x + (positions[i] ?? 0);
    const y = anchor.y + (positions[i + 1] ?? 0);
    const z = anchor.z + (positions[i + 2] ?? 0);
    squared = Math.max(squared, x * x + y * y + z * z);
  }
  // Reserve zero for patches entirely inside the opaque ocean. The
  // maximum of both endpoint meshes must satisfy this bound.
  if (squared < (sea - 2) ** 2) return 0;
  return Math.sqrt((Math.max(sea, Math.sqrt(squared)) + 1) ** 2 - sea * sea);
}

// Project the farthest possible point of tangency onto the eye axis.
// The patch width belongs in the support bound, never in the peak elevation.
export function beyondSeaHorizon(
  axis: Vector3,
  anchor: Vector3,
  center: Vector3,
  radius: number,
  tangent: number,
  horizon: number,
  limb: number,
) {
  return axis.dot(anchor) + axis.dot(center) + radius + 1 < horizon - tangent * limb;
}

// Use the same analytical sea as the fragment depth and the terrain test.
// Inset for floating-origin rounding. The farthest point on the target
// sphere bounds both its tangent length and its support along the eye axis.
export function oceanOcclusion(mesh: Mesh, radius: number, depth: Mesh | null = null) {
  const sea = radius - 2,
    center = new Vector3(),
    axis = new Vector3(),
    relative = new Vector3(),
    zero = new Vector3();
  return (camera: Camera, target: Sphere) => {
    const m = mesh.material;
    if (
      depth &&
      (!depth.visible ||
        depth.parent !== mesh.parent ||
        depth.geometry !== mesh.geometry ||
        !depth.matrixWorld.equals(mesh.matrixWorld) ||
        !depth.layers.test(camera.layers) ||
        Array.isArray(depth.material) ||
        !depth.material.visible ||
        !depth.material.depthWrite ||
        !depth.material.depthTest ||
        depth.material.clippingPlanes?.length ||
        ('wireframe' in depth.material && depth.material.wireframe))
    )
      return false;
    if (
      sea <= 0 ||
      Array.isArray(m) ||
      !m.visible ||
      m.transparent ||
      m.opacity !== 1 ||
      (!m.depthWrite && !depth) ||
      m.alphaTest !== 0 ||
      m.clippingPlanes?.length ||
      ('wireframe' in m && m.wireframe) ||
      !m.colorWrite ||
      !mesh.layers.test(camera.layers) ||
      mesh.geometry.drawRange.start ||
      mesh.geometry.drawRange.count !== Infinity
    )
      return false;
    let node: Object3D | null = mesh;
    while (node?.visible) node = node.parent;
    if (node) return false;
    center.setFromMatrixPosition(mesh.matrixWorld);
    axis.setFromMatrixPosition(camera.matrixWorld).sub(center);
    const distance = axis.length();
    if (distance <= radius + 2) return false;
    axis.multiplyScalar(1 / distance);
    relative.copy(target.center).sub(center);
    const outer = relative.length() + target.radius + 1;
    const tangent = Math.sqrt(Math.max(0, outer * outer - sea * sea));
    return beyondSeaHorizon(
      axis,
      relative,
      zero,
      target.radius,
      tangent,
      (sea * sea) / distance,
      Math.sqrt(1 - (sea / distance) ** 2),
    );
  };
}
