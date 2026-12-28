import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { type Group, Quaternion, Vector3 } from 'three';
import { type Tread, treadHeight } from '@/engine/characters/deck';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { standardBerths } from '@/engine/fleet/definitions';
import { blankStation, type LandingRun } from '@/engine/realms/landingLab';
import { DOCKING_CONFIG } from '@/engine/stations/config';
import { portPose } from '@/engine/stations/stationGeometry';
import type { DockingPortDefinition, LandingGuide } from '@/engine/stations/stationTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { berthMarkings } from '@/features/stations/berthMarkings';

export type LandingDisplay = {
  run: LandingRun;
  guide: LandingGuide;
  clearance: boolean;
  path: boolean;
  support: boolean;
};

export function inbound(port: DockingPortDefinition) {
  const approach = new Vector3()
    .fromArray(port.approach)
    .sub(new Vector3().fromArray(port.position))
    .applyQuaternion(new Quaternion().fromArray(port.orientation).invert());
  approach.y = Math.max(approach.y, DOCKING_CONFIG.overheadHeight);
  return approach;
}

function segments(floor: readonly Tread[]) {
  const lines: number[] = [];
  for (const slab of floor) {
    const { x, z, width, depth, axis } = slab;
    const c = axis?.x ?? 1,
      s = axis?.z ?? 0;
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const;
    const points = corners.map(([a, b]) => {
      const u = x + (a * width * c - b * depth * s) / 2,
        v = z + (a * width * s + b * depth * c) / 2;
      return [u, treadHeight(slab, v, u) + 0.045, v];
    });
    for (const [i, p] of points.entries()) lines.push(...p, ...(points[(i + 1) % 4] ?? p));
  }
  return new Float32Array(lines);
}

function Lines({ points, color }: { points: Float32Array; color: string }) {
  return (
    <lineSegments renderOrder={20} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[points, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        color={color}
        transparent
        opacity={0.88}
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
      />
    </lineSegments>
  );
}

export function LandingOverlay({
  session,
  display,
}: {
  session: FlightSession;
  display: LandingDisplay;
}) {
  const {
    run: { station, port },
    guide,
  } = display;
  const frame = useRef<Group>(null);
  const [width, height, depth] = port.clearance ?? standardBerths[port.kind];
  const markings = useMemo(
    () =>
      berthMarkings({
        ...station,
        ports: [{ ...port, position: [0, 0, 0], orientation: [0, 0, 0, 1] }],
        guidance: [guide],
      }),
    [guide, port, station],
  );
  useEffect(() => () => markings?.geometry.dispose(), [markings]);
  useFrame(() => {
    const root = frame.current;
    if (!root) return;
    const pose = portPose(session.renderWorld, station, port);
    const q = pose.orientation;
    root.quaternion.set(q.x, q.y, q.z, q.w);
    root.position.copy(pose.position).sub(session.origin.position);
    markings?.update(session.combat.simulation.stations?.occupancy, 'player');
  }, -1.85);
  const floor = session.visit?.station?.floor;
  const support = useMemo(
    () => (display.support && floor ? segments(floor) : null),
    [display.support, floor],
  );
  const box = useMemo(() => {
    const rect = { x: 0, z: 0, width, depth, grade: 0, height: surveyDeckY };
    const lines = [...segments([rect, { ...rect, height: rect.height + height }])];
    for (const x of [-width / 2, width / 2])
      for (const z of [-depth / 2, depth / 2])
        lines.push(x, surveyDeckY, z, x, height + surveyDeckY, z);
    return new Float32Array(lines);
  }, [width, height, depth]);
  const path = useMemo(() => {
    const top = DOCKING_CONFIG.overheadHeight;
    const entry = inbound(port);
    const lines = [...entry.toArray(), 0, top, 0, 0, top, 0, 0, 0, 0];
    for (const y of [4, 12, 20, 28, 36])
      for (const sign of [-1, 1]) lines.push(sign * 0.8, y + 1, 0, 0, y, 0);
    return new Float32Array(lines);
  }, [port]);
  return (
    <group ref={frame}>
      {station.id === blankStation.id && (
        <group position-y={surveyDeckY}>
          <mesh rotation-x={-Math.PI / 2} position-y={-0.015}>
            <planeGeometry args={[80, 80]} />
            <meshBasicMaterial color="#10242f" />
          </mesh>
          <gridHelper args={[80, 80, '#48707b', '#213c47']} />
        </group>
      )}
      {markings && (
        <mesh geometry={markings.geometry}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
      )}
      {display.clearance && <Lines points={box} color="#ffbb52" />}
      {display.path && <Lines points={path} color="#79d6ff" />}
      {support && <Lines points={support} color="#55ffba" />}
    </group>
  );
}
