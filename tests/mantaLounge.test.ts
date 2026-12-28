import { expect, it } from 'vitest';
import { Concourse } from '@/engine/characters/concourse';
import { supportAt } from '@/engine/characters/deck';
import { InteractionSelection } from '@/engine/characters/interactions';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { walkingDestinations, walkingRoute } from '@/engine/characters/walkingRoutes';
import { mantaPadIds } from '@/engine/stations/mantaHangar';
import { gateFreight, mantaBoard, mantaOrigin } from '@/engine/stations/mantaLounge';

it.each(mantaPadIds)('connects %s to the same Gate 01 and departure display', (pad) => {
  const site = new Concourse('orbital', 'standard', pad);
  const lifts = site.mantaLifts;
  if (!lifts) throw Error('Missing gallery access');
  const [x, y, z] = mantaOrigin;
  const p = { x: x - lifts.originX, y: y + 42, z: z - lifts.originZ };
  expect(site.room(p)).toBe('Gate 01 Lounge');
  expect(supportAt(site, p.x, p.z)?.height).toBe(p.y);
  const entries = walkingDestinations(site);
  expect(entries).toContain('orbital');
  expect(entries).toContain('ship');
  expect(walkingRoute(site, 'ship', p)[0]?.label).toMatch(/lift|gallery/i);
  expect(
    site.staff.map(({ name, body: { center } }) => [
      name,
      center.x + lifts.originX,
      center.z + lifts.originZ,
    ]),
  ).toEqual(gateFreight.staff.map(({ name, x, z }) => [name, x, z]));
  expect(site.plan.porter).toBeUndefined();
  expect(site.plan.courier).toBeUndefined();
  expect(site.contacts).toEqual([]);
  for (const item of [...site.staff, site.crate]) {
    if (!item) throw Error('Missing freight staff or case');
    const c = item.body.center;
    expect(site.room(c)).toBe('Gate 01 Lounge');
    expect(supportAt(site, c.x, c.z)?.height).toBeCloseTo(c.y - item.body.half.y);
    expect(site.obstacles).toContain(item.body);
    const access = new ShipBoarding('ship', [], site);
    const crew = { pip: 'ready', socket: 'ready', juniper: 'ready' } as const;
    expect(access.restore({ x: c.x, z: c.z + 1.4, orbit: 0, yaw: 0, pitch: 0.23 }, p.y)).toBe(true);
    for (const shared of [false, true]) {
      const selection = new InteractionSelection(site, null, [], crew, shared);
      expect(selection.resolve(access)?.target).toBe(item);
      expect(selection.reachable(access, item)).toBe(true);
    }
  }
  expect(mantaBoard.at[2]).toBeLessThan(0);
  expect(mantaBoard.at[1] - mantaBoard.height / 2).toBeGreaterThan(2);
});
