import type { FleetProfile } from '../fleetTypes';
import { eligible, type Progress } from './progress';
import type { Mission, Schedule } from './schedule';

export const carrierNoise = {
  row: {
    beat: 'carrier-noise',
    mission: 'carrier-noise',
    site: 'launch',
    requires: [],
    grants: ['trace-sent'],
    entry: { kind: 'activity', hail: 'socket.request', range: 30000, replay: 'once' },
    dialogue: { hail: ['socket.sample'], terminal: 'socket.trace' },
  },
  card: {
    id: 'carrier-noise',
    revision: 1,
    title: 'Carrier noise',
    pitch: 'Record an engine trace in Solara and transmit it to Socket. No landing required.',
    minutes: 1,
    credits: 260,
    tonnes: 0,
    steps: [
      {
        kind: 'drive',
        id: 'sample',
        instruction: 'In manual flight in Solara, hold W to reach 18% throttle and 40 m/s.',
        speed: 40,
        throttle: 0.18,
      },
      {
        kind: 'choose',
        id: 'send',
        instruction: 'Open the transmitter and send the engine trace.',
      },
    ],
    outcomes: [
      {
        id: 'delivered',
        label: 'Trace sent',
        debrief: 'Socket isolated the interference on the departure channel.',
        facts: ['trace-sent'],
        entitlements: [],
      },
    ],
  },
} satisfies { row: Schedule['rows'][number]; card: Schedule['cards'][number] };

// Compare logical distances to the live station centres. Schedule order breaks ties.
export function nearbyActivity(
  missions: readonly Mission[],
  profile: FleetProfile,
  story: Progress,
  system: string,
  distanceTo: (station: string) => number,
) {
  if (story.active || story.pending || profile.career.contract || story.receipts.length >= 1024)
    return null;
  let nearest: Mission | null = null;
  let best = Infinity;
  for (const m of missions) {
    if (m.entry?.kind !== 'activity' || m.site.system !== system || !eligible(m, story)) continue;
    const distance = distanceTo(m.site.station);
    if (distance >= 0 && distance <= m.entry.range && distance < best) {
      nearest = m;
      best = distance;
    }
  }
  return nearest;
}
