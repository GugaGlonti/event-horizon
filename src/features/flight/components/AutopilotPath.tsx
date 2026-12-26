import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { BufferAttribute, Color, DynamicDrawUsage, type LineSegments, Vector3 } from 'three';
import { AUTOPILOT_MAX_POINTS } from '@/engine/navigation/Autopilot';
import { PLAN_INTERVAL } from '@/engine/navigation/autopilotRoute';
import { FINAL_APPROACH } from '@/engine/navigation/autopilotSpeed';
import type { FlightSession } from '@/features/flight/FlightSession';

const GATES = 18;
const MAX_VERTICES = AUTOPILOT_MAX_POINTS * 2 + GATES * 8;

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
    // At cruise the ship can pass several samples between route updates.
    // Ignore only nearby samples already behind us along the next chord.
    const reach = session.controller.speed * PLAN_INTERVAL * 2;
    let start = 0;
    while (start + 1 < route.length) {
      const current = route[start],
        next = route[start + 1];
      if (!current || !next) break;
      to.fromArray(current).sub(origin);
      if (from.distanceToSquared(to) > reach * reach) break;
      direction.fromArray(next).sub(origin).sub(to);
      if (center.subVectors(from, to).dot(direction) < 0) break;
      start++;
    }
    // Space diamonds along the whole route. A bend can have many short
    // samples, but should never generate a fresh tunnel of gates per sample.
    let total = 0;
    for (let i = start; i < route.length; i++) {
      const point = route[i];
      if (!point) continue;
      to.fromArray(point).sub(origin);
      total += from.distanceTo(to);
      from.copy(to);
    }
    if (total < 8) {
      line.visible = false;
      return;
    }
    const count = route.length === 1 ? 10 : GATES;
    const near = Math.min(45, total * 0.1);
    let nextGate = 1;
    let travelled = 0;
    let vertex = 0;
    from.copy(session.renderPosition);
    for (let i = start; i < route.length; i++) {
      const point = route[i];
      if (!point) continue;
      to.fromArray(point).sub(origin);
      const length = direction.subVectors(to, from).length();
      if (!length) continue;
      direction.divideScalar(length);
      // Transport the diamond frame through the turn, including over vertical.
      if (vertex === 0 || Math.abs(right.dot(direction)) > 0.99) {
        up.set(Math.abs(direction.y) > 0.98 ? 1 : 0, Math.abs(direction.y) > 0.98 ? 0 : 1, 0);
        right.crossVectors(direction, up).normalize();
      } else {
        right.addScaledVector(direction, -right.dot(direction)).normalize();
      }
      up.crossVectors(right, direction);
      const final = session.autopilotContactId && point === route[route.length - 1];
      const first = vertex;
      positions.setXYZ(vertex++, from.x, from.y, from.z);
      positions.setXYZ(vertex++, to.x, to.y, to.z);
      const lineColor = final && length <= FINAL_APPROACH ? scratch.approach : scratch.cruise;
      colors.setXYZ(first, lineColor.r, lineColor.g, lineColor.b);
      colors.setXYZ(first + 1, lineColor.r, lineColor.g, lineColor.b);
      while (nextGate <= count) {
        const distance = nextGate === count ? total : near * (total / near) ** (nextGate / count);
        if (distance > travelled + length) break;
        nextGate++;
        const color =
          final && total - distance <= FINAL_APPROACH ? scratch.approach : scratch.cruise;
        center.copy(from).addScaledVector(direction, distance - travelled);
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
      travelled += length;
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
