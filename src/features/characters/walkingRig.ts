import {
  AnimationClip,
  AnimationMixer,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  SkinnedMesh,
  Vector3,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { jumpImpulse, runWeight, type WalkingPose } from '@/engine/characters/CharacterController';
import { type Deck, supportAt, treadHeight } from '@/engine/characters/deck';
import type { AccessPose } from '@/engine/characters/peregrineBoarding';
import { renderDiagnostics } from '@/engine/rendering/renderDiagnostics';
import { lightSurface, type SurfaceLight } from '@/engine/rendering/surfaceLighting';
import { poseTransition } from '@/features/assets/poseTransition';
import type { LoadedProductionAsset } from '@/features/assets/useProductionAsset';
import { boardingMotion } from './boardingMotion';
import { pilotClips } from './crewBindings';
import { type Appearance, dressPilot, readAppearance } from './pilotAppearance';
import { clipFor } from './studyClip';

function node(scene: Object3D, name: string) {
  const part = scene.getObjectByName(name);
  if (!part) throw new Error(`Missing canine joint ${name}`);
  return part;
}
const axis = new Vector3(1, 0, 0);
const lateralAxis = new Vector3(0, 1, 0);
const turnArc = Math.PI / 5;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const approach = (value: number, target: number, step: number) =>
  value + Math.max(-step, Math.min(step, target - value));

const angle = (v: Vector3) => Math.atan2(v.y, -v.z);

// Match crew.py's sagittal joint solver. Keep the authored swing and ankle
// direction, but plant the support paw on the actual tread under it.
function leg(scene: Object3D, fore: boolean, side: string) {
  const upper = node(scene, (fore ? 'Shoulder' : 'Hip') + side);
  const lower = node(scene, (fore ? 'Elbow' : 'Stifle') + side);
  const ankle = node(scene, (fore ? 'Carpus' : 'Hock') + side);
  const pad = node(scene, (fore ? 'ForePaw' : 'HindPaw') + side);
  const u = lower.position.length(),
    v = ankle.position.length();
  const a = angle(lower.position),
    b = angle(ankle.position);
  const joints = [upper, lower, ankle, pad];
  const saved = joints.map((j) => j.quaternion.clone());
  const point = new Vector3();
  const inverse = new Quaternion();
  const swing = new Quaternion();
  const socketRest = upper.position.clone();
  const lead = fore === (side === 'L');
  const pelvis = node(scene, 'Seat');
  const spine = node(scene, 'Spine');
  const origin = new Vector3();
  const link = new Vector3();
  const frame = new Quaternion();
  const wrist = new Quaternion();
  const blender = new Quaternion().setFromAxisAngle(axis, Math.PI / 2);

  return {
    restore() {
      upper.position.copy(socketRest);
      for (let i = 0; i < joints.length; i++) {
        const q = saved[i];
        if (q) joints[i]?.quaternion.copy(q);
      }
    },
    capture() {
      socketRest.copy(upper.position);
      for (let i = 0; i < joints.length; i++) {
        const joint = joints[i];
        if (joint) saved[i]?.copy(joint.quaternion);
      }
    },
    reach(phase: number) {
      // One paw reaches the lip first. Unfold the other elbow a fraction
      // later and trail the hind legs through the push-off.
      if (phase <= 0 || phase >= 1) return;
      const u = clamp((phase - (lead ? 0.18 : 0.25)) / (lead ? 0.82 : 0.75));
      const extend = Math.sin(Math.PI * u) ** 2;
      if (fore) {
        upper.rotateX(0.39 * extend);
        lower.rotateX(-0.16 * extend);
        ankle.rotateX(-0.2 * extend);
        pad.rotateX(0.19 * extend);
      } else {
        const push = Math.sin(Math.PI * Math.min(1, phase * 1.65)) ** 2;
        upper.rotateX(-0.27 * push);
        lower.rotateX(0.17 * push);
        ankle.rotateX(0.12 * push);
      }
    },
    plant(
      deck: Deck,
      pose: WalkingPose,
      scale: number,
      instanceScale: number,
      tilt: Quaternion,
      bodyY: number,
      pivot: number,
      turn: number,
    ) {
      this.capture();
      // Work in the rig's own frame. The animated spine and sliding sockets
      // now move independently, including while blending walk and gallop.
      frame.copy(blender).multiply(pelvis.quaternion);
      origin.set(pelvis.position.x, -pelvis.position.z, pelvis.position.y);
      if (fore) {
        origin.add(link.copy(spine.position).applyQuaternion(frame));
        frame.multiply(spine.quaternion);
      }
      origin.add(link.copy(upper.position).applyQuaternion(frame));
      wrist.copy(frame).multiply(upper.quaternion);
      point.copy(lower.position).applyQuaternion(wrist).add(origin);
      wrist.multiply(lower.quaternion);
      point.add(link.copy(ankle.position).applyQuaternion(wrist));
      wrist.multiply(ankle.quaternion);
      point.add(link.copy(pad.position).applyQuaternion(wrist));
      const forward = point.y,
        y = point.z;
      // During a pivot each diagonal supports the body for half the cycle.
      // Undo the yaw since mid-stance, then sweep to the next print in the air.
      const phase = (pivot + (lead ? 0.5 : 0)) % 1;
      const t = Math.max(0, phase * 2 - 1);
      const yaw = (0.25 - phase + t * t * (3 - 2 * t)) * turnArc * turn;
      const x = point.x;
      point.set(
        x * Math.cos(yaw) - forward * Math.sin(yaw),
        y,
        -forward * Math.cos(yaw) - x * Math.sin(yaw),
      );
      point.multiplyScalar(instanceScale).applyQuaternion(tilt).add(pose.position);
      const patch = supportAt(deck, point.x, point.z);
      if (!patch) return;
      const rise = Math.max(0, y - 0.04 * scale);
      // Correct along deck up, not the tilted spine. In particular a stair
      // must not push the planted foot backwards when the body pitches up.
      let floor = treadHeight(patch, point.z, point.x);
      // Let the toes lead over a stair edge before the pad centre crosses.
      // Only authored decks have risers. Loaded pads stay on their own step.
      if (!deck.sample && rise > 0.001 * scale && pose.speed > 0) {
        const toe = 0.08 * scale * instanceScale;
        const z = point.z - Math.cos(pose.yaw) * toe;
        const ahead = supportAt(deck, point.x - Math.sin(pose.yaw) * toe, z);
        if (ahead && ahead !== patch) {
          const step = treadHeight(ahead, z, point.x - Math.sin(pose.yaw) * toe) - floor;
          if (step > 0 && step <= 0.13 * scale * instanceScale) {
            const dx = Math.max(0, Math.abs(point.x - ahead.x) - ahead.width / 2);
            const dz = Math.max(0, Math.abs(point.z - ahead.z) - ahead.depth / 2);
            const overlap = clamp(1 - Math.hypot(dx, dz) / toe);
            floor += step * overlap * ease(clamp(rise / (0.015 * scale)));
          }
        }
      }
      const contact = floor + 0.04 * scale * instanceScale + pose.position.y - bodyY;
      // A swinging paw already clear of a riser needn't climb it twice.
      // Keep full support near stance and never aim below the new tread.
      const support = 1 - ease(clamp(rise / (0.08 * scale)));
      const correction = Math.max(
        contact - point.y,
        (contact + rise * instanceScale - point.y) * support,
      );
      point.y += Math.max(-0.13, Math.min(0.13, correction));
      point
        .sub(pose.position)
        .divideScalar(instanceScale)
        .applyQuaternion(inverse.copy(tilt).invert());
      const goalY = -point.z - origin.y - link.y;
      const lateral = point.x - origin.x - link.x;
      let down = origin.z + link.z - point.y;
      // Let the shoulder drop if the body is already over the next stair.
      const reach = Math.sqrt(Math.max(0, (u + v) ** 2 - lateral * lateral - goalY * goalY));
      const drop = Math.min((0.064 * scale) / instanceScale, Math.max(0, down - reach));
      frame.invert();
      if (drop > 0) upper.position.add(link.set(0, 0, -drop).applyQuaternion(frame));
      down -= drop;
      const goalZ = -Math.hypot(down, lateral);
      swing.setFromAxisAngle(lateralAxis, -Math.atan2(lateral, down));
      const cosine = (goalY * goalY + goalZ * goalZ - u * u - v * v) / (2 * u * v);
      const joint = (fore ? 1 : -1) * Math.acos(Math.max(-1, Math.min(1, cosine)));
      const first =
        Math.atan2(goalY, -goalZ) - Math.atan2(v * Math.sin(joint), u + v * Math.cos(joint));
      const second = first + joint - b;
      upper.quaternion
        .setFromAxisAngle(axis, first - a)
        .premultiply(swing)
        .premultiply(frame);
      lower.quaternion.setFromAxisAngle(axis, second - first + a);
      // Cancel the lateral swing before restoring the authored wrist pitch.
      ankle.quaternion.setFromAxisAngle(axis, -second).multiply(swing.invert()).multiply(wrist);
      const pitch = Math.atan(patch.grade * Math.cos(pose.yaw));
      pad.rotateX((pitch - pose.incline) * (1 - clamp((rise * 24) / scale)));
    },
  };
}

export function lightCoat(scene: Object3D, light?: SurfaceLight | null) {
  // The standalone character studio still supplies its own exhibition lighting.
  const materials: MeshStandardMaterial[] = [];
  scene.traverse((part) => {
    if (!(part instanceof SkinnedMesh) || !(part.material instanceof MeshStandardMaterial)) return;
    const coat = part.material.clone();
    coat.onBeforeCompile = (shader) => {
      if (light) return lightSurface(shader, light);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight += diffuseColor.rgb * 0.32;\n#include <opaque_fragment>',
      );
    };
    materials.push(coat);
    part.material = coat;
  });
  return materials;
}

