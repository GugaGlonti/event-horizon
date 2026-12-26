import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { entryX, seatZ } from '@/engine/characters/peregrineBoarding';
import { directoryEntries, walkingRoute } from '@/engine/characters/portDirectory';
import { WorkshopSelection } from '@/engine/characters/surveyWorkshop';

describe('Port directory', () => {
  it('only offers places on the current deck', () => {
    const orbital = new Concourse('orbital', 'crowded');
    const helios = new Concourse('helios');
    expect(directoryEntries(orbital)).toEqual(['pip', 'socket', 'maintenance', 'ship']);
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
        const dt = 1 / 120;
        let arrived = false;
        for (let tick = 0; tick < 120 * 32; tick++) {
          const [step, ...rest] = walkingRoute(site, id, p);
          if (!step) throw new Error('No direction');
          if (!rest.length && Math.hypot(step.x - p.x, step.z - p.z) < 0.12) {
            arrived = true;
            break;
          }
          if (site.door.inReach(p) && site.door.fraction === 0) site.door.open(p);
          if (site.wing?.requested()) site.wing.ready = true;
          site.step(tick * dt, dt, p, false);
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
        expect(arrived, `Stopped at ${p.x}, ${p.z}`).toBe(true);
        expect(walker.grounded).toBe(true);
        if (id === 'ship') expect(Math.hypot(p.x - entryX, p.z - seatZ)).toBeLessThan(0.85);
        else if (id === 'apron') expect(site.room(p)).toBe('Public apron');
        else {
          const subject = site.contacts.find((c) => c.id === id);
          if (!subject) throw new Error('Missing contact');
          const { x, z } = subject.body.center;
          walker.pose.orbit = Math.atan2(p.x - x, p.z - z);
          expect(selection.select(walker.pose, site.obstacles, null, site.contacts)).toBe(subject);
        }
      },
    );
  }
});
