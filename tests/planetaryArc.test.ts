import { describe, expect, it } from 'vitest';
import { PLAYER_SHIP } from '@/engine/combat/config';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { AUTOPILOT_MAX_POINTS } from '@/engine/navigation/autopilotTurns';
import { PlanetaryArc, RouteSpan } from '@/engine/navigation/planetaryArc';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { snapshotSchema } from '@/engine/network/protocol';
import { SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { RouteLine } from '@/features/flight/camera/RouteLine';

describe('planetary autopilot', () => {
  it('takes the outer tangent from maximum speed to the far side of Pelagos', () => {
    const room = new MultiplayerWorld('solara');
    const id = 'pelagos-capital-0';
    const { ship, inputs, autopilot } = room.addPlayer(
      'pilot',
      'Pilot',
      undefined,
      'vesper',
      undefined,
      id,
    );
    const center = room.system.positions.get('pelagos');
    const planet = room.system.definition.bodies.find((body) => body.id === 'pelagos');
    if (!center || !planet) throw new Error('Missing Pelagos');
    expect(ship.velocity.length()).toBeCloseTo(SUBLIGHT_CONFIG.boostMaxSpeed);
    const hull = ship.health.hull;
    const radial = new Vector3();
    const start = ship.position.clone().sub(center);
    let flown = 0,
      turnHeight = 0,
      levelSeconds = 0,
      peakClimb = 0,
      maxPoints = 0;
    for (let seq = 1; seq <= 340 * room.tickRate; seq++) {
      inputs.accept({
        ...neutralInput(seq),
        paused: false,
        autopilot: { kind: 'contact', id, revision: 1 },
      });
      const before = ship.position.clone();
      room.step();
      flown += ship.position.distanceTo(before);
      if (seq === 1) {
        // Braking starts on the straight, well before the long normal-speed cruise.
        expect(autopilot.readout?.brakeIn).toBeLessThan(start.length() / 4);
        expect(autopilot.readout?.seconds).toBeGreaterThan(100);
      }
      if (autopilot.guidanceStage === 'Landed') break;
      radial.subVectors(ship.position, center);
      const altitude = radial.length() - planet.radius;
      const vertical = ship.velocity.dot(radial.normalize());
      if (!turnHeight && -vertical < ship.velocity.length() * Math.cos(Math.PI / 36))
        turnHeight = altitude;
      if (altitude > 5000) peakClimb = Math.max(peakClimb, vertical);
      if (altitude > 5000 && altitude < 10000 && Math.abs(vertical) < 10)
        levelSeconds += 1 / room.tickRate;
      maxPoints = Math.max(maxPoints, autopilot.plannedPath.length);
    }
    expect(turnHeight).toBeGreaterThan(0.8 * (start.length() - planet.radius));
    // Compare actual flight with the unobstructed tangent + great-circle lower bound.
    const tangent = Math.acos(planet.radius / start.length());
    const shortest =
      start.length() * Math.sin(tangent) + planet.radius * (radial.angleTo(start) - tangent);
    expect(flown).toBeLessThan(1.03 * shortest);
    expect(levelSeconds).toBeGreaterThan(45);
    expect(peakClimb).toBeLessThan(10);
    expect(maxPoints).toBeLessThanOrEqual(AUTOPILOT_MAX_POINTS);
    expect(radial.angleTo(start)).toBeGreaterThan(Math.PI * 0.9);
    expect(autopilot.guidanceStage).toBe('Landed');
    expect(ship.health.hull).toBe(hull);
  }, 30000);

  it('banks along the published Serein Haven route, descends and lands with a level hull', () => {
    const room = new MultiplayerWorld('aether');
    const pilot = room.addPlayer('pilot', 'Pilot');
    const { ship, autopilot } = pilot;
    const center = room.system.positions.get('serein');
    if (!center) throw new Error('Missing Serein');
    const hull = ship.health.hull;
    const previous = new Vector3();
    const right = new Vector3();
    const radial = new Vector3();
    const line = new RouteLine();
    const origin = new Vector3(-2460672, 30720, -1500160);
    let segments = 0,
      peakTurn = 0,
      bank = 0,
      level = Infinity;
    let descent = 0,
      launchBank = 0;
    for (let seq = 1; seq <= 320 * room.tickRate; seq++) {
      pilot.inputs.accept({
        ...neutralInput(seq),
        paused: false,
        autopilot: { kind: 'contact', id: 'serein-outpost-2', revision: 1 },
      });
      room.step();
      const t = seq / room.tickRate;
      if (autopilot.readout?.phase !== 'flying') break;
      radial.subVectors(ship.position, center).normalize();
      right.set(1, 0, 0).applyQuaternion(ship.orientation);
      if (t < 10) launchBank = Math.max(launchBank, Math.abs(right.dot(radial)));
      if (t === 100) {
        bank = Math.abs(right.dot(radial));
        const snapshot = room.snapshot(pilot.id, 100000);
        expect(snapshotSchema.safeParse(snapshot).success).toBe(true);
        const path = snapshot.autopilot?.path;
        if (!path) throw new Error('Missing authority route');
        expect(path.length).toBeLessThanOrEqual(AUTOPILOT_MAX_POINTS);
        segments = line.sample(
          path,
          1,
          ship.position.clone().sub(origin),
          origin,
          true,
          ship.velocity.length(),
          0,
        );
        expect(segments).toBeGreaterThan(path.length);
        expect(
          line.points[segments]
            ?.clone()
            .add(origin)
            .distanceTo(new Vector3().fromArray(path.at(-1) ?? [])),
        ).toBeLessThan(0.001);
      }
      if (t === 105) {
        // Compare five seconds of actual flight to the earlier render-space prediction.
        const position = ship.position.clone().sub(origin);
        let closest = Infinity;
        for (let i = 0; i < segments; i++) {
          const a = line.points[i],
            b = line.points[i + 1];
          if (!a || !b) continue;
          const axis = b.clone().sub(a);
          const fraction = position.clone().sub(a).dot(axis) / axis.lengthSq();
          closest = Math.min(
            closest,
            a
              .clone()
              .lerp(b, Math.min(1, Math.max(0, fraction)))
              .distanceTo(position),
          );
        }
        expect(closest).toBeLessThan(100);
      }
      // Check the high-speed arc up to the slower overhead turn into the vertical descent.
      if (t >= 20 && ship.velocity.length() > 1000) {
        if (!autopilot.followingArc) throw new Error(`Lost curve at ${t}s`);
        peakTurn = Math.max(peakTurn, ship.velocity.angleTo(previous));
      }
      if (t > 90 && ship.velocity.dot(radial) < -50) descent += 1 / room.tickRate;
      if (autopilot.guidanceStage === 'Final approach') level = Math.abs(right.dot(radial));
      previous.copy(ship.velocity);
    }
    expect(launchBank).toBeLessThan(0.5);
    expect(peakTurn).toBeLessThan(0.003);
    expect(bank).toBeGreaterThan(0.12);
    expect(bank).toBeLessThan(0.55);
    expect(descent).toBeGreaterThan(25);
    expect(level).toBeLessThan(0.05);
    expect(autopilot.readout?.stage).toBe('Landed');
    expect(ship.health.hull).toBe(hull);
  }, 30000);

  it('keeps descending when the shallow Pelagos Fields arc hands off to the pad', () => {
    const room = new MultiplayerWorld('solara');
    const pilot = room.addPlayer('pilot', 'Pilot');
    const center = room.system.positions.get('pelagos');
    if (!center) throw new Error('Missing Pelagos');
    const radial = new Vector3();
    let descending = false,
      climb = -Infinity;
    for (let seq = 1; seq <= 200 * room.tickRate; seq++) {
      pilot.inputs.accept({
        ...neutralInput(seq),
        paused: false,
        autopilot: { kind: 'contact', id: 'pelagos-regional-4', revision: 1 },
      });
      room.step();
      const { ship, autopilot } = pilot;
      if (autopilot.landing) break;
      radial.subVectors(ship.position, center).normalize();
      if (autopilot.followingArc && ship.position.distanceTo(center) < 190000) descending = true;
      if (descending) climb = Math.max(climb, ship.velocity.dot(radial));
    }
    expect(descending).toBe(true);
    expect(climb).toBeLessThan(5);
    expect(pilot.autopilot.landing).toBe(true);
  }, 30000);

  it('joins uneven spans tangentially and bounds the deviation of every swept chord', () => {
    const a = new Vector3(-200, 30, 0),
      b = new Vector3(),
      c = new Vector3(1000, 300, -70);
    const left = new RouteSpan().fit(null, a, b, c);
    const right = new RouteSpan().fit(a, b, c, null);
    expect(left.tangent(1, new Vector3()).distanceTo(right.tangent(0, new Vector3()))).toBeLessThan(
      1e-10,
    );
    for (let i = 0; i <= 100; i++) {
      const t = i / 100;
      expect(right.point(t, new Vector3()).distanceTo(b.clone().lerp(c, t))).toBeLessThanOrEqual(
        right.deviation,
      );
    }
  });

  it('handles opposite endpoints and rejects an obstruction inside a span', () => {
    const start = new Vector3(0, 0, 220000),
      end = new Vector3(0, 0, -200500);
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(start, new Quaternion(), 0, 'travel');
    const arc = new PlanetaryArc(new Vector3(), false);
    expect(arc.build(start, end, 201000, () => true, ship, null)).toBe(true);
    expect(arc.points.every((point) => Number.isFinite(point.length()))).toBe(true);
    const blocked = new PlanetaryArc(arc.center, false);
    expect(
      blocked.build(
        start,
        end,
        201000,
        (a, b, padding) => !(a.z >= 0 && b.z <= 0 && padding > 0),
        ship,
        arc,
      ),
    ).toBe(false);
  });
});
