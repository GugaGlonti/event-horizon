import { Vector3 } from '@/engine/math/linear';
import { Contact, sweepCapsule } from '@/engine/physics/capsule';
import type { BoardingLayout } from './boardingLayout';
import { BodySweep, dogs, WalkingPose } from './CharacterController';
import type { DeckAnchor } from './peregrineBoarding';
import { surveyDeckY } from './surveyWorkshop';

type Spot = { x: number; z: number };

// Use the fixed hull and gear for route selection so observers can reconstruct
// the same run from the anchor. The full body, scenery and support checks in
// ShipBoarding still govern whether the chosen path can actually be played.
export function boardingRun(layout: BoardingLayout, anchor: DeckAnchor, launch: Spot) {
  const low = layout.hull.filter(
    ({ center, half }) => center.y - half.y < surveyDeckY + dogs['crew-pilot'].height,
  );
  const hit = new Contact();
  const start = new Vector3();
  const delta = new Vector3();
  const clear = (a: Spot, b: Spot, radius: number) => {
    start.set(a.x, surveyDeckY + 0.46, a.z);
    delta.set(b.x - a.x, 0, b.z - a.z);
    hit.reset();
    for (const part of low) {
      sweepCapsule(start, delta, radius, 0.46, part, hit);
      if (hit.time < 1) return false;
    }
    return true;
  };
  // Back or sidestep clear of a nearby leg before pivoting. Keep the
  // original heading until the muzzle has room to swing in either direction.
  let from: Spot = anchor;
  if (!clear(anchor, anchor, 0.65)) {
    const pose = new WalkingPose();
    pose.position.set(anchor.x, surveyDeckY, anchor.z);
    pose.yaw = anchor.yaw;
    const body = new BodySweep();
    let best = Infinity;
    for (let i = 0; i < 16; i++) {
      const angle = anchor.yaw + (i * Math.PI) / 8;
      for (const d of [0.35, 0.56, 0.85, 1.14, 1.38]) {
        const x = anchor.x - Math.sin(angle) * d,
          z = anchor.z - Math.cos(angle) * d;
        const step = { x, z };
        const cost = d * 1.35 + Math.hypot(x - launch.x, z - launch.z);
        if (cost >= best || !clear(step, step, 0.65)) continue;
        if (body.sweep(dogs['crew-pilot'], layout.hull, pose, x, surveyDeckY, z, anchor.yaw, 0))
          continue;
        from = step;
        best = cost;
      }
    }
  }
  const pivot = from === anchor ? null : from;
  if (clear(from, launch, 0.29)) return { pivot, steps: [launch] };

  // At most four corners per low hull box. A turn needs room for the muzzle
  // as well as the shoulders. High bridges and spars are passable underneath.
  const nodes = [from, launch];
  for (const { center, half } of low) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const corner = { x: center.x + sx * (half.x + 0.74), z: center.z + sz * (half.z + 0.74) };
        if (clear(corner, corner, 0.65)) nodes.push(corner);
      }
  }
  const cost = nodes.map(() => Infinity);
  const previous = new Map<Spot, Spot>();
  const visited = new Set<Spot>();
  cost[0] = 0;
  while (visited.size < nodes.length) {
    let best = Infinity;
    let next: Spot | undefined;
    for (const [i, node] of nodes.entries()) {
      if (!visited.has(node) && (cost[i] ?? Infinity) < best) {
        next = node;
        best = cost[i] ?? Infinity;
      }
    }
    if (!next || next === launch) break;
    visited.add(next);
    for (const [i, node] of nodes.entries()) {
      const d = best + Math.hypot(node.x - next.x, node.z - next.z) + 0.55;
      if (visited.has(node) || d >= (cost[i] ?? Infinity) || !clear(next, node, 0.29)) continue;
      cost[i] = d;
      previous.set(node, next);
    }
  }
  const steps = [launch];
  for (let at = previous.get(launch); at && at !== from; at = previous.get(at)) steps.unshift(at);
  return { pivot, steps };
}
