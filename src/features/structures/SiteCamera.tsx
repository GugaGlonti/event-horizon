import { useFrame, useThree } from '@react-three/fiber';
import { useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { BufferAttribute, type Group, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Quaternion as Rotation } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import type { Viewpoint } from '@/engine/realms/structureSites';
import { orbitalGates, trackedService } from '@/engine/stations/orbitalTraffic';
import { portPose, stationPose } from '@/engine/stations/stationGeometry';
import type { StationBox } from '@/engine/stations/stationTypes';
import { rememberCamera } from '@/features/assets/inspectionCamera';
import type { FlightSession } from '@/features/flight/FlightSession';
import { SurfaceInspectionContext } from '@/features/planets/rendering/surfaceInspection';
import type { NoclipSpeeds } from './useNoclipSpeed';

// Run after both pilot cameras and before projected-size selection. The inspection
// camera and its controls stay local even when the floating origin changes.
export function SiteCamera({
  cameraKey,
  session,
  snapshot,
  view,
  held,
  noclip,
  lighting,
  speeds,
  diagnostics,
  boxes,
  portFrame = false,
}: {
  cameraKey: string;
  portFrame?: boolean;
  session: FlightSession;
  view: Viewpoint;
  snapshot: React.RefObject<(() => Viewpoint) | null>;
  held: Set<string>;
  noclip: boolean;
  lighting: boolean;
  speeds: NoclipSpeeds;
  diagnostics: boolean;
  boxes: readonly StationBox[];
}) {
  const element = useThree((s) => s.gl.domElement);
  const inspection = useContext(SurfaceInspectionContext);
  const station = session.renderWorld.definition.stations?.find(
    (s) => s.id === session.visit?.station?.port.station,
  );
  const port = station?.ports.find((p) => p.id === session.visit?.station?.pad);
  const frame = useRef<Group>(null);
  const controls = useRef<OrbitControls | null>(null);
  const local = useMemo(() => new PerspectiveCamera(), []);
  const delta = useMemo(() => new Vector3(), []);
  const walk = 'anchor' in view;
  const spin = useMemo(() => new Rotation(), []);
  useEffect(() => {
    if (!('eye' in view)) return;
    local.position.fromArray(view.eye);
    const orbit = new OrbitControls(local, element);
    orbit.target.fromArray(view.target);
    orbit.minDistance = 1.5;
    // Cross both sides of the detail and orbital footprint fades during a lighting study.
    orbit.maxDistance = lighting
      ? 110000
      : Math.max(1850, local.position.distanceTo(orbit.target) * 1.6);
    orbit.maxPolarAngle = station?.surfaceAnchor ? Math.PI * 0.499 : Math.PI;
    const release = rememberCamera(cameraKey, local, orbit.target);
    orbit.update();
    controls.current = orbit;
    snapshot.current = () => ({
      ...view,
      eye: local.position.toArray(),
      target: orbit.target.toArray(),
    });
    return () => {
      release();
      snapshot.current = null;
      orbit.dispose();
      controls.current = null;
    };
  }, [view, element, local, station, snapshot, cameraKey, lighting]);
  useFrame(({ camera }, dt) => {
    const root = frame.current;
    if (!station || !port || !root || !(camera instanceof PerspectiveCamera)) return;
    const outdoors = session.visit?.outdoors;
    if (walk && outdoors?.roaming) {
      const { frame: patch } = outdoors.current();
      const body = session.renderWorld.positions.get(outdoors.body.id);
      if (!body) return;
      bodyRotation(outdoors.body, session.renderWorld.time, spin);
      root.quaternion.set(spin.x, spin.y, spin.z, spin.w);
      root.position
        .copy(patch.center)
        .applyQuaternion(root.quaternion)
        .add(body)
        .sub(session.origin.position);
      spin.multiply(patch.rotation);
      root.quaternion.set(spin.x, spin.y, spin.z, spin.w);
      return;
    }
    const pose =
      walk || portFrame
        ? portPose(session.renderWorld, station, port)
        : stationPose(session.renderWorld, station);
    const q = pose.orientation;
    root.quaternion.set(q.x, q.y, q.z, q.w);
    root.position.copy(pose.position).sub(session.origin.position);
    const orbit = controls.current;
    if (!orbit || !('eye' in view)) return;
    if (noclip) {
      const axis = (a: string, b: string) => Number(held.has(a)) - Number(held.has(b));
      const step = Math.min(0.06, dt);
      const yaw = axis('ArrowLeft', 'ArrowRight') * step;
      const pitch = axis('ArrowUp', 'ArrowDown') * step;
      if (yaw || pitch) {
        const distance = local.position.distanceTo(orbit.target);
        local.rotateOnWorldAxis(local.up, yaw);
        local.rotateX(pitch);
        orbit.target.copy(local.position).addScaledVector(local.getWorldDirection(delta), distance);
      }
      delta.set(axis('KeyD', 'KeyA'), 0, axis('KeyS', 'KeyW')).applyQuaternion(local.quaternion);
      delta.y += axis('KeyR', 'KeyV');
      const fast = held.has('ShiftLeft') || held.has('ShiftRight');
      delta.normalize().multiplyScalar(step * (fast ? speeds.fast : speeds.normal));
      local.position.add(delta);
      orbit.target.add(delta);
    }
    orbit.update();
    if (portFrame) delta.set(0, 0, 0);
    else delta.fromArray(port.position);
    // Keep an eye above the port deck unless inspecting a lower valley or
    // foundation. Orbital bookmarks also need their full starting altitude.
    if (portFrame) local.position.y = Math.max(-1.15, local.position.y);
    else if (station.surfaceAnchor)
      local.position.y = Math.max(Math.min(-delta.y, orbit.target.y) + 2, local.position.y);
    local.position.clampLength(
      0,
      lighting
        ? orbit.maxDistance
        : station.surfaceAnchor
          ? Math.max(12000, orbit.maxDistance)
          : 2000,
    );
    // Translate the orbit frame along this service's delayed clock. User
    // orbit and zoom stay available and world/ship poses are untouched.
    const follow = view.followGate;
    if (follow) {
      const gate = orbitalGates(station.id)[follow.index];
      if (gate) {
        const time = session.renderWorld.time;
        const lost =
          session.combat.simulation.stations?.traffic.delays(station.id, time)?.[follow.index] ?? 0;
        const position = trackedService(gate, follow.index, Math.min(time - lost, follow.until));
        if (position) {
          delta.x += position[0] - gate.position[0];
          delta.y += position[1] - gate.position[1];
          delta.z += position[2] - gate.position[2];
        }
      }
    }
    camera.position
      .copy(local.position)
      .add(delta)
      .applyQuaternion(root.quaternion)
      .add(root.position);
    camera.quaternion.copy(root.quaternion).multiply(local.quaternion);
    camera.up.set(0, 1, 0).applyQuaternion(root.quaternion);
    if (camera.fov !== view.fov || camera.near !== 0.15) {
      camera.fov = view.fov;
      camera.near = 0.15;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    inspection?.update(
      session.renderWorld,
      session.origin,
      camera.position,
      camera.getWorldDirection(delta),
    );
  }, -1.9);
  return (
    <group ref={frame} name="lab:bounds">
      {diagnostics && <Bounds boxes={boxes} session={session} walk={walk} />}
    </group>
  );
}

const noPatch = () => undefined;
const noSubscription = () => () => {};
// One line batch. Track moving doors, residents and the lift from their live boxes.
function Bounds({
  session,
  walk,
  boxes,
}: {
  session: FlightSession;
  walk: boolean;
  boxes: readonly StationBox[];
}) {
  const visit = session.visit;
  const outdoors = visit?.outdoors;
  useSyncExternalStore(outdoors?.subscribe ?? noSubscription, outdoors?.current ?? noPatch);
  const deck = visit?.deck;
  const station = session.renderWorld.definition.stations?.find(
    (s) => s.id === visit?.station?.port.station,
  );
  const count = walk ? (deck?.obstacles.length ?? 0) : boxes.length;
  const attribute = useMemo(() => new BufferAttribute(new Float32Array(count * 72), 3), [count]);
  const scratch = useMemo(() => ({ p: new Vector3(), q: new Quaternion() }), []);
  useFrame(() => {
    if (!deck || !station || (!walk && attribute.version)) return;
    const { p, q } = scratch;
    let index = 0;
    function edges(x: number, y: number, z: number, w: number, h: number, d: number) {
      for (let i = 0; i < 8; i++)
        for (let bit = 1; bit < 8; bit *= 2)
          if (!(i & bit)) {
            for (let j = 0; j <= 1; j++) {
              const n = i + j * bit;
              p.set(n & 1 ? w : -w, n & 2 ? h : -h, n & 4 ? d : -d).applyQuaternion(q);
              attribute.setXYZ(index++, x + p.x, y + p.y, z + p.z);
            }
          }
    }
    if (walk) {
      for (const box of deck.obstacles) {
        const { center: c, half: h } = box;
        const axis = 'axis' in box ? box.axis : undefined;
        const angle = axis ? -Math.atan2(axis.z, axis.x) / 2 : 0;
        q.set(0, Math.sin(angle), 0, Math.cos(angle));
        edges(c.x, c.y, c.z, h.x, h.y, h.z);
      }
    } else
      for (const b of boxes) {
        if (b.orientation) q.fromArray(b.orientation);
        else q.identity();
        edges(...b.center, b.size[0] / 2, b.size[1] / 2, b.size[2] / 2);
      }
    attribute.needsUpdate = true;
  }, -1.8);
  return (
    <lineSegments frustumCulled={false} renderOrder={20}>
      <bufferGeometry key={count}>
        <primitive object={attribute} attach="attributes-position" />
      </bufferGeometry>
      <lineBasicMaterial
        color="#68ffdb"
        transparent
        opacity={0.6}
        depthWrite={false}
        toneMapped={false}
      />
    </lineSegments>
  );
}
