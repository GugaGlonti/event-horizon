import { Quaternion, Vector3, type VectorLike } from '@/engine/math/linear';
import { sweepSphere } from '@/engine/physics/spheres';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { orbitalOffset, type SystemRuntime } from '@/engine/world/SystemRuntime';
import { DOCKING_CONFIG } from './config';
import { solaraId } from './solara';
import type { DockingPortDefinition, PadStatus, StationDefinition } from './stationTypes';

export function stationPose(world: SystemRuntime, station: StationDefinition) {
  const position = new Vector3().fromArray(station.position);
  if (station.orbit) position.add(orbitalOffset(station.orbit, world.time, new Vector3()));
  if (station.parentId) {
    const parent = world.positions.get(station.parentId);
    if (parent) position.add(parent);
  }
  const velocity = new Vector3(),
    angularVelocity = new Vector3();
  let orientation = new Quaternion().fromArray(station.orientation);
  if (station.surfaceAnchor) {
    const body = world.definition.bodies.find((b) => b.id === station.parentId);
    const center = body && world.positions.get(body.id);
    if (body && center) {
      const local = surfaceDirection(
        station.surfaceAnchor.latitude,
        station.surfaceAnchor.longitude,
      );
      const rotation = bodyRotation(body, world.time);
      position
        .copy(local)
        .multiplyScalar(body.radius + station.surfaceAnchor.elevation)
        .applyQuaternion(rotation)
        .add(center);
      orientation = rotation.clone().multiply(tangentFrame(local)).multiply(orientation);
      angularVelocity
        .set(0, body.rotation.speed, 0)
        .applyQuaternion(
          new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), body.rotation.tilt),
        );
      velocity.crossVectors(angularVelocity, new Vector3().subVectors(position, center));
    }
  }
  const addOrbit = (orbit: NonNullable<StationDefinition['orbit']>) => {
    const angle = orbit.phase + (world.time * Math.PI * 2) / orbit.period,
      rate = (orbit.radius * Math.PI * 2) / orbit.period;
    velocity.add(
      new Vector3(
        -Math.sin(angle) * rate,
        Math.cos(angle) * rate * Math.sin(orbit.inclination),
        Math.cos(angle) * rate * Math.cos(orbit.inclination),
      ),
    );
  };
  if (station.orbit) addOrbit(station.orbit);
  let parent = station.parentId;
  while (parent) {
    const body = world.definition.bodies.find((b) => b.id === parent);
    if (body?.orbit) addOrbit(body.orbit);
    parent = body?.parentId;
  }
  return { position, velocity, orientation, angularVelocity };
}
export function portPose(
  world: SystemRuntime,
  station: StationDefinition,
  port: DockingPortDefinition,
) {
  const pose = stationPose(world, station);
  const orientation = pose.orientation
    .clone()
    .multiply(new Quaternion().fromArray(port.orientation));
  const up = new Vector3(0, 1, 0).applyQuaternion(orientation);
  const offset = new Vector3().fromArray(port.position).applyQuaternion(pose.orientation);
  const position = offset.clone().add(pose.position);
  const overhead = position.clone().addScaledVector(up, DOCKING_CONFIG.overheadHeight);
  // Preserve the authored departure axis. Only the inbound lane needs raising.
  const approach = new Vector3()
    .fromArray(port.approach)
    .applyQuaternion(pose.orientation)
    .add(pose.position);
  const exit = port.departure
    ? new Vector3().fromArray(port.departure).applyQuaternion(pose.orientation).add(pose.position)
    : approach.clone();
  approach.addScaledVector(up, Math.max(0, up.dot(overhead.clone().sub(approach))));
  return {
    angularVelocity: pose.angularVelocity,
    velocity: pose.velocity.add(new Vector3().crossVectors(pose.angularVelocity, offset)),
    position,
    orientation,
    up,
    overhead,
    approach,
    exit,
  };
}

// The Manta's six lanes share one portal. Once past the outer markers,
// rank by distance to the finite lane so a ship already lined up with an
// aft pad doesn't divert across the hangar to the nearest forward marker.
// This only orders candidates. Range and clearance still use the real poses.
export function berthSelectionDistance(
  station: StationDefinition,
  pose: ReturnType<typeof portPose>,
  from: Vector3,
  entry = pose.approach,
) {
  if (station.id !== solaraId) return from.distanceTo(entry);
  const lane = entry.clone().sub(pose.position);
  const offset = from.clone().sub(pose.position);
  const t = Math.max(0, Math.min(1, offset.dot(lane) / (lane.lengthSq() || 1)));
  return offset.addScaledVector(lane, -t).length();
}

/** Allow a rolling handoff up to one corridor length before the entry marker. */
export function withinDockingApproach(pose: ReturnType<typeof portPose>, from: Vector3) {
  return (
    from.distanceToSquared(pose.position) <= 4 * pose.approach.distanceToSquared(pose.position)
  );
}

