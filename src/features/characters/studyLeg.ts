import { type Object3D, Quaternion, Vector3 } from 'three';
import { footfall, type StudyGait } from './motionStudy';

export function bone(root: Object3D, name: string) {
  const joint = root.getObjectByName(name);
  if (!joint) throw Error(`Missing study joint ${name}`);
  return joint;
}

const angle = (v: Vector3) => Math.atan2(v.y, -v.z);
const clamp = (x: number) => Math.min(1, Math.max(-1, x));

// Work in the Blender bone plane (+Y forward, +Z up). Measure the actual links
// once, including the much shorter hock on Shortstack.
export function studyLeg(root: Object3D, fore: boolean, left: boolean, bear: boolean) {
  const side = left ? 'L' : 'R';
  const base = bone(root, (fore ? 'Shoulder' : 'Hip') + side);
  const mid = bone(root, (fore ? 'Elbow' : 'Stifle') + side);
  const paw = bone(root, (fore ? 'ForePaw' : 'HindPaw') + side);
  const ankle = bear ? undefined : bone(root, (fore ? 'Carpus' : 'Hock') + side);
  const digits = bear
    ? paw.children.filter((joint) => joint.name.startsWith(`${paw.name}Toe`))
    : [];
  // The study retimes footfalls and jump landings independently of the
  // source clip. Flatten the knuckles whenever the whole pad is planted.
  function flexDigits(amount: number) {
    for (const digit of digits) {
      digit.rotation.x = -amount * (0.15 + Number(digit.name.slice(-1)) * 0.026);
    }
  }
  const start = base.position.clone();
  const rest = paw.getWorldPosition(new Vector3());
  const a = mid.position;
  const b = (ankle ?? paw).position;
  const u = a.length();
  const v = b.length();
  const w = ankle ? paw.position.length() : 0;
  const length = u + v + w;
  const pad = fore && bear ? bone(root, 'HindPawL').getWorldPosition(new Vector3()).y : rest.y;

  const origin = new Vector3();
  function plant(forward: number, height: number, pitch: number, fold: number, toe: number) {
    base.getWorldPosition(origin);
    // Move the leg sockets down slightly when the target is beyond full extension.
    // The paw stays fixed and the bones keep their bind lengths.
    let y = forward + origin.z;
    let z = height - origin.y;
    const distance = Math.hypot(y, z);
    // Soften the last few degrees of extension to avoid an elbow snap.
    const soft = length * 0.925;
    if (distance > soft) {
      const range = length * 0.06;
      const reach = soft + range * (1 - Math.exp(-(distance - soft) / range));
      const fraction = 1 - reach / distance;
      base.position.y += (y * Math.cos(pitch) + z * Math.sin(pitch)) * fraction;
      base.position.z += (z * Math.cos(pitch) - y * Math.sin(pitch)) * fraction;
      y *= 1 - fraction;
      z *= 1 - fraction;
    }
    const direction = Math.atan2(y, -z);
    let ankleTurn = 0;
    if (ankle) {
      // Limit the wrist fold by the triangle between the socket, wrist and pad.
      const d = Math.hypot(y, z);
      const limit = Math.acos(clamp((d * d + w * w - (u + v) ** 2) / (2 * d * w)));
      const swing = direction + Math.min(limit * 0.95, fold) * (fore ? -1 : 1);
      ankleTurn = swing - angle(paw.position);
      y -= w * Math.sin(swing);
      z += w * Math.cos(swing);
    }
    const bend = (fore ? 1 : -1) * Math.acos(clamp((y * y + z * z - u * u - v * v) / (2 * u * v)));
    const alpha = Math.atan2(y, -z) - Math.atan2(v * Math.sin(bend), u + v * Math.cos(bend));
    const first = alpha - angle(a);
    const second = alpha + bend - angle(b);
    base.rotation.set(first - pitch, 0, 0);
    mid.rotation.set(second - first, 0, 0);
    if (ankle) ankle.rotation.set(ankleTurn - second, 0, 0);
    paw.rotation.set(toe - (ankle ? ankleTurn : second), 0, 0);
  }

  // During gathering the hind paws pass outside the departing forepaws.
  // Rotate about the forward axis, returning to the sagittal plane before contact.
  const forwardAxis = new Vector3();
  const roll = new Quaternion();
  return {
    fore,
    left,
    step(t: number, gait: StudyGait, pitch: number, rise: number, upright = false) {
      const { contact, stance } = footfall(gait, fore, left);
      const phase = (t + 1 - contact) % 1;
      const swing = Math.max(0, (phase - stance) / (1 - stance));
      const arc = Math.sin(Math.PI * swing) ** 2;
      const sweep = stance / 2 - phase + swing * swing * (3 - 2 * swing);
      const advance = gait.stride * sweep;
      // Break the wrist first, then reach. Recover the hind leg under the belly.
      const lift = rise * arc * (1 + (fore ? 0.35 : -0.18) * Math.sin(2 * Math.PI * swing));
      // Upright steps land under the pelvis. On all fours the whole rig shifts back.
      const home = bear
        ? ((upright ? -0.052 : fore ? 0.315 : -0.35) * pad) / 0.113
        : -rest.z + (fore ? 1 : -1) * length * (gait.lead > 0.2 ? 0.105 : 0.045);
      const drive = advance + (fore ? 0.065 : -0.09) * arc * length;
      base.position.copy(start);
      base.position.y += drive * (fore ? 0.27 : 0.13) * Math.cos(pitch);
      base.position.z -= drive * (fore ? 0.27 : 0.13) * Math.sin(pitch);
      // A long pad needs enough clearance before it can rotate off level.
      const clearance = Math.min(arc, lift / ((bear ? 2.6 : 1.85) * pad));
      flexDigits(clearance);
      const toe = clearance * ((fore ? -0.52 : -0.39) - 0.48 * Math.sin(2 * Math.PI * swing));
      plant(
        home + drive,
        pad + lift,
        pitch,
        (fore ? 0.16 : 0.39) + arc * (fore ? 1.15 : 0.52),
        toe,
      );
      if (!bear && gait.catch > 0.4 && gait.arch > 0) {
        const flare = (fore ? 0.14 : -0.39) * (arc * (2 - arc)) * Math.sign(start.x);
        forwardAxis.set(0, Math.cos(pitch), -Math.sin(pitch));
        base.quaternion.premultiply(roll.setFromAxisAngle(forwardAxis, flare));
      }
    },
    brace(pitch: number, lift: number, reach: number, curl: number) {
      base.position.copy(start);
      base.position.y += reach * 0.3;
      flexDigits(Math.min(1, lift / (2.6 * pad)));
      plant(-rest.z + reach, pad + lift, pitch, (fore ? 0.12 : 0.36) + curl, -curl * 0.65);
    },
  };
}
