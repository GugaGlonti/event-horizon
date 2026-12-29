import { walkingPorts } from '@/engine/characters/walkingPorts';
import { carrierNoise } from './activities';
import type { Schedule } from './schedule';

// Disposable instrument check. No chapter or progress shared with the campaign.
export const labSchedule = {
  chapter: 'instrument-trials',
  revision: 1,
  ending: ['probe-released'],
  sites: { launch: { system: 'solara', station: 'solara-orbital', port: 'hangar-1' } },
  rows: [
    {
      beat: 'first-reading',
      mission: 'probe-run',
      site: 'launch',
      requires: [],
      grants: ['probe-released'],
    },
  ],
  cards: [
    {
      id: 'probe-run',
      revision: 1,
      title: 'Calibration run',
      pitch: 'Launch a survey probe from Solara Orbital and choose who receives its readings.',
      minutes: 2,
      credits: 350,
      tonnes: 1,
      steps: [
        {
          kind: 'drive',
          id: 'departure',
          instruction: 'Use Tab to take off. Once clear, hold W to reach 10% throttle and 20 m/s.',
          speed: 20,
          throttle: 0.1,
        },
        { kind: 'choose', id: 'release', instruction: 'Release the probe. Who gets the readings?' },
      ],
      outcomes: [
        {
          id: 'public',
          label: 'Open broadcast',
          debrief: 'Readings published on the open channel.',
          facts: ['probe-released', 'public-data'],
          entitlements: ['survey-feed'],
        },
        {
          id: 'private',
          label: 'Station only',
          debrief: 'Readings sent to Solara Orbital.',
          facts: ['probe-released', 'private-data'],
          entitlements: [],
        },
      ],
    },
  ],
} satisfies Schedule;

const hall = walkingPorts.helios;
const leads = [
  [
    'pip',
    'favor',
    'Wind shear',
    'Carry a gust recorder above the port. Pip needs a clean ascent trace.',
  ],
  [
    'socket',
    'activity',
    'Relay check',
    'Test a relay on departure and choose a channel for the results.',
  ],
  ['juniper', 'story', 'Lost beacon', 'Take a replacement beacon up and transmit its coordinates.'],
] as const;
const transmission = {
  terminal: 'socket.packet',
  hail: ['socket.ready', 'socket.watch', 'juniper.watch-reply'],
};
const briefings = { pip: 'pip.wind', socket: 'socket.relay', juniper: 'juniper.beacon' };
const assistance = {
  pip: {
    fact: 'public-data',
    entitlement: 'survey-feed',
    briefing: 'pip.shared',
    note: 'Three crews diverted in time. Pip can prefill your recorder from the survey feed.',
    departure: {
      kind: 'drive',
      id: 'departure',
      speed: 10,
      throttle: 0.05,
      instruction:
        'Survey feed linked. Board and launch with Tab. Hold W to reach 5% throttle and 10 m/s.',
    },
  },
  socket: {
    fact: 'private-data',
    briefing: 'socket.trusted',
    note: 'You kept the readings off the air. Socket trusts you with a private uplink.',
    departure: {
      kind: 'drive',
      id: 'departure',
      speed: 12,
      throttle: 0.06,
      instruction:
        'Private uplink ready. Board and launch with Tab. Hold W to reach 6% throttle and 12 m/s.',
    },
  },
} satisfies Record<string, NonNullable<Schedule['rows'][number]['support']>>;
export const socketSupport = assistance.socket;
const trial = labSchedule.cards[0];
if (!trial) throw new Error('Missing probe trial');
export const discoverySchedule: Schedule = {
  ...labSchedule,
  sites: {
    ...labSchedule.sites,
    arrivals: {
      system: hall.system,
      station: hall.station,
      port: hall.ports[1],
      alternatives: [hall.ports[0], hall.ports[2]],
    },
  },
  rows: [
    ...labSchedule.rows.map<Schedule['rows'][number]>((row) => ({
      ...row,
      dialogue: transmission,
      entry: {
        kind: 'chapter' as const,
        recovery: 'launch',
        vessel: 'peregrine',
        cast: ['pip', 'socket'],
      },
    })),
    carrierNoise.row,
    ...leads.map(([actor, category]) => ({
      beat: `${actor}-check`,
      mission: `${actor}-check`,
      site: 'arrivals',
      ...(actor === 'socket'
        ? { crossing: { destination: 'vesper', camera: 'cinematic' as const } }
        : {}),
      dialogue: { ...transmission, briefing: briefings[actor] },
      ...(actor === 'juniper' ? {} : { support: assistance[actor] }),
      entry: { kind: 'contact' as const, actor, category, unknown: actor === 'juniper' },
      requires: [],
      grants: [`${actor}-complete`],
    })),
  ],
  cards: [
    ...labSchedule.cards,
    carrierNoise.card,
    ...leads.map(([actor, , title, pitch], i) => ({
      ...trial,
      id: `${actor}-check`,
      title,
      pitch,
      credits: 200 + i * 50,
      steps: trial.steps.map((step) => ({
        ...step,
        instruction:
          step.kind === 'drive'
            ? 'Return to your ship. Tab to launch, then hold W to reach 10% throttle and 20 m/s.'
            : 'Transmission ready. Who receives the data?',
      })),
      outcomes: trial.outcomes.map((o) => ({
        ...o,
        facts: [`${actor}-complete`],
        entitlements: [],
        debrief:
          o.id === 'private'
            ? 'Data delivered to Port Helios.'
            : 'Data shared with all local pilots.',
      })),
    })),
  ],
};
