import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { STARTER_MODEL, shipModel } from '@/engine/fleet/definitions';
import { CollisionReadout } from '@/features/flight/components/CollisionReadout';
import { ContextActionControl } from '@/features/flight/components/ContextActionControl';
import { isNavigationContextAction } from '@/features/flight/contextAction';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useFlightStore } from '@/stores/flightStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';

export function ShipInstruments({ session }: { session: FlightSession }) {
  const telemetry = useFlightStore((s) => s.telemetry);
  const camera = useFlightStore((s) => s.cameraMode);
  const action = useFlightStore((s) => s.contextAction);
  const surface = usePlanetaryStore((s) => s.readout);
  const dead = useCombatStore((s) => s.readout.dead);
  if (dead)
    return (
      <p
        role="alert"
        className="absolute inset-x-0 top-1/3 bg-black/80 p-3 text-center text-instrument"
      >
        Ship lost · Reset ship to return to the berth
      </p>
    );
  return (
    <div className="pointer-events-none absolute inset-0 text-xs">
      <div className="absolute top-3 left-3 border-l-2 border-instrument bg-black/75 px-3 py-2 uppercase tracking-wider tabular-nums">
        <p className="text-instrument">
          {shipModel(session.scenario?.fleetModel ?? STARTER_MODEL).name} · {camera}
        </p>
        <p>
          {surface?.phase === 'landed' ? 'Landed' : `${Math.round(telemetry.speed)} m/s`} ·{' '}
          {Math.round(telemetry.fuel * 100)}% fuel
        </p>
        {surface?.landingAvailable && surface.altitude < 10000 && surface.phase !== 'landed' && (
          <p>{Math.round(surface.clearance)} m AGL</p>
        )}
      </div>
      <div className="absolute inset-x-0 top-3 flex justify-center [&_section]:bg-black/80 [&_section]:px-2">
        <CollisionReadout active />
      </div>
      <div className="absolute inset-x-0 bottom-1 flex flex-col items-center gap-2">
        {action && isNavigationContextAction(action) && (
          <InstrumentButton
            aria-keyshortcuts="Tab"
            className="pointer-events-auto hover:bg-console!"
            onClick={session.contextAction}
          >
            {action.label}
            {action.detail && ` · ${action.detail}`} <kbd className="text-instrument">Tab</kbd>
          </InstrumentButton>
        )}
        <ContextActionControl session={session} />
        <p className="bg-black/75 px-3 py-1 text-center tracking-wide">
          W/S Throttle · A/D Strafe · R/V Lift · Q/E Yaw · Arrows Pitch / Roll · C Camera · I Hide
        </p>
      </div>
    </div>
  );
}
