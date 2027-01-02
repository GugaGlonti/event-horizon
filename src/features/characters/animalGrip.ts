import { MathUtils, type SkinnedMesh, Vector3 } from 'three';

export type GripFit = {
  joints: RegExp;
  side: (point: Vector3, index: number) => number;
  pose: (point: Vector3, index: number, side: number) => number;
};

function landmark(skin: SkinnedMesh, name: string) {
  const index = skin.skeleton.bones.findIndex((bone) => bone.name === name);
  const inverse = skin.skeleton.boneInverses[index];
  if (!inverse) throw new Error(`Missing pilot joint ${name}`);
  return new Vector3().setFromMatrixPosition(inverse.clone().invert());
}

// PawRest puts local X along the shaft, Y normal to the near face and
// Z across the face. The same transform works on either mirrored control.
function wrap(v: Vector3, radius: number, height: number, angle: number, depth: number) {
  const r = radius + Math.max(0, depth);
  v.set(height, r * Math.cos(angle) - radius, r * Math.sin(angle));
}

export function animalGrip(skin: SkinnedMesh, radius: number): GripFit | undefined {
  const has = (name: string) => !!skin.skeleton.getBoneByName(name);
  if (has('Coil0')) return coilGrip(skin, radius);
  const side = (v: Vector3) => (v.x < 0 ? 0 : 1);
  if (has('ForeFlipperL')) {
    const size = landmark(skin, 'ForeFlipperL').y / 0.157;
    // Lay the broad leading edge across the shaft. Only the flexible
    // distal paddle folds around it, leaving the shoulder free to trail.
    return {
      joints: /^ForeFlipper[LR]$/,
      side,
      pose(v, _, hand) {
        const sign = hand ? 1 : -1;
        const t = (Math.abs(v.x) / size - 0.128) / 0.365;
        const u = MathUtils.clamp(t, 0, 1);
        const mid = 0.157 - 0.148 * u ** 0.68;
        const depth = (v.y / size - mid + 0.005 + 0.022 * (1 - u)) * 0.69;
        const height = sign * (v.z / size + 0.162 + u * (0.124 - 0.184 * u)) * 0.56;
        const arm = MathUtils.smoothstep(0.55 - t, 0, 0.55);
        wrap(
          v,
          radius,
          height - sign * arm * 0.109,
          0.85 - 4.65 * Math.max(0, t - 0.39),
          depth + arm * 0.22,
        );
        return arm;
      },
    };
  }
  const bird = has('Talon1L');
  const reptile = has('ForeLowerL');
  if (!bird && !has('ForePawLToe4')) return;
  const bear = !bird && !reptile;
  const wrist = landmark(skin, bird ? 'FootR' : 'ForePawR');
  const size = wrist.y / (bird ? 0.023 : bear ? 0.68 : 0.028);
  const scale = (bear ? 0.45 : bird ? 1.07 : 0.99) / size;
  const sole = bear ? wrist.y - size * 0.113 : 0;
  return {
    joints: bird
      ? /^(Foot|Ankle)[LR]$/
      : bear
        ? /^(ForePaw|Elbow)[LR]$/
        : /^(ForePaw|ForeLower)[LR]$/,
    side,
    pose(v, _, hand) {
      const sign = hand ? 1 : -1;
      const across = (v.x - sign * wrist.x) * scale;
      const forward = (wrist.z - v.z) * scale;
      const depth = (v.y - sole) * scale;
      // The hallux wraps in the opposite direction. Keep it independent
      // of the shank even though both sit behind the ankle in bind space.
      const rise = depth - (bear ? 0.06 : bird ? 0.031 : 0.045);
      const arm = MathUtils.smoothstep(rise, 0, bear ? 0.07 : 0.058);
      // Gather the splayed outer toes into the grip. Keep opposing digits
      // on the back of the control and leave the ankle in place.
      const fan = reptile ? 0.52 * MathUtils.smoothstep(Math.abs(forward), 0.012, 0.05) : 0;
      const reach = MathUtils.lerp(
        forward + sign * across * (bird ? 0.05 : 0.13),
        Math.sign(forward) * Math.hypot(forward, across * 0.91) * 1.05,
        fan,
      );
      const base = bird ? 0.27 : bear ? 0.84 : 0.56;
      const bend = MathUtils.lerp(reach, 0, arm);
      const height = across * (reptile ? 0.7 : bear ? 0.94 : 0.79) - sign * 0.004;
      wrap(
        v,
        radius,
        height,
        base - bend / (radius + 0.64 * depth),
        depth - (bear ? 0.0004 : 0.0025),
      );
      // Ease into the shaft tangent at the wrist, preserving the width
      // of the sleeve and extending the arm down towards the pilot's lap.
      const extension = (rise + Math.max(0, -forward) * (bear ? 0.1 : 0.92)) * arm;
      v.x -= sign * extension * 0.86;
      v.y += Math.sin(base) * (reach - bend) + extension * 0.65;
      v.z -= Math.cos(base) * (reach - bend) - extension * 0.16;
      return MathUtils.smoothstep(extension, 0.035, bear ? 0.15 : 0.135);
    },
  };
}

