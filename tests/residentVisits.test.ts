import { expect, it } from 'vitest';
import { box } from '@/engine/characters/boardingLayout';
import { WalkingPose } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { BankWalk, bankFrame } from '@/engine/characters/fieldWalk';
import { ResidentPopulation } from '@/engine/characters/residentPopulation';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import { createFleet } from '@/engine/fleet/fleetOperations';
import { Vector3 } from '@/engine/math/linear';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { walkSite } from '@/engine/network/SharedWalk';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { HangarVisit } from '@/features/characters/hangarVisit';
import { residentDialogue } from '@/features/characters/residentDialogue';

function required<T>(value: T | null | undefined) {
  if (!value) throw new Error('Missing visit fixture');
  return value;
}
const definition = required(SYSTEMS.find((s) => s.id === 'solara'));
const world = new SystemRuntime(definition);
const body = required(definition.bodies.find((b) => b.id === 'pelagos'));
const city = required(body.settlements?.find((c) => c.id === 'pelagos-capital-0'));
const frame = tangentFrame(surfaceDirection(city.latitude, city.longitude));
const radial = (x: number) =>
  new Vector3(x, body.radius + city.elevation, 0).applyQuaternion(frame).normalize();

it('keeps the active speaker through a shift change and a rotated city patch', () => {
  const field = new BankWalk(body, bankFrame(body), world);
  expect(field.restoreGround(tangentFrame(radial(480)).toArray(), 0, 0)).toBe(true);
  const people = new ResidentPopulation(null, field);
  const pilot = new WalkingPose();
  pilot.position.y = required(field.sample(0, 0)).height;
  people.step(4, 1 / 120, pilot);
  const actor = required(people.current().find((a) => a.route.shift === 'day'));
  const before = field.bodyPoint(actor.position, new Vector3());
  const speaker = actor.contact;
  const moved = tangentFrame(radial(488), 1);
  field.restoreGround(moved.toArray(), 0, 0);
  people.step(4.5, 1 / 120, pilot, speaker);
  expect(people.current()).toContain(actor);
  expect(field.bodyPoint(actor.position, new Vector3()).distanceTo(before)).toBeLessThan(0.01);
  const firstHour = people.hour;
  world.update(Math.PI / Math.abs(body.rotation.speed));
  try {
    people.step(world.time, 1 / 120, pilot, speaker);
    expect(people.contacts).toContain(speaker);
    expect(speaker.activity).toBe('converse');
    expect(Math.abs(people.hour - firstHour)).toBeGreaterThan(10);
    expect(people.contacts.length).toBeLessThanOrEqual(8);
  } finally {
    world.update(0);
  }
});

it('talks away from the ship without a berth, then releases the speaker on loss of range', () => {
  const field = new BankWalk(body, bankFrame(body), world);
  const profile = createFleet(() => crypto.randomUUID());
  const visit = new HangarVisit(profile, null, undefined, body, { saved: null, field });
  expect(field.restoreGround(tangentFrame(radial(480)).toArray(), 0, 0)).toBe(true);
  expect(visit.access.restore({ x: 0, z: 0, pitch: 0.22, yaw: 0, orbit: 0 })).toBe(true);
  const pilot = required(visit.access.walker);
  visit.step(1 / 120, 4);
  const actor = required(
    visit.residents.current().find((a) => a.position.distanceTo(pilot.pose.position) < 12),
  );
  const target = actor.contact;
  const foot = pilot.pose.position;
  foot.copy(actor.position);
  foot.z += 1.55;
  pilot.pose.orbit = 0;
  expect(visit.select()).toBe(target);
  expect(visit.open(target, profile, null)).toBe(true);
  expect(visit.open(target, profile, null)).toBe(false);
  const start = actor.position.clone();
  for (let i = 0; i < 180; i++) visit.step(1 / 120, 4 + i / 120);
  expect(target.activity).toBe('converse');
  expect(actor.position.distanceTo(start)).toBeLessThan(0.01);
  expect(residentDialogue(target, visit).shift.match(/\d\d:\d\d/g)).toHaveLength(3);
  foot.z += 5;
  visit.step(1 / 120, 6);
  expect(visit.focus).toBeNull();
  expect(visit.result).toMatchObject({ target: target.id, verb: 'chat', outcome: 'cancelled' });
  visit.step(1 / 120, 6.1);
  expect(target.activity).not.toBe('converse');
  expect(visit.open(target, profile, null)).toBe(false);
});

