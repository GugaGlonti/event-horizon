import { Box3, type Object3D, SkinnedMesh, Vector3 } from 'three';

// Measure once on the unanimated GLB. A long tail or folded wing says little about
// the size of the face. Include the jaw, ears and any other children of the skull.
export function portraitFrame(scene: Object3D) {
  const mesh = scene.getObjectByName('Crew');
  if (!(mesh instanceof SkinnedMesh)) return;
  const gaze = mesh.skeleton.getBoneByName('Gaze');
  const skull = mesh.skeleton.getBoneByName('Head');
  if (!gaze || !skull) return;
  const head = new Set<Object3D>();
  skull.traverse((part) => head.add(part));
  const indices = mesh.geometry.getAttribute('skinIndex');
  const positions = mesh.geometry.getAttribute('position');
  const bounds = new Box3();
  const point = new Vector3();
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < positions.count; i++) {
    const bone = mesh.skeleton.bones[indices.getX(i)];
    if (bone && head.has(bone))
      bounds.expandByPoint(point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld));
  }
  if (bounds.isEmpty()) return;
  const size = bounds.getSize(new Vector3());
  const offset = bounds.getCenter(point).sub(gaze.getWorldPosition(new Vector3()));
  return { size, offset };
}
