import { expect, it } from 'vitest';
import { box } from '@/engine/characters/boardingLayout';
import {
  CharacterController,
  dogs,
  neutralWalk,
  WalkingPose,
} from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { surveyDeckY } from '@/engine/characters/deck';
import { portWalk } from '@/engine/characters/fieldWalk';
import { GroundArsenal } from '@/engine/characters/groundArsenal';
import { RangePlate } from '@/engine/characters/groundTargets';
import { firearms, models, type WeaponAction } from '@/engine/characters/groundWeapons';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { walkingBerth, walkingPorts } from '@/engine/characters/walkingPorts';
import { Vector3 } from '@/engine/math/linear';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { daylightAt, weatherAt } from '@/engine/planetary/environment';
import { trainingTimes } from '@/engine/realms/groundCombat';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { stationPose, traceStation } from '@/engine/stations/stationGeometry';
import {
  firingLine,
  rifleLanes,
  trainingLanes,
  trainingPadY,
} from '@/engine/stations/trainingFacility';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

const realm = resolveRealm('ground-combat', true);
const system = realm?.systems[0];
const station = system?.stations?.find((s) => s.walkways?.design === 'training');
const anchor = station?.surfaceAnchor;
if (!realm || !system || !station || !anchor) throw Error('Missing ground training site');
const world = new SystemRuntime(system);
const berth = walkingBerth(station.id, 'pad-1', system);
if (!berth) throw Error('Missing pad');
const deck = new Concourse(berth.key, 'standard', berth.pad, false, undefined, berth.site);
const site = portWalk(world, deck);
if (!site) throw Error('Missing Pelagos deck');

it('matches shoulder aim, muzzle, damage and clearance on the Main and training pads', () => {
  const solara = SYSTEMS.find((system) => system.id === 'solara');
  const port = walkingBerth(walkingPorts.helios.station, 'pad-1', solara);
  if (!port || !solara) throw Error('Missing Port Helios');
  const main = portWalk(
    new SystemRuntime(solara),
    new Concourse(port.key, 'standard', port.pad, false, undefined, port.site),
  );
  if (!main) throw Error('Missing Main deck');
  for (const id of models)
    for (const leftShoulder of [false, true]) {
      const results = [main, site].map((surface) => {
        // The same temporary target and sight line next to the lift on each real pad.
        const pose = new WalkingPose();
        pose.position.set(3.35, surveyDeckY, -1.434);
        pose.pitch = -0.105;
        pose.aiming = true;
        const target = new RangePlate('contact', box(3.35, surveyDeckY + 1, -6.434, 1.6, 1.8, 0.1));
        const contacts = [target];
        const gun = new GroundArsenal(surface, 'pilot', undefined, contacts);
        const step = (weapon?: WeaponAction, triggerHeld = false) =>
          gun.step(
            1 / 120,
            pose,
            { ...neutralWalk, leftShoulder, aim: true, steady: true, weapon, triggerHeld },
            1,
            true,
          );
        const fire = () => {
          step('fire', true);
          if (firearms[id].charge) {
            for (let i = 0; i < 55; i++) step(undefined, true);
            step('release');
          }
          for (let i = 0; i < 220; i++) step();
        };
        step(`carry-${id}`);
        for (let i = 0; i < 140; i++) step();
        const socket = gun.socketAt(new Vector3(), pose, 1);
        fire();
        expect(gun.lastHit, id).toMatchObject({ target: 'contact', weapon: firearms[id].id });
        expect(gun.muzzle.distanceTo(socket)).toBeCloseTo(firearms[id].barrel);
        const result = {
          shots: gun.shots,
          hit: gun.lastHit,
          muzzle: gun.muzzle.clone(),
          hp: target.hp,
          loaded: gun.loaded,
        };
        contacts[0] = new RangePlate(
          'cover',
          box(3.35, surveyDeckY + 1, pose.position.z - 0.65, 1.6, 1.8, 0.1),
        );
        fire();
        expect(gun.shots).toBe(result.shots);
        expect(gun.loaded).toBe(result.loaded);
        return result;
      });
      expect(results[0]).toEqual(results[1]);
    }
});