// The serpent is one articulated tube. Recover each ring's distance along
// the body from its two adjacent Coil weights, then reorient the actual
// cross sections and their markings. The taper belongs only to the stick.
function coilGrip(skin: SkinnedMesh, radius: number): GripFit {
  const joints = /^Coil\d+$/;
  const ids = skin.skeleton.bones.map((b) => (joints.test(b.name) ? Number(b.name.slice(4)) : -1));
  const indices = skin.geometry.getAttribute('skinIndex');
  const weights = skin.geometry.getAttribute('skinWeight');

  // Group by joint interpolation to measure the belly of each exported
  // ring directly, including the flattened ground-contact scales.
  const positions = skin.geometry.getAttribute('position');
  const station = new Float64Array(indices.count);
  const low = new Map<number, number>();
  const spine = Array.from({ length: 17 }, (_, i) => landmark(skin, `Coil${i}`));
  const size = landmark(skin, 'Coil0').y / 0.188;
  for (let i = 0; i < indices.count; i++) {
    if ((ids[indices.getX(i)] ?? -1) < 0) continue;
    let distance = 0;
    for (let j = 0; j < 4; j++) {
      distance += (ids[indices.getComponent(i, j)] ?? 0) * weights.getComponent(i, j);
    }
    const ring = Math.round(distance * 1000) / 1000;
    station[i] = ring;
    low.set(ring, Math.min(low.get(ring) ?? Infinity, positions.getY(i)));
  }
  const center = new Vector3(),
    tangent = new Vector3();
  const along = new Vector3(),
    outward = new Vector3(),
    lateral = new Vector3();

  // Turn the sections entering and leaving the helix toward the lap.
  // Transport the section normal with the bend so the body stays round.
  function path(out: Vector3, hand: number, u: number, r: number) {
    const sign = hand ? 1 : -1;
    const f = MathUtils.clamp((u - 0.25) / (hand ? 0.75 : 0.52), 0, 1);
    const angle = sign * ((hand ? 8.15 : 7.86) * f - 0.98);
    const lap = Math.max(0, 0.25 - u, hand ? 0 : u - 0.77) * 4;
    const bend = lap * (0.25 + 0.75 * lap);
    const height = sign * ((hand ? 0.094 : 0.078) * f - 0.044 - bend * 0.36);
    out.set(height, r * Math.cos(angle) - radius + 0.39 * bend, r * Math.sin(angle));
    outward.set(0, Math.cos(angle), Math.sin(angle));
    return lap;
  }
  return {
    joints,
    side: (_, i) => ((station[i] ?? 0) < 8 ? 0 : 1),
    pose(v, i, hand) {
      const step = MathUtils.clamp(station[i] ?? 0, 0, 16);
      const k = Math.min(15, Math.floor(step));
      const a = spine[k],
        b = spine[k + 1];
      if (!a || !b) throw new Error('Missing coil segment');
      center.lerpVectors(a, b, step - k);
      tangent.subVectors(b, a).setY(0).normalize();
      const u = step / 8 - hand;
      const depth = ((v.y - (low.get(step) ?? v.y)) * 0.31) / size;
      v.sub(center).multiplyScalar(0.31 / size);
      const across = tangent.x * v.z - tangent.z * v.x;
      const thickness = depth - v.y;
      const r = radius + thickness;
      path(along, hand, u + 0.006, r);
      path(center, hand, u - 0.006, r);
      const lap = path(v, hand, u, r);
      along.sub(center).normalize();
      lateral.crossVectors(along, outward).normalize();
      outward.crossVectors(lateral, along);
      v.addScaledVector(lateral, across).addScaledVector(
        outward,
        Math.max(0, depth - 0.0004) - thickness,
      );
      return MathUtils.smoothstep(lap, 0, 0.84);
    },
  };
}
