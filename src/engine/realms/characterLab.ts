import { bank } from '@/engine/characters/fieldWalk';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { SOLARA_STATION } from '@/engine/stations/stations';
import type { RealmScenario } from './realmTypes';
import { rimeSurveyStarts } from './rimeSurvey';
import { stationStarts } from './stationVisits';

const port = SOLARA_STATION.ports.find(({ id }) => id === 'hangar-1');
if (!port) throw new Error('Missing Survey Hangar 1.');
export const surveyPort = port;

const start = {
  systemId: 'solara',
  time: 30,
  fleetModel: 'peregrine',
  location: { kind: 'berth', station: SOLARA_STATION.id, port: port.id },
} as const;

export const characterStarts = [
  { ...start, id: 'hangar-approach', name: 'Hangar approach', trajectory: 'dock' },
  { ...start, id: 'landed-p8', name: 'Landed P-8', parked: true },
  { ...start, id: 'worn-p8', name: 'Worn P-8', parked: true, fleetCondition: 'worn' },
  { ...start, id: 'crowded-room', name: 'Crowded room', parked: true },
  { ...start, id: 'pelagos-field', name: 'Pelagos field', location: bank },
  ...[false, true].map(
    (night) =>
      ({
        ...start,
        id: night ? 'helios-night' : 'helios-apron',
        name: night ? 'Port Helios · night' : 'Port Helios · day',
        time: night ? 38000 : 30,
        parked: true,
        location: { kind: 'berth', station: 'pelagos-capital-0-spaceport', port: 'pad-2' },
      }) as const,
  ),
  ...(['haven', 'rime', 'helios'] as const).map(
    (key) =>
      ({
        ...start,
        id: key === 'helios' ? 'helios-emergency' : `${key}-wing`,
        name: key === 'helios' ? 'Helios · emergency' : walkingPorts[key].name,
        systemId: walkingPorts[key].system,
        time: key === 'helios' ? 38000 : 30,
        parked: true,
        location: { kind: 'berth', station: walkingPorts[key].station, port: 'pad-1' },
      }) as const,
  ),
  ...rimeSurveyStarts,
  ...stationStarts,
  // Matched performances start on the same live approach as Hangar approach.
  { ...start, id: 'flight-baseline', name: 'P-8 flight only', trajectory: 'dock' },
  { ...start, id: 'empty-hangar', name: 'Quiet hangar', trajectory: 'dock' },
  { ...start, id: 'workshop-pair', name: 'Workshop duo', trajectory: 'dock' },
] as const satisfies readonly RealmScenario[];
