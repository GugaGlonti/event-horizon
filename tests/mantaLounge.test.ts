import { expect, it } from 'vitest';
import { Concourse } from '@/engine/characters/concourse';
import { supportAt } from '@/engine/characters/deck';
import { directoryEntries, walkingRoute } from '@/engine/characters/portDirectory';
import { mantaPadIds } from '@/engine/stations/mantaHangar';
import { mantaBoard, mantaOrigin } from '@/engine/stations/mantaLounge';

it.each(mantaPadIds)('connects %s to the same Gate 01 and departure display', (pad) => {
  const site = new Concourse('orbital', 'standard', pad);
  const lifts = site.mantaLifts;
  if (!lifts) throw Error('Missing gallery access');
  const [x, y, z] = mantaOrigin;
  const p = { x: x - lifts.originX, y: y + 42, z: z - lifts.originZ };
  expect(site.room(p)).toBe('Gate 01 Lounge');
  expect(supportAt(site, p.x, p.z)?.height).toBe(p.y);
  const entries = directoryEntries(site);
  expect(entries).toContain('orbital');
  for (const id of ['pip', 'socket', 'maintenance'] as const)
    expect(entries.includes(id)).toBe(pad === 'hangar-1');
  if (pad === 'hangar-1')
    expect(walkingRoute(site, 'maintenance', p)[0]?.label).toMatch(/lift|gallery/i);
  expect(mantaBoard.at[2]).toBeLessThan(0);
  expect(mantaBoard.at[1] - mantaBoard.height / 2).toBeGreaterThan(2);
});
