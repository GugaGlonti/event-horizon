import { expect, it } from 'vitest';
import { SOLARA_STATION as station } from '@/engine/stations/stations';
import { berthMarkings } from '@/features/stations/berthMarkings';

it.each(station.ports)('recolours only the leased signals for $id', ({ id }) => {
  const markings = berthMarkings(station);
  if (!markings) throw Error('Missing Solara signals');
  const color = markings.geometry.getAttribute('color');
  const before = color.array.slice();
  markings.update(new Map([[`${station.id}/${id}`, 'player']]), 'player');
  const changes = color.array.filter((v, i) => v !== before[i]).length;
  expect(changes).toBeGreaterThan(0);
  expect(changes).toBeLessThan(before.length / 4);
  markings.update(undefined, 'player');
  expect(color.array).toEqual(before);
  markings.geometry.dispose();
});
