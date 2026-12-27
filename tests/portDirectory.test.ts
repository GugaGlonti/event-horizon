import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { entryX, seatZ } from '@/engine/characters/peregrineBoarding';
import {
  directoryEntries,
  type WalkingDestination,
  walkingRoute,
} from '@/engine/characters/portDirectory';
import { WorkshopSelection } from '@/engine/characters/surveyWorkshop';
import { walkingPorts } from '@/engine/characters/walkingPorts';

function follow(site: Concourse, walker: CharacterController, id: WalkingDestination) {
  const p = walker.pose.position;
  const dt = 1 / 120;
  let arrived = false;
  let previous: { x: number; z: number } | undefined;
  let previousTick = 0;
  for (let tick = 0; tick < 120 * (site.surface ? 145 : 32); tick++) {
    const [step, ...rest] = walkingRoute(site, id, p);
    if (!step) throw new Error('No direction');
    if (!previous || Math.hypot(previous.x - p.x, previous.z - p.z) > 1) {
      previous = { x: p.x, z: p.z };
      previousTick = tick;
    } else if (tick - previousTick > 120 * 4) {
      throw Error(
        `Stuck walking to ${id} at ${p.x}, ${p.z} toward ${step.label} (${step.x}, ${step.z})`,
      );
    }
    if (!rest.length && Math.hypot(step.x - p.x, step.z - p.z) < 0.12) {
      arrived = true;
      break;
    }
    if (site.door.inReach(p) && site.door.fraction === 0) site.door.open(p);
    if (site.wing?.requested()) site.wing.ready = true;
    site.step(walker.pose.time, dt, p, false);
    const heading = Math.atan2(p.x - step.x, p.z - step.z);
    walker.step(
      {
        ...neutralWalk,
        forward: Math.cos(heading - walker.pose.orbit),
        right: -Math.sin(heading - walker.pose.orbit),
        run: true,
      },
      dt,
    );
  }
  expect(arrived, `Stopped walking to ${id} at ${p.x}, ${p.z}`).toBe(true);
  expect(walker.grounded).toBe(true);
}

