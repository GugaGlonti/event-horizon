import { Matrix4, Quaternion, Vector3 } from 'three';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import type { CelestialDefinition, StarSystemDefinition } from '@/engine/world/worldTypes';

// Only clip inside the solid foundation drawn by StationScene. A coarse
// terrain triangle can span the whole graded site while finer tiles arrive.
export function apronCoverage(system: StarSystemDefinition, body: CelestialDefinition) {
  return (system.stations ?? []).flatMap((station) => {
    const anchor = station.surfaceAnchor;
    const base = station.boxes.at(-1);
    if (!anchor || station.parentId !== body.id || base?.role !== 'hangar') return [];
    const up = surfaceDirection(anchor.latitude, anchor.longitude);
    const frame = tangentFrame(up);
    const rotation = new Quaternion(frame.x, frame.y, frame.z, frame.w).multiply(
      new Quaternion().fromArray(station.orientation),
    );
    const center = new Vector3()
      .fromArray(base.center)
      .applyQuaternion(rotation)
      .addScaledVector(new Vector3(up.x, up.y, up.z), body.radius + anchor.elevation);
    // Inset the rounded edge. Keep the cut local to the upper face.
    const half = new Vector3(base.size[0] / 2 - 1, 64, base.size[2] / 2 - 1);
    return [{ center, local: new Matrix4().compose(center, rotation, half).invert() }];
  });
}
