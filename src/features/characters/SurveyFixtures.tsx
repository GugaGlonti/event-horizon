import { useMemo } from 'react';
import { Concourse } from '@/engine/characters/concourse';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import type { OrbitalSite } from '@/engine/characters/walkingPorts';
import { surveyBerth } from '@/engine/stations/solara';
import type { Position3 } from '@/engine/world/worldTypes';
import { concoursePanels } from './ConcourseScene';
import { HangarPanels } from './HangarPanels';
import { PortInserts } from './PortInserts';
import { deckPanels } from './SurveyDeck';
import { Workshop } from './Workshop';

// One station-owned set even when nobody holds the lease. Ship-specific
// lifts, the moving shutter and crew stay with the active visit.
export function SurveyFixtures({
  site = 'orbital',
  position = surveyBerth,
}: {
  site?: OrbitalSite;
  position?: Position3;
}) {
  const { lounge, owners } = useMemo(() => {
    const owners = import.meta.env.DEV ? ([] as string[]) : undefined;
    return { lounge: concoursePanels(new Concourse(site, 'empty'), owners), owners };
  }, [site]);
  const deck = useMemo(() => deckPanels(undefined, site), [site]);
  return (
    <group position={position}>
      <PortInserts site={site} />
      <group userData={import.meta.env.DEV ? { owner: 'Workshop/Ship service workshop' } : {}}>
        <Workshop site={site} />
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
