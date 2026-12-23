import { describe, expect, it } from 'vitest';
import { SYSTEMS } from '@/features/exploration/data/systems';
import { galaxyChartRoute, traveledChartRoute } from '@/features/exploration/hyperspaceLane';
import {
  createTunnelCourseSample,
  sampleTunnelCourse,
  sampleTunnelMotion,
  TUNNEL_STORM,
  type TunnelMotionSample,
} from '@/features/exploration/hyperspaceTunnelMotion';

function sample(): TunnelMotionSample {
  return { flowTime: 0, spinCos: 1, spinSin: 0 };
}

describe('hyperspace tunnel motion', () => {
  it('sends light trails past the ship faster than wisps and cloud banks', () => {
    const motion = sample();
    const speeds = [
      TUNNEL_STORM.cloudSpeed,
      TUNNEL_STORM.wispSpeed,
      TUNNEL_STORM.streamSpeed,
      TUNNEL_STORM.streakSpeed,
    ];
    for (const initialDepth of [60, 100, 160]) {
      const previous = speeds.map(() => 0);
      for (let frame = 0; frame <= 15; frame++) {
        sampleTunnelMotion(frame / 120, false, motion);
        // Invert z = depth - flowTime * speed for a fixed feature in the cloud field.
        const radii = speeds.map((speed) => 3 / (initialDepth + motion.flowTime * speed));
        radii.forEach((radius, index) => {
          expect(radius).toBeGreaterThan(previous[index] ?? 0);
          if (frame > 0) expect(radius).toBeGreaterThan(radii[index - 1] ?? 0);
          previous[index] = radius;
        });
      }
    }
  });

  it('turns the wall sampling backward smoothly so the displayed spiral turns counterclockwise', () => {
    const motion = sample();
    sampleTunnelMotion(0, false, motion);
    for (let frame = 1; frame < 6000; frame++) {
      const before = { ...motion };
      sampleTunnelMotion(frame / 120, false, motion);
      const turn = Math.atan2(
        before.spinCos * motion.spinSin - before.spinSin * motion.spinCos,
        before.spinCos * motion.spinCos + before.spinSin * motion.spinSin,
      );
      const degreesPerSecond = (turn * 120 * 180) / Math.PI;
      expect(degreesPerSecond).toBeGreaterThan(-40);
      expect(degreesPerSecond).toBeLessThan(-38);
      expect(Math.hypot(motion.spinCos, motion.spinSin)).toBeCloseTo(1, 10);
    }
  });

  it('freezes travel and spin on the held clock and suppresses both for reduced motion', () => {
    const motion = sample();
    sampleTunnelMotion(4, false, motion);
    const held = { ...motion };
    sampleTunnelMotion(4, false, motion);
    expect(motion).toEqual(held);
    sampleTunnelMotion(4, true, motion);
    const still = { ...motion };
    sampleTunnelMotion(1000, true, motion);
    expect(motion).toEqual(still);
    expect(motion.flowTime).toBeCloseTo(0);
    expect(motion.spinCos).toBe(1);
    expect(motion.spinSin).toBe(0);
  });

  it('bends left and right with the plotted course in the ship’s current heading', () => {
    const source = SYSTEMS.find((system) => system.id === 'aether');
    const destination = SYSTEMS.find((system) => system.id === 'nivalis');
    const route = source && destination && galaxyChartRoute(source, destination, SYSTEMS);
    if (!route) throw new Error('Missing route.');
    const tunnel = createTunnelCourseSample();
    let left = 0;
    let right = 0;
    for (let step = 0; step <= 80; step += 1) {
      const progress = step / 100;
      const ship = traveledChartRoute(route, progress);
      const ahead = traveledChartRoute(route, progress + 90 / route.distance);
      const side =
        -(ahead.point.x - ship.point.x) * Math.sin(ship.heading) +
        (ahead.point.y - ship.point.y) * Math.cos(ship.heading);
      sampleTunnelCourse(route, progress, false, tunnel);
      if (Math.abs(side) > 4) {
        expect(Math.sign(tunnel.throat)).toBe(Math.sign(side));
      }
      left = Math.min(left, tunnel.throat);
      right = Math.max(right, tunnel.throat);
    }
    expect(left).toBeLessThan(-0.06);
    expect(right).toBeGreaterThan(0.06);
    sampleTunnelCourse(route, 0.99999, false, tunnel);
    expect(tunnel.throat).toBeCloseTo(0, 4);
    sampleTunnelCourse(route, 1, false, tunnel);
    expect(tunnel.offsets.every((offset) => offset === 0)).toBe(true);
    sampleTunnelCourse(route, 0.5, true, tunnel);
    expect(tunnel.throat).toBe(0);
    expect(tunnel.offsets.every((offset) => offset === 0)).toBe(true);
  });
});
