export const sections = [
  {
    id: 'duel',
    letter: 'A',
    name: 'Duel',
    objective: 'Defeat one opponent',
    x: -40,
    z: -5,
    count: 1,
  },
  {
    id: 'firefight',
    letter: 'B',
    name: 'Firefight',
    objective: 'Clear the cargo yard',
    x: -76,
    z: -5,
    count: 5,
  },
  {
    id: 'survival',
    letter: 'C',
    name: 'Survival',
    objective: 'Hold the ring for five waves',
    x: -112,
    z: -5,
    count: 2,
  },
  {
    id: 'compound',
    letter: 'D',
    name: 'Compound assault',
    objective: 'Clear the settlement',
    x: -148,
    z: -5,
    count: 8,
  },
  {
    id: 'ambush',
    letter: 'E',
    name: 'Ambush',
    objective: 'Survive the forest trail',
    x: -184,
    z: -5,
    count: 6,
  },
  {
    id: 'extraction',
    letter: 'F',
    name: 'Extraction',
    objective: 'Board the P-8 and take off',
    x: 38,
    z: 2,
    count: 5,
  },
] as const;
export type Section = (typeof sections)[number];
export const entrance = (s: Section) => ({
  x: s.x + 3,
  z: s.z - 15.5,
  yaw: Math.PI,
  orbit: Math.PI,
  pitch: -0.105,
});
export const switchPoint = (s: Section, abort = false) => ({
  x: s.x + (abort ? -3 : 3),
  z: s.z - 11,
});
export function inSection(s: Section, x: number, z: number) {
  return Math.abs(x - s.x) < 16 && Math.abs(z - s.z) < 17;
}
