import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { OBB } from 'three/addons/math/OBB.js';
import { describe, expect, it } from 'vitest';
import { banks } from '@/engine/stations/mantaLiftLayout';
import {
  advanceOrbitalTraffic,
  foundryHoist,
  type OrbitalVessel,
  orbitalBoard,
  orbitalBoxes,
  orbitalGates,
  orbitalTraffic,
} from '@/engine/stations/orbitalTraffic';
import { upperDeck } from '@/engine/stations/solara';
import type { StationBox } from '@/engine/stations/stationTypes';
import { SYSTEMS } from '@/engine/world/systems';

const manta = 'solara-orbital',
  eclipse = 'nivalis-orbital',
  foundry = 'kharon-orbital';
const timetables = [
  [manta, 4, 30, 60],
  [foundry, 3, 60, 180],
] as const;
function lane(station: string, time: number, index = 0) {
  const vessel = orbitalTraffic(station, time).find((v) => v.gateIndex === index);
  if (!vessel) throw Error(`Missing visit at ${time}`);
  return vessel;
}
function obb(box: StationBox) {
  const rotation = new Quaternion().fromArray(box.orientation ?? [0, 0, 0, 1]);
  return new OBB(
    new Vector3().fromArray(box.center),
    new Vector3().fromArray(box.size).multiplyScalar(0.5),
    new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(rotation)),
  );
}

