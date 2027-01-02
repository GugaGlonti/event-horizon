import { type Object3D, Quaternion, Vector3 } from 'three';
import { familyOf, type StudyActor, type StudyMotion } from './motionStudy';
import { bone, studyLeg } from './studyLeg';

const tau = 2 * Math.PI;
const sides = ['L', 'R'] as const;
function ease(t: number, start: number, end: number) {
  const u = Math.min(1, Math.max(0, (t - start) / (end - start)));
  return u * u * (3 - 2 * u);
}
function beat(t: number, a: number, b: number, c: number, d: number) {
  return ease(t, a, b) - ease(t, c, d);
}

// Preserve the embedded mouth shapes and gaze. Add a separate rhythm to the
// head, with a delayed, smaller response in the load-bearing part of the body.
function expression(m: StudyMotion, t: number) {
  const cue = (a: number, b: number, c: number, d: number) => beat(t, a, b, c, d);
  const look = cue(0.09, 0.19, 0.4, 0.56);
  const returnLook = cue(0.5, 0.62, 0.75, 0.93);
  const hold = cue(0.06, 0.32, 0.6, 0.96);
  const nod =
    cue(0.09, 0.2, 0.2, 0.32) +
    0.75 * cue(0.42, 0.49, 0.5, 0.61) +
    0.48 * cue(0.68, 0.76, 0.76, 0.92);
  switch (m) {
    case 'Idle':
      return {
        yaw: 0.31 * look - 0.16 * returnLook,
        pitch: 0.1 * look - 0.09 * returnLook,
        roll: -0.1 * look,
        weight: hold * 0.55,
      };
    case 'Listen':
      return {
        yaw: 0.26 * look - 0.13 * returnLook,
        pitch: 0.13 * look - 0.15 * returnLook,
        roll: 0.24 * returnLook - 0.12 * look,
        weight: look - 0.25 * returnLook,
      };
    case 'Turn':
      return {
        yaw: 0.39 * cue(0.01, 0.115, 0.22, 0.38) - 0.33 * cue(0.4, 0.51, 0.69, 0.89),
        pitch: -0.1 * hold,
        roll: 0.09 * (look - returnLook),
        weight: look - returnLook,
      };
    case 'Talk':
      return {
        yaw: 0.16 * (look - returnLook),
        pitch: 0.045 * hold - 0.155 * nod,
        roll: 0.11 * returnLook,
        weight: 0.72 * nod,
      };
    case 'Happy':
      return {
        yaw: -0.19 * hold,
        pitch: 0.15 * look + 0.08 * returnLook,
        roll: 0.18 * hold,
        weight: -0.6 * nod,
      };
    case 'Angry':
      return {
        yaw: 0.1 * returnLook,
        pitch: 0.13 * cue(0.01, 0.1, 0.11, 0.21) - 0.17 * hold,
        roll: -0.08 * hold,
        weight: cue(0.09, 0.2, 0.59, 0.9) + 0.34 * nod,
      };
    case 'Serious':
      return {
        yaw: -0.22 * look + 0.06 * returnLook,
        pitch: -0.14 * cue(0.33, 0.51, 0.64, 0.92),
        roll: 0.054 * look,
        weight: 0.76 * hold,
      };
    case 'Stressed':
      return {
        yaw:
          0.28 * cue(0.06, 0.14, 0.24, 0.31) -
          0.3 * cue(0.26, 0.35, 0.53, 0.61) +
          0.18 * returnLook,
        pitch: -0.13 * nod,
        roll: -0.09 * look,
        weight: -hold + 0.7 * nod,
      };
    case 'Laugh':
      return {
        yaw: -0.15 * hold,
        pitch: 0.22 * hold - 0.21 * nod,
        roll: 0.11 * look - 0.09 * returnLook,
        weight: 1.55 * nod - 0.52 * hold,
      };
    default:
      return { yaw: 0, pitch: 0, roll: 0, weight: 0 };
  }
}

