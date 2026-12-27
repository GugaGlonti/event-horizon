import { walkingPorts } from '@/engine/characters/walkingPorts';
import { radioFrame, rime } from '@/engine/stations/rime';
import { place } from '@/engine/stations/structureFrame';
import type { RealmScenario } from './realmTypes';

const site = walkingPorts.rime;
const blueHour = 51800;
const pad1 = {
  fleetModel: 'peregrine',
  time: blueHour,
  systemId: site.system,
  parked: true,
  location: { kind: 'berth', station: site.station, port: 'pad-1' },
} as const;
const [relayX, , relayZ] = place([-1, 0, -4.7], radioFrame);
const arrivals = {
  x: -35 - rime.padX[0],
  z: -72.79,
  yaw: Math.PI / 2,
  orbit: Math.PI / 2,
  pitch: 0.1,
};
const approach = [
  ['approach', 'Blue hour', blueHour],
  ['approach-day', 'Day', 6900],
  ['approach-night', 'Night', 58200],
  ['approach-snow', 'Snow front', 985650],
] as const;

// Vesper's analytical clock drives every sky and weather state. In the berth
// frame Pad 1 is 172 m down and 380 m forward of the standard approach.
export const rimeSurveyStarts: readonly RealmScenario[] = [
  ...approach.map(
    ([id, name, time]): RealmScenario => ({
      id: `rime-survey-${id}`,
      name: `Rime Survey · ${name}`,
      fleetModel: 'peregrine',
      time,
      systemId: site.system,
      location: { ...pad1.location, approach: [35, -154, -217] },
    }),
  ),
  ...(['receiver', 'log', 'cafe'] as const).map((id): RealmScenario => {
    const cafe = id === 'cafe';
    const [x, , z] = cafe
      ? ([-40.8, 0, -77.7] as const)
      : place([-0.36, 0, id === 'receiver' ? -7.11 : -4.58], radioFrame);
    const yaw = cafe ? 0 : radioFrame.turn - Math.PI / 2;
    return {
      ...pad1,
      id: `rime-survey-${id}`,
      name: `Rime Survey · ${{ receiver: 'Receiver', log: 'Watch log', cafe: 'Night Shift' }[id]}`,
      walkingStart: { x: x - rime.padX[0], z, yaw, orbit: yaw, pitch: 0.14 },
    };
  }),
  ...site.ports.map(
    (port, i): RealmScenario => ({
      id: `rime-survey-${port}`,
      name: `Rime Survey · Pad ${i + 1}`,
      ...pad1,
      location: { ...pad1.location, port },
    }),
  ),
  {
    ...pad1,
    id: 'rime-survey-hall',
    name: 'Rime Survey · Arrivals',
    walkingStart: arrivals,
  },
  {
    ...pad1,
    id: 'rime-survey-emergency',
    name: 'Rime Survey · Emergency',
    walkingStart: arrivals,
  },
  {
    ...pad1,
    id: 'rime-survey-relay',
    name: 'Rime Survey · Relay',
    walkingStart: {
      x: relayX - rime.padX[0],
      z: relayZ,
      yaw: radioFrame.turn,
      orbit: radioFrame.turn - 0.62,
      pitch: 0.1,
    },
  },
];