describe('scheduled orbital visits', () => {
  it.each(timetables)(
    'keeps gate reservations and the station cadence at %s',
    (station, count, short, long) => {
      const gates = orbitalGates(station);
      expect(gates).toHaveLength(count);
      const arrivals = gates
        .flatMap((g) => [-1, 0, 1].map((n) => g.offset + n * g.period))
        .sort((a, b) => a - b);
      for (const [i, t] of arrivals.entries()) {
        if (i > 0) {
          const gap = t - (arrivals[i - 1] ?? 0);
          expect(gap).toBeGreaterThanOrEqual(short);
          expect(gap).toBeLessThanOrEqual(long);
        }
        const traffic = orbitalTraffic(station, t);
        expect(traffic.filter((v) => v.eta === 0 && v.phase === 'turnaround')).toHaveLength(1);
        expect(new Set(traffic.map((v) => v.gate))).toHaveLength(traffic.length);
        for (const vessel of traffic) {
          const board = orbitalBoard(station, t)[vessel.gateIndex];
          expect(board).toMatchObject({
            gate: vessel.gate,
            id: vessel.id,
            flight: vessel.flight,
            origin: vessel.origin,
            destination: vessel.destination,
            phase: vessel.phase,
          });
        }
      }
      expect(orbitalTraffic(station, 10000000)).toEqual(orbitalTraffic(station, 10000000));
    },
  );
  it('lands, connects and pushes back through the nearer mouth at each upper platform', () => {
    const gates = orbitalGates(manta);
    const quadrants = new Set<string>();
    for (const [i, gate] of gates.entries()) {
      const [x, y, z] = gate.position;
      quadrants.add([Math.sign(x), Math.sign(z)].join('/'));
      const { halfLength, edge, wall, height } = upperDeck;
      for (const bank of banks) expect(Math.abs(bank - z) - halfLength).toBeGreaterThan(8.5);
      const at = (t: number) => lane(manta, gate.offset + t, i);
      const inbound = at(-10);
      expect(Math.sign(inbound.velocity[2])).toBe(-Math.sign(z));
      expect(inbound.position[1]).toBeGreaterThan(y);
      const ship = at(12);
      expect(ship.position).toEqual(gate.position);
      expect(ship.bridge).toBe(1);
      expect(Math.abs(x) - ship.size[0] / 2).toBeGreaterThan(edge);
      expect(ship.size[2] / 2).toBeLessThan(halfLength);
      expect(y - ship.size[1] / 2 - height).toBeCloseTo(0.01);
      const arm = orbitalBoxes(ship)[1];
      if (!arm) throw Error('Missing passenger bridge');
      expect(arm.center[2]).toBe(z);
      expect(Math.abs(arm.center[0]) + arm.size[0] / 2).toBeCloseTo(wall);
      expect(Math.abs(arm.center[0]) - arm.size[0] / 2).toBeCloseTo(
        Math.abs(x) + ship.size[0] * 0.32,
      );
      expect(at(45).bridge).toBeGreaterThan(0);
      expect(at(45).bridge).toBeLessThan(1);
      const leaving = at(53);
      expect(orbitalBoxes(leaving)).toHaveLength(1);
      expect(Math.sign(leaving.velocity[2])).toBe(Math.sign(z));
      expect(leaving.position[1]).toBeGreaterThan(y);
    }
    expect(quadrants.size).toBe(4);
  });
  it('keeps the observatory clear throughout the former service cycle', () => {
    for (const time of [0, 250, 380, 860, 1280, 1760]) {
      expect(orbitalTraffic(eclipse, time)).toEqual([]);
      expect(orbitalBoard(eclipse, time)).toEqual([]);
    }
  });
  it('retains the passenger and freight rosters', () => {
    const types = new Set(
      timetables.flatMap(([id]) =>
        orbitalGates(id).flatMap((g) =>
          [0, 1].map((i) => lane(id, g.offset + g.period * i, orbitalGates(id).indexOf(g)).type),
        ),
      ),
    );
    expect(types).toEqual(new Set(['liner', 'commuter', 'freighter', 'tanker', 'tug']));
    expect(orbitalTraffic('vesper-outpost', 100)).toEqual([]);
  });
  it('pauses only the occupied lane including its successor then resumes without catching up', () => {
    const delays = [0, 0, 0, 0];
    const start = lane(manta, 0);
    let mask = 0;
    for (let i = 1; i <= 1800; i++)
      mask = advanceOrbitalTraffic(manta, i * 0.125, 0.125, delays, (v) => v.gateIndex === 0);
    expect(mask).toBe(1);
    const t = 225,
      held = orbitalTraffic(manta, t, delays, mask);
    expect(held[0]).toMatchObject({
      held: true,
      velocity: [0, 0, 0],
      id: start.id,
      position: start.position,
      loading: start.loading,
    });
    expect(orbitalBoard(manta, t, delays, mask)[0]).toMatchObject({
      held: true,
      flight: start.flight,
    });
    expect(delays).toEqual([t, 0, 0, 0]);
    expect(advanceOrbitalTraffic(manta, t + 0.25, 0.25, delays, () => false)).toBe(0);
    expect(orbitalTraffic(manta, t + 0.25, delays)[0]).toEqual(lane(manta, 0.25));
  });
  it.each(timetables)(
    'separates all hulls even when adjacent lanes are held independently at %s',
    (id) => {
      // Enclose every yaw in the half diagonal of each footprint, including
      // a vessel stopped mid-pivot. Vertical arrivals can climb 28 metres.
      const envelopes = orbitalGates(id).map((gate, index) => {
        const sizes = gate.services.map(
          (_, cycle) => lane(id, gate.offset + cycle * gate.period, index).size,
        );
        return {
          x: gate.position[0],
          y: gate.position[1],
          z: gate.position[2],
          direction: gate.yaw === 0 ? 1 : -1,
          radius: Math.max(...sizes.map(([w, , l]) => Math.hypot(w, l) / 2)),
          height: Math.max(...sizes.map(([, h]) => h / 2)),
        };
      });
      for (const [i, a] of envelopes.entries()) {
        for (const b of envelopes.slice(i + 1)) {
          const across = Math.abs(a.x - b.x) - a.radius - b.radius;
          const above = Math.abs(a.y - b.y) - a.height - b.height - 28;
          // Opposite Manta lanes diverge from their nearest approach
          // point. Their Z intervals remain separated for every delay.
          const along =
            a.direction === b.direction
              ? -Infinity
              : (a.z - b.z) * a.direction - a.radius - b.radius;
          expect(Math.max(across, above, along)).toBeGreaterThan(0);
        }
      }
    },
  );
  it.each(timetables)(
    'matches velocities and poses at all internal phase boundaries at %s',
    (station) => {
      const gate = orbitalGates(station)[0];
      if (!gate) throw Error('missing gate');
      const [a, b, c] = gate.timing;
      let t = gate.offset - a - b - c;
      const near = (v: OrbitalVessel) => new Vector3().fromArray(v.position);
      for (const duration of gate.timing.slice(0, -1)) {
        t += duration;
        const before = lane(station, t - 1e-5),
          next = lane(station, t + 1e-5);
        expect(next.id).toBe(before.id);
        expect(next.phase).not.toBe(before.phase);
        expect(near(next).distanceTo(near(before))).toBeLessThan(0.003);
        expect(
          new Vector3()
            .fromArray(next.velocity)
            .distanceTo(new Vector3().fromArray(before.velocity)),
        ).toBeLessThan(0.002);
        expect(
          Math.abs(
            new Quaternion()
              .fromArray(before.orientation)
              .dot(new Quaternion().fromArray(next.orientation)),
          ),
        ).toBeCloseTo(1, 6);
        expect(next.bridge).toBeCloseTo(before.bridge, 5);
        expect(next.thrust).toBeCloseTo(before.thrust, 5);
      }
    },
  );
  it('delivers exactly eight crates and parks the hoist between freighters', () => {
    const deliveries = new Set<string>();
    let previous = 0;
    for (let i = 0; i < 1280; i++) {
      const v = lane(foundry, -46 + i * 0.1),
        hoist = foundryHoist(v);
      if (!hoist) throw Error('missing hoist');
      expect(orbitalBoxes(v)[2]?.center).toEqual([hoist.x, (hoist.y - 5 + 52) * 0.5, hoist.z]);
      if (hoist.loaded !== previous) {
        expect(hoist.loaded).toBe(previous + 1);
        expect(hoist.carrying).toBe(false);
        expect(hoist.y).toBeCloseTo(22);
        deliveries.add([hoist.x, hoist.z].join('/'));
        previous = hoist.loaded;
      }
    }
    expect(deliveries).toEqual(
      new Set([26, 49, 114, 137].flatMap((z) => [88, 108].map((x) => [x, z].join('/')))),
    );
    expect(foundryHoist(lane(foundry, 140))).toEqual({
      x: 53,
      y: 40,
      z: 31,
      carrying: false,
      loaded: 8,
    });
    expect(foundryHoist(lane(manta, 0))).toBeNull();
  });
  it.each(timetables)(
    'keeps moving hulls clear of the actual structure and all reserved approaches at %s',
    (id) => {
      const station = SYSTEMS.flatMap((s) => s.stations ?? []).find((s) => s.id === id);
      if (!station) throw Error('missing orbital');
      const obstacles = station.boxes.map(obb);
      for (const p of station.ports) {
        const [x, y, z] = p.position;
        obstacles.push(
          obb({
            center: [x, y + 20, (z + p.approach[2]) / 2],
            size: [21, 61, p.approach[2] - z + 21],
            role: 'arm',
          }),
        );
      }
      for (const [i, g] of orbitalGates(id).entries()) {
        const [a, b, c] = g.timing;
        for (let t = g.offset - a - b - c; t < g.offset - a - b - c + g.period * 2; t += 0.5) {
          const v = orbitalTraffic(id, t).find((ship) => ship.gateIndex === i);
          if (!v) continue;
          const box = orbitalBoxes(v)[0];
          if (!box) throw Error('missing hull');
          const hull = obb(box);
          if (Math.abs(hull.center.z) > 1400) continue;
          for (const other of obstacles) {
            if (
              hull.center.distanceToSquared(other.center) >
              (other.halfSize.length() + hull.halfSize.length()) ** 2
            )
              continue;
            if (hull.intersectsOBB(other))
              throw Error(`${v.gate} ${v.phase} ${t}s: ${v.position} vs ${other.center.toArray()}`);
          }
        }
      }
    },
  );
});