it('keeps the training starts on disposable terrain and out of Main', () => {
  expect(resolveRealm('ground-combat', false)).toBeUndefined();
  expect(
    SYSTEMS.flatMap((s) => s.bodies)
      .find((b) => b.id === 'pelagos')
      ?.landingZones?.find((z) => z.id === 'pelagos-survey')?.radius,
  ).toBe(350);
  expect(SYSTEMS.some((s) => s.stations?.some((p) => p.id === station.id))).toBe(false);
  expect(realm.scenarios.map((s) => s.id)).toEqual([
    'free',
    'range',
    'course',
    'traversal',
    'precision',
    'melee',
    'armory',
    'throwables',
    'energy',
    'inspection',
    'raven',
    'duel',
    'firefight',
    'survival',
    'compound',
    'ambush',
    'extraction',
    'ship',
    'approach',
  ]);
  expect(realm.scenarios.filter((s) => !s.parked).map((s) => s.id)).toEqual(['approach']);
  expect(realm.scenarios.find((s) => s.id === 'raven')).toMatchObject({
    walkingStart: realm.scenarios.find((s) => s.id === 'duel')?.walkingStart,
    combatSetup: { family: 'bird', weapon: 'pistol' },
  });
  expect(new ShipBoarding('p8', [], site).request()).toBe(true);
  expect(site.conditions?.gravity).toBeCloseTo(
    7.8 * (site.body.radius / (site.body.radius + anchor.elevation)) ** 2,
  );
  for (const [i, room] of ['Central yard', 'Firing range', 'Movement course'].entries()) {
    const start = realm.scenarios[i]?.walkingStart;
    if (!start) throw Error(room);
    const visit = new ShipBoarding('p8', [], site);
    expect(visit.restore(start)).toBe(true);
    expect(deck.room(visit.walker?.pose.position)).toBe(room);
    expect(visit.walker?.grounded).toBe(true);
  }
});
it('uses actual daylight and rainfall at the rotating station', () => {
  const up = surfaceDirection(anchor.latitude, anchor.longitude);
  world.update(trainingTimes.Day);
  expect(daylightAt(world, site.body, up)).toBeGreaterThan(0.5);
  world.update(trainingTimes.Night);
  expect(daylightAt(world, site.body, up)).toBeLessThan(-0.9);
  expect(weatherAt(site.body, trainingTimes.Rain, up).kind).toBe('rain');
});
it('reaches each target face from the firing line without intersecting other solids', () => {
  expect(trainingLanes.map((l) => l.distance)).toEqual([5, 10, 25, 50, 100, 200]);
  const pose = stationPose(world, station);
  const point = (x: number, z: number) =>
    new Vector3(x, trainingPadY + surveyDeckY + 1, z)
      .applyQuaternion(pose.orientation)
      .add(pose.position);
  for (const { x, distance } of trainingLanes) {
    const hit = traceStation(world, point(x, firingLine), point(x, firingLine - distance - 1), 0);
    expect(hit?.stationId).toBe(station.id);
    expect((hit?.fraction ?? 0) * (distance + 1)).toBeCloseTo(distance, 4);
  }
});
it('blocks the low tunnel, leaves a bypass and keeps diagnostic contacts read-only', () => {
  for (const x of [44.5, 48]) {
    const walker = new CharacterController(site, dogs['crew-pilot'], x, -21, 0);
    const control = new CharacterController(site, dogs['crew-pilot'], x, -21, 0);
    const probe = new Vector3();
    for (let tick = 0; tick < 260; tick++) {
      const input = { ...neutralWalk, forward: 1, run: true };
      walker.step(input, 1 / 120);
      control.step(input, 1 / 120);
      for (let i = 0; i < 4; i++) walker.readSupport(i, probe);
    }
    expect(walker.pose).toEqual(control.pose);
    if (x === 44.5) expect(walker.blocked).toBe('solid');
    else expect(walker.pose.position.z).toBeLessThan(-29);
  }
});

it.each(rifleLanes)(
  'hits the $distance m plate under Pelagos gravity with a compensated sight',
  ({ x, number, distance }) => {
    const gun = new GroundArsenal(site, 'marksman');
    const pose = new WalkingPose();
    pose.position.set(x, surveyDeckY, firingLine);
    pose.pitch = -0.105 - (7.8 * distance) / (2 * 900 ** 2);
    pose.aiming = true;
    gun.step(1 / 120, pose, { ...neutralWalk, weapon: 'rifle' });
    for (let i = 0; i < 120; i++) gun.step(1 / 120, pose, neutralWalk);
    gun.step(1 / 120, pose, { ...neutralWalk, aim: true, steady: true, weapon: 'fire' });
    for (let i = 0; i < 150; i++) gun.advance(1 / 120);
    expect(gun.lastHit, JSON.stringify(gun.impact)).toMatchObject({
      weapon: 'sniper-rifle',
      target: number,
      damage: 100,
    });
    expect(gun.impactTime - gun.lastShot).toBeCloseTo(distance / 900, 1);
  },
);
