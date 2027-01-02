import { MathUtils } from '@/engine/math/linear';
import type { BoardingLayout } from './boardingLayout';
import { boardingLane, type ContactPoint as Point } from './boardingRoutes';
import { boardingRun } from './boardingRun';
import { runSpeed, runStride } from './CharacterController';
import { type Deck, supportAt, surveyDeckY, treadHeight } from './deck';
import type { AccessPose, DeckAnchor } from './peregrineBoarding';
import { rampEnd } from './ternDeck';

type Beat = {
  from: Point;
  to: Point;
  start: number;
  end: number;
  arc: number;
  heading: number;
  turn: number;
  travel: number;
  steps: number;
  ground: boolean;
  climb: boolean;
};

function ease(t: number) {
  const x = MathUtils.clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

// Measure boarding reach relative to the parked hull.
export function nearShip(layout: BoardingLayout, x: number, z: number) {
  if (layout.model === 'tern' && Math.hypot(x, z - rampEnd) <= 1) return true;
  if (layout.model === 'peregrine')
    return Math.hypot(Math.max(0, Math.abs(x) - 2.85), Math.max(0, Math.abs(z) - 3.65)) <= 1.65;
  return layout.hull.some(
    ({ center, half }) =>
      Math.hypot(
        Math.max(0, Math.abs(x - center.x) - half.x),
        Math.max(0, Math.abs(z - center.z) - half.z),
      ) <= 1.98,
  );
}

// Build the route once in ship metres. Local and remote pilots sample the same arc.
export class BoardingJump {
  private readonly beats: Beat[] = [];
  // Read-only contact and timing data for the pilot rig. The sweep and
  // multiplayer transfer still sample the original fixed-tick path.
  get segments(): readonly Readonly<Beat>[] {
    return this.beats;
  }

  readonly side: number;
  readonly route: 'nose' | 'wing' | 'rear';
  readonly returning: boolean;
  readonly duration: number;
  readonly takeoff: number;
  private readonly seatedAt: number;
  readonly sill: number;
  readonly floorY: number;
  readonly layout: BoardingLayout;
  readonly bow: boolean;
  private readonly origin: DeckAnchor;

  matches(anchor: DeckAnchor, returning: boolean, layout: BoardingLayout) {
    return (
      this.layout === layout &&
      this.returning === returning &&
      this.origin.x === anchor.x &&
      this.origin.z === anchor.z &&
      this.origin.yaw === anchor.yaw
    );
  }

  constructor(
    anchor: DeckAnchor,
    returning: boolean,
    floorY: number,
    layout: BoardingLayout,
    deck?: Deck,
  ) {
    this.layout = layout;
    const seat = { x: layout.seatX, y: layout.seatY, z: layout.seatZ };
    this.origin = anchor;
    this.returning = returning;
    const { x, z } = anchor;
    const s = x < seat.x ? -1 : 1;
    this.side = s;
    const nose = returning && z < -2.55 && Math.abs(x) < 2.35;
    // Between the belly and the engine there is room to run lengthwise
    // but no room to spin. Leave that slot in the direction already faced.
    const forwardSlot = z < 3.9 && Math.abs(x) < 1.65 && Math.cos(anchor.yaw) > 0;
    const rear = returning && z > 0.45 && !forwardSlot;
    const lane =
      layout.model === 'peregrine' ? null : boardingLane(layout.model, x, z, s, returning);
    this.bow = lane?.bow ?? nose;
    this.route = lane?.route ?? (nose ? 'nose' : rear ? 'rear' : 'wing');
    const ground = (x: number, z: number) => {
      const patch = deck && supportAt(deck, x, z);
      return { x, z, y: patch ? treadHeight(patch, z) : floorY };
    };
    const foot = ground(x, z);
    this.floorY = foot.y;
    // The thin inboard strake beside the seat and the outboard wing are at
    // different heights. Stay outside the fins and engine fairings aft.
    const root = { x: s * 1.067, y: 0.035, z: -0.812 };
    let p = returning ? foot : seat;
    let yaw = returning ? anchor.yaw : 0;
    let time = 0;
    let travel = 0;
    function toward(q: Point) {
      return Math.atan2(p.x - q.x, p.z - q.z);
    }
    const add = (
      to: Point,
      seconds: number,
      heading: number,
      arc = 0,
      onGround = false,
      climb = false,
    ) => {
      const turn = Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw));
      const steps = arc ? 0 : Math.hypot(to.x - p.x, to.z - p.z) / (climb ? 0.39 : runStride);
      this.beats.push({
        from: p,
        to,
        start: time,
        end: time + seconds,
        arc,
        heading: yaw,
        turn,
        travel,
        steps,
        ground: onGround,
        climb,
      });
      travel += steps;
      yaw += turn;
      p = to;
      time += seconds;
    };
    const run = (to: Point, onGround = true) => {
      const distance = Math.hypot(p.x - to.x, p.z - to.z);
      if (distance < 0.08) return;
      const heading = toward(to);
      const turn = Math.acos(Math.cos(heading - yaw));
      if (turn > (lane ? 0.18 : 0.55)) add(p, 0.09 + turn * 0.075, heading, 0, onGround);
      add(to, 0.12 + distance / runSpeed, heading, 0, onGround);
    };
    const spring = (to: Point, seconds: number, arc: number, onGround = false) => {
      const heading = toward(to);
      const turn = Math.acos(Math.cos(heading - yaw));
      add(p, 0.29 + turn * 0.08, heading, 0, onGround);
      add(to, seconds, heading, arc);
    };

    if (lane && layout.model === 'tern') {
      const toe = ground(0, rampEnd);
      if (returning) {
        const { pivot, steps } = boardingRun(layout, anchor, lane);
        if (pivot) add(ground(pivot.x, pivot.z), 0.32, yaw, 0, true);
        for (const stop of steps) run(ground(stop.x, stop.z));
        this.sill = time;
        add(p, 1.1, 0, 0, true);
        run(toe);
        for (const hold of lane.holds) run(hold, false);
        run(seat, false);
        add(seat, 1.1, 0);
      } else {
        this.sill = 0;
        add(seat, 1.1, 0);
        for (const hold of lane.holds.reverse()) run(hold, false);
        run(toe, false);
        run(foot);
        add(foot, 1.1, anchor.yaw, 0, true);
      }
    } else if (lane) {
      // The first jump catches the lip. Let the landing compress before
      // climbing, running along the hull or springing across an open gap.
      const contacts = lane.holds;
      if (!returning) contacts.reverse();
      const heavy = layout.sillY >= 1.3;
      const jumpTo = (to: Point, fromDeck = false) => {
        // Observers have the anchor and progress, but no terrain patch.
        // Match their timing even when the paws touch raised paving.
        const rise = Math.abs((to === foot ? surveyDeckY : to.y) - (fromDeck ? surveyDeckY : p.y));
        const span = Math.hypot(to.x - p.x, to.z - p.z);
        const arc = Math.max(0.39, 0.29 + span * 0.14, 0.34 + rise * 0.28);
        spring(to, Math.max(0.56, 0.48 + rise * 0.19, span * 0.24 + 0.28), arc, fromDeck);
      };
      if (returning) {
        const { pivot, steps } = boardingRun(layout, anchor, lane);
        if (pivot) add(ground(pivot.x, pivot.z), 0.32, yaw, 0, true);
        for (const stop of steps) run(ground(stop.x, stop.z));
      } else {
        add(seat, 0.3, 0);
      }
      for (const [i, to] of contacts.entries()) {
        const move = returning ? to.move : contacts[i - 1]?.move;
        if (i === 0 && !returning) {
          add(seat, 0.51, toward(to));
          add(to, heavy ? 0.77 : 0.68, yaw, 0.59 + Math.abs(to.y - seat.y) * 0.27);
        } else if (i === 0 || move === 'jump') {
          jumpTo(to, i === 0);
        } else {
          const heading = toward(to);
          const turn = Math.acos(Math.cos(heading - yaw));
          const distance = Math.hypot(p.x - to.x, p.z - to.z);
          const climb = move === 'climb';
          add(p, (climb ? 0.21 : 0.14) + turn * 0.064, heading);
          add(
            to,
            climb ? 0.23 + distance * 0.52 : 0.11 + distance / runSpeed,
            heading,
            0,
            false,
            climb,
          );
        }
      }
      if (returning) {
        this.sill = time;
        add(p, 0.72, toward(seat));
        add(seat, heavy ? 0.77 : 0.69, yaw, 0.55 + Math.abs(p.y - seat.y) * 0.29);
        add(seat, 0.53, 0);
        add(seat, 0.23, 0);
      } else {
        this.sill = 0;
        jumpTo(foot);
        add(foot, heavy ? 0.43 : 0.32, anchor.yaw, 0, true);
      }
    } else if (!returning) {
      this.sill = 0;
      add(seat, 0.3, 0);
      add(seat, 0.51, toward(root));
      add(root, 0.68, yaw, 0.55);
      spring(foot, 0.83, 0.85);
      add(foot, 0.32, anchor.yaw, 0, true);
    } else {
      if (nose) {
        // Clear the overhang first, even when starting under the nose.
        run(ground(MathUtils.clamp(x, -0.86, 0.86), Math.min(-5.18, z)));
        spring({ x: 0, y: 0.325, z: -3.2 }, 0.86, 0.96, true);
        add(p, 0.18, Math.PI);
        add({ x: 0, y: 0.411, z: -2.75 }, 0.44, Math.PI, 0, false, true);
      } else if (rear) {
        if (Math.abs(x) >= 2.1 && Math.abs(x) < 2.98 && z < 4.1) {
          // Make room for a pivot beside the nacelle.
          add(ground(s * 3.14, z), 0.32, yaw, 0, true);
        } else if (Math.abs(x) < 2.4) run(ground(x, Math.max(z, 4.55)));
        run(ground(s * 3.1, 4.18));
        spring({ x: s * 3.09, y: -0.045, z: 2.19 }, 0.78, 0.82, true);
        run({ x: s * 3.17, y: -0.12, z: 1.19 }, false);
        spring(root, 0.78, 0.87);
      } else {
        // Move out from underneath the wing before turning to jump back up.
        if (z > -0.9 && Math.abs(x) < 2.7) run(ground(x, -1.42));
        if (Math.abs(x) < 2.9 || z > -0.9 || z < -2.5) run(ground(s * 3.18, -1.48));
        spring(root, 0.84, 0.88, true);
      }
      this.sill = time;
      add(p, 0.72, toward(seat));
      add(seat, 0.69, yaw, nose ? 0.35 : 0.55);
      add(seat, 0.53, 0);
      add(seat, 0.23, 0);
    }
    this.duration = time;
    this.seatedAt = time - 0.76;
    this.takeoff = this.beats.find((beat) => beat.arc > 0)?.start ?? 0;
  }

  sample(out: AccessPose, elapsed: number) {
    const t = MathUtils.clamp(elapsed, 0, this.duration);
    const start = this.returning ? this.sill : 0;
    const open = ease((t - start) / 0.61);
    const seated = t - this.seatedAt;
    const close = ease((this.returning ? seated - 0.16 : t - 1.71) / 0.59);
    out.canopy =
      this.layout.model === 'tern'
        ? ease((t - start) / 1.1) - ease((t - this.duration + 1.1) / 1.1)
        : open - close;
    out.controls = this.returning ? ease((seated - 0.08) / 0.44) : 1 - ease((t - 0.28) / 0.43);
    // Blend through a sitting or standing pose before reaching for the controls.
    out.sit = this.returning ? ease((seated - 0.07) / 0.43) : ease((0.71 - t) / 0.43);
    out.time = t;
    out.stride = out.leap = out.flight = out.incline = out.turn = out.travel = out.coil = 0;
    out.gaze = this.returning
      ? 0.32 * Math.sin(Math.PI * ease((t - start) / 0.7))
      : -0.28 * Math.sin(Math.PI * ease((t - 1.19) / 0.67));
    for (let i = 0; i < this.beats.length; i++) {
      const beat = this.beats[i];
      if (!beat || t > beat.end) continue;
      const { from, to, heading, turn, arc, steps } = beat;
      const u = (t - beat.start) / (beat.end - beat.start);
      const f = arc
        ? to.y > from.y + 1
          ? u * u * (1.7 - 0.7 * u)
          : u
        : steps
          ? 0.7 * u + 0.3 * ease(u)
          : 0;
      const height = 4 * arc * u * (1 - u);
      out.position.set(
        from.x + (to.x - from.x) * f,
        from.y + (to.y - from.y) * (arc ? u : f) + height,
        from.z + (to.z - from.z) * f,
      );
      out.groundRun = beat.ground;
      out.climb = beat.climb;
      out.yaw = heading + turn * ease(u);
      out.turn = (turn * 6 * u * (1 - u)) / (beat.end - beat.start);
      out.travel = beat.travel + steps * f;
      if (steps) out.stride = ease(u * 5) * ease((1 - u) * 5);
      if (this.beats[i + 1]?.arc) {
        // Load the hindquarters before extension. Sample the recovery bend
        // of the authored leap backwards, without moving the paws off the skin.
        const remaining = beat.end - t;
        out.coil = ease((0.23 - remaining) / 0.15) * ease(remaining / 0.08);
      }
      if (this.layout.model === 'tern' && steps && Math.abs(from.y - to.y) > 0.5)
        out.incline =
          Math.atan2(to.y - from.y, Math.abs(to.z - from.z)) * ease(u * 6) * ease((1 - u) * 6);
      if (arc) {
        out.flight = u;
        out.leap = ease(u * 8);
        out.incline = Math.sin(Math.PI * u) * (to.y - from.y) * 0.19;
      } else if (this.beats[i - 1]?.arc) {
        const recover = Math.min(1, (t - beat.start) / 0.22);
        out.leap = 1 - ease((recover - 0.5) * 2);
        out.flight = 1 + recover;
      }
      // The nose slopes up toward the cockpit. Match the planted pose
      // between the two jumps and fade the tilt at each end of the contact.
      if (beat.climb && this.layout.model !== 'peregrine') {
        const slope = Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z));
        const effort = Math.sin(Math.PI * u);
        out.incline =
          MathUtils.clamp(slope + (this.returning ? 0.13 : -0.07), -0.42, 0.48) * effort;
        out.gaze += (this.returning ? 0.18 : -0.24) * effort;
      }
      if (this.layout.model === 'peregrine' && this.route === 'nose') {
        out.incline += 0.18 * ease((t - start + 0.77) / 0.15) * ease((start + 0.85 - t) / 0.13);
      }
      break;
    }
    return out;
  }
}
