import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import { RenderOrigin } from '@/engine/world/RenderOrigin';
import { EngineTrail, EngineTrailEmitter, TRAIL_LIFETIME } from '@/features/spacecraft/engineTrail';

function fixture() {
  const trail = new EngineTrail(SUBLIGHT_CONFIG.maxSpeed, SUBLIGHT_CONFIG.boostMaxSpeed);
  const emitter = new EngineTrailEmitter();
  const origin = new RenderOrigin();
  const position = new Vector3(30_000_000, 0, 0);
  const orientation = new Quaternion();
  const velocity = new Vector3();
  const air = { density: 0, airVelocity: new Vector3() };
  const engines = [{ x: 2, y: 0, z: 1.4, radius: 0.4 }];
  const world = {};
  const pilot = {};
  const appearance = { power: 1, tint: 0, speed: 0 };
  const frame = (
    time: number,
    power = 1,
    source = pilot,
    enabled = true,
    reset = 0,
    strength = 1,
  ) => {
    origin.update(position);
    trail.beginFrame(time, origin.position, world, reset, enabled, air);
    appearance.power = power;
    emitter.sample(trail, source, engines, position, orientation, appearance, velocity, strength);
    return trail.projectHistory();
  };
  return { trail, origin, position, orientation, frame, appearance, velocity, air, engines };
}