it('rejects a wall between the pilot and a worker and closes a reserved conversation', () => {
  const profile = createFleet(() => crypto.randomUUID());
  const location = required(walkingBerth('solara-orbital', 'hangar-1'));
  const visit = new HangarVisit(profile, null, undefined, body, { saved: null, world, location });
  const site = required(visit.station);
  expect(visit.access.restore({ x: 3.8, z: 4.35, pitch: 0.22, yaw: Math.PI, orbit: Math.PI })).toBe(
    true,
  );
  for (let i = 0; i < 1200 && visit.target?.verb !== 'chat'; i++) visit.step(1 / 120, i / 120);
  const target = required(visit.target);
  if (target.verb !== 'chat') throw Error('Missing courier');
  const p = required(visit.access.walker).pose.position;
  site.obstacles.push(
    box(
      (p.x + target.body.center.x) / 2,
      p.y + 0.6,
      (p.z + target.body.center.z) / 2,
      0.12,
      2,
      0.12,
    ),
  );
  expect(visit.open(target, profile, null)).toBe(false);
  site.obstacles.pop();
  expect(visit.open(target, profile, null)).toBe(true);
  visit.dismiss();
  expect(visit.result).toMatchObject({ outcome: 'closed', target: target.id });
});

it('keeps all eight orbital identities clear over multiple crossings', () => {
  const site = new Concourse('orbital');
  const pop = new ResidentPopulation(site, null);
  const pilot = new WalkingPose();
  pilot.position.set(3.35, -1.397, -1.43);
  let min = Infinity;
  for (let i = 0; i < 60 * 90; i++) {
    pop.step(i / 60, 1 / 60, pilot);
    for (const a of pop.deck)
      for (const b of pop.deck) {
        if (a !== b) min = Math.min(min, a.position.distanceTo(b.position));
      }
  }
  expect(min).toBeGreaterThanOrEqual(0.96);
  expect(new Set(pop.contacts.map((c) => c.id)).size + 2).toBe(8);
  for (const a of pop.deck)
    expect(a.pose.travel).toBeGreaterThan(a.route.start.distanceTo(a.route.end) * 2);
});

it('releases the local speaker when a shared pilot returns to the seat', () => {
  const room = new MultiplayerWorld('solara');
  const player = room.addPlayer('pilot', 'Pilot');
  const sim = room.simulation;
  expect(sim.stations?.restorePadLanding(player.id, 'solara-orbital', 'hangar-1')).toBe(true);
  expect(room.pilotAction(player.id, { kind: 'pilot', op: 'exit' })).toBe(true);
  const walk = required(player.walk);
  for (let i = 0; i < room.tickRate * 8; i++) room.step();
  const pilot = required(walk.access.walker);
  pilot.pose.position.set(3.8, -1.397, 4.35);
  pilot.pose.orbit = Math.PI;
  const shared = required(walkSite(sim, player.ship));
  const visit = new HangarVisit({ activeId: player.id, shared }, null, undefined, undefined);
  for (let i = 0; i < 300 && !visit.target; i++) visit.present(walk.snapshot(), i / 30, 1 / 30);
  const target = required(visit.target);
  expect(target.verb).toBe('chat');
  expect(visit.access.inReach).toBe(true);
  expect(visit.open(target, null, null)).toBe(true);
  visit.present(walk.snapshot(), 11, 1 / 30);
  expect(visit.focus?.target).toBe(target);
  const state = walk.snapshot();
  delete state.actor;
  state.mode = 'seated';
  state.progress = 0;
  visit.present(state, 12, 1 / 30);
  expect(visit.focus).toBeNull();
  expect(visit.result?.outcome).toBe('cancelled');
});
