import { expect, it } from 'vitest';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { supportAt } from '@/engine/characters/deck';
import { portWalk } from '@/engine/characters/fieldWalk';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { type WalkingDestination, walkingRoute } from '@/engine/characters/portDirectory';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { eclipseRoom } from '@/engine/stations/eclipse';
import { sweepLocalBox } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { walkingTrail } from './helpers/walkingTrail';

const ports = SYSTEMS.flatMap(
  (system) =>
    system.stations?.flatMap((station) =>
      station.ports.map((port) => ({ system, station, port })),
    ) ?? [],
);
function visit(
  { system, station, port }: (typeof ports)[number],
  layout = boardingLayouts.peregrine,
) {
  const location = walkingBerth(station.id, port.id, system);
  if (!location) throw Error(`${station.id}/${port.id}`);
  const deck = new Concourse(location.key, 'standard', location.pad, false, layout, location.site);
  const ground = station.surfaceAnchor ? portWalk(new SystemRuntime(system), deck) : null;
  if (station.surfaceAnchor && !ground) throw Error(deck.id);
  return { deck, ground, access: new ShipBoarding('ship', [], ground ?? deck) };
}
function transfer(access: ShipBoarding) {
  if (!access.request()) throw Error(`${access.deck.id}/${access.layout.model}: ${access.blocked}`);
  for (let i = 0; i < 960 && access.traversing; i++) access.tick(1 / 120, neutralWalk);
  if (access.traversing) throw Error(`Transfer stalled at ${access.deck.id}`);
}
it('boards every hull on every catalogue pad and keeps the original lease identity', () => {
  for (const item of ports)
    for (const model of Object.values(boardingLayouts)) {
      const { access, deck } = visit(item, model);
      expect(deck.id).toBe(`${item.station.id}/${item.port.id}`);
      transfer(access);
      expect(access.walker?.grounded).toBe(true);
      transfer(access);
      expect(access.mode).toBe('seated');
    }
}, 60000);
function follow(
  deck: Concourse,
  access: ShipBoarding,
  trail: ReturnType<typeof walkingTrail>,
  id?: WalkingDestination,
) {
  const walker = access.walker;
  if (!walker) throw Error('Not on foot');
  const p = walker.pose.position;
  for (let tick = 0; tick < 120 * 132; tick++) {
    if (id) trail.record(p);
    const route = id ? walkingRoute(deck, id, p) : [];
    const step = id ? route[0] : trail.next(p);
    if (!step) {
      if (id) throw Error(`No step at ${p.toArray()}`);
      return;
    }
    const d = Math.hypot(step.x - p.x, step.z - p.z);
    if (route.length === 1 && d < 0.19) return;
    if (tick === 120 * 132 - 1)
      throw Error(`${deck.id} stuck at ${p.toArray()} going to ${id} via ${JSON.stringify(step)}`);
    if (deck.door.inReach(p) && !deck.door.fraction) deck.door.open(p);
    deck.step(tick / 120, 1 / 120, p, false);
    const h = Math.atan2(p.x - step.x, p.z - step.z) - walker.pose.orbit;
    access.tick(
      1 / 120,
      step === p
        ? neutralWalk
        : { ...neutralWalk, forward: Math.cos(h), right: -Math.sin(h), run: true },
    );
  }
}
for (const item of ports.filter(({ station }) => !station.surfaceAnchor)) {
  it(`${item.station.id}/${item.port.id} connects to shared interior and back`, () => {
    const { deck, access } = visit(item);
    transfer(access);
    const hall = deck.terminal && 'roomZ' in deck.terminal ? deck.terminal : null;
    const trail = walkingTrail();
    follow(deck, access, trail, deck.mantaLifts ? 'orbital' : (hall?.site ?? 'exchange'));
    const p = access.walker?.pose.position;
    const central = item.station.ports[0];
    if (!p || !central) throw Error('Missing walking pilot or central berth');
    expect(deck.room(p)).toBe(
      deck.mantaLifts ? 'Gate 01 Lounge' : (hall?.name ?? 'Station exchange'),
    );
    const local = new Vector3(p.x, p.y, p.z).applyQuaternion(
      new Quaternion().fromArray(item.port.orientation),
    );
    if (deck.site === 'eclipse')
      expect(local.z + item.port.position[2]).toBeCloseTo(eclipseRoom[2], 0);
    expect(local.x + item.port.position[0]).toBeCloseTo(
      deck.mantaLifts ? 130 : central.position[0] + (hall?.gate ?? 19.8),
      0,
    );
    expect(p.y + item.port.position[1]).toBeCloseTo(
      deck.mantaLifts ? -2 : deck.eclipseLift ? eclipseRoom[1] : central.position[1] - 1.397,
      2,
    );
    expect(access.request()).toBe(false);
    follow(deck, access, trail);
    transfer(access);
    expect(access.mode).toBe('seated');
  }, 25000);
}

