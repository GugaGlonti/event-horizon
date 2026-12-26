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
  const engines = [{ x: 2, y: 0, z: 1.4, radius: 0.4 }];
  const world = {};
  const pilot = {};
  const appearance = { power: 1, tint: 0, speed: 0 };
  const frame = (time: number, power = 1, source = pilot, enabled = true, reset = 0) => {
    origin.update(position);
    trail.beginFrame(time, origin.position, world, reset, enabled);
    appearance.power = power;
    emitter.sample(trail, source, engines, position, orientation, appearance);
    return trail.projectHistory();
  };
  return { trail, origin, position, orientation, frame, appearance };
}

describe('engine contrails', () => {
  it('keeps settled particles in place through a turn and render-origin shift', () => {
    const { trail, origin, position, orientation, frame } = fixture();
    expect(frame(0)).toBe(0);
    position.z -= 20;
    expect(frame(0.05)).toBe(1);
    expect((trail.starts[0] ?? NaN) + origin.position.x).toBe(30_000_002);
    expect(trail.ends[2]).toBe(-18.25);
    expect(frame(0.2, 0)).toBe(1);
    const startZ = trail.starts[2];
    const endZ = trail.ends[2];

    position.z = -520;
    orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    expect(frame(0.21, 0)).toBe(1);
    expect(origin.position.z).toBe(-1024);
    expect((trail.starts[0] ?? NaN) + origin.position.x).toBe(30_000_002);
    expect((trail.starts[2] ?? NaN) + origin.position.z).toBeCloseTo(startZ ?? NaN, 4);
    expect((trail.ends[2] ?? NaN) + origin.position.z).toBeCloseTo(endZ ?? NaN, 4);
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
    const settledZ = trail.ends[2];
    expect(settledZ).toBeGreaterThan(2);
    expect(settledZ).toBeLessThan(32);
    expect(frame(0.3, 0)).toBe(1);
    expect(trail.ends[2]).toBe(settledZ);
  });

  it('gives fresh high-speed exhaust more aft clearance without moving settled particles', () => {
    const { trail, position, orientation, frame, appearance } = fixture();
    appearance.speed = 200;
    frame(0);
    position.x += appearance.speed * 0.05;
    expect(frame(0.05)).toBe(1);
    expect(frame(0.16, 0)).toBe(1);
    const slowEndZ = trail.ends[2] ?? NaN;

    appearance.speed = SUBLIGHT_CONFIG.boostMaxSpeed;
    expect(frame(0.17)).toBe(1);
    position.x += appearance.speed * 0.05;
    const count = frame(0.22);
    const slowEndIndex = (count - 1) * 4 + 2;
    expect(count).toBeGreaterThan(2);
    expect(trail.ends[2]).toBe(1.75);
    expect(trail.ends[slowEndIndex]).toBe(slowEndZ);

    appearance.speed = 200;
    orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    expect(frame(0.25, 0)).toBe(count);
    expect(trail.ends[2]).toBeGreaterThan(slowEndZ + 3);
    expect(trail.ends[slowEndIndex]).toBe(slowEndZ);
    expect(frame(0.33, 0)).toBe(count);
    const fastEnd = trail.ends.slice(0, 3);
    appearance.speed = SUBLIGHT_CONFIG.boostMaxSpeed;
    expect(frame(0.34)).toBe(count);
    expect(trail.ends.slice(0, 3)).toEqual(fastEnd);
    expect(trail.ends[slowEndIndex]).toBe(slowEndZ);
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
    expect(trail.ends[2]).toBe(fastEnd);
  });

  it('resolves a high-speed turn before the next timed emission', () => {
    const { trail, position, frame, appearance } = fixture();
    appearance.speed = SUBLIGHT_CONFIG.boostMaxSpeed;
    frame(0, 2.4);
    position.z -= appearance.speed * 0.02;
    const first = frame(0.02, 2.4);
    expect(first).toBeGreaterThan(1);
    expect(trail.ends[2]).toBe(position.z + 1.75);
    const cornerX = trail.ends[0];
    position.x += appearance.speed * 0.02;
    const second = frame(0.04, 2.4);
    const corner = (second - first) * 4;
    expect(second - first).toBeGreaterThan(1);
    expect(trail.ends[corner]).toBe(cornerX);
    expect(trail.ends[corner + 2]).toBeLessThan(position.z + 15);
    expect(trail.starts.slice(corner - 4, corner - 1)).toEqual(
      trail.ends.slice(corner, corner + 3),
    );
  });

  it('splits a long frame into connected short particles at maximum boost speed', () => {
    const { trail, position, frame, appearance } = fixture();
    appearance.speed = SUBLIGHT_CONFIG.boostMaxSpeed;
    frame(0, 2.4);
    position.z -= appearance.speed * 0.05;
    const count = frame(0.05, 2.4);
    expect(count).toBeGreaterThanOrEqual(4);
    expect(trail.ends[2]).toBe(position.z + 1.75);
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