export function speciesTake(actor: StudyActor, m: StudyMotion, seat: Object3D) {
  const joint = (name: string) => bone(seat, name);
  const head = joint('Head');
  const rest = seat.position.clone();
  const family = familyOf(actor);
  const cat = family === 'felines';
  const legs =
    cat || m === 'Stop'
      ? [true, false].flatMap((fore) =>
          [true, false].map((left) => studyLeg(seat, fore, left, false)),
        )
      : [];
  const primate = family === 'primates';
  const limbs = primate
    ? sides.flatMap((side) => [true, false].map((fore) => support(seat, fore, side)))
    : [];
  const coils = seat.getObjectByName('Coil0')
    ? Array.from({ length: 17 }, (_, i) => joint(`Coil${i}`).position.clone())
    : [];
  const birdScale =
    family === 'birds' ? joint('FootL').getWorldPosition(new Vector3()).y / 0.01633 : 1;
  const changing = m === 'Sit' || m === 'Stand';
  const stride = m === 'Walk' || m === 'Run';

  function phase(t: number) {
    // Let a sit settle slowly, and load before standing. Flight has a short
    // powerful downstroke followed by a longer recovery.
    if (m === 'Blink') return 0.44 * ease(t, 0.01, 0.27) + 0.56 * ease(t, 0.27, 1);
    if (m === 'Retract') return 0.5 * ease(t, 0, 0.24) + 0.5 * ease(t, 0.56, 1);
    if (m === 'Swim') return t + 0.042 * (1 - Math.cos(t * tau));
    if (m === 'Dive') return t + 0.054 * Math.sin(t * tau);
    if (actor === 'crew-plumbline' && stride) return t - 0.048 * Math.sin(t * tau * 2);
    if (m === 'Turn' && family === 'dogs') return t;
    if (changing) return ease(t, m === 'Sit' ? 0.02 : 0.12, m === 'Sit' ? 0.85 : 0.94);
    if (m === 'Grasp')
      return 0.36 * ease(t, 0.045, 0.36) + 0.3 * ease(t, 0.36, 0.72) + 0.34 * ease(t, 0.72, 1);
    if (m === 'Fly') return t + 0.087 * (1 - Math.cos(t * tau));
    if (m === 'Takeoff') return ease(t, 0.09, 0.96);
    if (m === 'Land') return ease(t, 0, 0.89);
    if (m === 'Hood') return 0.5 * ease(t, 0.11, 0.36) + 0.5 * ease(t, 0.6, 0.96);
    if (m === 'Listen' || m === 'Turn') return t + 0.052 * Math.sin(2 * tau * t);
    return t;
  }

  function feline(t: number, weight: number) {
    const f = t * tau;
    const spine = joint('Spine');
    const size = rest.y / 0.266;
    const upright = joint('Tail1').position.z > 0;
    const spring = actor === 'crew-lien' || actor === 'crew-meridian' ? 1.23 : 1;
    const leap = m === 'Pounce' || m === 'Jump';
    const hunting = m === 'Crouch' || m === 'Pounce';
    const load = hunting
      ? beat(t, 0.01, 0.16, m === 'Crouch' ? 0.68 : 0.245, m === 'Crouch' ? 0.98 : 0.32)
      : beat(t, 0.01, 0.15, 0.18, 0.26);
    const launch = hunting ? 0.308 : 0.24;
    const u = leap ? Math.min(1, Math.max(0, (t - launch) / (hunting ? 0.335 : 0.482))) : 0;
    const arc = 4 * u * (1 - u);
    const land = leap ? beat(t, hunting ? 0.62 : 0.7, hunting ? 0.705 : 0.786, 0.82, 0.99) : 0;
    const pitch = (hunting ? -0.105 : -0.035) * load + 0.23 * Math.sin(tau * u) - 0.108 * land;
    const settle = changing ? Math.sin(Math.PI * t) ** 2 : 0;
    if (leap || hunting) {
      const lift = (hunting ? 0.175 : 0.325) * arc * size * spring;
      seat.position.copy(rest);
      seat.position.y += lift - size * (0.073 * load + 0.064 * land);
      seat.position.z += size * (0.033 * load - 0.029 * land);
      seat.rotation.set(-Math.PI / 2 + pitch, 0, 0);
      spine.rotation.set(-0.1 * arc + 0.043 * land, 0, 0);
      head.rotation.set(-pitch * 0.7 - 0.25 * arc - 0.089 * load, 0.027 * load, 0);
      for (const leg of legs) {
        const fore = leg.fore;
        const reach =
          arc *
          (fore
            ? (hunting ? 0.148 : 0.085) - 0.07 * Math.sin(tau * u)
            : -0.073 - 0.089 * Math.sin(tau * u));
        const tuck =
          arc * (fore ? 0.033 + 0.03 * Math.sin(tau * u) : 0.073 - 0.037 * Math.sin(tau * u));
        leg.brace(
          pitch + (fore ? spine.rotation.x : 0),
          lift + tuck * size,
          reach * size,
          tuck * 5,
        );
      }
    } else if (changing) {
      head.rotation.x -= 0.21 * settle;
    } else if (m !== 'Turn') {
      seat.position.z -= weight * 0.032 * size;
      seat.position.y -= 0.012 * weight * size;
      spine.rotation.x -= 0.062 * weight;
      for (const leg of legs) leg.brace(leg.fore ? spine.rotation.x : 0, 0, 0, 0);
    }
    for (let i = 0; i < 3; i++) {
      const tail = joint(`Tail${i}`);
      const delay = f - 0.72 * i;
      if (changing && !upright) continue;
      if (leap || hunting)
        tail.rotation.set(
          i === 0
            ? (upright ? 0.89 : -0.32) * arc + (upright ? 0.22 : -0.38) * load - 0.26 * land
            : 0,
          0,
          0,
        );
      tail.rotation.y += (changing ? settle : 0.83) * (0.16 * Math.sin(delay) + 0.13 * weight);
      tail.rotation.z +=
        (changing ? settle : 1) *
        (0.12 * Math.sin(delay) +
          0.27 *
            (hunting ? load : 1) *
            beat(t, 0.41 + 0.04 * i, 0.48 + 0.04 * i, 0.51 + 0.04 * i, 0.65 + 0.04 * i));
    }
    for (const side of sides) {
      const a = side === 'L' ? 0.06 : 0.32;
      const ear = joint(`Ear${side}`);
      ear.rotation.z +=
        (side === 'L' ? 1 : -1) *
        (0.42 * beat(t, a, a + 0.045, a + 0.06, a + 0.152) + 0.24 * weight);
      ear.rotation.x -= 0.36 * arc + 0.11 * land;
    }
  }

  function primatePose(t: number, weight: number) {
    const size = rest.y / 0.574;
    const tail = seat.getObjectByName('Tail0');
    const shift = size * (tail ? 0.63 : actor === 'crew-blende' ? 0.48 : 1);
    const chest = joint('Chest');
    const f = tau * t;
    const grasp = m === 'Grasp',
      climb = m === 'Climb';
    const swing = Math.sin(f + 0.22);
    const load = changing ? beat(t, 0.01, 0.26, 0.4, 0.87) : 0;
    const push = m === 'Jump' ? beat(t, 0, 0.16, 0.17, 0.29) + beat(t, 0.72, 0.81, 0.82, 0.99) : 0;
    const reach = grasp ? beat(t, 0.09, 0.34, 0.57, 0.94) : 0;
    if (tail)
      for (let i = 0; i < 6; i++) {
        joint(`Tail${i}`).rotation.z +=
          0.087 * Math.sin(f - 0.59 * i) * (stride || climb ? 1 : 0.4);
      }
    for (const limb of limbs) limb.capture();
    seat.position.x += shift * ((stride || climb ? -0.063 * swing : 0) - 0.071 * reach);
    seat.position.y -=
      shift * (0.029 * weight + 0.047 * push + (stride ? 0.031 * (1 + Math.sin(2 * f + 0.1)) : 0));
    seat.position.y += 0.005 * load * size;
    seat.position.z -= shift * (0.051 * weight + 0.06 * load);
    chest.rotation.x -= 0.047 * weight + 0.07 * load + 0.094 * push;
    chest.rotation.y += (stride || climb ? 0.106 * swing : 0) + 0.088 * reach;
    chest.rotation.z += (stride || climb ? 0.113 * Math.cos(f) : 0) - 0.115 * reach;
    head.rotation.x += 0.035 * weight + 0.091 * load - 0.19 * reach;
    head.rotation.z += 0.09 * reach - (stride || climb ? 0.077 * Math.cos(f + 0.4) : 0);
    if (m === 'Idle' && actor === 'crew-bramble') {
      joint('Jaw').rotation.x += 0.24 * beat(t, 0.1, 0.29, 0.71, 0.96);
      for (const side of sides)
        joint(`Eye${side}`).scale.z += 0.71 * beat(t, 0.13, 0.22, 0.67, 0.85);
    }
    for (const limb of limbs) {
      const { fore, side } = limb;
      const sign = side === 'L' ? -1 : 1;
      const step = (t + (sign > 0 === fore ? 0.5 : 0)) % 1;
      if (stride) {
        const stance = m === 'Walk' ? (actor === 'crew-blende' ? 0.71 : 0.61) : tail ? 0.37 : 0.435;
        const recovery = Math.max(0, (step - stance) / (1 - stance));
        const lift = Math.sin(Math.PI * recovery) ** 2;
        limb.target.copy(limb.rest);
        limb.target.z -=
          size * (m === 'Walk' ? 0.46 : 0.81) * (stance / 2 - step + ease(recovery, 0, 1));
        limb.target.y += size * (m === 'Walk' ? 0.112 : 0.181) * lift;
        limb.target.x += size * sign * 0.034 * lift;
        limb.tilt = -0.41 * lift * Math.sin(tau * recovery);
      }
      if (grasp && fore && side === 'R') {
        limb.target.x += size * 0.053 * reach;
        limb.target.y += size * 0.084 * beat(t, 0.27, 0.54, 0.67, 0.88);
        limb.target.z += size * 0.092 * beat(t, 0.44, 0.63, 0.68, 0.94);
        joint('ThumbR').rotation.z -= 0.35 * beat(t, 0.34, 0.44, 0.64, 0.76);
        joint('FingersR').rotation.x += 0.31 * beat(t, 0.1, 0.21, 0.23, 0.37);
      }
      if (climb && fore) {
        const pull = beat(step, 0.01, 0.19, 0.34, 0.57);
        limb.target.z += size * 0.075 * pull;
        joint(`Fingers${side}`).rotation.x -= 0.42 * pull;
      }
      limb.plant(stride);
    }
  }

  function bird(t: number, weight: number) {
    const size = birdScale;
    const dive = m === 'Dive' ? Math.sin(Math.PI * t) ** 2 : 0;
    const swim = m === 'Swim';
    const f = tau * t;
    const flight = m === 'Fly' || m === 'Takeoff' || m === 'Land';
    const level =
      m === 'Fly'
        ? 1
        : m === 'Takeoff'
          ? ease(t, 0.14, 0.87)
          : m === 'Land'
            ? 1 - ease(t, 0.14, 0.85)
            : m === 'Jump'
              ? Math.sin(f / 2) ** 2
              : 0;
    const stroke = tau * phase(t) * (m === 'Fly' ? 1 : 2);
    const drag = Math.sin(stroke) * (level + dive * 0.55) + (swim ? 0.7 * Math.sin(2 * f) : 0);
    const brake = m === 'Land' ? beat(t, 0.23, 0.59, 0.68, 0.96) : 0;
    const thrust = m === 'Takeoff' ? beat(t, 0.08, 0.23, 0.29, 0.55) : 0;
    const tuck = changing ? Math.sin(Math.PI * t) ** 2 : 0;
    const scan =
      m === 'Perch' ? beat(t, 0.1, 0.18, 0.37, 0.45) - 0.78 * beat(t, 0.51, 0.57, 0.78, 0.96) : 0;
    const step = stride ? Math.sin(f * 2 - 0.82) : 0;
    const chest = joint('Chest');
    chest.rotation.x += 0.12 * brake - 0.09 * thrust - 0.12 * tuck - 0.114 * weight + 0.06 * drag;
    chest.rotation.y += stride ? 0.11 * Math.sin(f) : 0.064 * scan;
    joint('Neck').position.y += size * (0.016 * step + 0.019 * weight + 0.008 * scan);
    joint('Neck').rotation.z += 0.33 * scan;
    head.rotation.z += (actor === 'crew-juniper' ? 0.56 : 0.19) * scan;
    head.rotation.x -= 0.14 * dive;
    if (swim) {
      chest.rotation.y += 0.126 * Math.sin(f);
      seat.position.y += size * 0.042;
    }
    head.rotation.y -= 0.18 * scan + (stride ? 0.078 * Math.sin(f) : 0);
    head.rotation.x += 0.09 * tuck + 0.04 * weight - 0.06 * drag - 0.092 * brake;
    joint('Tail').rotation.x -= 0.29 * brake + 0.17 * drag + 0.19 * weight + 0.083 * step;
    joint('Tail').scale.x *= 1 + 0.34 * brake + 0.12 * level;
    // The source perch curls its talons around a branch below the foot pivot.
    if (m === 'Perch') {
      seat.position.y += 0.019 * size;
      for (const side of sides) joint(`Toes${side}`).rotation.x += 0.18;
    }
    if (flight) seat.position.y += size * (0.028 * level * (1 - Math.cos(stroke)) + 0.061 * thrust);
    for (const side of sides) {
      const sign = side === 'L' ? -1 : 1;
      const wing = joint(`Wing${side}`);
      const elbow = joint(`Elbow${side}`);
      const wrist = joint(`Wrist${side}`);
      const open = 0.158 * brake + 0.09 * thrust + 0.074 * weight + 0.065 * tuck;
      if (actor === 'crew-sounder' && !swim && !dive) {
        // Keep the penguin's long flippers clear while crouching and waddling.
        const sit = m === 'Sit' ? phase(t) : m === 'Stand' ? 1 - phase(t) : 0;
        wing.rotation.y -=
          sign *
          (0.09 +
            0.37 * sit +
            0.11 * Math.abs(step) +
            0.12 * level +
            (stride || m === 'Turn' ? 0.18 : 0));
      }
      wing.rotation.z += sign * open;
      elbow.rotation.z -= sign * open * 1.35;
      // Apply lag around the chest's forward axis, even as the wings fold.
      const axis = new Vector3(0, 1, 0).applyQuaternion(wing.quaternion.clone().invert());
      elbow.quaternion.premultiply(new Quaternion().setFromAxisAngle(axis, -sign * 0.17 * drag));
      axis.applyQuaternion(elbow.quaternion.clone().invert());
      wrist.quaternion.premultiply(new Quaternion().setFromAxisAngle(axis, -sign * 0.24 * drag));
      if (swim || dive)
        wing.rotation.y += sign * (swim ? 0.24 * Math.sin(2 * f - 0.76) : 0.17 * dive);
      if (seat.getObjectByName('Primary0L'))
        for (let i = 0; i < 10; i++) {
          const tip = joint(`Primary${i}${side}`);
          tip.rotation.x += 0.13 * level * Math.sin(stroke - 0.12 * i);
          tip.rotation.z += sign * (i - 4.5) * (0.024 * brake + 0.012 * drag);
        }
      if (flight) {
        const fold = level * (1 - brake);
        joint(`Hip${side}`).rotation.x -= 0.59 * fold;
        joint(`Foot${side}`).rotation.x += 0.26 * fold + 0.28 * brake * level;
        joint(`Toes${side}`).rotation.x -= 0.19 * fold;
      }
    }
  }

  function serpent(t: number, weight: number) {
    const hoodBone = seat.getObjectByName('Hood');
    const scale = rest.y / 0.1986;
    const f = t * tau;
    const slide = m === 'Slither',
      coil = m === 'Coil',
      hood = m === 'Hood';
    const rise = hood ? beat(t, 0.015, 0.22, 0.64, 0.96) : 0;
    const flare = hood ? beat(t, 0.16, 0.29, 0.59, 0.86) : 0;
    const tighten = coil ? beat(t, 0.05, 0.33, 0.51, 0.84) : 0;
    const sway = slide ? 0.92 * Math.sin(f) : 0.49 * Math.sin(f) * rise + 0.21 * Math.sin(f);
    const chest = joint('Chest');
    const neck = joint('Neck');
    chest.rotation.y += 0.23 * sway;
    chest.rotation.x += 0.14 * rise - 0.16 * weight - 0.21 * tighten;
    neck.rotation.y += 0.16 * sway + 0.083 * weight;
    neck.rotation.x -= 0.24 * rise + 0.25 * tighten + 0.21 * weight;
    head.rotation.y -= 0.31 * sway;
    head.rotation.x += 0.12 * rise + 0.28 * tighten + 0.24 * weight;
    head.rotation.z -= 0.21 * sway;
    if (hood) {
      joint('Hood').scale.x = 0.29 + 0.88 * flare + 0.064 * beat(t, 0.22, 0.29, 0.29, 0.37);
      neck.position.z += 0.051 * rise;
      joint('Jaw').rotation.x -= 0.2 * beat(t, 0.27, 0.33, 0.4, 0.61);
    } else if (hoodBone) hoodBone.scale.x *= 1 + 0.16 * weight - 0.23 * tighten;
    if (slide) {
      // Unwind the 17 independent coil controls into a travelling S. Integrate
      // along the bind lengths so tightening a bend never stretches the tail.
      seat.position.z -= 0.76 * scale;
      chest.position.z -= 0.053;
      neck.rotation.x -= 0.59;
      head.rotation.x += 0.45;
      if (hoodBone) hoodBone.scale.x = 0.46;
      let x = chest.position.x;
      let y = chest.position.y - 0.075 * scale;
      const bend = (u: number) => -0.94 * Math.cos(f - 9.9 * u);
      coils.forEach((base, i) => {
        const link = joint(`Coil${i}`);
        const u = i / 16;
        const previous = coils[i - 1];
        if (previous) {
          const distance = base.distanceTo(previous);
          const angle = bend(u - 1 / 32);
          x += distance * Math.sin(angle);
          y -= distance * Math.cos(angle);
        }
        const radius = (0.088 - 0.022 * u - 0.06 * u ** 5) * 1.04;
        // The flattened ventral scales extend below the circular section.
        link.position.set(
          x,
          y,
          scale * (radius + 0.0053 + 0.067 * (1 - ease(u, 0, 0.18))) - rest.y,
        );
        // Rotate each painted ring from its spiral tangent onto the new path.
        link.rotation.z = Math.PI / 2 - 9.88 * u + bend(u) + 0.03;
      });
      return;
    }
    coils.forEach((base, i) => {
      const link = joint(`Coil${i}`);
      const wave = f - 0.49 * i;
      const amplitude = coil ? 0.018 : 0.007 + 0.013 * Math.abs(weight);
      const draw = coil
        ? 0.204 * beat(t, 0.029 + 0.011 * i, 0.28 + 0.011 * i, 0.5 + 0.009 * i, 0.81 + 0.01 * i)
        : 0.054 * rise;
      link.position.x = base.x * (1 - draw) + amplitude * Math.sin(wave);
      link.position.y = base.y * (1 - draw) + amplitude * 0.49 * Math.cos(wave) - 0.025 * tighten;
      link.rotation.z += 0.055 * Math.cos(wave);
    });
  }

  function quadruped(t: number, weight: number) {
    const dog = family === 'dogs';
    const chest = joint('Chest');
    const f = t * tau;
    const shift = changing ? Math.sin(Math.PI * t) ** 2 : 0;
    const stop = m === 'Stop' ? beat(t, 0, 0.32, 0.38, 0.84) : 0;
    if (m === 'Stop') {
      // Settle onto all four pads as the shoulders absorb the stop.
      seat.position.copy(rest);
      seat.position.y -= rest.y * 0.084 * stop;
      seat.position.z -= rest.y * 0.048 * stop;
      seat.rotation.set(-Math.PI / 2, 0, 0);
      joint('Spine').rotation.set(-0.04 * stop, 0, 0);
      for (const leg of legs) leg.brace(leg.fore ? -0.04 * stop : 0, 0, 0, 0);
    }
    const climb = m === 'Climb' ? Math.sin(2 * f) : 0;
    const blink = m === 'Blink' ? beat(t, 0.04, 0.32, 0.43, 0.98) : 0;
    const panel =
      m === 'Controls' ? beat(t, 0.06, 0.22, 0.38, 0.54) - beat(t, 0.58, 0.7, 0.84, 0.99) : 0;
    const study =
      m === 'Study' ? beat(t, 0.03, 0.13, 0.24, 0.31) + beat(t, 0.61, 0.68, 0.78, 0.94) : 0;
    head.rotation.x +=
      0.105 * shift * (m === 'Sit' ? 1 : -1) -
      0.13 * stop -
      0.061 * blink -
      0.053 * climb -
      0.065 * panel +
      0.091 * study;
    head.rotation.z += 0.105 * panel + 0.16 * study;
    const drive = weight + 0.55 * shift + stop + 0.47 * climb;
    // The dog's chest doesn't parent its paws. Keep reach and seat anchors
    // intact while the ribs settle, including on the instrument panel.
    if (dog) {
      chest.rotation.x -= 0.081 * drive;
      chest.rotation.y += 0.045 * Math.sin(f) * drive;
      for (let i = 0; i < 3; i++) {
        const tail = joint(`Tail${i}`);
        const wag = m === 'Happy' ? 0.25 : m === 'Stressed' ? 0.06 : 0.11;
        tail.rotation.z +=
          wag * Math.sin((m === 'Happy' ? 3 : 1) * f - 0.63 * i) * (drive + panel * 0.4);
        tail.rotation.y += 0.09 * stop * Math.sin(f - 0.6 * i);
      }
    } else {
      const look = weight + 0.68 * study;
      chest.rotation.y += 0.049 * look;
      chest.rotation.z += 0.073 * look;
      head.rotation.z -= 0.043 * look;
    }
    for (const side of sides) {
      const offset = side === 'L' ? 0.02 : 0.1;
      joint(`Ear${side}`).rotation.x +=
        (dog ? 0.21 : 0.12) *
        (drive + 0.42 * panel + 0.41 * blink + study) *
        Math.sin(f - offset * tau);
    }
  }

  function reptile(t: number, weight: number) {
    const f = t * tau;
    const swim = m === 'Swim',
      climb = m === 'Climb';
    if (swim) seat.position.y += rest.y * 0.1;
    const shell = actor === 'crew-bastion' || actor === 'crew-warden' || actor === 'crew-keels';
    const stalking = actor === 'crew-plumbline';
    const retract = m === 'Retract' ? beat(t, 0.025, 0.22, 0.68, 0.95) : 0;
    const swing = swim || stride || climb ? Math.sin(f) : 0;
    const neck = joint('Neck');
    // Keep the shell rigid. Counter the alternating supports with the neck.
    neck.rotation.z += (shell ? 0.057 : 0.124) * swing + 0.09 * weight;
    neck.rotation.x -= 0.12 * weight + 0.17 * retract;
    head.rotation.z -= 0.082 * swing;
    head.rotation.x += 0.14 * retract + (climb ? 0.152 * Math.sin(f / 2) ** 2 : 0);
    if (stalking && stride) head.position.y += rest.y * 0.084 * Math.sin(2 * f);
    if (actor === 'crew-brindle') joint('Frill').scale.x *= 1 + 0.14 * weight;
    if (actor === 'crew-keels') {
      for (const side of sides) {
        const sign = side === 'L' ? -1 : 1;
        joint(`ForeFlipper${side}`).rotation.z +=
          sign * (swim ? 0.29 * Math.sin(f - 0.67) : 0.045 * swing);
        joint(`HindFlipper${side}`).rotation.y += sign * (swim ? 0.18 * Math.sin(f - 1.3) : 0);
      }
    }
    if (!seat.getObjectByName('Tail0')) return;
    const sweep = swim
      ? actor === 'crew-silt'
        ? 0.19
        : 0.132
      : stalking
        ? 0.018
        : stride || climb
          ? 0.073
          : 0.032;
    for (let i = 0; i < 7; i++) {
      const segment = joint(`Tail${i}`);
      segment.rotation.z += sweep * Math.sin(f - 0.52 * i - 0.7) * (1 - 0.05 * i);
    }
  }

  function pose(t: number) {
    const { pitch, roll, yaw } = expression(m, t);
    const { weight } = expression(m, Math.max(0, t - 0.039));
    head.rotation.x += pitch;
    head.rotation.y += roll;
    head.rotation.z += family === 'dogs' && m === 'Turn' ? 0.3 * yaw : yaw;
    if (cat) feline(t, weight);
    else if (primate) primatePose(t, weight);
    else if (family === 'birds') bird(t, weight);
    else if (coils.length) serpent(t, weight);
    else if (family === 'reptiles') reptile(t, weight);
    else quadruped(t, weight);
  }
  return { phase, pose };
}

