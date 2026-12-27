import { useMemo } from 'react';
import { Concourse } from '@/engine/characters/concourse';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { surveyBerth } from '@/engine/stations/solara';
import { concoursePanels } from './ConcourseScene';
import { HangarPanels } from './HangarPanels';
import { deckPanels } from './SurveyDeck';
import { Workshop } from './Workshop';

// One station-owned set even when nobody holds the lease. Ship-specific
// lifts, the moving shutter and crew stay with the active visit.
export function SurveyFixtures() {
  const lounge = useMemo(() => concoursePanels(new Concourse('orbital', 'empty')), []);
  const deck = useMemo(() => deckPanels(), []);
  return (
    <group position={surveyBerth}>
      <Workshop />
      <HangarPanels items={lounge} deck />
      <group position-y={surveyDeckY}>
        <HangarPanels items={deck} deck />
      </group>
    </group>
  );
}
