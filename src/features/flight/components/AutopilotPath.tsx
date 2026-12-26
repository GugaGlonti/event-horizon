import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { BufferAttribute, Color, DynamicDrawUsage, type LineSegments, Vector3 } from 'three';
import { FINAL_APPROACH } from '@/engine/navigation/autopilotSpeed';
import { behindPlanet } from '@/engine/rendering/planetDepth';
import { dashFragment, dashVertex, RouteDashes } from '@/features/flight/camera/RouteDashes';
import { MAX_ROUTE_SEGMENTS, RouteLine } from '@/features/flight/camera/RouteLine';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useFlightStore } from '@/stores/flightStore';

// Draw both halves of the guidance line above transparent weather.
const ROUTE_ORDER = 4;
const MAX_VERTICES = MAX_ROUTE_SEGMENTS * 2;

/** Solid in view, dashed behind planetary surfaces. */
export function AutopilotPath({ session }: { session: FlightSession }) {
  const mesh = useRef<LineSegments>(null);
  const hidden = useRef<LineSegments>(null);
  const [dashes] = useState(() => new RouteDashes());
  const [positions] = useState(() =>
    new BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3).setUsage(DynamicDrawUsage),
  );
  const [colors] = useState(() =>
    new BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3).setUsage(DynamicDrawUsage),
  );
  const [scratch] = useState(() => ({
    line: new RouteLine(),
    cruise: new Color('#8effa5'),
    approach: new Color('#ffc164'),
    from: new Vector3(),
    to: new Vector3(),
  }));
  useFrame(({ camera, size }, delta) => {
    const line = mesh.current;
    const dashed = hidden.current;
    if (!line || !dashed) return;
    dashed.visible = false;
    const route = session.autopilotPath;
    line.visible = Boolean(
      route?.length &&
        !session.exploration.jump.busy &&
        useFlightStore.getState().cameraMode !== 'cinematic',
    );
    if (!line.visible || !route) {
      scratch.line.reset();
      return;
    }
    const { from, to } = scratch;
    // Build both strokes from the destination to keep the dash pattern anchored there.
    let vertex = 0;
    let total = 0;
    dashes.reset();
    const segments = scratch.line.sample(
      route,
      session.activeRouteRevision,
      session.renderPosition,
      session.origin.position,
      session.followingPlanetaryArc,
      session.controller.speed,
      delta,
    );
    for (let i = segments; i > 0; i--) {
      const point = scratch.line.points[i],
        previous = scratch.line.points[i - 1];
      if (!point || !previous) continue;
      from.copy(previous);
      to.copy(point);
      const length = from.distanceTo(to);
      if (!length) continue;
      total += length;
      dashes.append(to, from, camera, size.width, size.height);
      const color =
        session.autopilotContactId && total <= FINAL_APPROACH ? scratch.approach : scratch.cruise;
      positions.setXYZ(vertex, from.x, from.y, from.z);
      positions.setXYZ(vertex + 1, to.x, to.y, to.z);
      colors.setXYZ(vertex, color.r, color.g, color.b);
      colors.setXYZ(vertex + 1, color.r, color.g, color.b);
      vertex += 2;
    }
    if (total < 8) {
      line.visible = false;
      return;
    }
    dashed.visible = dashes.count > 0;
    dashed.geometry.setDrawRange(0, dashes.count);
    dashes.positions.needsUpdate = true;
    dashes.distances.needsUpdate = true;
    line.geometry.setDrawRange(0, vertex);
    positions.needsUpdate = true;
    colors.needsUpdate = true;
  }, -1.6);
  return (
    <>
      <lineSegments ref={hidden} renderOrder={ROUTE_ORDER} frustumCulled={false} visible={false}>
        <bufferGeometry>
          <primitive object={dashes.positions} attach="attributes-position" />
          <primitive object={dashes.distances} attach="attributes-lineDistance" />
        </bufferGeometry>
        <shaderMaterial
          vertexShader={dashVertex}
          fragmentShader={dashFragment}
          uniforms={{ uColor: { value: scratch.cruise } }}
          transparent
          {...behindPlanet}
          toneMapped={false}
        />
      </lineSegments>
      <lineSegments ref={mesh} renderOrder={ROUTE_ORDER} frustumCulled={false} visible={false}>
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
    </>
  );
}
