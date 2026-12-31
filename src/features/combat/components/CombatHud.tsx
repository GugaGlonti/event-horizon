import { useSyncExternalStore } from 'react';
import { ContactMarkerSymbol } from '@/components/ui/ContactMarkerSymbol';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { Career } from '@/engine/fleet/career';
import { shipModel } from '@/engine/fleet/definitions';
import { activeShip } from '@/engine/fleet/shipFit';
import { OperationsHud } from '@/features/fleet/OperationsHud';
import type { FlightSession } from '@/features/flight/FlightSession';
import { type TargetReadout, useCombatStore } from '@/stores/combatStore';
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
  const rearView = useFlightStore((state) => state.cameraMode === 'rear');
  const overlay = useExplorationStore((state) => state.overlay);
  const jump = useExplorationStore((state) => state.jump.phase);
  const busy = jump !== 'IDLE' && jump !== 'COOLDOWN';
  const offscreenLabel = rearView ? 'FORE' : 'AFT / TURN';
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
      {!rearView && readout.weapon === 3 && readout.weaponsEnabled && (
        <svg
          role="img"
          aria-label={
            readout.weaponCharge > 0
              ? `Railgun charge ${Math.round(readout.weaponCharge * 100)}%`
              : readout.weaponCooldown > 0
                ? 'Railgun reloading'
                : 'Hold Space to charge'
          }
          viewBox="-50 -50 100 100"
          fill="none"
          className="absolute top-1/2 left-1/2 size-24 -translate-1/2 text-instrument drop-shadow-[0_1px_2px_black]"
        >
          <circle r="42" stroke="currentColor" opacity=".5" strokeDasharray="1 4" />
          <circle
            r="42"
            pathLength="1"
            transform="rotate(-90)"
            strokeWidth="3"
            stroke="currentColor"
            strokeDasharray={`${readout.weaponCharge} 1`}
          />
          {readout.weaponCharge === 0 && (
            <text y="-29" textAnchor="middle" fill="currentColor" fontSize="10">
              {readout.weaponCooldown > 0 ? 'RELOAD' : 'SPACE'}
            </text>
          )}
        </svg>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 border-4 border-instrument"
        style={{ opacity: readout.damage * 0.6 }}
      />
      {marker && (
        <>
          <div
            aria-hidden="true"
            className="absolute size-14 -translate-1/2 text-marker-combat-locked"
            style={{ left: marker.x, top: marker.y }}
          >
            <ContactMarkerSymbol state="locked" className="size-full" />
            <span className="absolute top-full left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] [paint-order:stroke_fill] [-webkit-text-stroke:2px_var(--color-space)]">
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
  );
}

function TurnGuide({ target }: { target: TargetReadout }) {
  const band = target.turnBand;
  if (!band || band.high <= 0) return null;
  const low = Math.round(band.low);
  const high = Math.round(band.high);
  const speed = Math.round(target.ownSpeed);
  const scale = 100 / (band.high * 1.5);
  const above = speed > high;
  return (
    <section aria-label="Combat speed guidance" className="mt-2 pb-1 font-mono">
      <div className="flex justify-between gap-1">
        <p>
          <span className="block text-[11px] uppercase tracking-wider text-phosphor-dim">
            Your speed
          </span>
          <span className={`text-sm font-semibold ${above ? 'text-instrument' : 'text-copy'}`}>
            {speed} m/s
          </span>
        </p>
        <p className="text-right">
          <span className="block text-[11px] uppercase tracking-wider text-phosphor-dim">
            Tight turn
          </span>
          <span className="text-sm font-semibold text-phosphor">
            {low === high ? high : `${low}–${high}`} m/s
          </span>
        </p>
      </div>
      <div aria-hidden="true" className="relative mt-1.5 h-1 bg-phosphor/15">
        <div
          className="absolute h-full min-w-px bg-phosphor"
          style={{ left: `${band.low * scale}%`, width: `${(band.high - band.low) * scale}%` }}
        />
        <div
          className={`absolute -top-0.5 h-2 w-0.5 -translate-x-1/2 ring-1 ring-space ${above ? 'bg-instrument' : 'bg-copy'}`}
          style={{ left: `${Math.min(100, target.ownSpeed * scale)}%` }}
        />
      </div>
    </section>
  );
}

export function CombatTarget({
  session,
  career,
}: {
  session: FlightSession;
  career: Career | undefined;
}) {
  const target = useCombatStore((state) => state.readout.target);
  const rate = Math.round(Math.abs(target?.closingSpeed ?? 0));
  return (
    <section aria-label="Combat target and weapon status" className="mt-2 text-xs text-copy">
      {target && (
        <div className="mb-1 space-y-1 bg-space/70 px-2 py-1">
          <div className="flex items-center justify-between gap-2">
            <p
              className="min-w-0 truncate font-semibold text-marker-combat-locked"
              title={target.name}
            >
              {target.name}
            </p>
            <p className="shrink-0 uppercase tracking-wider">{target.state}</p>
          </div>
          <div className="flex flex-wrap justify-between gap-x-1 font-mono">
            <p>Range {Math.round(target.distance)} m</p>
            <p>
              {rate === 0 ? 'Steady' : target.closingSpeed > 0 ? 'Closing' : 'Opening'} {rate} m/s
            </p>
          </div>
          <SystemGauge label="TGT shield" value={target.shields} />
          <SystemGauge label="TGT hull" value={target.hull} />
          <TurnGuide target={target} />
        </div>
      )}
      {career && <OperationsHud session={session} career={career} />}
    </section>
  );
}

const systemIcons: Record<string, string> = {
  Shield: 'M8 1 14 3V7Q14 12 8 15Q2 12 2 7V3Z',
  Hull: 'M8 1 15 14 8 11 1 14Z',
  Fuel: 'M8 1Q3 7 3 10A5 5 0 0 0 13 10Q13 7 8 1Z',
};

export function SystemGauge({
  label,
  value,
  warning = value < 0.25,
}: {
  label: string;
  value: number;
  warning?: boolean;
}) {
  return (
    <div
      className={`uppercase font-mono grid grid-cols-[5.8em_1fr_3em] items-center gap-2 text-[clamp(13px,1vw,15px)] ${warning ? 'text-instrument' : 'text-phosphor-dim'}`}
    >
      <span className="flex items-center gap-1 whitespace-nowrap">
        {systemIcons[label] && (
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="w-[1em] fill-none stroke-current text-phosphor"
            strokeWidth="1.25"
          >
            <path d={systemIcons[label]} />
          </svg>
        )}
        {label}
      </span>
      <meter
        className="sr-only"
        aria-label={label.startsWith('Fuel') ? label.toUpperCase() : label}
        min={0}
        max={1}
        value={value}
      />
      <div
        aria-hidden="true"
        className="h-1.5 overflow-hidden bg-phosphor/15 [mask-image:repeating-linear-gradient(90deg,black_0_4%,transparent_4%_5%)]"
      >
        <div
          className={warning ? 'h-full bg-instrument' : 'h-full bg-phosphor'}
          style={{ width: `${value * 100}%` }}
        />
      </div>
      <span className="text-right font-mono text-copy">{Math.ceil(value * 100)}%</span>
    </div>
  );
}

export function WeaponPanel({
  session,
  details,
  recessed,
}: {
  session: FlightSession;
  details: boolean;
  recessed: boolean;
}) {
  const readout = useCombatStore((state) => state.readout);
  const systems = readout.systems;
  const weaponWarning = readout.systems?.ammunitionEmpty
    ? 'Ammunition depleted'
    : readout.systems?.heatLimited
      ? 'Cooling down'
      : null;

  const engaged =
    readout.hostiles > 0 ||
    !!readout.target ||
    readout.damage > 0 ||
    readout.reinforcements !== null;
  const showLoad =
    details ||
    engaged ||
    readout.weapon !== 1 ||
    readout.weaponCooldown > 0 ||
    !!systems?.heat ||
    !!weaponWarning;
  const name =
    readout.weapon === 1 && systems
      ? systems.primary
      : WEAPON_CHOICES.find((choice) => choice.slot === readout.weapon)?.label;
  return (
    <section aria-label="Combat systems" className="text-xs leading-tight text-copy">
      <div data-cockpit-tools="">
        <div className="flex items-center justify-between gap-2">
          <svg viewBox="0 0 24 16" aria-hidden="true" className="w-5 shrink-0 fill-phosphor">
            <path d="M0 15 9 1h5L5 15Zm10 0 9-14h5l-9 14Z" />
          </svg>
          <h2 className="flex-1 truncate text-sm font-semibold" title={name}>
            {name}
          </h2>
          <span
            className={`font-mono uppercase tracking-wider ${weaponWarning ? 'text-instrument' : 'text-phosphor'}`}
          >
            {!readout.weaponsEnabled
              ? 'Standby'
              : (weaponWarning ??
                (readout.weaponCooldown > 0
                  ? `${(Math.ceil(readout.weaponCooldown * 10) / 10).toFixed(1)} s`
                  : 'Ready'))}
          </span>
        </div>
        {systems && (
          <section aria-label="Spacecraft systems">
            <div
              aria-hidden="true"
              className="my-1.5 h-1 bg-phosphor/20 [mask-image:repeating-linear-gradient(90deg,black_0_4.8%,transparent_4.8%_6.25%)]"
            >
              <div
                className={systems.heatLimited ? 'h-full bg-combat' : 'h-full bg-phosphor'}
                style={{ width: `${systems.heat}%` }}
              />
            </div>
            {showLoad && (
              <div className="flex justify-between text-phosphor-dim">
                <p>
                  Heat {Math.ceil(systems.heat)}% · {systems.power}
                </p>
                <p>
                  {systems.missiles} missiles · {systems.flak} flak
                </p>
              </div>
            )}
            {systems.condition < 100 && (
              <p className="text-instrument">Component condition {systems.condition}%</p>
            )}
          </section>
        )}
        <div className="flex items-center justify-between gap-2">
          <fieldset aria-label="Weapon selection" className="pointer-events-auto flex items-center">
            {WEAPON_CHOICES.map(({ slot, label }) => (
              <InstrumentButton
                key={slot}
                variant="hud"
                aria-label={`Select ${label} (${slot})`}
                aria-pressed={readout.weapon === slot}
                onClick={() => session.combat.selectWeapon(slot)}
                className="min-h-6! px-2! py-0! text-[11px]!"
              >
                {slot}
              </InstrumentButton>
            ))}
          </fieldset>

          {details || engaged ? (
            <span className="text-right text-phosphor-dim">
              {readout.hostiles} hostile {readout.hostiles === 1 ? 'contact' : 'contacts'} ·{' '}
              {readout.kills} {readout.kills === 1 ? 'kill' : 'kills'}
            </span>
          ) : systems && !showLoad ? (
            <span className="text-right text-phosphor-dim">Power · {systems.power}</span>
          ) : null}
        </div>
        {(details || engaged || !['Sector clear', 'Range ready'].includes(readout.status)) && (
          <div className="flex flex-wrap justify-between gap-x-2 text-xs text-phosphor-dim">
            <p>{readout.status}</p>
            {(details || engaged) && (
              <p className="font-mono">
                {readout.weaponsEnabled && 'Space Fire · '}N Next · X Clear
              </p>
            )}
          </div>
        )}
      </div>
      {recessed && (
        <div className="text-right text-instrument" role="status">
          {readout.hostiles > 0 && <p>Hostile contacts · {readout.hostiles}</p>}
          {weaponWarning && <p>{weaponWarning}</p>}
        </div>
      )}
      {readout.weapon === 2 && (
        <p className="text-instrument">
          {readout.missileLocked ? 'Missile locked' : 'Missile unguided'}
        </p>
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
    </section>
  );
}
