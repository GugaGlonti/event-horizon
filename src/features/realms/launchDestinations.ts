import {
  type ChapterStart,
  chapterId,
  starts,
} from '@/engine/fleet/story/chapterOne/chapterStarts';
import type { CourseId } from '@/engine/realms/courseIds';
import {
  type CHARACTER_LAB_ID,
  type MAIN_REALM_ID,
  type RealmId,
  STORY_LAB_ID,
} from '@/engine/realms/realmDirectory';
import type { ScenarioSetup } from '@/engine/realms/realmTypes';

export const assetTabs = ['all', 'architecture', 'characters', 'models', 'statistics'] as const;
export type AssetTab = (typeof assetTabs)[number];
export type AssetDestination =
  | { kind: 'library'; tab: AssetTab }
  | { kind: 'library'; tab: 'architecture'; category: 'Interiors' | 'Landing Spots' }
  | { kind: 'library'; tab: 'characters'; category: 'Walking Scenarios' | 'Wardrobe' }
  | { kind: 'library'; tab: 'characters'; mode: 'compare' }
  | { kind: 'library'; tab: 'statistics'; section: 'Reuse Opportunities' }
  | { kind: 'course'; courseId: CourseId };

export function walkingChooser(destination: LaunchDestination) {
  return (
    destination.kind === 'library' &&
    destination.tab === 'characters' &&
    'category' in destination &&
    destination.category === 'Walking Scenarios'
  );
}

type ScenarioRealm = Exclude<RealmId, typeof MAIN_REALM_ID | 'structure-lab'>;
type ScenarioDestination = { kind: 'scenario'; setup?: ScenarioSetup } & (
  | { realmId: typeof CHARACTER_LAB_ID; scenarioId: string; resumeVisit?: boolean }
  | { realmId: Exclude<ScenarioRealm, typeof CHARACTER_LAB_ID>; scenarioId?: string }
);

export type LaunchDestination =
  | { kind: 'main'; systemId?: string }
  | { kind: 'chapter'; start: 'credits' | ChapterStart }
  | ScenarioDestination
  | AssetDestination
  | { kind: 'performance' };

export function isPlay(destination: LaunchDestination) {
  return (
    destination.kind === 'main' ||
    (destination.kind === 'chapter' && destination.start === 'credits')
  );
}

// The Story & Missions selector also lists chapter checkpoints. Route those through
// ChapterGame before considering flight preparation, including in-session switches.
export function scenarioDestination(
  realmId: ScenarioRealm,
  scenarioId: string,
  setup?: ScenarioSetup,
): LaunchDestination {
  if (realmId === STORY_LAB_ID) {
    const start = starts.find(({ id }) => scenarioId === `${chapterId}-${id}`);
    if (start) return { kind: 'chapter', start: start.id };
  }
  return { kind: 'scenario', realmId, scenarioId, ...(setup && { setup }) };
}
