import { expect, it } from 'vitest';
import { box } from '@/engine/characters/boardingLayout';
import { neutralWalk, WalkingPose } from '@/engine/characters/CharacterController';
import { GroundArsenal } from '@/engine/characters/groundArsenal';
import { GroundEncounter } from '@/engine/characters/groundEncounter';
import { type Armament, type Family, families } from '@/engine/characters/groundEnemy';
import { models } from '@/engine/characters/groundWeapons';
import { SurfacePilot } from '@/engine/characters/surfacePilot';
import { Run } from '@/engine/fleet/story/chapterOne/combat';

function exercise(family: Family = 'dog', weapon: Armament = 'pistol', sentry = false) {
  const obstacles: ReturnType<typeof box>[] = [];
  const pilot = new SurfacePilot();
  const deck = {
    id: 'open',
    pilot,
    obstacles,
    floor: [{ x: 0, z: 0, height: 0, depth: 100, width: 100, grade: 0 }],
  };
  const encounter = new GroundEncounter(deck);
  const actor = encounter.spawn({
    family,
    weapon,
    sentry,
    x: 0,
    z: -12,
    yaw: Math.PI,
    seed: 1,
    difficulty: 1,
  });
  const pose = new WalkingPose();
  const gun = new GroundArsenal(deck, 'pilot', undefined, encounter.contacts);
  function tick(n: number) {
    for (let i = 0; i < n; i++) {
      gun.step(1 / 120, pose, neutralWalk);
      encounter.step(1 / 120, pose, gun);
    }
  }
  return { actor, obstacles, pilot, pose, gun, tick, encounter };
}
it.each(models)('launches, attacks with %s in flight and returns to support', (id) => {
  const { actor, tick } = exercise('bird', id);
  const phases = new Set();
  let peak = 0;
  let shots = 0;
  const start = actor.gun.loaded;
  for (let i = 0; i < 960; i++) {
    tick(1);
    const flight = actor.flight;
    if (!flight) throw Error('Missing raven flight');
    phases.add(flight.phase);
    peak = Math.max(peak, actor.pose.airborneHeight);
    if (actor.gun.shots > shots) {
      expect(flight.phase).toBe('Fly');
      expect(actor.pose.airborneHeight).toBeGreaterThan(1);
      expect(actor.gun.direction.y).toBeLessThan(0);
      expect(actor.gun.lastModel).toBe(id);
      shots = actor.gun.shots;
    }
    if (flight.active) {
      expect(actor.walker.grounded).toBe(false);
      expect(actor.body.center.y).toBeCloseTo(actor.pose.position.y + 0.45);
    } else if (phases.has('Land')) break;
  }
  expect([...phases]).toEqual(['Grounded', 'Takeoff', 'Fly', 'Land']);
  expect(peak).toBeGreaterThan(3);
  expect(shots).toBeGreaterThan(0);
  expect(actor.flight?.airShots).toBe(shots);
  expect(actor.gun.loaded).toBeLessThan(start);
  expect(actor.walker.grounded && actor.walker.canStand()).toBe(true);
  expect(actor.pose.airborneHeight).toBe(0);
});
it('keeps the raven walking under a low roof and obeying sentry orders', () => {
  const { actor, obstacles, tick } = exercise('bird');
  obstacles.push(box(0, 2.7, -6, 25, 0.2, 25));
  tick(500);
  expect(actor.flight?.phase).toBe('Grounded');
  expect(actor.gun.shots).toBeGreaterThan(0);
  const guard = exercise('bird', 'pistol', true);
  guard.tick(500);
  expect(guard.actor.walker.grounded).toBe(true);
  expect(guard.actor.z).toBe(-12);
});
it('breaks off before a newly obstructed pass and settles on the near side', () => {
  const { actor, tick, obstacles } = exercise('bird');
  tick(275);
  expect(actor.flight?.phase).toBe('Fly');
  obstacles.push(box(0, 2, actor.z + 2.5, 20, 6, 0.1));
  const barrier = actor.z + 2.5;
  const shots = actor.gun.shots;
  tick(270);
  expect(actor.z).toBeLessThan(barrier);
  expect(actor.flight?.phase).toBe('Grounded');
  expect(actor.gun.shots).toBe(shots);
  expect(actor.walker.canStand()).toBe(true);
});
it('drops a downed raven back to the deck and stops its weapon', () => {
  const { actor, tick } = exercise('bird');
  tick(320);
  expect(actor.pose.airborneHeight).toBeGreaterThan(2);
  actor.hp = 0;
  const shots = actor.gun.shots;
  tick(12);
  expect(actor.pose.airborneHeight).toBeGreaterThan(0);
  tick(220);
  expect(actor.pose.position.y).toBeCloseTo(0);
  expect(actor.walker.grounded).toBe(true);
  expect(actor.gun.shots).toBe(shots);
});
it('releases a grenade through the normal throw and inventory path', () => {
  const { actor, tick } = exercise();
  actor.orders.grenadier = true;
  const stock = actor.gun.bag.grenades.he;
  tick(180);
  expect(actor.gun.bag.grenades.he).toBe(stock - 1);
  expect(actor.gun.throws.pool.some((b) => b.serial && b.kind === 'he')).toBe(true);
});
it('closes for a real melee hit with an unarmed crocodile', () => {
  const { actor, tick, pilot } = exercise('reptile', 'melee');
  tick(2000);
  expect(actor.gun.swings).toBeGreaterThan(0);
  expect(pilot.health).toBeLessThan(100);
});
it.each(models)('uses the normal %s firing transaction and consumes a charge', (weapon) => {
  const { actor, tick } = exercise('feline', weapon);
  const before = actor.gun.loaded;
  tick(24);
  expect(actor.gun.shots).toBe(0);
  tick(340);
  expect(actor.gun.shots).toBeGreaterThan(0);
  expect(actor.gun.loaded).toBeLessThan(before);
  expect(actor.gun.lastModel).toBe(weapon);
});
it.each(families)(
  'lets a %s search the last observation without tracking a hidden pilot',
  (family) => {
    const { actor, tick, pose, obstacles } = exercise(family);
    tick(110);
    expect(actor.state).toBe('Engage');
    obstacles.push(box(0, 1, -6, 32, 4, 0.5));
    tick(18);
    const point = actor.memory.clone(),
      shots = actor.gun.shots;
    pose.position.x = 8;
    tick(100);
    expect(actor.state).toBe('Search');
    expect(actor.memory).toEqual(point);
    expect(actor.gun.shots).toBe(shots);
    tick(450);
    expect(actor.state).toBe('Patrol');
  },
);
it('reacts to one shot behind a wall, then forgets it without new evidence', () => {
  const { actor, tick, gun, obstacles } = exercise('dog', 'pistol', true);
  obstacles.push(box(0, 1, -6, 20, 3, 0.3));
  gun.lastShot = gun.time;
  gun.shots++;
  tick(1);
  expect(actor.state).toBe('Investigate');
  tick(600);
  expect(actor.state).toBe('Patrol');
  expect(actor.gun.shots).toBe(0);
});
it('moves around short cover to investigate a sound and reacquires the pilot', () => {
  const { actor, tick, gun, obstacles } = exercise();
  obstacles.push(box(0, 1, -6, 5, 3, 0.3));
  gun.lastShot = gun.time;
  gun.shots++;
  tick(1);
  expect(actor.state).toBe('Investigate');
  tick(430);
  expect(actor.state).toBe('Engage');
  expect(Math.abs(actor.x)).toBeGreaterThan(1);
});
it('moves to reachable cover on an ordinary deck before healing', () => {
  const { actor, tick, obstacles } = exercise();
  obstacles.push(box(3, 1, -10, 3, 2, 1));
  tick(95);
  actor.hp = 42;
  tick(14);
  expect(actor.state).toBe('Cover');
  expect(actor.goal.x).toBe(3);
  expect(actor.goal.z).toBeLessThan(-10.5);
  tick(260);
  expect(actor.x).toBeGreaterThan(1);
  expect(actor.hp).toBeGreaterThan(42);
});
it('uses smoke occlusion and resumes fire only after reacquiring', () => {
  const { actor, tick, gun } = exercise('dog', 'pistol', true);
  tick(150);
  const cloud = gun.throws.pool[0];
  if (!cloud) throw Error('Missing pool');
  cloud.reset('smoke', 1);
  cloud.active = true;
  cloud.point.set(0, 0.5, -6);
  cloud.duration = 3;
  tick(30);
  const shots = actor.gun.shots;
  tick(260);
  expect(actor.gun.shots).toBe(shots);
  expect(actor.state).toBe('Search');
  tick(260);
  expect(actor.gun.shots).toBeGreaterThan(shots);
});
it('spends a MedShot to heal a wound and reloads a depleted cell', () => {
  const { actor, tick } = exercise('dog', 'pistol', true);
  actor.hp = 30;
  tick(140);
  expect(actor.hp).toBe(80);
  expect(actor.gun.bag.medshot.doses).toBe(2);
  actor.gun.loaded = 0;
  tick(80);
  expect(actor.gun.state).toBe('reloading');
  tick(250);
  expect(actor.gun.loaded).toBeGreaterThan(0);
  expect(actor.gun.ammo.reserve).toBe(36);
});
it('matches a Chapter I guard and shared encounter through first confirmed wound', () => {
  const m = new Run();
  const guard = m.foes[0];
  if (!guard) throw Error();
  const deck = {
    ...m.dog.deck,
    pilot: new SurfacePilot(),
    obstacles: m.dog.deck.obstacles.filter((b) => !m.foes.some((a) => a.body === b)),
  };
  const encounter = new GroundEncounter(deck);
  const actors = m.foes.map((a) => {
    const b = encounter.spawn(a.orders);
    b.hp = a.hp;
    b.gun.bag.medshot.doses = 0;
    b.body.half.copy(a.body.half);
    return b;
  });
  const gun = new GroundArsenal(deck, 'pilot', undefined, encounter.contacts);
  const pose = new WalkingPose();
  const keys = new Set<string>();
  for (let i = 0; i < 120 * 40 && m.health === 100; i++) {
    m.step(keys);
    gun.step(1 / 120, pose, neutralWalk);
    encounter.step(1 / 120, pose, gun);
  }
  expect(m.health).toBeLessThan(100);
  expect(deck.pilot.health).toBe(m.health);
  expect(actors.map((a) => [a.gun.shots, a.gun.loaded, a.state])).toEqual(
    m.foes.map((a) => [a.gun.shots, a.gun.loaded, a.state]),
  );
});
