export const chapterId = 'mission-01';
export const draft = 6;
export const roles = {
  player: 'crew-whiteout',
  traitor: 'crew-latch',
  digger: 'crew-gravel',
  survivor: 'crew-pewter',
  pilot: 'kl-9',
  leader: 'hood',
  marksman: 'rifle',
  guard: 'patrol',
} as const;
export const vehicles = {
  shuttle: 'foundry-mule',
  fighter: 'aster-finch',
  capital: 'meridian-daybreak',
} as const;
export const snow = {
  kind: 'surface',
  body: 'rime',
  latitude: 0.88,
  longitude: 1.08,
  altitude: 30,
} as const;
export const wreck = {
  kind: 'surface',
  body: 'pelagos',
  latitude: 1.05,
  longitude: 1.08,
  altitude: 30,
} as const;
export const moon = 'lyra';
export const sequences = [
  ['clearing', 'The clearing', 1, 30],
  ['pin', 'Counter and escape', 31, 48],
  ['climb', 'Rear cannons', 49, 66],
  ['tunnel', 'In hyperspace', 67, 90],
  ['arrival', 'The descent', 91, 104],
  ['failure', 'Failed jump and crash', 105, 126],
] as const;
export const starts = [
  ...sequences.map(([id, name, panel]) => ({ id, name, panel })),
  { id: 'forest', name: 'Forest ambush', panel: 37 },
  { id: 'aft', name: 'Run aft', panel: 53 },
  { id: 'turret', name: 'Gunner station', panel: 55 },
  { id: 'attack', name: 'First flight', panel: 97 },
  { id: 'retreat', name: 'Break away', panel: 103 },
];
export const scenarios = starts.map(({ id, name, panel }) => ({
  id: `${chapterId}-${id}`,
  name: `Chapter I · ${name}`,
  systemId: panel >= 91 ? 'solara' : 'vesper',
  time: 30,
  fleetModel: 'mule' as const,
  location: panel <= 48 ? snow : panel >= 105 ? wreck : { kind: 'arrival' as const },
}));