// Only change the affected tracks on this actor. The shared lab clips retain
// the full jump arc and the authored left turn.
function locomotionClip(source: AnimationClip, mirror: boolean) {
  const leap = source.name === 'Jump';
  if (!leap && !mirror) return source;
  const tracks = source.tracks.map((track) => {
    if (leap && track.name === 'Seat.position') {
      // Remove the preview arc before mixing, preserving the crouch after
      // touchdown and the outgoing stride's vertical motion at takeoff.
      const copy = track.clone();
      for (let i = 0; i < copy.times.length; i++) {
        if ((copy.times[i] ?? 0) > source.duration * touchdown + 1e-6) break;
        copy.values[i * 3 + 1] = track.values[1] ?? 0;
      }
      return copy;
    }
    if (mirror && /^(Head|Tail0|Tail1)\.quaternion$/.test(track.name)) {
      // Reflect the turn's gaze and counterbalance, never the underlying idle.
      const copy = track.clone();
      for (let i = 0; i < copy.values.length; i += 4) {
        copy.values[i + 1] = -(track.values[i + 1] ?? 0);
        copy.values[i + 2] = -(track.values[i + 2] ?? 0);
      }
      return copy;
    }
    return track;
  });
  return new AnimationClip(source.name, source.duration, tracks);
}

