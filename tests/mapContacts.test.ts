import { describe, expect, it } from 'vitest';
import { arrivalTarget } from '@/engine/navigation/contacts';
import { stationForTarget } from '@/engine/stations/stationTypes';
import { SYSTEMS } from '@/engine/world/systems';
import { mapDestinations, searchDestinations } from '@/features/exploration/mapContacts';

function systemById(id: string) {
  const match = SYSTEMS.find((system) => system.id === id);
  if (!match) throw new Error(`Missing system ${id}`);
  return match;
}

const solara = systemById('solara');
const destinations = mapDestinations(SYSTEMS, solara, true);
const search = (query: string) => searchDestinations(destinations, query);

describe('navigation map search', () => {
  it('ranks exact names before nearby destinations and distinguishes namesakes', () => {
    expect(search(' RIME ')[0]).toMatchObject({ systemId: 'vesper', contactId: 'rime' });
    expect(search('umbra').filter((result) => result.name === 'Umbra')).toMatchObject([
      { systemId: 'vesper', contactId: 'umbra' },
      { systemId: 'umbra-system', contactId: null },
    ]);
    expect(search('  ')).toEqual([]);
    expect(search('nowhere')).toEqual([]);
  });

  it('tolerates misspellings per word while keeping direct matches first', () => {
    expect(search('Pelgaos')[0]?.name).toBe('Pelagos');
    expect(search('Vespr')[0]).toMatchObject({ systemId: 'vesper', contactId: null });
    expect(search('Rime Survy')[0]?.name).toBe('Rime Survey');
    expect(search('Rime')[0]?.name).toBe('Rime');
    expect(search('Rim')[0]?.name).toBe('Rime');
    expect(search('xx')).toEqual([]);
  });

  it('matches a port by name or path with one selectable settlement per port', () => {
    const matches = search('vesper   survey rime');
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({
      name: 'Rime Survey',
      path: 'Vesper → Rime',
      capital: false,
    });
    expect(search('Rime Survey Spaceport')).toEqual(matches);
    const [helios] = search('port helios');
    expect(helios?.capital).toBe(true);
    expect(stationForTarget(solara.stations, helios?.contactId ?? null)?.id).toBe(
      'pelagos-capital-0-spaceport',
    );
  });

  it('limits local charts to the current system and includes stations, zones and landmarks', () => {
    const local = mapDestinations(SYSTEMS, solara, false);
    expect(local.every((entry) => entry.systemId === solara.id && entry.contactId)).toBe(true);
    expect(searchDestinations(local, 'rime')).toEqual([]);
    expect(searchDestinations(local, 'orbital')[0]?.name).toBe('Solara Orbital');
    expect(searchDestinations(local, 'landing zone')[0]?.name).toBe('Pelagos Survey Base');
    expect(searchDestinations(local, 'silver run')[0]?.path).toBe('Solara → Pelagos');
  });

  it('offers only valid arrival contacts in the charted remote systems', () => {
    const vesper = systemById('vesper');
    const scoped = mapDestinations([solara, vesper], solara, true);
    expect(searchDestinations(scoped, 'Aether')).toEqual([]);
    expect(searchDestinations(scoped, 'Vesper')[0]?.contactId).toBeNull();
    for (const { systemId, contactId } of destinations) {
      if (systemId === solara.id || !contactId) continue;
      const system = systemById(systemId);
      expect(arrivalTarget(system, contactId)?.contact.id).toBe(contactId);
    }
  });
});
