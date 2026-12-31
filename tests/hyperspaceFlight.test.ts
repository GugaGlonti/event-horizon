import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AlignmentPath, alignmentSeconds } from '@/engine/navigation/alignmentPath';
import {
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_MOTION,
  HYPERSPACE_TIMING,
  HyperspaceController,
  hyperspaceArrivalRemainingDistance,
  hyperspaceDepartureDistance,
  hyperspaceReentrySpeed,
} from '@/engine/navigation/HyperspaceController';
import { routeArrival, travelDirection } from '@/engine/navigation/hyperspaceRoute';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/features/exploration/data/systems';
import { galaxyChartRoute } from '@/features/exploration/hyperspaceLane';
import { HyperspaceFlight, JUMP_MOTION } from '@/features/flight/HyperspaceFlight';

function setup() {
  const source = SYSTEMS[0],
    destination = SYSTEMS[1];
  if (!source || !destination) throw new Error('Missing fixtures.');
  const motion = new HyperspaceFlight();
  const position = new Vector3(8000, 500, 1900);
  const orientation = new Quaternion();
  motion.begin(position, orientation, travelDirection(source, destination));
  const jump = new HyperspaceController();
  jump.request(source.id, destination.id, [source.id, destination.id]);
  return { motion, jump, position, orientation, destination };
}

