import { type Object3D, Quaternion, Vector3, type WebGLRenderTarget } from 'three';
import { box } from '@/engine/characters/boardingLayout';
import type { Role, Scene, SceneCue } from '@/engine/fleet/story/cinematic';
import { type Box, Contact, sweepCapsule } from '@/engine/physics/capsule';

type Pose = Extract<SceneCue, { kind: 'pose' }>;
type Grip = Extract<SceneCue, { kind: 'attach' | 'release' }>;
type Shot = Scene['shots'][number];
export type Binding = {
  root: Object3D;
  bones: string[];
  clips: string[];
  restore: () => void;
  look: (pose: Pose, gain: number) => void;
};
export function bindRig(root: Object3D, clips: readonly { name: string }[]): Binding {
  const bones: string[] = [];
  root.traverse((part) => {
    if (part.type === 'Bone') bones.push(part.name);
  });
  const joints = ['Head', 'EyeL', 'EyeR'].flatMap((name) => {
    const bone = root.getObjectByName(name);
    return bone ? [{ bone, saved: new Quaternion(), head: name === 'Head' }] : [];
  });
  let applied = false;
  return {
    root,
    bones,
    clips: clips.map((c) => c.name),
    restore() {
      if (applied) for (const joint of joints) joint.bone.quaternion.copy(joint.saved);
      applied = false;
    },
    look(pose, gain) {
      for (const { bone, head, saved } of joints) {
        saved.copy(bone.quaternion);
        if (head) {
          if (pose.role === 'pilot') bone.rotation.x += pose.pitch * gain;
        } else bone.rotation.x += (pose.look === 'relay' ? -0.13 : 0.035) * gain;
      }
      applied = true;
    },
  };
}