// The controller already supplies vertical travel. Sample just the airborne
// section during flight and the compression after contact.
const launch = 0.22;
const touchdown = 81 / 120;
const airbornePhase = (u: number) => launch + (touchdown - launch) * u;

export function walkingRig(
  asset: LoadedProductionAsset,
  deck: Deck,
  scale: number,
  hangarFill = false,
  look: Appearance | null = asset.entry.id === 'crew-pilot' ? readAppearance() : null,
  light?: SurfaceLight | null,
  // Baked proportions stay in rig space. A uniformly fitted pilot also scales
  // its distance and contact probes when crossing the deck boundary.
  instanceScale = 1,
) {
  const scene = clone(asset.gltf.scene);
  const release = look ? dressPilot(scene, look) : null;
  const mixer = new AnimationMixer(scene);
  const action = (name: string, mirror = false) => {
    const clip = clipFor(asset, name);
    if (!clip) throw new Error(`Missing gait ${name}`);
    const value = mixer.clipAction(locomotionClip(clip, mirror)).play();
    value.paused = true;
    return value;
  };
  const [controlsClip, walkClip, runClip, jumpClip, idleClip, turnClip, stopClip, sitClip] =
    pilotClips;
  const controls = action(controlsClip),
    walk = action(walkClip),
    run = action(runClip),
    jump = action(jumpClip),
    idle = action(idleClip),
    left = action(turnClip),
    right = action(turnClip, true),
    stop = action(stopClip);
  const sit = deck.layout && asset.entry.id === 'crew-pilot' ? action(sitClip) : null;
  if (sit) sit.weight = 0;
  const legs = [
    leg(scene, true, 'L'),
    leg(scene, true, 'R'),
    leg(scene, false, 'L'),
    leg(scene, false, 'R'),
  ];
  const materials = hangarFill ? lightCoat(scene, light) : [];
  const motion = sit ? boardingMotion(scene) : null;
  const climb = sit ? action('Climb') : null;
  if (climb) climb.weight = 0;
  const strideScale = scale * instanceScale;
  const impulse = jumpImpulse(strideScale);
  const handoff = poseTransition(scene);
  let riding: boolean | undefined;
  let rideTime = 0;
  let pivot = 0;
  let stopped = -1;
  let moving = false;
  let turnWeight = 0;
  let stride = 0;
  let gallop = 0;
  let leap = 0;
  let flight = 0;
  let shortJump = false;
  let recovering = false;
  let time = 0;
  return {
    scene,
    ride(pose: AccessPose, clock: number) {
      // Access time counts backwards when boarding and stops when paused.
      const dt = riding ? Math.abs(pose.time - rideTime) : 0;
      if (riding === false) handoff.start(0.16);
      rideTime = pose.time;
      riding = true;
      handoff.restore();
      motion?.restore();
      for (const limb of legs) limb.restore();
      controls.weight = pose.controls;
      controls.time = clock % controls.getClip().duration;
      if (sit) {
        sit.time = pose.sit * (sit.getClip().duration - 0.0001);
        sit.weight = 0.75 * Math.sin(Math.PI * pose.sit);
        controls.weight *= 1 - sit.weight;
      }
      const free = 1 - controls.weight - (sit?.weight ?? 0);
      jump.weight = free * Math.max(pose.leap, pose.coil);
      jump.time =
        jump.getClip().duration *
        (pose.flight <= 1
          ? airbornePhase(pose.flight)
          : touchdown + (pose.flight - 1) * (1 - touchdown));
      if (pose.coil > pose.leap)
        jump.time = jump.getClip().duration * (touchdown + (1 - touchdown) * 0.5);
      const grounded = free - jump.weight;
      const movingWeight = grounded * pose.stride;
      if (climb) {
        climb.time = climb.getClip().duration * (pose.travel % 1);
        climb.weight = pose.climb ? movingWeight : 0;
      }
      run.weight = motion && !pose.climb ? movingWeight : 0;
      walk.weight = movingWeight - run.weight - (climb?.weight ?? 0);
      const turning = (grounded - movingWeight) * ease(clamp(Math.abs(pose.turn) / 4));
      left.weight = pose.turn > 0 ? turning : 0;
      right.weight = pose.turn < 0 ? turning : 0;
      left.time = right.time = left.getClip().duration * (Math.abs(pose.yaw / turnArc) % 1);
      idle.weight = grounded - movingWeight - turning;
      walk.time = walk.getClip().duration * (pose.travel % 1);
      run.time = run.getClip().duration * (pose.travel % 1);
      idle.time = stop.weight = 0;
      moving = false;
      recovering = shortJump = false;
      stopped = -1;
      time = pivot = turnWeight = stride = gallop = leap = flight = 0;
      mixer.update(0);
      motion?.apply(pose);
      for (const limb of legs) {
        limb.capture();
        limb.reach(pose.flight);
      }
      handoff.apply(dt);
    },
    update(
      pose: WalkingPose,
      tilt: Quaternion,
      reduced: boolean,
      bodyY = pose.position.y,
      floating = false,
      drifting = false,
      idleTime?: number,
    ) {
      const profile = import.meta.env.DEV ? renderDiagnostics.profile : null;
      const start = profile ? performance.now() : 0;
      const airborne = pose.airborneHeight > 0;
      // A fresh jump or interaction can interrupt the landing crouch.
      if (riding) handoff.start(0.16);
      else if (recovering && (airborne || (!pose.landing && leap > 0.1))) handoff.start(0.08);
      recovering = !airborne && pose.landing > 0;
      riding = false;
      handoff.restore();
      motion?.restore();
      controls.weight = 0;
      if (sit) sit.weight = 0;
      if (climb) climb.weight = 0;
      const dt = Math.max(0, pose.time - time);
      time = pose.time;
      for (const limb of legs) limb.restore();
      const speed = pose.speed / strideScale;
      // Phase follows the trajectory. Limit how far the limbs can skip when
      // a ceiling cuts the ascent short or the landing tread changes.
      if (airborne) {
        const jumpGravity = pose.gravity;
        const duration = (2 * impulse) / jumpGravity;
        const v = pose.jumpSpeed;
        const remaining = v + Math.sqrt(v * v + 2 * jumpGravity * pose.airborneHeight);
        const phase =
          v > 0 ? 0.5 - v / (jumpGravity * duration) : 1 - remaining / (jumpGravity * duration);
        // A low lintel can leave too little time to complete the tuck even
        // at double speed. Unfold back toward the matching launch pose.
        if (v <= 0 && flight < 0.5 && 1 - flight > 2 * (1 - phase)) shortJump = true;
        flight = approach(flight, clamp(shortJump ? 1 - phase : phase), (2 * dt) / duration);
      } else {
        flight = 0;
        shortJump = false;
      }
      // Relax into the mid-jump tuck in weightlessness. Keep the walking
      // support probes and stride clock independent of this visual blend.
      const tuck = drifting ? clamp(pose.position.y / (0.25 * strideScale)) * 0.8 : 0;
      leap = approach(leap, airborne ? 1 : Math.max(tuck, pose.landing), dt / 0.11);
      jump.time =
        jump.getClip().duration *
        (drifting
          ? airbornePhase(0.5)
          : airborne
            ? airbornePhase(flight)
            : 1 - (1 - touchdown) * pose.landing);
      jump.weight = ease(leap);

      // Keep both gaits on the same distance clock. The envelopes also bound
      // a hard wall stop or direction change with no simulation deceleration.
      stride = approach(stride, clamp(speed / 0.55), dt / 0.12);
      if (speed > 0.05) gallop = approach(gallop, runWeight(speed), dt / 0.16);
      else if (!stride) gallop = 0;
      if (moving && speed < 0.05 && !airborne) stopped = time;
      moving = speed >= 0.05;
      const elapsed = stopped < 0 ? 1 : time - stopped;
      const braking = ease(clamp(elapsed / 0.1)) * (1 - ease(clamp(elapsed / 0.38)));
      turnWeight = approach(turnWeight, Math.max(-1, Math.min(1, pose.turn / 4)), dt / 0.14);

      const ground = 1 - jump.weight;
      const weight = ground * ease(stride);
      const turning = (ground - weight) * ease(Math.abs(turnWeight));
      run.weight = weight * gallop;
      walk.weight = weight - run.weight;
      left.weight = turnWeight > 0 ? turning : 0;
      right.weight = turnWeight < 0 ? turning : 0;
      stop.weight = (ground - weight - turning) * braking;
      idle.weight = ground - weight - turning - stop.weight;
      walk.time = walk.getClip().duration * (pose.travel % 1);
      run.time = run.getClip().duration * (pose.travel % 1);
      idle.time = reduced ? 0 : (idleTime ?? time) % idle.getClip().duration;
      // Count pivot steps by angle, including turns at zero velocity.
      pivot = (pivot + (Math.abs(pose.turn) * Math.min(dt, 0.1)) / turnArc) % 1;
      left.time = right.time = left.getClip().duration * pivot;
      stop.time = stop.getClip().duration * (0.34 + 0.66 * clamp(elapsed / 0.38));
      mixer.update(0);
      if (floating || airborne) {
        for (const limb of legs) limb.capture();
      } else
        for (const limb of legs)
          limb.plant(
            deck,
            pose,
            scale,
            instanceScale,
            tilt,
            bodyY,
            pivot,
            left.weight - right.weight,
          );
      handoff.apply(dt);
      profile?.time('animation', performance.now() - start);
    },
    dispose() {
      release?.();
      for (const coat of materials) coat.dispose();
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      scene.traverse((child) => {
        if (child instanceof SkinnedMesh) child.skeleton.dispose();
      });
    },
  };
}
