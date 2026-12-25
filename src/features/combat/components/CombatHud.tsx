import { useSyncExternalStore } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { shipModel } from '@/engine/fleet/definitions';
import { activeShip } from '@/engine/fleet/shipFit';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { WEAPON_CHOICES } from '../config';
import { DestructionScreen } from './DestructionScreen';

export function CombatHud({ session }: { session: FlightSession }) {
  const fleet = useSyncExternalStore(
    session.fleet.subscribe,
    session.fleet.getSnapshot,
    session.fleet.getSnapshot,
  );
  const readout = useCombatStore((state) => state.readout);
  const respawnReady = useCombatStore((state) => state.respawnReady);
  const marker = useCombatStore((state) => state.marker);
  const phase = useFlightStore((state) => state.phase);
  const flightMode = useFlightStore((state) => state.flightMode);
  const rearView = useFlightStore((state) => state.cameraMode === 'rear');
  const overlay = useExplorationStore((state) => state.overlay);
  const jump = useExplorationStore((state) => state.jump.phase);
  const busy = jump !== 'IDLE' && jump !== 'COOLDOWN';
  const offscreenLabel = rearView ? 'FORE' : 'AFT / TURN';
  const weaponWarning = readout.systems?.ammunitionEmpty
    ? 'Ammunition depleted'
    : readout.systems?.heatLimited
      ? 'Cooling down'
      : null;
  const missileLock = readout.weapon === 2 && readout.missileLocked;
  if (overlay || busy) return null;
  if (readout.dead) {
    return respawnReady ? (
      <DestructionScreen
        kills={readout.kills}
        onRespawn={session.respawn}
        recovery={
          fleet.profile
            ? {
                name: activeShip(fleet.profile).name,
                cost: shipModel(activeShip(fleet.profile).model).insurance,
                credits: fleet.profile.credits,
                pending: fleet.pending,
                message: fleet.message,
              }
            : undefined
        }
      />
    ) : null;
  }
  if (phase !== 'flying') return null;
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 border-4 border-instrument"
        style={{ opacity: readout.damage * 0.6 }}
      />
      <section
        aria-label="Combat systems"
        className="pointer-events-auto absolute top-36 left-8 w-56 max-h-[calc(100svh-390px)] overflow-y-auto overscroll-contain text-xs tracking-wider [@media(max-height:650px)]:top-28"
      >
        {flightMode === 'combat' && (
          <section
            aria-label="Combat target and weapon status"
            className="mb-2 border-y border-line bg-linear-to-r from-console/90 to-console/55 px-2.5 py-2"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-sm text-instrument" title={readout.target?.name}>
                {readout.target?.name ?? 'No target'}
              </p>
              {readout.target && (
                <p className="shrink-0 text-[10px] tabular-nums text-phosphor-dim">
                  {Math.round(readout.target.distance)} m
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[10px]">
              <p className="text-phosphor-dim">
                {readout.target?.state ?? `${readout.hostiles} hostile contacts`}
              </p>
              {readout.weapon === 2 && (
                <p className={missileLock ? 'text-instrument' : 'text-phosphor-dim'}>
                  {missileLock ? 'Missile locked' : 'Missile unguided'}
                </p>
              )}
            </div>
            <p className="mt-1 text-[10px] text-instrument">
              {readout.weaponsEnabled
                ? weaponWarning
                  ? weaponWarning
                  : readout.weaponCooldown > 0
                    ? 'Weapon cycling'
                    : 'Weapon ready'
                : 'Weapons / standby'}
            </p>
            {readout.target && (
              <div className="grid grid-cols-2 gap-3 text-[10px] text-phosphor-dim">
                <DefenseGauge label="TGT shield" value={readout.target.shields} />
                <DefenseGauge label="TGT hull" value={readout.target.hull} />
              </div>
            )}
          </section>
        )}
        <p
          className={`mb-2 [@media(max-height:650px)]:mb-1 ${readout.damage > 0 ? 'text-instrument' : 'text-phosphor-dim'}`}
        >
          Defense{' '}
          {readout.damage > 0
            ? '/ Incoming damage'
            : readout.invulnerable
              ? '/ Protected'
              : '/ Live'}
        </p>
        <div className={flightMode === 'combat' ? 'grid grid-cols-2 items-center gap-3' : ''}>
          {readout.shieldsEnabled ? (
            <DefenseGauge label="Shield" value={readout.shields} />
          ) : (
            <p className="text-instrument">Shields offline</p>
          )}
          <DefenseGauge label="Hull" value={readout.hull} />
        </div>
        {flightMode === 'travel' ? (
          <div className="mt-3 text-phosphor-dim">
            <p>
              SUBLIGHT / WEAPONS OFFLINE
              <br />F / Combat systems
            </p>
            {readout.hostiles > 0 && (
              <p className="mt-2 text-instrument">{readout.hostiles} HOSTILE CONTACTS</p>
            )}
          </div>
        ) : (
          <>
            <p className="mt-3 text-[10px] text-phosphor-dim [@media(max-height:650px)]:mt-1">
              WEAPON /{' '}
              {readout.weapon === 1 && readout.systems
                ? readout.systems.primary
                : WEAPON_CHOICES.find((choice) => choice.slot === readout.weapon)?.label}
            </p>
            <fieldset
              aria-label="Weapon selection"
              className="pointer-events-auto mt-1 flex items-center gap-1"
            >
              {WEAPON_CHOICES.map(({ slot, label }) => (
                <InstrumentButton
                  key={slot}
                  variant="hud"
                  aria-label={`Select ${label} (${slot})`}
                  aria-pressed={readout.weapon === slot}
                  onClick={() => session.combat.selectWeapon(slot)}
                  className="min-h-7 px-1.5 py-1 text-[11px]"
                >
                  {slot}
                </InstrumentButton>
              ))}
              <span className="ml-1 text-[10px] text-instrument">
                {readout.weaponsEnabled
                  ? (weaponWarning ??
                    (readout.weaponCooldown > 0
                      ? `${(Math.ceil(readout.weaponCooldown * 10) / 10).toFixed(1)}S`
                      : 'READY'))
                  : 'OFFLINE'}
              </span>
            </fieldset>
            {readout.systems && (
              <section
                aria-label="Spacecraft systems"
                className="mt-1 text-[10px] text-phosphor-dim"
              >
                <p>
                  Heat {Math.ceil(readout.systems.heat)}% · {readout.systems.power}
                </p>
                <p>
                  {readout.systems.missiles} missiles · {readout.systems.flak} flak
                </p>
                {readout.systems.condition < 100 && (
                  <p className="text-instrument">
                    Component condition {readout.systems.condition}%
                  </p>
                )}
              </section>
            )}
            {readout.weapon === 3 && readout.weaponsEnabled && (
              <div className="mt-1 text-[10px] text-instrument">
                <p>
                  {readout.weaponCharge > 0
                    ? `CHARGING ${Math.round(readout.weaponCharge * 100)}%`
                    : readout.weaponCooldown > 0
                      ? 'RELOADING'
                      : 'HOLD SPACE / CHARGE'}
                </p>
                <meter
                  className="sr-only"
                  aria-label="Railgun charge"
                  value={readout.weaponCharge}
                  min={0}
                  max={1}
                />
                <div aria-hidden="true" className="mt-1 h-1 bg-instrument/15">
                  <div
                    className="h-full bg-instrument"
                    style={{ width: `${readout.weaponCharge * 100}%` }}
                  />
                </div>
              </div>
            )}
            {readout.weapon === 4 && (
              <p className="mt-1 text-[10px] text-instrument">CLOSE RANGE / 325 M</p>
            )}
            <p className="mt-2 max-w-56 text-[10px] leading-4 text-phosphor-dim [@media(max-height:650px)]:hidden">
              {readout.status} / {readout.kills} kills
            </p>
            <p className="mt-2 text-[10px] text-phosphor-dim [@media(max-height:650px)]:hidden">
              {readout.weaponsEnabled && 'SPACE / FIRE · '}N / NEXT · X / CLEAR
            </p>
          </>
        )}
      </section>
      {flightMode === 'combat' && (
        <>
          {!rearView && (
            <div
              aria-hidden="true"
              className="absolute top-1/2 left-1/2 size-8 -translate-1/2 text-phosphor/80"
            >
              <span className="absolute top-1/2 -left-2 h-px w-3 bg-current" />
              <span className="absolute top-1/2 -right-2 h-px w-3 bg-current" />
              <span className="absolute -top-2 left-1/2 h-3 w-px bg-current" />
              <span className="absolute top-1/2 left-1/2 size-0.5 bg-current" />
            </div>
          )}
          {marker && (
            <>
              <div
                aria-hidden="true"
                className="absolute size-10 -translate-1/2 border border-instrument/90 text-instrument"
                style={{ left: marker.x, top: marker.y }}
              >
                <span className="absolute top-11 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px]">
                  {marker.aft
                    ? offscreenLabel
                    : marker.edge
                      ? 'CONTACT'
                      : missileLock
                        ? 'LOCKED'
                        : 'HOSTILE'}
                </span>
              </div>
              {!rearView && marker.leadX !== null && marker.leadY !== null && (
                <div
                  role="img"
                  aria-label={readout.weapon === 3 ? 'Railgun aim point' : 'Aim lead indicator'}
                  className="absolute size-3 -translate-1/2 rotate-45 border border-instrument"
                  style={{ left: marker.leadX, top: marker.leadY }}
                />
              )}
            </>
          )}
        </>
      )}
    </>
  );
}

function DefenseGauge({ label, value }: { label: string; value: number }) {
  return (
    <div className="mt-1.5 [@media(max-height:650px)]:mt-1">
      <div className="flex justify-between gap-2">
        <span>{label}</span>
        <span>{Math.ceil(value * 100)}%</span>
      </div>
      <meter className="sr-only" aria-label={label} min={0} max={1} value={value} />
      <div aria-hidden="true" className="mt-1 h-1 bg-phosphor/15 [@media(max-height:650px)]:mt-0.5">
        <div
          className={value < 0.25 ? 'h-full bg-instrument' : 'h-full bg-phosphor/80'}
          style={{ width: `${value * 100}%` }}
        />
      </div>
    </div>
  );
}
