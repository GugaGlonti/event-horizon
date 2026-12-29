import { type Scene, sceneSchema } from './cinematic';
import { discoverySchedule, socketSupport } from './labSchedule';
import draft from './last-contact.json';
import { relayScene } from './relayScene';
import type { Schedule } from './schedule';

// An alternate chapter in the same disposable lab. Only one job may occupy
// Socket's contact slot. Keep the original chapter intact for older saves.
const recovery: Schedule = {
  ...discoverySchedule,
  chapter: 'last-contact',
  ending: ['fix-delivered'],
  rows: [
    ...discoverySchedule.rows.filter((row) => row.beat !== 'socket-check'),
    {
      beat: 'last-contact',
      mission: 'last-contact',
      site: 'arrivals',
      entry: { kind: 'contact', actor: 'socket', category: 'story' },
      requires: [],
      grants: ['fix-delivered'],
      support: { ...socketSupport, briefing: 'socket.trusted-fix' },
      dialogue: { briefing: 'socket.loop', terminal: 'socket.fix', hail: ['socket.fix-ready'] },
    },
  ],
  cards: [
    ...discoverySchedule.cards.filter((card) => card.id !== 'socket-check'),
    {
      id: 'last-contact',
      revision: 1,
      title: 'Last Contact',
      minutes: 2,
      tonnes: 1,
      credits: 420,
      pitch: 'Recover a missing relay keeper’s last position from a damaged recorder.',
      steps: [
        {
          kind: 'drive',
          id: 'departure',
          instruction:
            'Board your ship. Tab to launch, then hold W until clear at 15% throttle and 30 m/s.',
          speed: 30,
          throttle: 0.15,
        },
        {
          kind: 'choose',
          id: 'transmit',
          instruction: 'Open the transmitter and send the last known position.',
        },
      ],
      outcomes: [
        {
          id: 'public',
          label: 'All ships',
          debrief: 'Nearby pilots have the coordinates.',
          facts: ['fix-delivered', 'fleet-alerted'],
          entitlements: [],
        },
        {
          id: 'private',
          label: 'Rescue only',
          debrief: 'Port Helios rescue has the coordinates.',
          facts: ['fix-delivered', 'rescue-alerted'],
          entitlements: [],
        },
      ],
    },
  ],
};

const recorder = sceneSchema.parse(draft);

export const productions = {
  relay: { title: 'Dead Air', scene: relayScene, schedule: discoverySchedule },
  recorder: { title: 'Last Contact', scene: recorder, schedule: recovery },
} satisfies Record<string, { title: string; scene: Scene; schedule: Schedule }>;