describe('engine contrails', () => {
  it('keeps drifting along the original axis through a turn and render-origin shift', () => {
    const { trail, origin, position, orientation, frame } = fixture();
    expect(frame(0)).toBe(0);
    position.z -= 20;
    expect(frame(0.05)).toBe(1);
    expect((trail.starts[0] ?? NaN) + origin.position.x).toBe(30_000_002);
    expect(trail.ends[2]).toBe(-18.25);
    expect(frame(0.2, 0)).toBe(1);
    const startZ = trail.starts[2] ?? NaN;
    const endZ = trail.ends[2] ?? NaN;

    position.z = -520;
    orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    expect(frame(0.21, 0)).toBe(1);
    expect(origin.position.z).toBe(-1024);
    expect((trail.starts[0] ?? NaN) + origin.position.x).toBe(30_000_002);
    const delta = (trail.starts[2] ?? NaN) + origin.position.z - startZ;
    expect(delta).toBeGreaterThan(0);
    expect(delta).toBeLessThan(0.1);
    expect((trail.ends[2] ?? NaN) + origin.position.z - endZ).toBeCloseTo(delta, 4);
  });

  it('pushes sideways-flight exhaust aft in the direction captured at emission', () => {
    const { trail, origin, position, orientation, frame } = fixture();
    frame(0);
    position.x += 20;
    expect(frame(0.05)).toBe(1);
    expect(trail.ends[2]).toBe(1.75);
    expect(trail.starts[2]).toBeGreaterThan(2);

    orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    expect(frame(0.1, 0)).toBe(1);
    expect(trail.ends[2]).toBeGreaterThan(2);
    expect((trail.ends[0] ?? NaN) + origin.position.x).toBe(30_000_022);
    expect(frame(0.2, 0)).toBe(1);
    const coastingZ = trail.ends[2];
    expect(coastingZ).toBeGreaterThan(2);
    expect(coastingZ).toBeLessThan(32);
    expect(frame(0.3, 0)).toBe(1);
    expect(trail.ends[2]).toBeGreaterThan(coastingZ ?? NaN);
  });

  it('gives fresh high-speed exhaust more aft clearance without accelerating older exhaust', () => {
    const { trail, position, orientation, frame, appearance } = fixture();
    appearance.speed = 200;
    frame(0);
    position.x += appearance.speed * 0.05;
    expect(frame(0.05)).toBe(1);
    expect(frame(0.16, 0)).toBe(1);
    const slowEndZ = trail.ends[2] ?? NaN;

    appearance.speed = SUBLIGHT_CONFIG.boostMaxSpeed;
    expect(frame(0.17)).toBe(1);
    position.x += appearance.speed * 0.04;
    const count = frame(0.21);
    const slowEndIndex = (count - 1) * 4 + 2;
    expect(count).toBeGreaterThan(2);
    expect(trail.ends[2]).toBe(1.75);
    const slowRate = ((trail.ends[slowEndIndex] ?? NaN) - slowEndZ) / 0.05;

    appearance.speed = 200;
    orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    expect(frame(0.25, 0)).toBe(count);
    expect(trail.ends[2]).toBeGreaterThan(slowEndZ + 3);
    expect(trail.ends[slowEndIndex]).toBeCloseTo(slowEndZ + slowRate * 0.09, 4);
    expect(frame(0.33, 0)).toBe(count);
    const fastEnd = trail.ends.slice(0, 3);
    appearance.speed = SUBLIGHT_CONFIG.boostMaxSpeed;
    expect(frame(0.34)).toBe(count);
    expect(trail.ends[0]).toBe(fastEnd[0]);
    expect(trail.ends[2]).toBeGreaterThan(fastEnd[2] ?? NaN);
    expect(trail.ends[slowEndIndex]).toBeCloseTo(slowEndZ + slowRate * 0.18, 4);
  });

  it('keeps adjacent particles joined while the nozzle turns and thrust changes', () => {
    const { trail, position, orientation, frame } = fixture();
    frame(0);
    position.x += 20;
    expect(frame(0.05)).toBe(1);
    position.x += 12;
    orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    // At this time the new strand is the live tip and the older segment is in history.
    expect(frame(0.075, 2.4)).toBe(2);
    expect(trail.starts.slice(0, 3)).toEqual(trail.ends.slice(4, 7));
    position.x += 12;
    expect(frame(0.1, 2.4)).toBe(2);
    expect(trail.starts.slice(0, 3)).toEqual(trail.ends.slice(4, 7));
  });

  it('retains lateral momentum through braking independent of frame rate and pause', () => {
    const run = (withSteps: boolean) => {
      const { velocity, position, trail, frame } = fixture();
      velocity.x = 100;
      frame(0);
      position.x += 5;
      frame(0.05);
      const nozzle = trail.ends[0] ?? NaN;
      velocity.x = -100;
      if (withSteps) {
        frame(0.15, 0);
        frame(0.2, 0);
        frame(0.2, 0);
      }
      expect(frame(0.45, 0)).toBe(1);
      expect((trail.ends[0] ?? NaN) - nozzle).toBeCloseTo(4.8, 4);
      return trail.ends.slice(0, 4);
    };
    expect(run(true)).toEqual(run(false));
  });

  it('captures crosswind at emission and ignores it in vacuum', () => {
    const run = (density: number) => {
      const { air, position, trail, frame } = fixture();
      air.density = density;
      air.airVelocity.x = 16;
      frame(0);
      position.z -= 15;
      frame(0.05);
      const nozzle = trail.ends[0] ?? NaN;
      air.airVelocity.x = -16;
      air.density = 0;
      expect(frame(0.55, 0)).toBe(1);
      return (trail.ends[0] ?? NaN) - nozzle;
    };
    expect(run(0)).toBe(0);
    expect(run(1)).toBeCloseTo(16 * (0.5 - (1 - Math.exp(-1.75)) / 3.5), 4);
  });

  it('adjusts thickness, light and persistence for thrust and local density', () => {
    const run = (power: number, density: number) => {
      const { air, position, trail, frame } = fixture();
      air.density = density;
      frame(0, power);
      position.z -= 10;
      expect(frame(0.05, power)).toBe(1);
      const width = trail.starts[3] ?? NaN;
      const brightness = trail.ends[3] ?? NaN;
      return { width, brightness, remaining: frame(1, 0) };
    };
    const cruise = run(1, 0);
    const boost = run(2.4, 0);
    const atmosphere = run(1, 1);
    expect(boost.width).toBeGreaterThan(cruise.width);
    expect(boost.brightness).toBeGreaterThan(cruise.brightness);
    expect(atmosphere.width).toBeGreaterThan(cruise.width);
    expect(atmosphere.brightness).toBeLessThan(cruise.brightness);
    expect([cruise.remaining, boost.remaining, atmosphere.remaining]).toEqual([0, 1, 1]);
  });

  it('carries distinct nozzle phases and ages across subdivisions and the live tip', () => {
    const { engines, frame, position, trail } = fixture();
    engines.push({ x: -2, y: 0, z: 1.4, radius: 0.4 });
    frame(0);
    position.z -= 64;
    expect(frame(0.05)).toBe(4);
    const flow = trail.flow;
    expect(flow[0]).not.toBe(flow[8]);
    expect(flow[0]).toBeCloseTo((flow[4] ?? NaN) + (flow[5] ?? NaN));
    expect(flow[2]).toBe(flow[7]);
    position.z -= 8;
    expect(frame(0.07)).toBe(6);
    // Tips are in mount order, followed by history in reverse insertion order.
    expect(flow[4]).toBeCloseTo((flow[8] ?? NaN) + (flow[9] ?? NaN));
    expect(flow[6]).toBe(flow[11]);
    expect(flow[7]).toBe(0);
  });

  it('widens, fades and expires after throttle is cut, using only effect time', () => {
    const { trail, position, frame } = fixture();
    frame(0);
    position.z -= SUBLIGHT_CONFIG.maxSpeed * 0.05;
    const count = frame(0.05);
    expect(count).toBeGreaterThan(1);
    const width = trail.starts[3];
    const gain = trail.ends[3];
    expect(frame(0.05, 0)).toBe(count);
    expect(trail.ends[3]).toBe(gain);
    expect(frame(1, 0)).toBe(count);
    expect(trail.starts[3]).toBeGreaterThan(width ?? 0);
    expect(trail.ends[3]).toBeLessThan(gain ?? 0);
    expect(frame(0.05 + TRAIL_LIFETIME, 0)).toBe(0);
  });

  it('leaves shorter particles that fade sooner at low speed with the same power', () => {
    const { trail, position, frame } = fixture();
    frame(0);
    position.z -= 75;
    const fastCount = frame(0.05);
    expect(fastCount).toBeGreaterThan(1);
    position.z -= 3;
    expect(frame(0.1)).toBe(fastCount + 1);
    expect(trail.starts[2]).toBe(trail.ends[6]);
    expect(trail.ends[2]).toBe(-76.25);
    expect(frame(0.2, 0)).toBe(fastCount + 1);
    const fastEnd = trail.ends[6];
    expect(frame(1, 0)).toBe(fastCount);
    expect(trail.ends[2]).toBeGreaterThan(fastEnd ?? NaN);
  });

  it('resolves a high-speed turn before the next timed emission', () => {
    const { trail, origin, position, frame, appearance } = fixture();
    appearance.speed = SUBLIGHT_CONFIG.boostMaxSpeed;
    frame(0, 2.4);
    position.z -= appearance.speed * 0.02;
    const first = frame(0.02, 2.4);
    expect(first).toBeGreaterThan(1);
    expect((trail.ends[2] ?? NaN) + origin.position.z).toBe(position.z + 1.75);
    const cornerX = (trail.ends[0] ?? NaN) + origin.position.x;
    position.x += appearance.speed * 0.02;
    const second = frame(0.04, 2.4);
    const corner = (second - first) * 4;
    expect(second - first).toBeGreaterThan(1);
    expect((trail.ends[corner] ?? NaN) + origin.position.x).toBe(cornerX);
    expect((trail.ends[corner + 2] ?? NaN) + origin.position.z).toBeLessThan(position.z + 15);
    expect(trail.starts.slice(corner - 4, corner - 1)).toEqual(
      trail.ends.slice(corner, corner + 3),
    );
  });

  it('splits a long frame into connected short particles at maximum boost speed', () => {
    const { trail, origin, position, frame, appearance } = fixture();
    appearance.speed = SUBLIGHT_CONFIG.boostMaxSpeed;
    frame(0, 2.4);
    position.z -= appearance.speed * 0.05;
    const count = frame(0.05, 2.4);
    expect(count).toBeGreaterThanOrEqual(4);
    expect((trail.ends[2] ?? NaN) + origin.position.z).toBe(position.z + 1.75);
    for (let index = 0; index < count * 4; index += 4) {
      expect(
        Math.abs((trail.starts[index + 2] ?? NaN) - (trail.ends[index + 2] ?? NaN)),
      ).toBeLessThan(42);
      if (index + 4 < count * 4) {
        expect(trail.starts.slice(index, index + 3)).toEqual(
          trail.ends.slice(index + 4, index + 7),
        );
      }
    }
  });

  it('keeps the boost tint at emission for each particle after boost ends', () => {
    const { trail, position, frame, appearance } = fixture();
    frame(0);
    position.z -= 12;
    expect(frame(0.05)).toBe(1);
    expect(trail.tints[0]).toBe(0);

    appearance.tint = 2;
    position.z -= 12;
    expect(frame(0.07)).toBe(2);
    expect(trail.tints.slice(0, 2)).toEqual(new Float32Array([2, 0]));
    position.z -= 12;
    expect(frame(0.1)).toBe(2);

    appearance.tint = 0;
    position.z -= 12;
    expect(frame(0.15)).toBe(3);
    expect(trail.tints.slice(0, 3)).toEqual(new Float32Array([0, 2, 0]));
    expect(frame(0.16, 0)).toBe(3);
    expect(trail.tints[1]).toBe(2);
  });

  it('keeps the visible tip color while boost changes before a sample is committed', () => {
    const { trail, position, frame, appearance } = fixture();
    frame(0);
    position.z -= 10;
    expect(frame(0.02)).toBe(1);
    expect(trail.tints[0]).toBe(0);

    appearance.tint = 1;
    position.z -= 10;
    expect(frame(0.03)).toBe(1);
    expect(trail.tints[0]).toBe(0);
    position.z -= 10;
    expect(frame(0.05)).toBe(1);
    expect(trail.tints[0]).toBe(0);
    position.z -= 10;
    expect(frame(0.07)).toBe(2);
    expect([...trail.tints.slice(0, 2)]).toEqual([1, 0]);

    appearance.tint = 2;
    position.z -= 10;
    expect(frame(0.08)).toBe(2);
    expect([...trail.tints.slice(0, 2)]).toEqual([1, 0]);
    position.z -= 10;
    expect(frame(0.1)).toBe(2);
    expect([...trail.tints.slice(0, 2)]).toEqual([1, 0]);
    position.z -= 10;
    expect(frame(0.12)).toBe(3);
    expect([...trail.tints.slice(0, 3)]).toEqual([2, 1, 0]);
  });

  it('draws a live tip between samples and leaves no bridge through a relocation or slot change', () => {
    const { position, frame, trail } = fixture();
    frame(0);
    position.z = -8;
    expect(frame(0.02)).toBe(1);
    expect(trail.ends[2]).toBe(-6.25);
    position.z = -22;
    expect(frame(0.05)).toBe(1);
    const lastNozzle = trail.ends[2] ?? NaN;
    position.z = -400;
    expect(frame(0.06)).toBe(1);
    expect(trail.ends[2]).toBeGreaterThanOrEqual(lastNozzle);
    expect(trail.ends[2]).toBeLessThan(lastNozzle + 6);
    position.z = -410;
    expect(frame(0.11, 1, {})).toBe(1);
    expect(trail.ends[2]).toBeGreaterThanOrEqual(lastNozzle);
    expect(trail.ends[2]).toBeLessThan(lastNozzle + 6);
  });

  it('fades new contrail samples independently of stored exhaust and breaks the path at zero', () => {
    const { position, frame, trail, appearance } = fixture();
    const ship = {};
    const emit = (time: number, strength: number) => {
      position.z -= 20;
      return frame(time, 2.4, ship, true, 0, strength);
    };
    appearance.tint = 2;
    emit(0, 1);
    expect(emit(0.05, 1)).toBe(1);
    const width = trail.starts[3];
    const opacity = trail.ends[3] ?? 0;
    expect(emit(0.1, 0.25)).toBe(2);
    expect(trail.starts[3]).toBe(width);
    expect(trail.ends[3]).toBeCloseTo(opacity * 0.25);
    expect(trail.ends[3]).toBeGreaterThan(0);
    expect(trail.ends[3]).toBeLessThan(trail.ends[7] ?? 0);
    expect([...trail.tints.slice(0, 2)]).toEqual([2, 2]);
    expect(emit(0.15, 0)).toBe(2);
    expect(emit(0.2, 1)).toBe(2);
    expect(emit(0.25, 1)).toBe(3);
  });

  it('lets source exhaust fade during alignment and clears it when the destination commits', () => {
    const { trail, origin, position, frame } = fixture();
    frame(0);
    position.z -= 20;
    expect(frame(0.05)).toBe(1);
    const sourceGain = trail.ends[3] ?? 0;
    expect(frame(0.25, 0)).toBe(1);
    expect(trail.ends[3]).toBeLessThan(sourceGain);
    trail.beginFrame(0.3, origin.position, {}, 0, true);
    expect(trail.projectHistory()).toBe(0);
  });

  it('clears on reset and when trail rendering is disabled', () => {
    const { position, frame } = fixture();
    const pilot = {};
    frame(0, 1, pilot);
    position.z = -20;
    expect(frame(0.05, 1, pilot)).toBe(1);
    expect(frame(0.06, 1, pilot, true, 1)).toBe(0);
    position.z = -40;
    expect(frame(0.11, 1, pilot, true, 1)).toBe(1);
    expect(frame(0.12, 1, pilot, false, 1)).toBe(0);
    expect(frame(0.13, 1, pilot, true, 1)).toBe(0);
  });
});