const lerp = (a: number, b: number, t: number) => (t === 1 ? b : a + (b - a) * t);
const ease = (t: number) => t * t * (3 - 2 * t);
const axes = ['x', 'y', 'z'] as const;
export class SceneView {
  targetBuffer: WebGLRenderTarget | undefined;
  readonly mark = new Vector3();
  blocking: Scene['blocking'];
  readonly eye = new Vector3();
  readonly target = new Vector3();
  readonly prop = new Vector3();
  private readonly anchor = new Vector3();
  private readonly velocity = new Vector3();
  private readonly local = new Vector3();
  readonly pose: Partial<Record<Role, Pose>> = {};
  readonly rigs: Partial<Record<Role, Binding>> = {};
  grip: Grip | undefined;
  power = 0;
  dust = false;
  fov = 51;
  focus = 1;
  exposure = 1;
  shot = '';
  reduced = false;
  blending = false;
  apply(cue: SceneCue) {
    switch (cue.kind) {
      case 'pose':
        this.pose[cue.role] = cue;
        break;
      case 'light':
        this.power = cue.power;
        this.dust = cue.dust;
        break;
      case 'attach':
        this.grip = cue;
        break;
      case 'release':
        this.grip = cue;
        this.prop.fromArray(cue.position).add(this.mark);
        this.velocity.fromArray(cue.velocity);
        break;
    }
  }
  // The spent cell is cosmetic and confined to this shot. Never spawn a combat body.
  step() {
    if (this.grip?.kind !== 'release') return;
    this.velocity.y -= 9.81 / 120;
    this.prop.addScaledVector(this.velocity, 1 / 120);
    const floor = this.mark.y + 0.052;
    if (this.prop.y <= floor) {
      this.prop.y = floor;
      this.velocity.multiplyScalar(0.65);
      this.velocity.y = this.velocity.y < -0.22 ? -0.51 * this.velocity.y : 0;
    }
  }
  // Resolve animated joints before applying the common moving berth transform.
  private bone(role: Role, name: string, out: Vector3) {
    const root = this.rigs[role]?.root;
    let node = root?.getObjectByName(name);
    if (!root || !node) return out.copy(this.mark);
    out.set(0, 0, 0);
    const frame = root.parent?.parent;
    while (node && node !== frame) {
      out.multiply(node.scale).applyQuaternion(node.quaternion).add(node.position);
      node = node.parent ?? undefined;
    }
    return out;
  }
  private sample(shot: Shot, t: number, weight: number, cutTime: number) {
    const anchor =
      shot.anchor === 'mark' ? this.mark : this.bone('socket', shot.anchor, this.anchor);
    const shake = this.reduced ? 0 : shot.shake * Math.max(0, 1 - cutTime / 40);
    for (const [i, axis] of axes.entries()) {
      const start = shot.eye[i] ?? 0;
      this.eye[axis] = lerp(
        this.eye[axis],
        anchor[axis] +
          lerp(start, shot.end[i] ?? start, t) +
          shake * Math.sin((i + 1) * cutTime * 0.58),
        weight,
      );
      this.target[axis] = lerp(this.target[axis], anchor[axis] + (shot.target[i] ?? 0), weight);
    }
    this.fov = lerp(this.fov, lerp(shot.lens[0], shot.endLens[0], t), weight);
    this.focus = lerp(this.focus, lerp(shot.lens[1], shot.endLens[1], t), weight);
    this.exposure = lerp(this.exposure, lerp(shot.lens[2], shot.endLens[2], t), weight);
  }
  sampleAt(scene: Scene, time: number, reduced: boolean) {
    this.blocking = scene.blocking;
    const wasReduced = this.reduced;
    this.reduced = reduced;
    const shots = scene.shots;
    let i = 0;
    while (i + 1 < shots.length && (shots[i + 1]?.at ?? Infinity) <= time) i++;
    const shot = shots[i];
    if (!shot) return;
    const elapsed = time - shot.at;
    const length = (shots[i + 1]?.at ?? scene.exit.at) - shot.at;
    const steady = reduced && wasReduced && this.shot === shot.id;
    this.shot = shot.id;
    const prior = shots[i - 1];
    const blending = !reduced && prior && elapsed < shot.blend;
    this.blending = !!blending;
    if (blending) this.sample(prior, 1, 1, 100);
    if (!steady)
      this.sample(
        shot,
        reduced ? 0.5 : ease(elapsed / length),
        blending ? ease(elapsed / shot.blend) : 1,
        elapsed,
      );
    const grip = this.grip;
    if (grip?.kind === 'attach')
      this.bone(grip.role, grip.bone, this.prop).add(this.local.fromArray(grip.offset));
  }
  clear() {
    this.rigs.pilot?.restore();
    this.rigs.socket?.restore();
    this.blocking = undefined;
    this.grip = undefined;
    this.dust = false;
    this.power = 0;
    delete this.pose.socket;
    delete this.pose.pilot;
    this.shot = '';
    this.blending = false;
    this.fov = 51;
    this.exposure = 1;
    this.focus = 1;
    this.prop.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
  }
}

// Validate the ejection before playback. Attached parts deliberately touch the
// rig. Once free they must clear the crew and room until they settle or cut.
export function checkRelease(
  scene: Scene,
  mark: Vector3,
  player: { x: number; z: number },
  room: readonly Box[],
) {
  const v = new SceneView(),
    from = new Vector3(),
    delta = new Vector3(),
    hit = new Contact();
  v.mark.copy(mark);
  const obstacles = room.filter(
    ({ center, half }) =>
      Math.hypot(center.x - mark.x, center.z - mark.z) <= 3 + Math.hypot(half.x, half.z),
  );
  obstacles.push(
    box(player.x + (scene.blocking?.pilot ?? 0), mark.y + 0.42, player.z, 1.12, 0.84, 1.12),
  );
  for (const cue of scene.cues) {
    if (cue.kind !== 'release') continue;
    const until = scene.cues.find((c) => c.kind === 'attach' && c.at > cue.at)?.at ?? scene.exit.at;
    v.apply(cue);
    for (let time = cue.at; time < until; time++) {
      from.copy(v.prop);
      v.step();
      delta.subVectors(v.prop, from);
      hit.reset();
      for (const solid of obstacles) sweepCapsule(from, delta, 0.085, 0, solid, hit);
      if (hit.time < 1) throw Error(`${cue.id} hits a crew or deck obstacle at tick ${time}`);
      if (delta.lengthSq() < 1e-14) break;
    }
  }
}
