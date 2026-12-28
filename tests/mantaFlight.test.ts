import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { mantaBay } from '@/engine/stations/mantaHangar';
import { orbitalGates, orbitalTraffic, trackedService } from '@/engine/stations/orbitalTraffic';
import { solaraId } from '@/engine/stations/solara';
import { approachSystems } from '@/features/stations/mantaThrusters';

describe.each(orbitalGates(solaraId).map((gate, index) => ({ gate, index, id: gate.id })))(
  'Manta service $id',
  ({ gate, index }) => {
    const sample = (seconds: number, delay = 0) => {
      const delays = Array(index + 1).fill(0);
      delays[index] = delay;
      const vessel = orbitalTraffic(
        solaraId,
        gate.offset + seconds + delay,
        delays,
        delay ? 1 << index : 0,
      ).find((v) => v.gateIndex === index);
      if (!vessel) throw Error('Missing scheduled vessel');
      return vessel;
    };
    const [, , dock, stay, release, reverse, pivot] = gate.timing;
    const clear = stay + release;
    it('deploys on descent, lifts vertically, then stows before the portal', () => {
      expect(approachSystems(sample(-dock)).gear).toBe(0);
      const lowering = approachSystems(sample(-dock * 0.75));
      expect(lowering.gear).toBeGreaterThan(0);
      expect(lowering.gear).toBeLessThan(1);
      expect(lowering.lift).toBeGreaterThan(0);
      expect(approachSystems(sample(0))).toMatchObject({ gear: 1, lift: 0 });
      const rising = sample(clear + 2);
      expect(rising.bridge).toBe(0);
      expect(rising.position[1]).toBeGreaterThan(0);
      expect(rising.position[2]).toBe(gate.position[2]);
      expect(approachSystems(rising).gear).toBe(1);
      const outside = sample(clear + reverse);
      expect(Math.abs(outside.position[2]) - outside.size[2] / 2).toBeGreaterThan(mantaBay.lip);
      expect(approachSystems(outside)).toMatchObject({ gear: 0, lift: 0 });
    });
    it('uses opposed thruster pairs to pivot level and lights the drives on departure', () => {
      const mid = sample(clear + reverse + pivot / 2);
      expect(mid.phase).toBe('pivot');
      const q = new Quaternion().fromArray(mid.orientation);
      expect(q.length()).toBeCloseTo(1, 8);
      const yaw = (t: number) => approachSystems(sample(clear + reverse + pivot * t)).yaw;
      expect(Math.abs(yaw(0.25))).toBeCloseTo(1);
      expect(yaw(0.25)).toBeCloseTo(-yaw(0.75));
      expect(yaw(0.5)).toBeCloseTo(0);
      expect(approachSystems(sample(-dock * 0.87)).brake).toBeGreaterThan(0);
      expect(approachSystems(sample(0)).brake).toBe(0);
      for (const t of [
        -dock * 1.5,
        -dock * 0.5,
        clear + reverse * 0.4,
        clear + reverse + pivot * 0.5,
      ]) {
        const up = new Vector3(0, 1, 0).applyQuaternion(q.fromArray(sample(t).orientation));
        expect(up.y).toBeCloseTo(1, 8);
      }
      const departure = sample(clear + reverse + pivot + 3);
      const forward = new Vector3(0, 0, -1).applyQuaternion(q.fromArray(departure.orientation));
      expect(forward.z).toBeCloseTo(Math.sign(gate.position[2]));
      expect(Math.abs(departure.position[0])).toBeGreaterThan(
        Math.abs(gate.position[0]) + mid.size[0],
      );
      expect(departure.thrust).toBeGreaterThan(0);
    });
    it('matches the derivative, held camera, feet and thruster timing throughout the maneuver', () => {
      for (const t of [-8, -4, clear + 2, clear + 6, clear + 12, clear + reverse + pivot * 0.4]) {
        const v = sample(t),
          paused = sample(t, 15);
        const epsilon = 0.0001;
        const derivative = new Vector3()
          .fromArray(sample(t + epsilon).position)
          .sub(new Vector3().fromArray(sample(t - epsilon).position))
          .divideScalar(2 * epsilon);
        expect(derivative.distanceTo(new Vector3().fromArray(v.velocity))).toBeLessThan(0.00001);
        expect(paused.position).toEqual(v.position);
        expect(paused.orientation).toEqual(v.orientation);
        expect(paused.velocity).toEqual([0, 0, 0]);
        expect(approachSystems(paused)).toEqual(approachSystems(v));
        expect(trackedService(gate, index, gate.offset + t)).toEqual(v.position);
      }
    });
  },
);