it('connects each standard surface reception to local terrain in both directions', () => {
  for (const item of ports.filter(({ station }) => station.surfaceAnchor)) {
    const { deck, ground, access } = visit(item);
    if (deck.design !== 'city') continue;

    if (!ground) throw Error(deck.id);

    expect(
      access.restore({ x: 30, z: 54, yaw: Math.PI, orbit: Math.PI, pitch: 0.23 }),
      deck.id,
    ).toBe(true);
    for (let i = 0; i < 120 * 3; i++)
      access.tick(1 / 120, { ...neutralWalk, forward: 1, run: true });
    expect(ground.roaming, deck.id).toBe(true);
    for (let i = 0; i < 120 * 4 && ground.roaming; i++)
      access.tick(1 / 120, { ...neutralWalk, forward: -1, run: true });
    expect(ground.roaming, deck.id).toBe(false);
    expect(access.walker?.grounded, deck.id).toBe(true);
  }
}, 30000);

it('keeps new pressure structures outside every player approach and departure', () => {
  for (const { station, port } of ports) {
    for (const box of station.boxes) {
      if (!box.access) continue;
      const inverse = new Quaternion();
      if (box.orientation) inverse.fromArray(box.orientation).invert();
      const center = new Vector3().fromArray(box.center);
      const start = new Vector3().fromArray(port.approach).sub(center).applyQuaternion(inverse);
      const end = new Vector3().fromArray(port.position).sub(center).applyQuaternion(inverse);
      const half = new Vector3().fromArray(box.size).multiplyScalar(0.5);
      const path = new Vector3().subVectors(end, start);
      const name = `${station.id}/${port.id}`;
      expect(sweepLocalBox(start, path, half, 8.5, new Vector3(), true), name).toBeNull();
      expect(
        sweepLocalBox(end, path.multiplyScalar(-1), half, 8.5, new Vector3(), true),
        name,
      ).toBeNull();
    }
  }
});

it('places staff, approach points and landing gear on the supported floor of the assigned berth', () => {
  for (const item of ports) {
    const { deck } = visit(item);
    const points = [
      ...deck.residents.map((r) => r.center),
      ...deck.layout.struts.map((s) => s.center),
    ];
    if (deck.plan.courier) {
      const [x, z, u, v] = deck.plan.courier;
      for (let i = 0; i <= 16; i++)
        points.push(new Vector3(x + ((u - x) * i) / 16, 0, z + ((v - z) * i) / 16));
    }
    if (deck.plan.porter) {
      const [a, b, c] = deck.plan.porter;
      for (let i = 0; i <= 16; i++) points.push(new Vector3(a, 0, b + ((c - b) * i) / 16));
    }
    for (const contact of deck.contacts)
      if (contact.id === 'maintenance' || contact.id === 'directory') {
        const { x, z } = contact.body.center;
        points.push(new Vector3(x, 0, z + 1.5));
      }
    for (const p of points)
      expect(supportAt(deck, p.x, p.z)?.height, deck.id).toBeCloseTo(surveyDeckY, 4);
  }
}, 30000);
