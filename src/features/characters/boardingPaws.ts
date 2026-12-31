import { type Object3D, Quaternion, Vector3 } from 'three';
import { type BoardingContacts, ease } from './boardingContacts';
import { bone, type studyLeg } from './studyLeg';

const interval = (t: number, a: number, b: number, inTime: number, outTime: number) =>
  ease(a - inTime, a, t) * ease(b + outTime, b, t);

// Each stance uses fixed ship-space targets. Blend out before lifting the
// elbow, and bring the hind paws down a fraction after the front pair.
export function contactLeg(seat: Object3D, leg: ReturnType<typeof studyLeg>) {
  const { fore, left } = leg;
  const suffix = left ? 'L' : 'R';
  const root = bone(seat, (fore ? 'Shoulder' : 'Hip') + suffix);
  const paw = bone(seat, (fore ? 'ForePaw' : 'HindPaw') + suffix);
  const shift = new Vector3(),
    offset = new Vector3(),
    anchor = new Vector3();
  const swing = new Quaternion(),
    rotate = new Quaternion(),
    inverse = new Quaternion();
  const lateral = root.position.x;
  const parent = root.parent;
  if (!parent) throw Error('Detached leg joint');

  const delay = left ? 0 : 0.026;

  return function plant(
    plan: BoardingContacts,
    sites: BoardingContacts['feet'][number],
    t: number,
    sampleTime: number,
    actor: Vector3,
    yaw: number,
    travel: number,
    lift: number,
    curl: number,
    pitch: number,
  ) {
    const { route, scale, first, last, vault, wing, rampart, transit } = plan;
    const up = route.returning;
    const support = vault.launch;
    const landLag = (fore ? -0.006 : 0.085) + delay;
    const toeOff = (fore ? -0.09 : 0) + delay * 0.4;
    let weight = 0,
      rise = 0;
    for (const hold of sites.holds) {
      const { into, out, begin, finish, prints, spar } = hold;
      if (t < into.land - 0.13 || t > out.launch + 0.12) continue;
      const end = out.launch + (up && out.seat && fore && !transit ? -0.33 : toeOff);
      weight = interval(t, into.land + landLag, end, 0.105, 0.097);
      const [start, next] = prints;
      if (!start) continue;
      if (!next) anchor.copy(start);
      else if (begin !== undefined && finish !== undefined) {
        const phase = (left !== fore ? 0.17 : 0) + (fore ? 0 : 0.09);
        const progress = ease(0, 1, (sampleTime - begin) / (finish - begin));
        const count = prints.length - 1;
        const cycle = progress * count;
        const stride = Math.min(count - 1, Math.floor(cycle));
        const f = ease(phase * 1.6, phase * 1.6 + 0.55, cycle - stride);
        anchor.copy(prints[stride] ?? start).lerp(prints[stride + 1] ?? next, f);
        rise = 0.071 * Math.sin(Math.PI * f) ** 2;
        if (rampart && up && fore) rise += 0.065 * ease(out.launch - 0.18, out.launch - 0.08, t);
      } else {
        const pivot =
          into.land +
          (spar ? (up ? 0.3 : 0.154) : (out.launch - into.land) * 0.32) +
          (fore ? 0.042 : 0) +
          delay;
        const f = ease(pivot - 0.083, pivot + 0.083, t);
        anchor.copy(start).lerp(next, f);
        rise = 0.057 * Math.sin(Math.PI * f);
      }
      break;
    }
    if (!up && !fore && t < support + 0.16) {
      anchor.copy(sites.seat);
      weight = interval(t, support - 0.14, support + 0.005, 0.095, 0.073);
      rise = 0;
    }
    if (fore && !transit) {
      const grasp = support - 0.158 + delay;
      const release = support + 0.013 + delay * 0.35;
      const lead = 0.143;
      if (t > grasp - lead && t < release + 0.105) {
        anchor.copy(sites.rim);
        weight = interval(t, grasp, release, lead, 0.105);
        rise = (rampart ? 0.108 : up ? 0.185 : 0.18) * Math.sin(Math.PI * weight);
        if (wing && !up)
          rise +=
            0.15 *
            ease(support - 0.35, support - 0.258, t) *
            ease(support - 0.159, support - 0.233, t);
      }
    }
    if ((!up && t >= last.land - 0.11) || (up && t < first.launch + 0.07)) {
      const time = up ? first.launch - t : t - last.land;
      weight = up
        ? interval(time, -toeOff, 0.145, 0.07, 0.07)
        : ease(landLag - 0.105, landLag, time);
      anchor.copy(sites.floor);
      rise = 0;
    }
    root.position.x = lateral;
    let dx = 0;
    if (weight > 0) {
      anchor
        .sub(actor)
        .applyAxisAngle(axis, -yaw)
        .multiplyScalar(1 / scale);
      const forward = -anchor.z - (fore ? 0.209 : -0.249);
      const height = anchor.y + rise / scale;
      // Do not pull a socket through a wall on a sharply angled approach.
      const deviation = Math.hypot(anchor.x - lateral, forward - travel, height - lift);
      if (deviation > 0.28) weight *= ease(0.63, 0.28, deviation);
      travel += (forward - travel) * weight;
      lift += (height - lift) * weight;
      curl *= 1 - weight;
      dx = (anchor.x - lateral) * weight;
    }
    const hop = plan.steps[1];
    if (hop && rampart && up && fore)
      lift +=
        0.056 * ease(hop.launch - 0.081, hop.launch, t) * ease(hop.launch + 0.074, hop.launch, t);
    if (wing && fore && left === plan.side < 0) {
      const lead = t - support;
      lift += (up ? 0.052 : 0.16) * ease(-0.348, -0.252, lead) * ease(-0.148, -0.224, lead);
    }
    if (wing && up && fore)
      lift +=
        0.006 *
        ease(plan.arrival.land - 0.03, plan.arrival.land + 0.036, t) *
        ease(plan.arrival.land + 0.215, plan.arrival.land + 0.105, t);
    if (rampart && fore && !up)
      lift +=
        0.058 *
        ease(-0.326, -0.246, t - support - delay) *
        ease(-0.16, -0.216, t - support - delay);
    leg.brace(pitch, lift, travel, curl);
    // Swing the shoulder or hip sideways without stretching the links.
    // Undo the roll at the pad so its sole stays flush with the support.
    if (Math.abs(dx) > 0.00001) {
      paw.getWorldPosition(offset);
      offset.sub(root.getWorldPosition(shift));
      shift.copy(offset);
      shift.x += dx;
      const excess = shift.length() - offset.length();
      inverse.copy(parent.getWorldQuaternion(rotate)).invert();
      if (excess > 0) {
        shift.normalize().multiplyScalar(excess).applyQuaternion(inverse);
        root.position.add(shift);
        shift.applyQuaternion(rotate).negate().add(offset);
        shift.x += dx;
      }
      swing.setFromUnitVectors(offset.normalize(), shift.normalize());
      swing.premultiply(inverse).multiply(rotate);
      root.quaternion.premultiply(swing);
      paw.rotateY(dx * 0.95);
    }
  };
}
const axis = new Vector3(0, 1, 0);
