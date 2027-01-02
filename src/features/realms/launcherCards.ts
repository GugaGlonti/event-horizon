import {
  CHARACTER_LAB_ID,
  MAIN_REALM_ID,
  type RealmId,
  realmMetadata,
} from '@/engine/realms/realmDirectory';
import { isPlay, type LaunchDestination, walkingChooser } from './launchDestinations';

export const performanceCard = { id: 'performance', name: 'Performance' } as const;
export const chapterAction = { kind: 'chapter', start: 'credits' } as const;
export const groups = ['Play', 'Test Realms', 'Development Tools'] as const;

export function launcherGroup(destination: LaunchDestination) {
  if (isPlay(destination)) return groups[0];
  if (walkingChooser(destination)) return groups[1];
  return destination.kind === 'library' || destination.kind === 'performance'
    ? groups[2]
    : groups[1];
}

export interface LauncherEntry {
  id: string;
  realmId?: RealmId | 'performance';
  name: string;
  description: string;
  action: string;
  artwork: RealmId | 'chapter' | 'performance';
  keywords: readonly string[];
  destination: LaunchDestination;
}

const descriptions = {
  'event-horizon': 'Explore ten star systems. Fly solo or join other pilots online.',
  'flight-range': 'Compare courses, test handling or inspect the Kestrel.',
  'structure-lab': 'Inspect models, characters and structures. Explore usage and reuse.',
  'character-lab': 'Choose a course, board a ship or walk on Pelagos.',
  'story-lab': 'Test Chapter I sequences or meet contacts at Port Helios.',
  'fleet-lab': 'Test shipyards, trade and squadron orders.',
  'planetary-lab': 'Compare terrain on Pelagos and other worlds.',
  'capital-lab': 'Fly over cities in changing light and weather.',
  'docking-lab': 'Approach hangars, berths and surface pads.',
  'ground-combat': 'Practice melee, pistol and sniper shots on Pelagos.',
  'combat-arena': 'Hunt patrols, survive waves or dodge asteroids.',
  'transition-range': 'Jump between Solara, Vesper and Aether with other pilots.',
  sandbox: 'Set up experiments near Pelagos and Solara Orbital.',
} satisfies Record<RealmId, string>;

const testOrder = [
  'flight-range',
  'combat-arena',
  'ground-combat',
  CHARACTER_LAB_ID,
  'docking-lab',
  'planetary-lab',
  'capital-lab',
  'fleet-lab',
  'story-lab',
  'transition-range',
  'sandbox',
] as const;

function realmEntry(id: RealmId, destination: LaunchDestination): LauncherEntry {
  const realm = realmMetadata(id);
  if (!realm) throw Error('Unknown launcher realm');
  const walking = walkingChooser(destination);
  const name = walking ? 'Characters & Walking' : realm.name;
  return {
    id,
    realmId: id,
    name,
    destination,
    description: descriptions[id],
    action: walking
      ? 'Choose scenario'
      : destination.kind === 'library'
        ? 'Browse assets'
        : destination.kind === 'main' && destination.systemId
          ? 'Resume'
          : 'Enter',
    artwork: id,
    keywords: [
      name,
      id,
      realm.type,
      realm.purpose,
      descriptions[id],
      realm.multiplayer ? 'offline / multiplayer' : 'offline',
      `${realm.category} realm`,
    ],
  };
}

export function launcherCards(testsEnabled: boolean, systemId?: string): LauncherEntry[] {
  const entries: LauncherEntry[] = [
    realmEntry(MAIN_REALM_ID, systemId ? { kind: 'main', systemId } : { kind: 'main' }),
    {
      id: 'chapter',
      name: 'Chapter I',
      destination: chapterAction,
      artwork: 'chapter',
      description: 'Follow the crew through an ambush, an escape and a crash landing.',
      action: 'Play chapter',
      keywords: ['Chapter I', 'mission-01', 'solo', 'story'],
    },
  ];
  if (!testsEnabled) return entries;
  for (const id of testOrder) {
    entries.push(
      realmEntry(
        id,
        id === CHARACTER_LAB_ID
          ? { kind: 'library', tab: 'characters', category: 'Walking Scenarios' }
          : { kind: 'scenario', realmId: id },
      ),
    );
  }
  entries.push(realmEntry('structure-lab', { kind: 'library', tab: 'all' }), {
    ...performanceCard,
    realmId: 'performance',
    artwork: 'performance',
    action: 'View reports',
    destination: { kind: 'performance' },
    description: 'Compare saved benchmarks, frame timing and flight trajectories.',
    keywords: [
      'Performance',
      'reports',
      'benchmarks',
      'screenshots',
      'trajectories',
      'frame timing',
    ],
  });
  return entries;
}