export function dockingGuidancePoint(
  pose: ReturnType<typeof portPose>,
  phase: PadStatus,
  from: VectorLike,
) {
  if (phase === 'requested' || phase === 'approaching') return pose.approach;
  if (phase !== 'aligning') return pose.position;
  // Lower the aim point as the ship centres over the deck. This rounds the
  // turn into a vertical descent without stopping at a second waypoint.
  const offset = new Vector3().subVectors(from, pose.position);
  const height = offset.dot(pose.up);
  const lateral = offset.addScaledVector(pose.up, -height).length();
  if (height <= 0) return pose.overhead;
  return pose.position
    .clone()
    .addScaledVector(pose.up, Math.min(DOCKING_CONFIG.overheadHeight, lateral * 1.5));
}

interface SweepPose extends ReturnType<typeof stationPose> {
  time: number;
  inverse: Quaternion;
}
interface ColliderCache {
  extent: number;
  poses: WeakMap<SystemRuntime, SweepPose>;
  groups: { min: Vector3; max: Vector3; boxes: ReturnType<typeof stationBoxes> }[];
}
const colliderCache = new WeakMap<StationDefinition, ColliderCache>();

// The analytical pose is the same for every projectile and hull at this world
// time. Keep this cache private to sweeps. Public stationPose results are mutable.
function sweepPose(world: SystemRuntime, station: StationDefinition, data: ColliderCache) {
  const prior = data.poses.get(world);
  if (prior?.time === world.time) return prior;
  const pose = stationPose(world, station);
  const next = { ...pose, time: world.time, inverse: pose.orientation.clone().invert() };
  data.poses.set(world, next);
  return next;
}

function stationBoxes(station: StationDefinition) {
  return station.boxes.map((box) => {
    const rotation = new Quaternion().fromArray(box.orientation ?? [0, 0, 0, 1]);
    const half = new Vector3().fromArray(box.size).multiplyScalar(0.5);
    const east = new Vector3(1, 0, 0).applyQuaternion(rotation),
      up = new Vector3(0, 1, 0).applyQuaternion(rotation),
      south = new Vector3(0, 0, 1).applyQuaternion(rotation);
    const bounds = new Vector3(
      Math.abs(east.x) * half.x + Math.abs(up.x) * half.y + Math.abs(south.x) * half.z,
      Math.abs(east.y) * half.x + Math.abs(up.y) * half.y + Math.abs(south.y) * half.z,
      Math.abs(east.z) * half.x + Math.abs(up.z) * half.y + Math.abs(south.z) * half.z,
    );
    const padding = new Vector3(
      Math.abs(east.x) + Math.abs(up.x) + Math.abs(south.x),
      Math.abs(east.y) + Math.abs(up.y) + Math.abs(south.y),
      Math.abs(east.z) + Math.abs(up.z) + Math.abs(south.z),
    );
    return {
      buildingId: box.buildingId,
      center: new Vector3().fromArray(box.center),
      half,
      bounds,
      padding,
      rotation,
      inverse: rotation.clone().invert(),
    };
  });
}
function colliders(station: StationDefinition): ColliderCache {
  const existing = colliderCache.get(station);
  if (existing) return existing;
  const boxes = stationBoxes(station);
  const groups: ColliderCache['groups'] = [];
  // The planner emits neighbouring parcels together. Preserve traversal order
  // (including equal-time hits) and bound each short run once in station space.
  for (let i = 0; i < boxes.length; i += 12) {
    const members = boxes.slice(i, i + 12);
    const min = new Vector3(Infinity, Infinity, Infinity);
    const max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const { center, bounds } of members) {
      min.x = Math.min(min.x, center.x - bounds.x);
      min.y = Math.min(min.y, center.y - bounds.y);
      min.z = Math.min(min.z, center.z - bounds.z);
      max.x = Math.max(max.x, center.x + bounds.x);
      max.y = Math.max(max.y, center.y + bounds.y);
      max.z = Math.max(max.z, center.z + bounds.z);
    }
    groups.push({ min, max, boxes: members });
  }
  const data: ColliderCache = {
    extent: Math.max(...boxes.map((box) => box.center.length() + box.half.length())),
    poses: new WeakMap(),
    groups,
  };
  colliderCache.set(station, data);
  return data;
}
export function stationExtent(station: StationDefinition) {
  return colliders(station).extent;
}

/** Match the server impulse during input replay without predicting damage. */
export function resolveStationContact(
  start: Readonly<Vector3>,
  end: Vector3,
  velocity: Vector3,
  hit: { fraction: number; normal: Vector3; velocity: Vector3 },
) {
  end.lerpVectors(start, end, hit.fraction).addScaledVector(hit.normal, 0.02);
  const closing = hit.velocity.dot(hit.normal) - velocity.dot(hit.normal);
  if (closing > 0) velocity.addScaledVector(hit.normal, closing * 1.08);
  return closing;
}

