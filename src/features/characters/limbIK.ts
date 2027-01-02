import { type Object3D, Quaternion, Vector3 } from 'three';
// Solve a two-link chain without stretching either segment. The caller supplies
// a scratch bend direction in world space to keep elbows and knees stable.
export function limbIK(shoulder: Object3D, elbow: Object3D, wrist: Object3D) {
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  const axis = new Vector3(),
    bend = new Vector3();
  const from = new Vector3(),
    to = new Vector3();
  const spin = new Quaternion(),
    parent = new Quaternion(),
    goal = new Quaternion();
  function turn(bone: Object3D, start: Vector3, end: Vector3, dest: Vector3, weight: number) {
    spin.setFromUnitVectors(
      from.subVectors(end, start).normalize(),
      to.subVectors(dest, start).normalize(),
    );
    bone.parent?.getWorldQuaternion(parent);
    goal.copy(parent).invert().multiply(spin).multiply(parent).multiply(bone.quaternion);
    bone.quaternion.slerp(goal, weight);
  }
  return (target: Vector3, pole: Vector3, weight: number) => {
    shoulder.getWorldPosition(a);
    elbow.getWorldPosition(b);
    wrist.getWorldPosition(c);
    const upper = a.distanceTo(b),
      lower = b.distanceTo(c);
    axis.subVectors(target, a);
    const d = Math.min(
      upper + lower - 0.0001,
      Math.max(Math.abs(upper - lower) + 0.0001, axis.length()),
    );
    axis.normalize();
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const along = (upper * upper - lower * lower + d * d) / (2 * d);
    bend
      .copy(a)
      .addScaledVector(axis, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, upper * upper - along * along)));
    turn(shoulder, a, b, bend, weight);
    elbow.getWorldPosition(b);
    wrist.getWorldPosition(c);
    turn(elbow, b, c, target, weight);
  };
}
