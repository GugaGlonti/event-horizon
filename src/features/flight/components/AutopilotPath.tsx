import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { BufferAttribute, Color, DynamicDrawUsage, type LineSegments, Vector3 } from 'three';
import { AUTOPILOT_MAX_POINTS } from '@/engine/navigation/Autopilot';
import { FINAL_APPROACH } from '@/engine/navigation/autopilotSpeed';
import type { FlightSession } from '@/features/flight/FlightSession';

const GATES = 10;
const MAX_VERTICES = AUTOPILOT_MAX_POINTS * (2 + GATES * 8);

/** Origin-relative route legs and diamond gates, in a single depth-tested draw. */
export function AutopilotPath({ session }: { session: FlightSession }) {
  const mesh = useRef<LineSegments>(null);
  const [positions] = useState(() =>
    new BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3).setUsage(DynamicDrawUsage),
  );
  const [colors] = useState(() =>
    new BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3).setUsage(DynamicDrawUsage),
  );
  const [scratch] = useState(() => ({
    cruise: new Color('#8effa5'),
    approach: new Color('#ffc164'),
    from: new Vector3(),
    to: new Vector3(),
    direction: new Vector3(),
    center: new Vector3(),
    right: new Vector3(),
    up: new Vector3(),
  }));
  useFrame(() => {
    const line = mesh.current;
    if (!line) return;
    const route = session.autopilotPath;
    line.visible = Boolean(route?.length && !session.exploration.jump.busy);
    if (!line.visible || !route) return;
    const { from, to, direction, center, right, up } = scratch;
    const origin = session.origin.position;
    from.copy(session.renderPosition);
    let vertex = 0;
    for (const point of route) {
      to.fromArray(point).sub(origin);
      const length = direction.subVectors(to, from).length();
      if (length < 8) continue;
      direction.divideScalar(length);
      up.set(Math.abs(direction.y) > 0.98 ? 1 : 0, Math.abs(direction.y) > 0.98 ? 0 : 1, 0);
      right.crossVectors(direction, up).normalize();
      up.crossVectors(right, direction);
      const final = session.autopilotContactId && point === route[route.length - 1];
      const first = vertex;
      positions.setXYZ(vertex++, from.x, from.y, from.z);
      positions.setXYZ(vertex++, to.x, to.y, to.z);
      const lineColor = final && length <= FINAL_APPROACH ? scratch.approach : scratch.cruise;
      colors.setXYZ(first, lineColor.r, lineColor.g, lineColor.b);
      colors.setXYZ(first + 1, lineColor.r, lineColor.g, lineColor.b);
      for (let gate = 1; gate <= GATES; gate++) {
        const near = Math.min(45, length * 0.1);
        const distance = near * (length / near) ** (gate / GATES);
        const color =
          final && length - distance <= FINAL_APPROACH ? scratch.approach : scratch.cruise;
        center.copy(from).addScaledVector(direction, distance);
        const size = Math.max(
          4,
          Math.min(20_000, center.distanceTo(session.renderPosition) * 0.014),
        );
        for (let side = 0; side < 4; side++) {
          colors.setXYZ(vertex, color.r, color.g, color.b);
          colors.setXYZ(vertex + 1, color.r, color.g, color.b);
          const axis = side % 2 === 0 ? right : up;
          const next = side % 2 === 0 ? up : right;
          const sign = side < 2 ? size : -size;
          const nextSign = side === 1 || side === 2 ? -size : size;
          positions.setXYZ(
            vertex++,
            center.x + axis.x * sign,
            center.y + axis.y * sign,
            center.z + axis.z * sign,
          );
          positions.setXYZ(
            vertex++,
            center.x + next.x * nextSign,
            center.y + next.y * nextSign,
            center.z + next.z * nextSign,
          );
        }
      }
      from.copy(to);
    }
    line.geometry.setDrawRange(0, vertex);
    positions.needsUpdate = true;
    colors.needsUpdate = true;
  }, -1.6);
  return (
    <lineSegments ref={mesh} frustumCulled={false} visible={false}>
      <bufferGeometry>
        <primitive object={colors} attach="attributes-color" />
        <primitive object={positions} attach="attributes-position" />
      </bufferGeometry>
      <lineBasicMaterial
        vertexColors
        transparent
        opacity={0.88}
        depthWrite={false}
        toneMapped={false}
      />
    </lineSegments>
  );
}