/** Continuous sphere/expanded oriented-box sweep. Clearance queries include initial overlap. */
export function traceStation(
  world: SystemRuntime,
  start: Readonly<Vector3>,
  end: Readonly<Vector3>,
  radius: number,
  dt = 0,
  poseTime: 'start' | 'end' = 'end',
  nearPass?: { readonly stationId?: string; readonly elapsed?: number },
) {
  let hit: {
    fraction: number;
    normal: Vector3;
    stationId: string;
    buildingId?: string;
    velocity: Vector3;
  } | null = null;
  const local = new Vector3(),
    delta = new Vector3(),
    from = new Vector3(),
    boxDelta = new Vector3(),
    normal = new Vector3();
  for (const station of world.definition.stations ?? []) {
    if (nearPass?.stationId && station.id !== nearPass.stationId) continue;
    const data = colliders(station),
      pose = sweepPose(world, station, data);
    local
      .subVectors(start, pose.position)
      .addScaledVector(pose.velocity, (poseTime === 'end' ? dt : 0) - (nearPass?.elapsed ?? 0))
      .applyQuaternion(pose.inverse);
    delta.subVectors(end, start).addScaledVector(pose.velocity, -dt).applyQuaternion(pose.inverse);
    if (
      sweepSphere(local.x, local.y, local.z, delta.x, delta.y, delta.z, data.extent + radius) ===
      null
    )
      continue;
    const minX = Math.min(local.x, local.x + delta.x),
      maxX = Math.max(local.x, local.x + delta.x);
    const minY = Math.min(local.y, local.y + delta.y),
      maxY = Math.max(local.y, local.y + delta.y);
    const minZ = Math.min(local.z, local.z + delta.z),
      maxZ = Math.max(local.z, local.z + delta.z);
    // A unit rotation projects a radius-expanded cube by at most sqrt(3)
    // on each axis. The exact expanded OBB test still decides every hit.
    const pad = Math.sqrt(3) * radius + 2e-6;
    for (const group of data.groups) {
      if (
        minY > group.max.y + pad ||
        maxY < group.min.y - pad ||
        minX > group.max.x + pad ||
        maxX < group.min.x - pad ||
        minZ > group.max.z + pad ||
        maxZ < group.min.z - pad
      )
        continue;
      for (const box of group.boxes) {
        // Bounds include the existing expanded OBB's rotated corner padding, not just a sphere.
        const hx = box.bounds.x + box.padding.x * radius + 1e-6,
          hy = box.bounds.y + box.padding.y * radius + 1e-6,
          hz = box.bounds.z + box.padding.z * radius + 1e-6;
        if (
          minX > box.center.x + hx ||
          maxX < box.center.x - hx ||
          minY > box.center.y + hy ||
          maxY < box.center.y - hy ||
          minZ > box.center.z + hz ||
          maxZ < box.center.z - hz
        )
          continue;
        from.copy(local).sub(box.center).applyQuaternion(box.inverse);
        boxDelta.copy(delta).applyQuaternion(box.inverse);
        const enter = sweepLocalBox(from, boxDelta, box.half, radius, normal, !!nearPass);
        if (enter === null || (hit && enter >= hit.fraction)) continue;
        normal.applyQuaternion(box.rotation).applyQuaternion(pose.orientation);
        hit = {
          fraction: enter,
          normal: normal.clone(),
          stationId: station.id,
          ...(box.buildingId ? { buildingId: box.buildingId } : {}),
          velocity: pose.velocity.clone(),
        };
      }
    }
  }
  return hit;
}

/** Relative segment in box-local metres, shared by fixed and moving station hulls. */
export function sweepLocalBox(
  from: Vector3,
  boxDelta: Vector3,
  half: Vector3,
  radius: number,
  normal: Vector3,
  includeInside = false,
) {
  let enter = 0,
    exit = 1,
    axis = -1,
    sign = 1,
    inside = true,
    nearest = Infinity,
    nearestAxis = 0,
    nearestSign = 1,
    valid = true;
  for (let i = 0; i < 3; i++) {
    const p = i === 0 ? from.x : i === 1 ? from.y : from.z;
    const d = i === 0 ? boxDelta.x : i === 1 ? boxDelta.y : boxDelta.z;
    const h = (i === 0 ? half.x : i === 1 ? half.y : half.z) + radius;
    if (Math.abs(p) > h) inside = false;
    if (h - Math.abs(p) < nearest) {
      nearest = h - Math.abs(p);
      nearestAxis = i;
      nearestSign = Math.sign(p) || 1;
    }
    if (Math.abs(d) < 1e-12) {
      if (Math.abs(p) > h) {
        valid = false;
        break;
      }
      continue;
    }
    const a = (-h - p) / d,
      b = (h - p) / d,
      near = Math.min(a, b),
      far = Math.max(a, b);
    if (near > enter) {
      enter = near;
      axis = i;
      sign = d > 0 ? -1 : 1;
    }
    exit = Math.min(exit, far);
    if (enter > exit) {
      valid = false;
      break;
    }
  }
  if (!valid || enter > 1 || exit < 0 || enter < 0) return null;
  if (inside) {
    axis = nearestAxis;
    sign = nearestSign;
    const motion = axis === 0 ? boxDelta.x : axis === 1 ? boxDelta.y : boxDelta.z;
    if (!includeInside && motion * sign >= -1e-10) return null;
  }
  if (axis < 0) return null;
  normal.set(axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0);
  return enter;
}
