import { InstrumentHeading } from '@/components/ui/InstrumentHeading';
import { navigationContacts } from '@/engine/navigation/contacts';
import {
  bodyLabel,
  formatBearing,
  formatDistance,
} from '@/features/exploration/components/LocalSystemMap';
import { SYSTEMS } from '@/features/exploration/data/systems';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';

export function NavigationHud({ session, compact }: { session: FlightSession; compact: boolean }) {
  const systemId = useExplorationStore((state) => state.systemId);
  const navigation = useExplorationStore((state) => state.navigation);
  const system = SYSTEMS.find((candidate) => candidate.id === systemId);
  const target = (system ? navigationContacts(system) : []).find(
    (body) => body.id === navigation.targetId,
  );
  const nearest = (system ? navigationContacts(system) : []).find(
    (body) => body.id === navigation.nearestId,
  );
  const ground = navigation.groundTrack;
  return (
    <section aria-label="Navigation target" className="w-full min-w-0 max-w-88">
      <InstrumentHeading>
        <span>Navigation</span>
        <span className="ml-auto text-phosphor/60">{target ? 'TRACK' : 'FREE'}</span>
      </InstrumentHeading>
      <div className="flex items-center gap-3">
        <svg
          viewBox="0 0 100 100"
          className={`aspect-square max-w-1/2 shrink-0 text-phosphor/80 [@media(max-height:650px)]:w-30 ${compact ? 'w-35' : 'w-36'}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="0.7"
          aria-hidden="true"
        >
          <circle cx="50" cy="50" r="44" />
          <circle cx="50" cy="50" r="30" opacity="0.3" />
          <circle cx="50" cy="50" r="14" opacity="0.3" />
          <path d="M50 0v100M0 50h100M19 19l62 62M19 81l62-62" opacity="0.25" />
          <path d="m45 54 5-11 5 11-5-3Z" fill="currentColor" />
          {target && (
            <g
              transform={`translate(${50 + navigation.bearingX * 36} ${50 + navigation.bearingY * 36})`}
              className="text-instrument"
            >
              <path d="M-5-3v-2h3m4 0h3v2M5 3v2H2m-4 0h-3V3" strokeWidth="1.5" />
              <circle r="1.5" fill="currentColor" />
            </g>
          )}
        </svg>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => session.exploration.openMap(target?.surface ? 'planetary' : 'local')}
            aria-label="Choose navigation target"
            className="pointer-events-auto block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-focus"
          >
            <span className="block truncate text-base tracking-wider text-phosphor">
              {target?.name ?? 'No target'}
            </span>
            <span className="mt-1 block text-xs text-instrument">
              {ground
                ? `${formatDistance(ground.range)} GND / ${formatBearing(ground.bearing)}`
                : target
                  ? `${formatDistance(navigation.surfaceDistance)} / ${target.kind === 'station' ? 'RANGE' : 'SURFACE'}`
                  : 'L / SELECT CONTACT'}
            </span>
            {ground && (
              <span className="mt-1 block text-[10px] text-phosphor-dim">
                {formatDistance(ground.elevation)} TARGET ELEV
              </span>
            )}
          </button>
          <p className="mt-2 text-[10px] leading-4 text-phosphor-dim">
            {target
              ? `${bodyLabel(target)} / ${navigation.behind ? 'ASTERN' : navigation.aligned ? 'ALIGNED' : 'OFF AXIS'}`
              : nearest
                ? `NEAR ${nearest.name}`
                : 'T / CYCLE CONTACTS'}
          </p>
        </div>
      </div>
    </section>
  );
}
