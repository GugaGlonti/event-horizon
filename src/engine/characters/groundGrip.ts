import { MathUtils, type Vector3 } from '@/engine/math/linear';
import { stances } from './animalTraversal';
import type { WalkingPose } from './CharacterController';
import { type Deck, supportAt, treadHeight } from './deck';

// Metres in the walking frame. Reach and height describe the neutral contact,
// not a camera offset. Hands stay below the line of sight. Jaw contacts pivot
// about the head. No animated transforms enter a collision or shot query.
export const grips = {
  pilot: { height: 0.565, reach: 0.53, pivot: 0.215, side: 0, size: 1 },
  latch: { height: 0.655, reach: 0.66, pivot: 0.3, side: 0, size: 1 },
  inkwell: { height: 0.685, reach: 0.648, pivot: 0.306, side: 0, size: 1 },
  gravel: { height: 1.28, reach: 0.655, pivot: 0, side: 0.132, size: 1.12 },
  bramble: { height: 0.745, reach: 0.835, pivot: 0, side: 0.126, size: 1 },
  crowbar: { height: 0.682, reach: 0.409, pivot: 0.303, side: 0, size: 0.87 },
  silt: { height: 0.535, reach: 1.122, pivot: 0.592, side: 0, size: 1 },
  cowl: { height: 0.577, reach: 0.426, pivot: 0.265, side: 0, size: 0.8 },
} as const;
export type Grip = keyof typeof grips;

export function gripSocket(out: Vector3, pose: WalkingPose, scale: number, id: Grip) {
  const grip = grips[id];
  const pitch = Math.min(
    -pose.barrelFloor,
    pose.aiming ? MathUtils.clamp(pose.pitch + 0.105, -0.5, 0.55) : 0.13,
  );
  // The flying raven extends its neck and tucks its feet. Keep the beak
  // level with the sight while the body rolls underneath it.
  if (id === 'crowbar' && pose.airborneHeight > 0) {
    const lift = Math.min(1, pose.airborneHeight / 1.6);
    const neck = 0.106 + lift * 0.105;
    const yaw = pose.aiming ? pose.orbit : pose.yaw;
    const reach = grip.pivot * Math.cos(pitch);
    return out
      .set(
        -Math.sin(pose.yaw) * neck - Math.sin(yaw) * reach,
        grip.height + lift * 0.096 - grip.pivot * Math.sin(pitch) + neck * Math.sin(pose.incline),
        -Math.cos(pose.yaw) * neck - Math.cos(yaw) * reach,
      )
      .add(pose.position);
  }
  const fit = id === 'pilot' ? scale : 1;
  const fitLow = id !== 'pilot' && pose.crouch ? stances[id] : undefined;
  const lean = fitLow ? fitLow.bend * pose.crouch : 0;
  const forward = fitLow?.lever ?? 0;
  const shift = forward * Math.sin(lean);
  const lower = fitLow ? fitLow.drop * pose.crouch + forward * (1 - Math.cos(lean)) : 0;
  const reach = (grip.reach + shift + grip.pivot * (Math.cos(pitch) - 1)) * fit;
  const drop = id === 'pilot' ? 0.21 : grip.pivot;
  const rise = id === 'pilot' ? 0.48 : grip.reach - grip.pivot;
  const s = Math.sin(pose.yaw),
    c = Math.cos(pose.yaw);
  return out
    .set(
      c * grip.side - s * reach,
      (grip.height - lower - drop * Math.sin(pitch) + rise * Math.sin(pose.incline)) * fit,
      -s * grip.side - c * reach,
    )
    .add(pose.position);
}

// Check both the fore-end and the muzzle. A crocodile's barrel can meet
// the ramp well before its feet, even when the spine is still level.
export function clearTreads(
  deck: Deck,
  pose: WalkingPose,
  id: Grip,
  barrel: number,
  scratch: Vector3,
  scale: number,
  dt: number,
  deepCell: boolean,
) {
  const previous = pose.barrelFloor;
  pose.barrelFloor = -Math.PI / 2;
  if (!barrel || pose.airborneHeight || (id === 'pilot' && pose.aiming)) return;
  const size = id === 'pilot' ? scale : grips[id].size;
  const pivot = id === 'pilot' ? 0.21 * scale : grips[id].pivot;
  const pitch = pose.aiming ? MathUtils.clamp(pose.pitch + 0.105, -0.5, 0.55) : 0.13;
  gripSocket(scratch, pose, scale, id);
  const height = scratch.y + pivot * Math.sin(pitch);
  const sin = Math.sin(pose.yaw),
    cos = Math.cos(pose.yaw);
  let required = -0.55;
  for (let i = 1; i <= 3; i++) {
    // The Wasp's angled cell extends past one third of its short barrel.
    // Sample the forward lip before the character steps onto rising ground.
    const cell = deepCell && i === 1;
    const length = (cell ? Math.max(0.2, barrel / 3) : (barrel * i) / 3) * size;
    const x = scratch.x - length * sin,
      z = scratch.z - length * cos;
    const tread = supportAt(deck, x, z, pose.position.y);
    if (!tread) continue;
    // At the first probe an extended cell hangs 17 cm below the bore.
    // Allow a further 7 cm for jaw motion and the return from a low crawl.
    const clearance = cell ? Math.max(0.16, 0.24 * size) : 0.16;
    const rise = treadHeight(tread, z, x) + clearance - height;
    required = Math.max(required, Math.asin(MathUtils.clamp(rise / (pivot + length), -0.95, 0.85)));
  }
  pose.barrelFloor = Math.max(previous - 1.44 * dt, required);
}