describe('continuous jump motion', () => {
  it('scales the turn with starting attitude and the fitted hull rate, including roll', () => {
    const initial = new Quaternion();
    const forward = new Vector3(0, 0, -1);
    const right = new Vector3(1, 0, 0);
    const aligned = alignmentSeconds(initial, forward, 1);
    const quarter = alignmentSeconds(initial, right, 1);
    const reverse = alignmentSeconds(initial, forward.clone().negate(), 1);
    expect(aligned).toBe(HYPERSPACE_TIMING.minTurnSeconds);
    expect(quarter).toBeGreaterThan(aligned);
    expect(reverse).toBeGreaterThan(quarter);
    expect(alignmentSeconds(initial, right, 0.8)).toBeGreaterThan(quarter);
    expect(alignmentSeconds(initial, right, 0.1)).toBe(HYPERSPACE_TIMING.maxTurnSeconds);
    expect(
      alignmentSeconds(initial.setFromAxisAngle(forward, Math.PI / 2), forward, 1),
    ).toBeCloseTo(quarter);
  });

  it.each([1.5, 5.37, 12])(
    'keeps the path, ETA and ignition synchronized on a %i s turn',
    (seconds) => {
      const jump = new HyperspaceController();
      const direction = new Vector3(1, 0, 0);
      const velocity = new Vector3(0, 0, -600);
      const position = new Vector3(),
        orientation = new Quaternion();
      const motion = new HyperspaceFlight();
      const path = new AlignmentPath(position, orientation, velocity, direction, seconds);
      motion.begin(position, orientation, direction, direction, null, path);
      jump.request('solara', 'vesper', ['vesper'], 0, seconds);
      expect(jump.duration('ALIGNMENT')).toBeCloseTo(seconds - 1);
      expect(jump.journeyDuration).toBeCloseTo(
        seconds + 2 + HYPERSPACE_TIMING.HYPERSPACE + HYPERSPACE_TIMING.EXITING,
      );
      jump.elapsed = seconds - 1 - 0.01;
      jump.advance(0.02);
      expect(jump.phase).toBe('ACCELERATING');
      expect(jump.alignmentProgress).toBeCloseTo((seconds - 0.99) / seconds);
      jump.elapsed = 1 - 0.0001;
      motion.sample(jump, position, orientation);
      const before = position.clone();
      jump.elapsed = 1;
      motion.sample(jump, position, orientation);
      expect(jump.alignmentProgress).toBeCloseTo(1);
      expect(jump.ignition).toBe(0);
      expect(position.distanceTo(path.end)).toBeLessThan(0.00001);
      expect(position.clone().sub(before).divideScalar(0.0001).x).toBeCloseTo(path.entrySpeed, 1);
      expect(new Vector3(0, 0, -1).applyQuaternion(orientation).distanceTo(direction)).toBeLessThan(
        1e-8,
      );
    },
  );

  it.each([0, 2000, 3000])(
    'preserves momentum from %i m/s through a bank and into acceleration',
    (speed) => {
      const { motion, jump, position, orientation } = setup();
      const origin = position.clone();
      const velocity = new Vector3(0, 0, -speed);
      const heading = new Vector3(1, 0, 0);
      const path = new AlignmentPath(origin, orientation, velocity, heading);
      motion.begin(position, orientation, heading, heading, null, path, [0, 0.65, 0]);
      const dt = 0.0001;
      jump.elapsed = dt;
      motion.sample(jump, position, orientation);
      expect(position.clone().sub(origin).divideScalar(dt).distanceTo(velocity)).toBeLessThan(0.02);
      expect((orientation.y * 2) / dt).toBeCloseTo(0.65, 3);
      jump.phase = 'ACCELERATING';
      jump.elapsed = HYPERSPACE_TIMING.overlapSeconds - dt;
      motion.sample(jump, position, orientation);
      const before = position.clone();
      jump.elapsed += dt;
      motion.sample(jump, position, orientation);
      const join = position.clone();
      const left = join.clone().sub(before).divideScalar(dt);
      jump.elapsed += dt;
      motion.sample(jump, position, orientation);
      const right = position.clone().sub(join).divideScalar(dt);
      expect(left.distanceTo(right)).toBeLessThan(0.02);
      expect(right.x).toBeGreaterThan(speed);
      jump.elapsed = HYPERSPACE_TIMING.overlapSeconds + 1;
      motion.sample(jump, position, orientation);
      expect(position.distanceTo(join)).toBeGreaterThan(right.x);
    },
  );

  it('keeps departure speed increasing through the stretch and crossing without a parked beat', () => {
    let previousSpeed = 0;
    let previousDistance = 0;
    const dt = HYPERSPACE_TIMING.straightSeconds / 240;
    for (let frame = 1; frame <= 240; frame++) {
      const distance = hyperspaceDepartureDistance(frame / 240);
      const speed = (distance - previousDistance) / dt;
      expect(speed).toBeGreaterThan(previousSpeed);
      previousDistance = distance;
      previousSpeed = speed;
    }
  });

  it('carries turn momentum through ignition without a second motion onset', () => {
    const { motion, jump, position, orientation } = setup();
    jump.phase = 'ACCELERATING';
    const cue = HYPERSPACE_ENTRY.ignitionStart * HYPERSPACE_TIMING.ACCELERATING;
    const delta = 0.001;
    jump.elapsed = cue - delta;
    motion.sample(jump, position, orientation);
    const before = position.clone();
    expect(jump.alignmentProgress).toBe(1);
    jump.elapsed = cue;
    motion.sample(jump, position, orientation);
    const atCue = position.clone();
    expect(jump.ignition).toBe(0);
    jump.elapsed = cue + delta;
    motion.sample(jump, position, orientation);
    expect(jump.ignition).toBeGreaterThan(0);
    const incoming = atCue.distanceTo(before) / delta;
    const outgoing = position.distanceTo(atCue) / delta;
    expect(incoming).toBeGreaterThan(480);
    expect(outgoing).toBeGreaterThan(incoming);
    expect(outgoing / incoming).toBeLessThan(1.01);
  });

  it('travels along the aligned route with one late acceleration burst', () => {
    const { motion, jump, position, orientation } = setup();
    const launch = position.clone();
    jump.phase = 'ACCELERATING';
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * 0.99;
    motion.sample(jump, position, orientation);
    const travel = position.clone().sub(launch);
    expect(travel.length()).toBeGreaterThan(JUMP_MOTION.entryDistanceM * 0.5);
    expect(travel.clone().normalize().dot(motion.direction)).toBeCloseTo(1);
  });

  it.each([8, 20, 30])(
    'keeps both distances and resume speed fixed at easing %i',
    (easeExponent) => {
      const tuning = { ...HYPERSPACE_MOTION, exitDistanceM: 50_000_000_000, easeExponent };
      expect(hyperspaceDepartureDistance(-1, tuning)).toBe(0);
      expect(hyperspaceDepartureDistance(1, tuning)).toBe(tuning.entryDistanceM);
      expect(hyperspaceDepartureDistance(2, tuning)).toBe(tuning.entryDistanceM);
      expect(hyperspaceArrivalRemainingDistance(-1, tuning)).toBe(tuning.exitDistanceM);
      expect(hyperspaceArrivalRemainingDistance(1, tuning)).toBe(0);
      expect(hyperspaceArrivalRemainingDistance(2, tuning)).toBe(0);
      const dt = 0.001;
      const startSpeed =
        (tuning.exitDistanceM -
          hyperspaceArrivalRemainingDistance(dt / HYPERSPACE_TIMING.EXITING, tuning)) /
        dt;
      const endSpeed =
        hyperspaceArrivalRemainingDistance(1 - dt / HYPERSPACE_TIMING.EXITING, tuning) / dt;
      expect(startSpeed / hyperspaceReentrySpeed(tuning)).toBeCloseTo(1, 10);
      expect(endSpeed).toBeCloseTo(tuning.resumeSpeedMps, 3);
      expect(startSpeed).toBeGreaterThan(endSpeed);
      const atBraking = HYPERSPACE_TIMING.EXITING * HYPERSPACE_EXIT.brakingStart;
      const beforeBraking = hyperspaceArrivalRemainingDistance(
        (atBraking - dt) / HYPERSPACE_TIMING.EXITING,
        tuning,
      );
      const afterBraking = hyperspaceArrivalRemainingDistance(
        (atBraking + dt) / HYPERSPACE_TIMING.EXITING,
        tuning,
      );
      expect((beforeBraking - afterBraking) / (2 * dt) / startSpeed).toBeCloseTo(1, 2);
    },
  );

  it('derives reentry speed from the selected exit distance', () => {
    const reference = {
      ...HYPERSPACE_MOTION,
      exitDistanceM: 6_480_261,
      easeExponent: 30,
      resumeSpeedMps: 100,
    };
    const longer = { ...reference, exitDistanceM: reference.exitDistanceM * 2 };
    expect(hyperspaceReentrySpeed(reference)).toBeCloseTo(8_000_000, 5);
    expect(hyperspaceReentrySpeed(longer)).toBeGreaterThan(hyperspaceReentrySpeed(reference));
    expect(hyperspaceArrivalRemainingDistance(0, longer)).toBe(longer.exitDistanceM);
  });

  it('aligns before ignition, stays continuous at entry, and bounds departure distance', () => {
    const { motion, jump, position, orientation } = setup();
    const start = position.clone();
    jump.elapsed = HYPERSPACE_TIMING.ALIGNMENT;
    motion.sample(jump, position, orientation);
    const beamStart = position.clone();
    const banked = orientation.clone();
    expect(new Vector3(0, 0, -1).applyQuaternion(orientation).dot(motion.direction)).toBeLessThan(
      0.999,
    );
    jump.phase = 'ACCELERATING';
    jump.elapsed = 0;
    motion.sample(jump, position, orientation);
    expect(position.equals(beamStart)).toBe(true);
    expect(orientation.angleTo(banked)).toBeLessThan(1e-7);
    jump.elapsed = HYPERSPACE_TIMING.overlapSeconds;
    motion.sample(jump, position, orientation);
    expect(position.distanceTo(start)).toBeGreaterThan(100);
    const entry = position.clone();
    expect(new Vector3(0, 0, -1).applyQuaternion(orientation).dot(motion.direction)).toBeCloseTo(1);
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING;
    motion.sample(jump, position, orientation);
    expect(position.distanceTo(entry)).toBeCloseTo(JUMP_MOTION.entryDistanceM);
    const threshold = position.clone();
    jump.phase = 'HYPERSPACE';
    jump.elapsed = 1000;
    motion.sample(jump, position, orientation);
    expect(position.distanceTo(threshold)).toBeLessThan(1e-9);
  });

  it('finishes at exactly the sampled exit pose with a forward cruise derivative', () => {
    const { motion, jump, position, orientation, destination } = setup();
    motion.arrive(new SystemRuntime(destination));
    jump.phase = 'EXITING';
    jump.elapsed = HYPERSPACE_TIMING.EXITING - 0.0001;
    motion.sample(jump, position, orientation);
    const before = position.clone();
    jump.elapsed = HYPERSPACE_TIMING.EXITING;
    motion.sample(jump, position, orientation);
    expect(position.distanceTo(before) / 0.0001).toBeCloseTo(JUMP_MOTION.resumeSpeedMps, 2);
    const lastFrame = position.clone();
    motion.finish(position, orientation);
    expect(position.distanceTo(lastFrame)).toBeLessThan(1e-9);
    expect(motion.active).toBe(false);
  });

  it('uses the same final route pose for offline and authoritative arrivals', () => {
    const { motion, jump, position, orientation, destination } = setup();
    const world = new SystemRuntime(destination);
    const arrival = routeArrival(world, motion.direction, 1000);
    motion.arrive(world);
    jump.phase = 'EXITING';
    jump.elapsed = HYPERSPACE_TIMING.EXITING;
    motion.sample(jump, position, orientation);
    expect(position.distanceTo(arrival.position)).toBeLessThan(1e-8);
    motion.setArrival(arrival.position.toArray(), arrival.orientation.toArray());
    motion.sample(jump, position, orientation);
    expect(position.distanceTo(arrival.position)).toBeLessThan(1e-8);
  });

  it('turns from a clear local launch to the galactic bearing under full tunnel coverage', () => {
    const { motion, jump, position, orientation, destination } = setup();
    const route = motion.direction.clone();
    motion.begin(position, orientation, route, new Vector3(0, 1, 0));
    jump.phase = 'HYPERSPACE';
    jump.elapsed = 0;
    motion.sample(jump, position, orientation);
    const entry = position.clone();
    const launch = orientation.clone();
    jump.elapsed = jump.duration('HYPERSPACE') * 0.05;
    motion.sample(jump, position, orientation);
    const halfway = orientation.clone();
    jump.elapsed = jump.duration('HYPERSPACE') * 0.1;
    motion.sample(jump, position, orientation);
    expect(launch.angleTo(halfway)).toBeGreaterThan(0.1);
    expect(launch.angleTo(halfway)).toBeCloseTo(halfway.angleTo(orientation), 7);
    expect(jump.coverage).toBe(1);
    expect(position.distanceTo(entry)).toBeLessThan(1e-8);
    expect(new Vector3(0, 0, -1).applyQuaternion(orientation).dot(route)).toBeCloseTo(1);
    const before = orientation.clone();
    motion.arrive(new SystemRuntime(destination));
    jump.phase = 'EXITING';
    jump.elapsed = 0;
    motion.sample(jump, position, orientation);
    expect(orientation.angleTo(before)).toBeLessThan(1e-7);
    expect(motion.direction.distanceTo(route)).toBeLessThan(1e-8);
  });

  it.each([
    ['solara', 'ignis', 1],
    ['ignis', 'solara', -1],
  ] as const)('banks with the plotted turn from %s to %s', (from, to, yawSign) => {
    const source = SYSTEMS.find((system) => system.id === from);
    const destination = SYSTEMS.find((system) => system.id === to);
    if (!source || !destination) throw new Error('Missing course.');
    const course = galaxyChartRoute(source, destination, SYSTEMS);
    if (!course) throw new Error('Missing chart route.');
    const motion = new HyperspaceFlight();
    const position = new Vector3();
    const orientation = new Quaternion();
    const direction = travelDirection(source, destination);
    motion.begin(position, orientation, direction, direction, course);
    const jump = new HyperspaceController();
    jump.request(from, to, [from, to], 67.2);
    jump.phase = 'HYPERSPACE';
    const straight = new HyperspaceFlight();
    straight.begin(position, orientation, direction);
    const previous = new Quaternion();
    let bank = 0;
    let yaw = 0;
    let drift = 0;
    let maxStep = 0;
    let gust = 0;
    for (let step = 0; step < 500; step++) {
      jump.elapsed = (step / 500) * jump.duration('HYPERSPACE');
      jump.flightElapsed = jump.journeyElapsed;
      motion.sample(jump, position, orientation);
      straight.sample(jump, position, orientation);
      // Subtract the same current on a straight course to isolate the plotted turn.
      bank = Math.max(bank, yawSign * (motion.ride.roll - straight.ride.roll));
      yaw = Math.max(yaw, yawSign * (motion.ride.yaw - straight.ride.yaw));
      drift = Math.max(drift, motion.shipOffset.length());
      maxStep = Math.max(maxStep, previous.angleTo(motion.shipRotation));
      previous.copy(motion.shipRotation);
      if (motion.ride.gust.impact > 0.4) {
        const attitude = motion.shipRotation.clone();
        const logicalPose = orientation.clone();
        const offset = motion.shipOffset.clone();
        motion.sample(jump, position, orientation);
        expect(attitude.angleTo(motion.shipRotation)).toBeLessThan(1e-7);
        expect(motion.shipOffset).toEqual(offset);
        motion.sample(jump, position, orientation, true);
        expect(orientation.angleTo(logicalPose)).toBeLessThan(1e-7);
        expect(motion.shipRotation.angleTo(new Quaternion())).toBe(0);
        expect(motion.shipOffset.length()).toBe(0);
        expect(motion.follow.x).toBe(0);
        gust++;
      }
    }
    expect(bank).toBeGreaterThan(0.24);
    expect(yaw).toBeGreaterThan(0.16);
    expect(drift).toBeGreaterThan(2);
    expect(drift).toBeLessThan(5);
    expect(maxStep).toBeLessThan(0.04);
    expect(gust).toBeGreaterThan(0);
    jump.elapsed = jump.duration('HYPERSPACE');
    motion.sample(jump, position, orientation);
    expect(motion.shipRotation.angleTo(new Quaternion())).toBe(0);
    expect(motion.viewRotation.angleTo(new Quaternion())).toBe(0);
    expect(motion.shipOffset.length()).toBe(0);
    expect(motion.follow.x).toBe(0);
    expect(motion.follow.y).toBe(0);
  });

  it('lets the chase camera follow the same path after the ship and settle before commit', () => {
    const { motion, jump, position, orientation } = setup();
    jump.phase = 'HYPERSPACE';
    jump.elapsed = 1.15;
    jump.flightElapsed = jump.journeyElapsed;
    motion.sample(jump, position, orientation);
    const past = { ...motion.ride };
    jump.elapsed += 0.34;
    jump.flightElapsed = jump.journeyElapsed;
    motion.sample(jump, position, orientation);
    expect(motion.follow.x).toBeCloseTo(past.x, 8);
    expect(motion.follow.y).toBeCloseTo(past.y, 8);
    expect(motion.follow.roll).toBeCloseTo(past.roll, 8);
    expect(Math.abs(motion.follow.x - motion.ride.x)).toBeGreaterThan(0.1);
    for (const phase of ['ACCELERATING', 'HYPERSPACE', 'EXITING'] as const) {
      jump.phase = phase;
      jump.elapsed = phase === 'EXITING' ? 0 : jump.duration(phase) - 0.05;
      motion.sample(jump, position, orientation);
      expect(motion.shipOffset.length()).toBe(0);
      expect(motion.follow.x).toBe(0);
      expect(motion.follow.y).toBe(0);
      expect(motion.shipRotation.angleTo(new Quaternion())).toBe(0);
    }
  });

  it('moves before tunnel coverage and retains fast arrival coasting through reveal', () => {
    const { motion, jump, position, orientation, destination } = setup();
    const launch = position.clone();
    jump.phase = 'ACCELERATING';
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.tunnelStart;
    motion.sample(jump, position, orientation);
    expect(jump.coverage).toBe(0);
    const uncoveredDistance = position.distanceTo(launch);
    expect(uncoveredDistance).toBeGreaterThan(JUMP_MOTION.entryDistanceM * 0.1);
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * ((1 + HYPERSPACE_ENTRY.tunnelStart) / 2);
    motion.sample(jump, position, orientation);
    expect(jump.coverage).toBeCloseTo(0.5);
    expect(position.distanceTo(launch)).toBeGreaterThan(uncoveredDistance);
    motion.arrive(new SystemRuntime(destination));
    jump.phase = 'EXITING';
    jump.elapsed =
      HYPERSPACE_TIMING.EXITING * ((HYPERSPACE_EXIT.revealStart + HYPERSPACE_EXIT.revealEnd) / 2);
    motion.sample(jump, position, orientation);
    const before = position.clone();
    jump.elapsed += 0.001;
    motion.sample(jump, position, orientation);
    expect(jump.coverage).toBeLessThan(0.5);
    expect(position.distanceTo(before) / 0.001 / hyperspaceReentrySpeed()).toBeCloseTo(1, 10);
  });

  it('puts most departure motion in the late burst and decreases exit speed toward cruise', () => {
    const { motion, jump, position, orientation, destination } = setup();
    const launch = position.clone();
    jump.phase = 'ACCELERATING';
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * 0.5;
    motion.sample(jump, position, orientation);
    expect(position.distanceTo(launch)).toBeLessThan(JUMP_MOTION.entryDistanceM * 0.01);

    motion.arrive(new SystemRuntime(destination));
    jump.phase = 'EXITING';
    let previousSpeed = Number.POSITIVE_INFINITY;
    for (const progress of [HYPERSPACE_EXIT.brakingStart, 0.75, 0.8, 0.9, 0.999]) {
      jump.elapsed = HYPERSPACE_TIMING.EXITING * progress;
      motion.sample(jump, position, orientation);
      const before = position.clone();
      jump.elapsed += 0.00001;
      motion.sample(jump, position, orientation);
      const speed = position.distanceTo(before) / 0.00001;
      expect(speed).toBeLessThanOrEqual(previousSpeed + 0.001);
      expect(speed).toBeGreaterThanOrEqual(JUMP_MOTION.resumeSpeedMps - 0.001);
      previousSpeed = speed;
    }
    expect(previousSpeed).toBeCloseTo(JUMP_MOTION.resumeSpeedMps, 2);
  });

  it('sweeps the arrival planet across the view while the tunnel is revealing real space', () => {
    const source = SYSTEMS[1],
      destination = SYSTEMS[0];
    if (!source || !destination) throw new Error('Missing fixtures.');
    const world = new SystemRuntime(destination);
    const center = world.positions.get(destination.defaultTargetId ?? '');
    if (!center) throw new Error('Missing arrival body.');
    const motion = new HyperspaceFlight();
    const position = new Vector3(),
      orientation = new Quaternion();
    motion.begin(position, orientation, travelDirection(source, destination));
    motion.arrive(world);
    const jump = new HyperspaceController();
    jump.phase = 'EXITING';
    jump.elapsed = HYPERSPACE_TIMING.EXITING * HYPERSPACE_EXIT.revealEnd;
    motion.sample(jump, position, orientation);
    const before = new Vector3().subVectors(center, position).normalize();
    jump.elapsed = HYPERSPACE_TIMING.EXITING * 0.6;
    motion.sample(jump, position, orientation);
    const after = new Vector3().subVectors(center, position).normalize();
    expect(before.angleTo(after)).toBeGreaterThan(Math.PI / 14);
    expect(jump.coverage).toBe(0);
  });
});