// Resolve a two-link chain against the saved hand or foot before the torso shifts.
// Keep the original bend plane and world-space grip, including on the climbing cycle.
function support(seat: Object3D, fore: boolean, side: string) {
  const root = bone(seat, (fore ? 'Shoulder' : 'Hip') + side);
  const joint = bone(seat, (fore ? 'Elbow' : 'Knee') + side);
  const end = bone(seat, (fore ? 'Hand' : 'Foot') + side);
  const rest = end.getWorldPosition(new Vector3());
  const target = rest.clone();
  const grip = new Quaternion();
  const neutral = end.getWorldQuaternion(new Quaternion());
  const pole = new Vector3();
  const a = joint.position.length(),
    b = end.position.length();
  function aim(from: Object3D, to: Object3D, direction: Vector3) {
    const inverse = from.getWorldQuaternion(new Quaternion()).invert();
    from.quaternion.multiply(
      new Quaternion().setFromUnitVectors(
        to.position.clone().normalize(),
        direction.applyQuaternion(inverse).normalize(),
      ),
    );
  }
  return {
    fore,
    side,
    target,
    rest,
    tilt: 0,
    capture() {
      end.getWorldPosition(target);
      end.getWorldQuaternion(grip);
      joint.getWorldPosition(pole).sub(root.getWorldPosition(new Vector3()));
      this.tilt = 0;
    },
    plant(flat: boolean) {
      if (flat) grip.copy(neutral);
      const start = root.getWorldPosition(new Vector3());
      const axis = target.clone().sub(start);
      const d = Math.min(axis.length(), (a + b) * 0.999);
      axis.normalize();
      const along = (a * a + d * d - b * b) / (2 * d);
      const bend = pole.addScaledVector(axis, -pole.dot(axis)).normalize();
      const first = axis
        .clone()
        .multiplyScalar(along)
        .addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)));
      aim(root, joint, first);
      aim(joint, end, target.clone().sub(joint.getWorldPosition(new Vector3())));
      end.quaternion.copy(joint.getWorldQuaternion(new Quaternion()).invert()).multiply(grip);
      end.rotateX(this.tilt);
    },
  };
}