// Only the route and its labels belong in the picker. Inspectors own their catalogues.
const shortcuts: LauncherEntry[] = [
  {
    id: 'wardrobe',
    name: 'Wardrobe',
    action: 'Fit pilot',
    artwork: 'character-lab',
    description: 'Customize the flight pilot and preview the fitting.',
    destination: { kind: 'library', tab: 'characters', category: 'Wardrobe' },
    keywords: ['pilot fitting', 'customize pilot', 'pilot fittings'],
  },
  {
    id: 'characters',
    name: 'Character stage',
    action: 'Inspect characters',
    artwork: 'character-lab',
    description: 'Inspect actors, animations and cockpit scale.',
    destination: { kind: 'library', tab: 'characters' },
    keywords: ['character', 'characters', 'characters & interiors', 'character lab', 'crew'],
  },
  {
    id: 'motion',
    name: 'Compare motion',
    action: 'Compare clips',
    artwork: 'character-lab',
    description: 'Review character motion side by side.',
    destination: { kind: 'library', tab: 'characters', mode: 'compare' },
    keywords: ['motion review', 'compare animations', 'animations'],
  },
  {
    id: 'interiors',
    name: 'Interiors',
    action: 'Inspect interiors',
    artwork: 'structure-lab',
    description: 'Browse interior kits and inspect individual parts.',
    destination: { kind: 'library', tab: 'architecture', category: 'Interiors' },
    keywords: ['interior'],
  },
  {
    id: 'landing',
    name: 'Landing Spots',
    action: 'Inspect sites',
    artwork: 'docking-lab',
    description: 'Inspect landing pads, approaches and hull clearance.',
    destination: { kind: 'library', tab: 'architecture', category: 'Landing Spots' },
    keywords: ['landing spot', 'landing', 'landing pads'],
  },
  {
    id: 'reuse',
    name: 'Reuse Opportunities',
    action: 'Find assets',
    artwork: 'structure-lab',
    description: 'Find underused assets by category and usage.',
    destination: { kind: 'library', tab: 'statistics', section: 'Reuse Opportunities' },
    keywords: ['reuse'],
  },
  {
    id: 'models',
    name: '3D Models',
    action: 'Inspect models',
    artwork: 'structure-lab',
    description: 'Review production models, materials and levels of detail.',
    destination: { kind: 'library', tab: 'models' },
    keywords: ['models', 'asset lab', 'asset-lab', 'production models'],
  },
  {
    id: 'usage',
    name: 'Usage & Statistics',
    action: 'View usage',
    artwork: 'structure-lab',
    description: 'Explore asset counts, rankings and placements.',
    destination: { kind: 'library', tab: 'statistics' },
    keywords: ['usage', 'statistics'],
  },
];

const taskAliases: Partial<Record<RealmId, readonly string[]>> = {
  'character-lab': [
    'walking',
    'walking scenarios',
    'walk',
    'character',
    'characters',
    'characters & interiors',
    'character-lab',
  ],
  'structure-lab': ['structures', 'structure lab', 'structure laboratory', 'architecture'],
  'docking-lab': ['landing', 'landing pads'],
};

export function searchLauncher(entries: LauncherEntry[], query: string) {
  const term = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!term) return entries;
  const tools = entries.some((entry) => entry.id === 'structure-lab');
  const tasks = tools
    ? shortcuts
        .filter((entry) =>
          [entry.name, ...entry.keywords].some((text) => text.toLowerCase().includes(term)),
        )
        .map((entry) => ({ ...entry, realmId: 'structure-lab' as const }))
    : [];
  const exact = tasks.filter((entry) =>
    [entry.name, ...entry.keywords].some((text) => text.toLowerCase() === term),
  );
  const named = entries.filter(
    ({ realmId }) => realmId && realmId !== 'performance' && taskAliases[realmId]?.includes(term),
  );
  if (named.length || exact.length)
    return [
      ...named.map(
        (entry): LauncherEntry =>
          entry.id === 'structure-lab'
            ? { ...entry, destination: { kind: 'library', tab: 'architecture' } }
            : entry,
      ),
      ...exact,
    ];
  const matches = entries.filter((entry) =>
    [entry.name, launcherGroup(entry.destination), ...entry.keywords].some((text) =>
      text.toLowerCase().includes(term),
    ),
  );
  // A partial tool name should go directly to that inspector once unambiguous.
  return tasks.length === 1
    ? [...matches.filter((entry) => entry.id !== 'structure-lab'), ...tasks]
    : matches;
}
