import type { RealmScenario } from './realmTypes';

// Local times sample the production climate cycle. No forced storms or custom lighting.
const passes = [
  ['sky-sun', 'Elysium · sunlit cumulus', 'elysium', 178240, -0.015, 2.46, 1550, -0.45, 0.12],
  ['sky-above', 'Elysium · above the banks', 'elysium', 178240, -0.015, 2.46, 6400, -0.61, -0.3],
  ['sky-dusk', 'Elysium · storm at sunset', 'elysium', 153930, -0.015, 2.46, 4700, -1.13, -0.13],
  ['sky-night', 'Elysium · night squall', 'elysium', 142410, -0.015, 2.46, 3100, -1.05, -0.12],
  ['sky-snow', 'Boreal · snow front', 'boreal', 8630, 0.12, 2.46, 1250, 0, 0.02],
  ['sky-dust', 'Cairn · sandstorm', 'cairn', 69830, 0.286, -0.7, 1800, -0.72, -0.13],
  ['sky-ash', 'Pyra · volcanic ash', 'pyra', 22580, 0.298, -0.7, 2100, 0, -0.1],
  ['sky-rain', 'Thalassa · tropical rain', 'thalassa', 32640, 0.31, -0.7, 850, 0.3, 0.04],
  [
    'sky-valley',
    'Pelagos · rain over Silver Run',
    'pelagos',
    70630,
    0.0105,
    2.2393,
    300,
    0.15,
    0.05,
  ],
  [
    'sky-entry',
    'Thalassa · descend through storm',
    'thalassa',
    32640,
    0.31,
    -0.7,
    16000,
    0.3,
    -0.46,
  ],
] as const;

export const weatherPasses = passes.map(
  ([id, name, body, time, latitude, longitude, altitude, yaw, pitch]): RealmScenario => ({
    id,
    name,
    group: 'Clouds and weather',
    systemId: `${body}-lab`,
    time,
    location: { kind: 'surface', body, latitude, longitude, altitude, yaw, pitch },
    trajectory: id === 'sky-entry' ? 'descent' : 'forward',
    benchmark: true,
  }),
);
