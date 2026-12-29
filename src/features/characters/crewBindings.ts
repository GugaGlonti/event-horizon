import { type Appearance, standard } from '@/engine/characters/appearance';
import type { Population } from '@/engine/characters/concourse';

const liveries: Partial<Appearance>[] = [
  { coat: 'Cinnamon', harness: 'Cobalt', badge: 'Chrome', ears: 'Short' },
  { coat: 'Silver', harness: 'Orchid', markings: 'Mask' },
  { coat: 'Espresso', harness: 'Rescue', markings: 'Socks' },
  { coat: 'Cinnamon', harness: 'Lagoon', markings: 'Mask' },
  { coat: 'Silver', harness: 'Cobalt', ears: 'Short' },
  { coat: 'Espresso', harness: 'Orchid', badge: 'Jade' },
];

export function workerFitting(index: number): Appearance {
  return { ...standard, ...liveries[index] };
}
export const stationClips = (pip: boolean) => [
  'Idle',
  'Listen',
  pip ? 'Happy' : 'Talk',
  'Serious',
  'Walk',
];
export const expressionClips = {
  neutral: 'Talk',
  serious: 'Serious',
  happy: 'Happy',
  angry: 'Angry',
  stressed: 'Stressed',
} as const;
export function castClips(id: 'pip' | 'socket' | 'juniper') {
  const posture = id === 'pip' ? ['Sit'] : id === 'juniper' ? ['Perch'] : ['Idle', 'Walk'];
  return [...posture, 'Listen', ...Object.values(expressionClips)];
}
export const pilotClips = [
  'Controls',
  'Walk',
  'Run',
  'Jump',
  'Idle',
  'Turn',
  'Stop',
  'Sit',
] as const;

export const populations: Partial<Record<string, Population>> = {
  'empty-hangar': 'empty',
  'workshop-pair': 'pair',
  'crowded-room': 'crowded',
};
