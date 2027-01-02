import { describe, expect, it } from 'vitest';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { AccessPose, ShipBoarding, surveyDeckY } from '@/engine/characters/peregrineBoarding';
import { deckFixtures, serviceDeck } from './boardingFixture';

const fleet = Object.values(boardingLayouts).filter((layout) => layout.model !== 'peregrine');

it('keeps long rotated gates in the boarding sweep and rechecks them while the pilot moves', () => {
  const { entryX, entryZ } = serviceDeck.layout;
  const gate = {
    center: { x: entryX, y: surveyDeckY, z: entryZ + 20 },
    axis: { x: 0, z: 1 },
    half: { x: 21, y: 1, z: 0.3 },
  };
  const ship = new ShipBoarding('ship', [], {
    ...serviceDeck,
    obstacles: [...serviceDeck.obstacles, gate],
  });
  expect(ship.request()).toBe(false);
  gate.center.z += 100;
  expect(ship.request()).toBe(true);
  gate.center.z -= 100;
  for (let i = 0; i < 600 && !ship.blocked; i++) ship.tick(1 / 120, neutralWalk);
  expect(ship.blocked).toContain('Waiting for clearance');
  gate.center.z += 100;
  for (let i = 0; i < 600 && ship.traversing; i++) ship.tick(1 / 120, neutralWalk);
  expect(ship.mode).toBe('walking');
  gate.center.z -= 100;
  expect(ship.request()).toBe(false);
});

describe.each(fleet)('$name jumping aboard', (layout) => {
  const deck = { ...serviceDeck, layout, obstacles: [...deckFixtures, ...layout.hull] };
  const create = () => new ShipBoarding('ship', [], deck);

  it('opens before leaping, follows hull contacts and lands with a closed canopy', () => {
    const ship = create();
    expect(ship.request()).toBe(true);
    const jump = ship.approach;
    const pose = new AccessPose();
    expect(jump.sample(pose, layout.model === 'tern' ? 1.1 : jump.takeoff).canopy).toBe(1);
    const last = jump.sample(pose, 0).position.clone();
    let leaps = 0,
      airborne = false,
      longest = 0;
    for (let i = 0; i < 800 && ship.traversing; i++) {
      ship.tick(1 / 120, neutralWalk);
      ship.sample(pose, 1);
      const flying = pose.flight > 0 && pose.flight < 1;
      if (flying && !airborne) leaps++;
      airborne = flying;
      longest = Math.max(longest, last.distanceTo(pose.position));
      last.copy(pose.position);
    }
    expect(longest).toBeLessThan(0.08);
    expect(leaps).toBe(
      layout.model === 'tern' ? 0 : layout.model === 'gantry' || layout.model === 'rampart' ? 3 : 2,
    );
    expect(ship.mode).toBe('walking');
    expect(ship.inReach).toBe(true);
    expect(pose.canopy).toBe(0);
    expect(pose.position.y).toBeCloseTo(surveyDeckY);
  });

  it.each([
    [0, -4.6, Math.PI],
    [-3.88, -0.65, 0],
    [3.88, -0.65, Math.PI],
    [-3.55, 3.46, Math.PI / 2],
    [0, 4.72, 0],
    [3.55, 3.46, -Math.PI / 2],
  ])('approaches from (%f, %f), mirrors and ignores a second boarding request', (x, z, yaw) => {
    const ship = create();
    const anchor = { x, z, yaw, orbit: Math.PI, pitch: 0.23 };
    expect(ship.restore(anchor)).toBe(true);
    expect(ship.request(), ship.blocked).toBe(true);
    const jump = ship.approach;
    const pose = new AccessPose();
    const remote = new AccessPose();
    if (layout.model !== 'tern') {
      expect(jump.sample(pose, jump.takeoff - 0.09).coil).toBeGreaterThan(0.8);
      expect(jump.sample(pose, jump.takeoff + 0.38).leap).toBe(1);
    } else expect(jump.segments.every((b) => !b.arc)).toBe(true);
    expect(jump.sample(pose, jump.sill).canopy).toBe(0);
    expect(jump.sample(pose, jump.sill + (layout.model === 'tern' ? 1.1 : 0.7)).canopy).toBe(1);
    const mirror = create();
    for (let i = 0; i < (jump.sill + 0.3) * 120; i++) {
      ship.tick(1 / 120, neutralWalk);
      if (i % 24 === 0) {
        mirror.mirror(ship.mode, ship.progress, true, anchor);
        mirror.sample(remote, 1);
        ship.sample(pose, 1);
        expect(remote.position.distanceTo(pose.position)).toBeLessThan(1e-8);
        expect(remote.canopy).toBeCloseTo(pose.canopy, 6);
      }
    }
    expect(ship.blocked).toBe('');
    expect(ship.request()).toBe(false);
    expect(ship.mode).toBe('entering');
    for (let i = 0; i < 1200 && ship.traversing; i++) ship.tick(1 / 120, neutralWalk);
    expect(ship.mode).toBe('seated');
    expect(ship.sample(pose, 1).controls).toBe(1);
    expect(pose.canopy).toBe(0);
    expect(pose.position.toArray()).toEqual([layout.seatX, layout.seatY, layout.seatZ]);
  });
});

it.each([
  ['gantry', 1.5, 0, 0],
  ['swift', 0.5, 0.5, -Math.PI / 2],
  ['wayfarer', 1, 0.5, -Math.PI / 2],
  ['nomad', -1.28, -2.62, 0],
] as const)('clears the %s undercarriage before springing up', (model, x, z, yaw) => {
  const layout = boardingLayouts[model];
  const ship = new ShipBoarding('ship', [], { ...serviceDeck, layout, obstacles: layout.hull });
  expect(ship.restore({ x, z, yaw, orbit: 0, pitch: 0.2 })).toBe(true);
  expect(ship.request()).toBe(true);
  const jump = ship.approach;
  const pose = new AccessPose();
  for (let t = 0; t < jump.takeoff; t += 1 / 30) {
    jump.sample(pose, t);
    expect(pose.groundRun).toBe(true);
    expect(pose.position.y).toBeCloseTo(surveyDeckY);
  }
  expect(pose.position.distanceTo(jump.sample(new AccessPose(), 0).position)).toBeGreaterThan(1);
});
