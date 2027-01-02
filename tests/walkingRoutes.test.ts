import { describe, expect, it } from 'vitest';
import {
  CharacterController,
  compactPilot,
  dogs,
  neutralWalk,
} from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { toBerth } from '@/engine/characters/eclipseApron';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import {
  type WalkingDestination,
  walkingDestinations,
  walkingRoute,
} from '@/engine/characters/walkingRoutes';
import { TargetSelection } from '@/engine/characters/walkingTargets';
import { armPlan } from '@/engine/stations/eclipse';
import { helios } from '@/engine/stations/helios';

function follow(site: Concourse, walker: CharacterController, id: WalkingDestination) {
  const p = walker.pose.position;
  const dt = 1 / 120;
  let arrived = false;
  let previous: { x: number; z: number } | undefined;
  let previousTick = 0;
  for (
    let tick = 0;
    tick <
    120 *
      (site.surface || site.mantaLifts || site.connection?.link || site.site === 'eclipse'
        ? 145
        : 32);
    tick++
  ) {
    const [step, ...rest] = walkingRoute(site, id, p);
    if (!step) throw new Error('No direction');
    if (!previous || Math.hypot(previous.x - p.x, previous.z - p.z) > 1) {
      previous = { x: p.x, z: p.z };
      previousTick = tick;
    } else if (tick - previousTick > 120 * (site.mantaLifts ? 36 : 4)) {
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
    site.mantaLifts?.carry(walker);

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
  expect(new TargetSelection().select(walker.pose, site.obstacles, null, site.contacts)).toBe(
    subject,
  );
}
function entry(site: Concourse) {
  return { x: site.layout.entryX, z: site.layout.entryZ };
}
describe('Walking minimap', () => {
  it('only offers places on the current deck', () => {
    const orbital = new Concourse('orbital', 'crowded');
    const helios = new Concourse('helios');
    expect(walkingDestinations(orbital)).toEqual(['orbital', 'ship']);
    expect(walkingDestinations(helios)).toEqual([
      'pip',
      'socket',
      'juniper',
      'clinic',
      'power',
      'gun-shop',
      'apron',
    ]);
    expect(walkingRoute(orbital, 'socket', entry(orbital))).toEqual([]);
    expect(walkingRoute(orbital, 'apron', entry(orbital))).toEqual([]);
    expect(walkingRoute(null, 'pip', entry(helios))).toEqual([]);
  });
  for (const key of ['orbital', 'helios', 'haven', 'rime'] as const) {
    it.each(walkingDestinations(new Concourse(key, key === 'orbital' ? 'crowded' : 'standard')))(
      `walks the ${key} route to %s using the actual collision deck`,
      (id) => {
        const site = new Concourse(key, key === 'orbital' ? 'crowded' : 'standard');
        const walker = new CharacterController(
          site,
          dogs['crew-pilot'],
          site.layout.entryX,
          site.layout.entryZ,
          0,
        );
        const p = walker.pose.position;
        follow(site, walker, id);
        if (id === 'ship') expect(p.x).toBeCloseTo(site.layout.entryX, 0);
        else if (id === 'orbital') expect(site.room(p)).toBe('Gate 01 Lounge');
        else if (id === 'apron') expect(site.room(p)).toBe('Public apron');
        else contactReached(site, walker, id);
      },
      30000,
    );
  }

  it('places each Main crew member once in station coordinates, independently of the pad', () => {
    const crew = ['pip', 'socket', 'juniper'];
    const stationPositions = walkingPorts.helios.ports.map((pad, index) => {
      const site = new Concourse('helios', 'standard', pad);
      const offset = helios.padX[index] ?? 0;
      const actors = site.contacts.filter((actor) => actor.verb === 'talk');
      expect(actors.map((actor) => actor.id)).toEqual(crew);
      return actors.map(({ body: { center } }) => [center.x + offset, center.y, center.z]);
    });
    expect(stationPositions).toEqual(Array(3).fill(stationPositions[0]));
    for (const site of ['orbital', 'eclipse', 'foundry', 'haven', 'rime'] as const) {
      for (const pad of walkingPorts[site].ports) {
        expect(
          new Concourse(site, 'standard', pad).contacts.some((actor) => actor.verb === 'talk'),
        ).toBe(false);
      }
    }
  });

  it.each(walkingPorts.helios.ports)(
    'walks to all three crew from %s',
    (pad) => {
      const site = new Concourse('helios', 'standard', pad);
      for (const actor of ['pip', 'socket', 'juniper'] as const) {
        const walker = new CharacterController(
          site,
          dogs['crew-pilot'],
          site.layout.entryX,
          site.layout.entryZ,
          0,
        );
        follow(site, walker, actor);
        contactReached(site, walker, actor);
        follow(site, walker, 'apron');
      }
    },
    30000,
  );

  it.each(walkingPorts.helios.ports)(
    'rehearses the three live briefings from %s and boards the same ship',
    (pad) => {
      const deck = new Concourse(
        'helios',
        'standard',
        pad,
        false,
        undefined,
        undefined,
        false,
        'rehearsal',
      );
      const cast = deck.cast;
      if (!cast) throw Error('Missing cast');
      const boarding = new ShipBoarding(
        'trial',
        [],
        deck,
        pad === 'pad-2' ? dogs['crew-pilot'] : compactPilot,
      );
      expect(boarding.request()).toBe(true);
      function transfer() {
        for (let i = 0; i < 2400 && boarding.traversing; i++) boarding.tick(1 / 120, neutralWalk);
      }
      transfer();
      const walker = boarding.walker;
      if (!walker) throw Error(boarding.blocked);
      for (const actor of cast.speakers) {
        follow(deck, walker, actor.id);
        contactReached(deck, walker, actor.id);
        expect(cast.reserve(actor)).toBe(true);
        expect(cast.reserve(actor)).toBe(false);
        cast.release(actor);
        follow(deck, walker, 'ship');
        expect(boarding.inReach).toBe(true);
      }
      expect(boarding.request()).toBe(true);
      transfer();
      expect(boarding.mode).toBe('seated');
      expect(boarding.shipId).toBe('trial');
    },
    35000,
  );

  it.each(['pad-1', 'pad-2'] as const)(
    'guides from %s to the night relay receiver and public apron',
    (pad) => {
      const site = new Concourse('rime', 'standard', pad);
      const entries = walkingDestinations(site);
      expect(entries).toContain('receiver');
      expect(entries).toContain('night-shift');
      expect(entries).not.toContain('log');
      const walker = new CharacterController(
        site,
        dogs['crew-pilot'],
        site.layout.entryX,
        site.layout.entryZ,
        0,
      );
      const p = walker.pose.position;
      follow(site, walker, 'receiver');
      expect(site.room(p)).toBe('Night relay');
      expect(p.y).toBeGreaterThan(10);
      if (pad === 'pad-1') {
        follow(site, walker, 'night-shift');
        expect(site.room(p)).toContain('Night Shift');
      }
      follow(site, walker, 'apron');
      expect(site.room(p)).toBe('Public apron');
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
      follow(site, walker, 'apron');
      expect(site.room(walker.pose.position)).toBe('Public apron');
    },
    30000,
  );

  for (const key of ['helios', 'haven', 'rime'] as const) {
    for (const pad of walkingPorts[key].ports) {
      it.each(['front', 'side'] as const)(
        `walks both services and reaches the apron at ${key}/${pad} starting with %s`,
        (first) => {
          const site = new Concourse(key, 'standard', pad);
          const wing = site.wing;
          if (!wing) throw Error('Missing services');
          const walker = new CharacterController(
            site,
            dogs['crew-pilot'],
            site.layout.entryX,
            site.layout.entryZ,
            0,
          );
          const p = walker.pose.position;
          for (const target of first === 'front'
            ? [wing.front, wing.side]
            : [wing.side, wing.front]) {
            if (target.id === 'log' || target.id === 'receiver') throw Error('Unexpected service');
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
          follow(site, walker, 'apron');
          expect(site.room(p)).toBe('Public apron');
        },
        30000,
      );
    }
  }

  it('guides from the Rime skybridge to the workshop and back to the night relay', () => {
    const site = new Concourse('rime', 'standard', 'pad-2');
    const walker = new CharacterController(site, dogs['crew-pilot'], -148, -62, 0);
    for (const id of ['antenna', 'receiver'] as const) {
      follow(site, walker, id);
      contactReached(site, walker, id);
    }
  }, 30000);
  it.each(['clinic', 'supply'] as const)(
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
      contactReached(site, walker, id);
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
    'leaves the %s service shutter before turning toward the apron',
    (key) => {
      const site = new Concourse(key, 'standard', 'pad-2');
      const wing = site.wing;
      if (!wing) throw Error('Missing services');
      const { x, z } = wing.location;
      const target = key === 'rime' ? 'relay' : 'clinic';
      const point = { x, z: z + 0.43 };
      const entering = walkingRoute(site, target, point)[0];
      const leaving = walkingRoute(site, 'apron', point)[0];
      expect(entering?.x).toBe(x);
      expect(entering?.z).toBeLessThan(z);
      expect(leaving?.x).toBe(x);
      expect(leaving?.z).toBeGreaterThan(z);
    },
  );
});

describe('Open orbital pads', () => {
  for (const key of ['foundry', 'eclipse'] as const) {
    for (const pad of walkingPorts[key].ports) {
      it(`walks from ${key}/${pad} to each available service and gallery without a pressure door`, () => {
        const site = new Concourse(key, 'standard', pad);
        expect(site.door.open({ x: 10, y: -1.397, z: -4.6 })).toBe(false);
        for (const id of walkingDestinations(site)) {
          const walker = new CharacterController(
            site,
            dogs['crew-pilot'],
            site.layout.entryX,
            site.layout.entryZ,
            0,
          );
          follow(site, walker, id);
          if (id === key) expect(site.room(walker.pose.position)).toBe(site.terminal?.name);
          else if (id === 'ship') expect(walker.pose.position.x).toBeCloseTo(site.layout.entryX, 0);
          else contactReached(site, walker, id);
        }
      }, 30000);
    }
  }
});

it('guides an Eclipse visitor back from either neighbouring arm without crossing a gap', () => {
  const deck = new Concourse('eclipse', 'standard', 'berth-1');
  for (const id of ['port-west', 'port-east']) {
    const p = armPlan(id, 0, 42);
    const start = toBerth(deck.entrance, p.x, p.z);
    const walker = new CharacterController(deck, dogs['crew-pilot'], start.x, start.z, 0);
    follow(deck, walker, 'ship');
    expect(walker.pose.position.x).toBeCloseTo(deck.layout.entryX, 0);
  }
}, 30000);
