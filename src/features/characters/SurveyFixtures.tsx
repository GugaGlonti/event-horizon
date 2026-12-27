import { useMemo } from 'react';
import { Concourse } from '@/engine/characters/concourse';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { surveyBerth } from '@/engine/stations/solara';
import { concoursePanels } from './ConcourseScene';
import { HangarPanels } from './HangarPanels';
import { PortInserts } from './PortInserts';
import { deckPanels } from './SurveyDeck';
import { Workshop } from './Workshop';

// One station-owned set even when nobody holds the lease. Ship-specific
// lifts, the moving shutter and crew stay with the active visit.
export function SurveyFixtures() {
  const { lounge, owners } = useMemo(() => {
    const owners = import.meta.env.DEV ? ([] as string[]) : undefined;
    return { lounge: concoursePanels(new Concourse('orbital', 'empty'), owners), owners };
  }, []);
  const deck = useMemo(() => deckPanels(), []);
  return (
    <group position={surveyBerth}>
      <PortInserts site="orbital" />
      <group userData={import.meta.env.DEV ? { owner: 'Workshop/Ship service workshop' } : {}}>
        <Workshop />
      </group>
      <group userData={import.meta.env.DEV ? { owner: 'ConcourseScene/Boarding lounge' } : {}}>
        <HangarPanels items={lounge} owners={owners ?? null} deck />
      </group>
      <group
        position-y={surveyDeckY}
        userData={import.meta.env.DEV ? { owner: 'portParts/Flight deck#survey' } : {}}
      >
        <HangarPanels items={deck} deck />
      </group>
    </group>
  );
}
