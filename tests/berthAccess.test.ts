import { expect, it } from 'vitest';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { portWalk } from '@/engine/characters/fieldWalk';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { type WalkingDestination, walkingRoute } from '@/engine/characters/portDirectory';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { sweepLocalBox } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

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
function follow(deck: Concourse, access: ShipBoarding, id: WalkingDestination) {
  const walker = access.walker;
  if (!walker) throw Error('Not on foot');
  const p = walker.pose.position;
  for (let tick = 0; tick < 120 * 132; tick++) {
    const [step, ...rest] = walkingRoute(deck, id, p);
    if (!step) throw Error(`No step at ${p.toArray()}`);
    const d = Math.hypot(step.x - p.x, step.z - p.z);
    if (!rest.length && d < 0.19) return;
    if (tick === 120 * 132 - 1)
      throw Error(`${deck.id} stuck at ${p.toArray()} going to ${id} via ${JSON.stringify(step)}`);
    if (deck.door.inReach(p) && !deck.door.fraction) deck.door.open(p);
    deck.step(tick / 120, 1 / 120, p, false);
    const h = Math.atan2(p.x - step.x, p.z - step.z) - walker.pose.orbit;
    access.tick(1 / 120, { ...neutralWalk, forward: Math.cos(h), right: -Math.sin(h), run: true });
  }
}
for (const item of ports.filter(({ station }) => !station.surfaceAnchor)) {
  it(`${item.station.id}/${item.port.id} connects to shared interior and back`, () => {
    const { deck, access } = visit(item);
    transfer(access);
    const hall = deck.terminal && 'roomZ' in deck.terminal ? deck.terminal : null;
    follow(deck, access, hall?.site ?? 'exchange');
    const p = access.walker?.pose.position;
    const central = item.station.ports[0];
    if (!p || !central) throw Error('Missing walking pilot or central berth');
    expect(deck.room(p)).toBe(hall?.name ?? 'Station exchange');
    expect(p.x + item.port.position[0]).toBeCloseTo(19.8, 0);
    expect(p.y + item.port.position[1]).toBeCloseTo(central.position[1] - 1.397, 2);
    expect(access.request()).toBe(false);
    follow(deck, access, 'ship');
    transfer(access);
    expect(access.mode).toBe('seated');
  }, 25000);
}

it('connects each standard surface reception to local terrain in both directions', () => {
  for (const item of ports.filter(({ station }) => station.surfaceAnchor)) {
    const { deck, ground, access } = visit(item);
    if (!deck.port.standard) continue;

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