function contactReached(site: Concourse, walker: CharacterController, id: WalkingDestination) {
  const subject = site.contacts.find((c) => c.id === id);
  if (!subject) throw Error('Missing contact');
  const p = walker.pose.position;
  const { x, z } = subject.body.center;
  walker.pose.orbit = Math.atan2(p.x - x, p.z - z);
  expect(new WorkshopSelection().select(walker.pose, site.obstacles, null, site.contacts)).toBe(
    subject,
  );
}
describe('Port directory', () => {
  it('only offers places on the current deck', () => {
    const orbital = new Concourse('orbital', 'crowded');
    const helios = new Concourse('helios');
    expect(directoryEntries(orbital)).toEqual(['pip', 'socket', 'maintenance', 'orbital', 'ship']);
    expect(directoryEntries(helios)).toEqual(['pip', 'clinic', 'power', 'apron', 'ship']);
    expect(walkingRoute(helios, 'socket', helios.service.center)).toEqual([]);
    expect(walkingRoute(orbital, 'apron', orbital.service.center)).toEqual([]);
    expect(walkingRoute(null, 'pip', helios.service.center)).toEqual([]);
  });
  for (const key of ['orbital', 'helios', 'haven', 'rime'] as const) {
    it.each(directoryEntries(new Concourse(key, key === 'orbital' ? 'crowded' : 'standard')))(
      `walks the ${key} route to %s using the actual collision deck`,
      (id) => {
        const site = new Concourse(key, key === 'orbital' ? 'crowded' : 'standard');
        const walker = new CharacterController(
          site,
          dogs['crew-pilot'],
          site.service.center.x,
          -7,
          0,
        );
        const selection = new WorkshopSelection();
        const p = walker.pose.position;
        expect(selection.select(walker.pose, site.obstacles, null, site.contacts)?.id).toBe(
          'directory',
        );
        follow(site, walker, id);
        if (id === 'ship') expect(Math.hypot(p.x - entryX, p.z - seatZ)).toBeLessThan(0.85);
        else if (id === 'orbital') expect(site.room(p)).toBe('Gate 01 Lounge');
        else if (id === 'apron') expect(site.room(p)).toBe('Public apron');
        else contactReached(site, walker, id);
      },
      30000,
    );
  }

  it.each(['pad-1', 'pad-2'] as const)(
    'guides from %s to Juniper and back to the same ship',
    (pad) => {
      const site = new Concourse('rime', 'standard', pad);
      const entries = directoryEntries(site);
      expect(entries).toContain('juniper');
      expect(entries).toContain('night-shift');
      expect(entries).not.toContain('log');
      expect(entries).not.toContain('receiver');
      const walker = new CharacterController(
        site,
        dogs['crew-pilot'],
        site.service.center.x,
        -7,
        0,
      );
      const p = walker.pose.position;
      follow(site, walker, 'juniper');
      expect(site.room(p)).toContain('Juniper');
      expect(p.y).toBeGreaterThan(10);
      if (pad === 'pad-1') {
        follow(site, walker, 'night-shift');
        expect(site.room(p)).toContain('Night Shift');
      }
      follow(site, walker, 'ship');
      expect(Math.hypot(p.x - entryX, p.z - seatZ)).toBeLessThan(0.85);
    },
    30000,
  );

  it.each([
    [13, -85],
    [99.2, -90.1],
    [107, -61],
  ])(
    'walks from the eastern terminal at %d, %d through the assigned gallery',
    (x, z) => {
      const site = new Concourse('rime', 'standard', 'pad-1');
      const walker = new CharacterController(site, dogs['crew-pilot'], x + 50, z, 0);
      follow(site, walker, 'ship');
      const p = walker.pose.position;
      expect(Math.hypot(p.x - entryX, p.z - seatZ)).toBeLessThan(0.85);
    },
    30000,
  );

  for (const key of ['helios', 'haven', 'rime'] as const) {
    for (const pad of walkingPorts[key].ports) {
      it.each(['front', 'side'] as const)(
        `walks both services and boards at ${key}/${pad} starting with %s`,
        (first) => {
          const site = new Concourse(key, 'standard', pad);
          const wing = site.wing;
          if (!wing) throw Error('Missing services');
          const walker = new CharacterController(
            site,
            dogs['crew-pilot'],
            site.service.center.x,
            -7,
            0,
          );
          const p = walker.pose.position;
          for (const target of first === 'front'
            ? [wing.front, wing.side]
            : [wing.side, wing.front]) {
            if (target.id === 'directory' || target.id === 'log' || target.id === 'receiver')
              throw Error('Unexpected service');
            follow(site, walker, target.id);
            contactReached(site, walker, target.id);
            expect(site.room(p)).toBe(
              key === 'rime' || target === wing.front
                ? wing.name
                : key === 'haven'
                  ? 'Supply depot'
                  : 'Emergency power',
            );
          }
          follow(site, walker, 'ship');
          expect(Math.hypot(p.x - entryX, p.z - seatZ)).toBeLessThan(0.85);
        },
        30000,
      );
    }
  }

  it('guides from the Rime skybridge to the workshop and back to the night relay', () => {
    const site = new Concourse('rime', 'standard', 'pad-2');
    const walker = new CharacterController(site, dogs['crew-pilot'], -148, -62, 0);
    for (const id of ['socket', 'juniper'] as const) {
      follow(site, walker, id);
      contactReached(site, walker, id);
    }
  }, 30000);
  it.each(['clinic', 'supply', 'ship'] as const)(
    'guides around the garden planters to %s',
    (id) => {
      const site = new Concourse('haven', 'standard', 'pad-1');
      const walker = new CharacterController(site, dogs['crew-pilot'], 30, -117, 0);
      const [gap, aisle] = walkingRoute(site, id, walker.pose.position);
      expect(gap?.label).toBe('Pass planter');
      expect(gap?.z).toBe(-117);
      expect(aisle?.x).toBe(gap?.x);
      expect(aisle?.label).toBe('Garden aisle');
      follow(site, walker, id);
      if (id !== 'ship') contactReached(site, walker, id);
    },
    30000,
  );

  it('uses the boarding gallery when starting on the public apron', () => {
    const site = new Concourse('helios', 'standard', 'pad-3');
    const walker = new CharacterController(site, dogs['crew-pilot'], 18, 25, 0);
    const route = walkingRoute(site, 'power', walker.pose.position);
    expect(route.some((step) => step.label === 'Boarding gallery')).toBe(true);
    follow(site, walker, 'power');
    contactReached(site, walker, 'power');
  }, 30000);

  it.each(['helios', 'haven', 'rime'] as const)(
    'leaves the %s service shutter before turning toward a berth',
    (key) => {
      const site = new Concourse(key, 'standard', 'pad-2');
      const wing = site.wing;
      if (!wing) throw Error('Missing services');
      const { x, z } = wing.location;
      const target = key === 'rime' ? 'relay' : 'clinic';
      const point = { x, z: z + 0.43 };
      const entering = walkingRoute(site, target, point)[0];
      const leaving = walkingRoute(site, 'ship', point)[0];
      expect(entering?.x).toBe(x);
      expect(entering?.z).toBeLessThan(z);
      expect(leaving?.x).toBe(x);
      expect(leaving?.z).toBeGreaterThan(z);
    },
  );
});
