export const chapterId = 'mission-01';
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
] as const;
export type ChapterStart = (typeof starts)[number]['id'];
