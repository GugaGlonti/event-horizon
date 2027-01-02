import { Euler, type Group, type Object3D, Quaternion, Vector3 } from 'three';
import type { BoardingJump } from '@/engine/characters/boardingJump';
import { AccessPose } from '@/engine/characters/peregrineBoarding';
import { type BoardingContacts, boardingContacts, ease } from './boardingContacts';
import { contactLeg } from './boardingPaws';
import { bone, studyLeg } from './studyLeg';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const pulse = (a: number, b: number, c: number, t: number) => ease(a, b, t) * ease(c, b, t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Borrow a little flight time for compression and extension. Keep every
// endpoint on the shared transfer clock, including pause and blocked paths.
function timing(plan: BoardingContacts, t: number) {
  let a = 0,
    b = 0;
  for (const j of plan.steps) {
    if (t < j.launch) return mix(b, j.start, (t - a) / (j.launch - a));
    if (t <= j.land) return mix(j.start, j.end, (t - j.launch) / (j.land - j.launch));
    a = j.land;
    b = j.end;
  }
  return mix(b, plan.route.duration, (t - a) / (plan.route.duration - a));
}

export function boardingMotion(scene: Object3D, scale: number) {
  const seat = bone(scene, 'Seat').clone();
  const spine = bone(seat, 'Spine'),
    head = bone(seat, 'Head'),
    chest = bone(seat, 'Chest');
  const rest = seat.position.clone();
  const legs = [true, false].flatMap((fore) =>
    [true, false].map((left) => studyLeg(seat, fore, left, false)),
  );

  const plants = legs.map((leg, index) => ({ leg, index, solve: contactLeg(seat, leg) }));
  const tailPose = new Quaternion();
  const euler = new Euler();
  const tail = [bone(seat, 'Tail0'), bone(seat, 'Tail1'), bone(seat, 'Tail2')] as const;
  const tailBones = tail.map((o) => bone(scene, o.name));
  const ears = [bone(seat, 'EarL'), bone(seat, 'EarR')];
  const jaw = bone(seat, 'Jaw'),
    face = bone(scene, 'Head'),
    body = bone(scene, 'Chest');
  const joints: { source: Object3D; dest: Object3D; q: Quaternion; p: Vector3 }[] = [];
  seat.traverse((source) => {
    if (source.type !== 'Bone' || /^(Brow|Gaze|Eye)/.test(source.name)) return;
    const dest = bone(scene, source.name);
    joints.push({ source, dest, q: dest.quaternion.clone(), p: dest.position.clone() });
  });
  const result = new AccessPose();
  const actor = new Vector3();
  let plan: BoardingContacts | undefined;
  let active = false;
  return {
    sample(r: BoardingJump, t: number, hull: Group | undefined) {
      // A continuous ramp uses the normal stride and sampled grade throughout.
      if (r.layout.model === 'tern') {
        plan = undefined;
        return r.sample(result, t);
      }
      if (plan?.route !== r || plan.ship !== hull) plan = boardingContacts(r, hull, scale);
      return r.sample(result, timing(plan, t));
    },
    apply(t: number) {
      if (!plan) return;
      const {
        route: r,
        first,
        last,
        steps,
        arrival,
        wing,
        side,
        rampart,
        high: large,
        transit,
      } = plan;
      const up = r.returning,
        p = result;
      // On short noses the open panel sweeps across the first foothold.
      // Complete the swing before landing there and wait for the final
      // push-off before closing it. The fixed transfer endpoints stay intact.
      const clear = up
        ? ease(first.launch - 0.32, first.launch + 0.32, t) *
          ease(last.land + 0.24, last.land + 0.1, t)
        : ease(0.06, 0.68, t) * ease(last.land + 0.24, last.launch + 0.08, t);
      p.canopy = Math.max(p.canopy, clear);
      const atSeat = up ? t - last.land : first.launch - t;
      const seated = up ? ease(0.46, 0.13, atSeat) : ease(0.66, 0.27, atSeat);
      const approach = up ? ease(first.launch - 0.34, first.launch - 0.125, t) : 1;
      const weight = seated * approach;
      if (!weight) return;
      active = true;
      for (const { dest, q, p: pos } of joints) {
        q.copy(dest.quaternion);
        pos.copy(dest.position);
      }
      actor.copy(p.position);
      let load = 0,
        land = 0,
        front = 0,
        air = 0,
        pitch = 0,
        reach = 0,
        look = 0;
      let push = 0,
        fold = 0,
        sweep = 0,
        flare = 0,
        bank = 0,
        lead = 0,
        catchUp = 0;
      const braceTime = up ? last.launch : first.launch;
      // Use the measured rise from the takeoff point, including low, nearly
      // level sills. With a wide gap the pilot pushes off the last foothold.
      const support = transit
        ? 0
        : ease(braceTime - (up ? 0.3 : 0.34), braceTime - 0.13, t) *
          ease(braceTime + 0.135, braceTime + 0.025, t);

      const lean =
        (wing ? (up ? 0.175 : 0.108) : rampart ? 0.17 : up ? plan.reach : 0.12) * support * scale;
      let yaw = p.yaw;
      if (up && t > last.launch) {
        const initial = last.heading;
        const delta = Math.atan2(-Math.sin(initial), Math.cos(initial));
        const turn = ease(
          last.launch + (large ? 0.072 : 0.162),
          last.land - (large ? 0.031 : 0.052),
          t,
        );
        yaw = initial + delta * turn;
        lead = delta * 0.19 * pulse(last.launch + 0.1, last.land - 0.08, last.land + 0.17, t);
        bank = 0.12 * Math.sin(Math.PI * turn);
      }
      if (!up && t < first.launch) yaw = first.heading * ease(0.32, 0.731, t);
      if (up && wing && t < last.launch) {
        const delta = Math.atan2(
          Math.sin(last.heading - arrival.heading),
          Math.cos(last.heading - arrival.heading),
        );
        const adjustment = delta * 0.38;
        yaw += adjustment * ease(arrival.land - 0.247, arrival.land - 0.04, t);
        if (t > arrival.land)
          yaw =
            arrival.heading +
            adjustment +
            (delta - adjustment) * ease(arrival.land, last.launch - 0.204, t);
      }
      for (const j of steps) {
        const u = clamp((t - j.launch) / (j.land - j.launch));
        const airborne = Math.sin(Math.PI * u);
        const winding = pulse(j.launch - 0.31, j.launch - 0.115, j.launch + 0.025, t);
        const impact = pulse(j.land - 0.026, j.land + 0.068, j.land + 0.27, t);
        const hips = pulse(j.land + 0.01, j.land + 0.132, j.land + 0.33, t);
        const power = j.deck ? 1 : j.seat ? 0.86 : 0.68;
        load += power * winding;
        front += power * impact;
        land += power * hips;
        const gathering = pulse(0.01, 0.4, 0.83, u);
        const extension = pulse(0.33, 0.79, 1.08, u) * ease(1, 0.93, u);
        const drive = pulse(-0.04, 0.17, 0.48, u) * ease(0, 0.08, u);
        air += airborne;
        reach += extension * (j.deck ? 1 : 0.8);
        push += drive;
        fold += gathering;
        flare += pulse(0.51, 0.83, 1, u);
        sweep += pulse(0.05, 0.46, 0.91, u);
        catchUp += pulse(j.land - 0.04, j.land + 0.038, j.land + 0.15, t);
        const angle = j.deck
          ? up
            ? 0.49
            : -0.58
          : j.seat
            ? up
              ? 0.22
              : -0.23
            : up
              ? 0.16
              : -0.16;
        pitch += angle * airborne + 0.31 * Math.sin(2 * Math.PI * u) * airborne;
        look += angle * 0.56 * pulse(j.launch - 0.42, j.launch - 0.12, j.land - 0.08, t);
        look -= 0.24 * pulse(j.launch + 0.1, j.land - 0.1, j.land + 0.1, t);
        if (up && j.deck) {
          reach += 0.57 * pulse(0.28, 0.62, 0.85, u);
          fold -= 0.38 * pulse(0.28, 0.52, 0.76, u);
        }
        if (j.seat && up && u > 0 && u < 1) {
          // Move over the opening before settling down through it.
          const f = ease(-0.04, 0.83, u);
          actor.x = mix(j.from.x, j.to.x, f) + 0.055 * Math.sin(yaw) * airborne;
          actor.z = mix(j.from.z, j.to.z, f);
          if (rampart) actor.z -= 0.107 * airborne;
          reach *= 0.25;
          fold += 0.67 * pulse(0.51, 0.79, 0.981, u);
        }
        const crest = j.deck ? 0 : j.seat ? (large ? 0.146 : 0.061) : rampart ? -0.14 : 0;
        actor.y += crest * airborne;
        if (large && j.seat) {
          // Clear the projecting edge of the armoured cockpit.
          const edge = up ? u : 1 - u;
          actor.y += 0.14 * pulse(0.13, 0.62, 1, edge);
        }
      }
      // Support points on the Rampart follow the sloping nose. The middle
      // transfer uses staggered, planted steps instead of four sliding paws.
      let grade = 0,
        climb = 0,
        step = 0;
      if (rampart) {
        const distance = -actor.z;
        const grounded =
          ease(1.38, 1.88, distance) * ease(3.83, 3.4, distance) * (1 - ease(0, 0.55, air));
        const along = ease(2.84, 3.08, distance);
        grade = (up ? 1 : -1) * (0.13 + 0.19 * along) * grounded;
        actor.y += (-0.027 + 0.058 * along) * grounded;
        actor.z += 0.145 * ease(2.85, 3.41, distance) * ease(4.23, 3.41, distance);
        actor.z -= 0.105 * ease(1.4, 1.89, distance) * ease(2.51, 2.01, distance);
      } else if (p.climb) grade = p.incline;
      const stride = plan.stride;
      if (stride) {
        step = clamp((p.time - stride.start) / (stride.end - stride.start));
        climb = ease(0, 0.16, step) * ease(1, 0.84, step);
      }
      if (wing) {
        // Ease down from the narrow inner strake to the lower outboard panel.
        const strip =
          ease(0.67, 1, Math.abs(actor.x)) *
          ease(1.48, 1.08, Math.abs(actor.x)) *
          (1 - ease(0, 0.55, air));
        grade += (up ? 0.13 : -0.13) * strip;
        if (!up) {
          const clearance = pulse(last.launch - 0.374, last.launch - 0.111, last.launch + 0.13, t);
          actor.x += side * 0.057 * clearance;
          actor.z -= 0.043 * clearance;
        } else {
          const clearance = pulse(
            arrival.land - 0.184,
            arrival.land + 0.062,
            arrival.land + 0.357,
            t,
          );
          actor.x += side * 0.097 * clearance;
          actor.z -= 0.022 * clearance;
          look += 0.17 * clearance;
        }
        actor.y -= 0.022 * strip;
      }
      actor.x -= Math.sin(yaw) * lean;
      actor.z -= Math.cos(yaw) * lean;
      const pivot = Math.tanh(p.turn / 4) * (up && t > last.launch ? 0 : 1);
      const elevation = wing || rampart ? (large ? 0.57 : 0.34) : clamp(plan.rise * 1.13) * 0.86;
      const bend = grade + pitch + 0.19 * load + support * elevation - 0.24 * front + 0.095 * land;
      const archAngle = 0.115 * fold - 0.065 * push + 0.11 * load + 0.06 * land;
      const hip = bend + archAngle,
        neck = bend - archAngle;
      const crouch =
        0.119 * load * (1 - 0.64 * support) + 0.064 * front + 0.075 * land + 0.032 * climb;
      const sway = 0.03 * climb * Math.sin(4 * Math.PI * step);
      seat.position.copy(rest);
      seat.position.y +=
        -0.205 * Math.sin(bend) - crouch + 0.035 * push + sway + support * elevation * 0.36;
      seat.position.z += 0.072 * load - 0.06 * front - 0.026 * land + 0.013 * climb;
      seat.rotation.set(-Math.PI / 2 + hip, 0, 0);
      spine.rotation.set(neck - hip, 0, 0);
      chest.rotation.set(
        -0.12 * front,
        0.065 * pivot + bank,
        0.04 * climb * Math.sin(4 * Math.PI * step),
      );
      head.rotation.set(
        -0.72 * neck + look - 0.14 * front - 0.085 * load - 0.12 * climb,
        bank * 0.55,
        0.39 * pivot + lead,
      );
      jaw.rotation.x = -0.04 - 0.105 * air;
      for (const { leg, index, solve } of plants) {
        const sites = plan.feet[index];
        if (!sites) continue;
        const fore = leg.fore,
          s = leg.left ? 1 : -1;
        const phase = step * 1.5 + (fore ? 0 : 0.32) + (leg.left ? 0 : 0.5);
        const stride = phase % 1;
        const swing = ease(0.55, 1, stride);
        const footRise = Math.sin(Math.PI * clamp((stride - 0.55) / 0.45)) ** 2;
        const track = 0.383 * (0.275 - stride + swing) * climb;
        const turn = yaw * 1.67 + (leg.left ? 0.5 : 0) + (fore ? 0 : 0.26);
        const tap = Math.sin(Math.PI * turn) * Math.abs(pivot);
        const plant = fore ? 0.209 : -0.249;
        const advance = fore
          ? 0.24 * reach - 0.12 * fold + 0.09 * push
          : -0.235 * push + 0.133 * fold - 0.106 * flare;
        const baseReach = advance + track + 0.037 * s * reach + 0.042 * tap - 0.026 * land;
        const delay = leg.left ? 0 : 0.036;
        const brace = transit
          ? 0
          : ease(braceTime - 0.34 + delay, braceTime - 0.135 + delay, t) *
            ease(braceTime + 0.14 + delay, braceTime + 0.032 + delay, t);
        const rim = sites.brace;
        const extended =
          wing || rampart
            ? (up ? (large ? 0.21 : 0.255) : large ? 0.238 : 0.19) + 0.042 * s
            : (-rim.z - lean) / scale - plant;
        const travel = fore ? mix(baseReach, extended, brace) : baseReach - 0.55 * lean;
        const height = fore
          ? 0.155 * fold + 0.093 * push - 0.035 * reach
          : 0.035 * push + 0.146 * sweep + 0.078 * flare + 0.085 * catchUp;
        const level = (plant + travel) * Math.sin(grade + pitch);
        const liftBase = height + level + 0.073 * footRise * climb + 0.058 * tap * tap;
        const lift = fore
          ? mix(liftBase, rim.y / scale, brace) + 0.07 * Math.sin(Math.PI * brace)
          : liftBase;
        const curl = fore
          ? 0.94 * fold + 0.17 * load + 0.24 * front + 0.24 * support
          : 0.57 * sweep + 0.31 * land;
        solve(plan, sites, t, p.time, actor, yaw, travel, lift, curl, fore ? neck : hip);
      }
      for (let i = 0; i < tail.length; i++) {
        const part = tail[i];
        if (!part) continue;
        const lag = 0.49 * i;
        part.rotation.set(
          (i ? 0 : -0.74 * hip - 0.24) +
            0.225 * Math.sin(9 * t - lag) * (0.3 + air + land) +
            0.17 * load -
            0.16 * front,
          0,
          0.16 * Math.sin(6 * t - lag) + 0.22 * pivot - 0.17 * bank,
        );
      }
      for (let i = 0; i < ears.length; i++)
        ears[i]?.rotation.set(
          -0.48 * air + 0.31 * front - 0.21 * land + 0.075 * Math.sin(16 * t - i) * load,
          0,
          0,
        );
      if (large) {
        const gather = up
          ? pulse(last.launch + 0.17, last.land - 0.15, last.land + 0.16, t)
          : pulse(0.3, 0.745, 1.12, t);
        tail[0].rotateX(-0.47 * gather);
        tail[1].rotateX(-0.43 * gather);
        tail[2].rotateX(-0.37 * gather);
      }
      p.position.copy(actor);
      p.incline *= 1 - weight;
      p.yaw = yaw;
      for (const { source, dest } of joints) {
        dest.position.lerp(source.position, weight);
        dest.quaternion.slerp(source.quaternion, weight);
      }
      // Look toward the opening before releasing the cockpit controls.
      const blend = ease(0, 0.25, weight);
      const glance = pulse(0.18, 0.43, 0.85, atSeat) * blend;
      face.rotateZ(large ? -0.09 * glance : -0.42 * glance);
      face.rotateX(-0.175 * glance);
      body.rotateX(-0.09 * glance);
      // Curl along the flank inside the well, then carry the plume above the edge.
      const stow = up
        ? ease(last.land - 0.293, last.land - 0.13, t)
        : ease(first.launch + 0.31, first.launch + 0.108, t);
      const outside = up
        ? ease(first.land - 0.3, first.land - 0.12, t)
        : ease(last.launch + 0.33, last.launch, t);
      const liftTail = outside * (1 - stow) * (large ? (up ? 0.45 : 0.65) : up ? 0.4 : 0.76);
      for (let i = 0; i < tailBones.length; i++) {
        const part = tailBones[i];
        if (!part) continue;
        if (!up)
          part.rotateX(
            -(large ? 0.46 : 0.76) *
              pulse(first.land + 0.056, first.land + 0.377, first.land + 0.595, t) *
              (i ? 0.31 : 1),
          );
        part.rotateX(-liftTail * (i === 0 ? 1.12 : i === 1 ? 0.37 : -0.28));
        const x = i === 0 ? -0.44 : i === 1 ? 0.12 : 0.25;
        const z = i === 0 ? 1.79 : i === 1 ? 0.98 : 0.56;
        part.quaternion.slerp(tailPose.setFromEuler(euler.set(x, 0, z)), stow * blend);
      }
      if (rampart && up) {
        const settle = pulse(last.land - 0.105, last.land + 0.1, last.land + 0.347, t);
        p.position.z += 0.049 * settle;
        face.rotateX(0.27 * settle);
      }
    },
    restore() {
      if (!active) return;
      active = false;
      for (const { dest, q, p } of joints) {
        dest.quaternion.copy(q);
        dest.position.copy(p);
      }
    },
  };
}
