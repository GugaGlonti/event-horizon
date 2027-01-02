import { useLayoutEffect } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { firearms, injectors, pistol, rifle } from '@/engine/characters/groundWeapons';
import {
  exposureRate,
  fullHealth,
  recommendedSuit,
  suitIds,
  suits,
} from '@/engine/characters/surfacePilot';
import { grenades } from '@/engine/characters/throwableTypes';
import { PortraitName } from '@/features/fleet/Portrait';
import { RepairShip } from '@/features/fleet/RepairShip';
import { WalkingReticle } from '@/features/flight/components/FlightReticle';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useMouseStore } from '@/stores/mouseStore';
import { useSceneStore } from '@/stores/sceneStore';
import type { HangarVisit } from './hangarVisit';
import { InteractionDialog } from './InteractionDialog';
import { DestinationName, minimapRoute, WalkingMinimap } from './WalkingMinimap';
import { RifleScope, WeaponWheelHud } from './WeaponWheelHud';

function route(visit: HangarVisit) {
  const pose = visit.access.walker?.pose;
  if (!pose || !visit.destination) return '';
  const { x, z } = pose.position;
  const path = minimapRoute(visit);
  const next = path[0];
  if (!next) return '';
  const { x: tx, z: tz, label: name } = next;
  if (path.length === 1 && Math.hypot(tx - x, tz - z) < 0.6) {
    if (visit.destination === 'ship' || visit.station?.site === visit.destination)
      return `${name} · Arrived`;
    return visit.destination === 'apron'
      ? 'Public apron · Arrived'
      : visit.target?.id === visit.destination
        ? `${name} · E`
        : `Face ${name} · Orbit with arrows`;
  }
  return guideArrow(Math.atan2(x - tx, z - tz) - pose.orbit, name, Math.hypot(tx - x, tz - z));
}

function range(metres: number) {
  return metres < 1000 ? `${metres.toFixed(1)} m` : `${(metres / 1000).toFixed(2)} km`;
}

function guideArrow(theta: number, name: string, distance: number) {
  const arrow = ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'][
    ((Math.round((theta * 4) / Math.PI) % 8) + 8) % 8
  ];
  return `${arrow} ${name} · ${range(distance)}`;
}

const airLabels = {
  clear: 'Breathable',
  thin: 'Thin air',
  vacuum: 'Vacuum',
  dust: 'Blowing dust',
  toxic: 'Toxic air',
};

function Conditions({ session, visit }: { session: FlightSession; visit: HangarVisit }) {
  const field = visit.outdoors;
  const local = field?.conditions;
  if (!field || !local) return null;
  const { gravity, celsius, air, thermal } = local;
  const { health, suit } = field.pilot;
  const gear = suits[suit];
  const preview = !visit.access.away;
  const rate = exposureRate(local, suit);
  const walking = visit.access.mode === 'walking';
  const changing = preview || (walking && visit.access.walker?.grounded);
  const sheltered = visit.sheltered;
  const exposed = walking && !sheltered && rate > 0;
  const risk = [
    air !== 'clear' && !gear.sealed ? 'Air' : null,
    thermal !== 'mild' && !gear.insulated ? thermal : null,
  ]
    .filter(Boolean)
    .join(' + ');
  return (
    <section
      aria-label="Surface conditions"
      className={
        preview
          ? 'bg-space/95 px-3 py-2 text-xs uppercase leading-5 tracking-wider text-phosphor'
          : 'mt-1 border-t border-phosphor/30 pt-1 tracking-wider'
      }
    >
      <div className="flex items-center justify-between gap-4">
        <p>
          {(gravity / 9.81).toFixed(2)} g · {Math.round(celsius)} °C · {airLabels[air]}
        </p>
        <span className={exposed ? 'text-engine-amber' : 'text-phosphor'}>
          HP {Math.ceil(health)}
        </span>
      </div>
      {!preview && (
        <div className="mt-0.5 h-1 bg-line">
          <meter
            className="sr-only"
            aria-label="Pilot health"
            value={Math.ceil(health)}
            max={fullHealth}
          />
          <div
            className={exposed ? 'h-full bg-engine-amber' : 'h-full bg-phosphor'}
            style={{ width: `${(health / fullHealth) * 100}%` }}
          />
        </div>
      )}
      <div className="my-1.5 flex items-center justify-between gap-1">
        <kbd className="mr-1 text-phosphor-dim">H</kbd>
        {suitIds.map((id) => {
          const option = suits[id];
          return (
            <InstrumentButton
              key={id}
              className="pointer-events-auto min-h-7! px-2! py-1!"
              aria-pressed={id === suit}
              aria-label={`Equip ${option.name}`}
              disabled={!changing}
              title={`${option.name} · ${option.sealed ? 'Sealed' : 'Open air'} · ${option.insulated ? 'Heating and cooling' : 'No thermal control'} · Run ${Math.round(option.runFactor * 100)}%`}
              onClick={(e) => {
                session.equipSuit(id);
                e.currentTarget.blur();
              }}
            >
              {option.name.split(' ')[0]}
            </InstrumentButton>
          );
        })}
      </div>
      <p className="flex justify-between gap-3">
        <span>
          {gear.sealed ? 'Sealed' : 'Open air'} ·{' '}
          {gear.insulated ? 'Climate control' : 'No insulation'}
        </span>
        <span>
          Run{' '}
          {Math.round(
            gear.runFactor * 100 * (visit.access.arsenal.boosted ? injectors.adrenaline.sprint : 1),
          )}
          %
        </span>
      </p>
      <p role="status" className={rate && !sheltered ? 'text-instrument' : 'text-phosphor'}>
        {sheltered ? (
          'Sheltered · No exposure'
        ) : rate > 0 ? (
          <>
            {exposed ? 'Damage' : 'Outside'} · {risk} −{rate} HP/s · Use{' '}
            {suits[recommendedSuit(local)].name.split(' ')[0]}
          </>
        ) : (
          'Safe for current conditions'
        )}
      </p>
    </section>
  );
}

function walkingHint(visit: HangarVisit) {
  const { station, room } = visit;
  if (visit.access.inReach) return 'Ship · In reach';
  if (visit.outdoors?.roaming) return '';
  if (station?.mantaLifts)
    return room.startsWith('Lift ')
      ? 'Stay inside · Exit through the opposite doors'
      : 'Automatic lifts · Walk in when open';
  if (room === 'Berth link' || room === 'Station exchange') return 'Cyan · Station';
  if (room === 'Street exit') return 'Follow green to streets';
  if (room === 'Public apron' && visit.outdoors) return 'Street exit · Follow green';
  if (station?.wing && room === station.wing.name) return 'E · Interact';
  if (room === 'Public apron') return 'Ramp · Return to pad';
  if (room === 'Terminal apron' || room === 'Approach shelter')
    return station?.terminal ? 'Terminal / Amber · Apron' : 'Follow amber to apron';
  if (visit.field) return visit.offline || visit.shared ? '' : 'Riverbank · A toward water';
  return '';
}

export function BoardingHud({ session }: { session: FlightSession }) {
  const reduceFlash = useMouseStore((s) => s.settings.reducedFlash);
  const capture = useMouseStore((s) => s.capture);
  const crosshair = useMouseStore((s) => s.settings.crosshair);
  const debugAim = useSceneStore((s) => s.labDebugMode === 'aim');
  const visit = session.visit;
  const offer = visit?.offer;
  useLayoutEffect(() => {
    if (!visit || !offer) return;
    visit.presented = offer;
    return () => {
      visit.presented = null;
    };
  }, [visit, offer]);
  if (!visit) return null;
  const { access, focus } = visit;
  const gun = access.arsenal;
  const { reserve } = gun.ammo;
  const loaded = gun.loaded;
  const spec = gun.spec;
  const rack = access.walker && gun.rackNear(access.walker.pose.position);
  const rackId = rack && gun.bag.carried[rack];
  const rackWeapon = rackId && firearms[rackId];
  const melee = gun.active === 'melee';
  const local = visit.outdoors?.conditions;
  if (focus)
    return (
      <>
        <div className="absolute right-6 top-6">
          <WalkingMinimap session={session} visit={visit} />
        </div>
        <InteractionDialog session={session} focus={focus} />
      </>
    );
  const aiming = capture === 'walking' && access.mode === 'walking' && access.walker?.pose.aiming;
  const sight = visit.sight;
  const field = gun.throws;
  const selected = field.ready;

  const fight = access.encounter;
  const board =
    fight?.current ??
    fight?.boards.find(
      (b) =>
        access.walker &&
        Math.hypot(
          access.walker.pose.position.x - b.section.x,
          access.walker.pose.position.z - b.section.z,
        ) < 18,
    );
  const incoming = field.pool.find((b) => b.serial && !b.active);
  const dim = (field.flash * field.glare) / 4;
  const hint = walkingHint(visit);
  const walking = access.mode === 'walking';
  const canBoard = access.inReach;
  const status =
    access.blocked ||
    (access.walker?.blocked === 'edge'
      ? visit.field || visit.outdoors?.roaming
        ? visit.offline || visit.shared
          ? 'Path blocked · find clear, dry ground'
          : 'Survey boundary · stay on dry ground'
        : 'End of public walkway'
      : '') ||
    (visit.obstructed ? 'Test gate closed' : '') ||
    (!visit.saving ? 'Storage unavailable · session only' : visit.message);
  if (!access.away) {
    if (session.boardingBlocker)
      return visit.exitBlocked ? (
        <p className="bg-space/90 px-2 py-1 text-xs text-instrument">{session.boardingBlocker}</p>
      ) : null;
    return (
      <div className="pointer-events-auto grid justify-items-center gap-1 text-center font-mono">
        {local && <Conditions session={session} visit={visit} />}
        <div className="flex flex-wrap items-center justify-center gap-2 border-l-2 border-phosphor bg-space/90 px-2">
          <InstrumentButton
            variant="hud"
            className="rounded bg-phosphor/10 normal-case! text-sm!"
            onClick={() => session.visit === visit && !access.away && session.requestAccess()}
            disabled={visit.rig === 'loading'}
          >
            {visit.rig === 'failed'
              ? 'F · Retry model load'
              : visit.rig === 'ready'
                ? 'F · Exit ship'
                : 'Preparing pilot…'}
          </InstrumentButton>
          <RepairShip session={session} />
        </div>
        {status && <p className="bg-space/90 px-2 py-1 text-xs text-instrument">{status}</p>}
      </div>
    );
  }
  return (
    <section
      aria-label={visit.room}
      className="pointer-events-none absolute inset-0 font-mono text-copy"
    >
      {walking && visit.wheel.open && <WeaponWheelHud visit={visit} />}
      {walking && dim > 0 && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-amber-50"
          style={{ opacity: Math.min(reduceFlash || visit.reducedMotion ? 0.12 : 0.78, dim) }}
        />
      )}
      {walking && board && !visit.wheel.open && (
        <aside
          aria-label="Combat section"
          className="absolute left-1/2 top-14 -translate-x-1/2 border-b border-instrument bg-space/90 px-4 py-1 text-center text-sm uppercase text-phosphor"
        >
          <strong className="text-instrument">
            {board.section.letter} · {board.section.name} · {board.outcome || board.phase}
          </strong>
          <p>
            {board.phase === 'Resupply'
              ? 'Resupplied · wave ' +
                (board.stats.wave + 1) +
                ' in ' +
                Math.ceil(board.countdown) +
                ' s'
              : board.phase === 'Countdown'
                ? `Prepare · ${Math.ceil(board.countdown)} s`
                : board.phase === 'Active'
                  ? `${fight?.remaining} active · ${board.stats.time.toFixed(1)} s`
                  : 'Shoot the green or blue switch to begin'}
          </p>
        </aside>
      )}
      {walking && fight && gun.time - fight.hurt < 0.65 && (
        <span
          className="absolute left-1/2 top-1/2 text-3xl text-red-400"
          style={{
            transform:
              'translate(-50%, -50%) rotate(' +
              (Math.atan2(fight.incoming.x, -fight.incoming.z) + (access.walker?.pose.orbit ?? 0)) +
              'rad) translateY(-100px)',
          }}
        >
          ▲
        </span>
      )}
      {walking &&
        !visit.wheel.open &&
        (field.emp > 0 || field.flash > 0 || field.warning || incoming) && (
          <aside
            aria-label="Area effects"
            className="absolute left-1/2 top-[24%] -translate-x-1/2 bg-space/95 px-3 py-1 text-center text-sm uppercase text-instrument"
          >
            {field.emp > 0 && <p>EMP · energy offline {field.emp.toFixed(1)} s</p>}
            {field.flash > 0 && <p>Flash · impaired {field.flash.toFixed(1)} s</p>}
            {field.warning && <p>Incoming · {grenades[field.warning].name} · Take cover</p>}
            {incoming && (
              <p>
                Incoming · {incoming.spec.name} ·{' '}
                {incoming.spec.fuse
                  ? `${Math.max(0, incoming.spec.fuse - incoming.age).toFixed(1)} s`
                  : 'impact'}
              </p>
            )}
          </aside>
        )}
      {walking && selected && !visit.wheel.open && (
        <aside
          aria-label="Throwables"
          className="absolute right-6 bottom-24 border-r-2 border-instrument bg-space/95 px-3 py-2 text-sm uppercase text-phosphor"
        >
          <strong style={{ color: grenades[selected].color }}>
            {grenades[selected].name} · {gun.bag.grenades[selected]} / {grenades[selected].limit}
          </strong>
          <p>
            {grenades[selected].effect} · Radius {grenades[selected].radius} m
          </p>
          {aiming ? (
            <>
              <p>
                {field.blocked
                  ? 'Mouth blocked'
                  : `${field.distance.toFixed(1)} m · ${Math.round(field.strength * 100)}% · LMB throw`}
              </p>
              {field.unsafe && <p className="text-instrument">Inside effect radius</p>}
            </>
          ) : (
            <p>Hold RMB to aim</p>
          )}
          <p>Tap Tab · cancel</p>
        </aside>
      )}
      {aiming &&
        !selected &&
        !field.emp &&
        !melee &&
        (gun.scoped ? <RifleScope visit={visit} /> : crosshair && <WalkingReticle />)}
      {walking && !selected && melee && gun.drawn && (
        <aside
          aria-label="Canine melee"
          className="absolute right-6 bottom-24 w-52 border-r-2 border-instrument bg-space/90 px-3 py-2 text-xs uppercase text-phosphor"
        >
          <p className="text-instrument">
            Canine melee ·{' '}
            {gun.state !== 'ready'
              ? gun.state
              : gun.charge >= 0.55
                ? 'Charged'
                : gun.charge
                  ? 'Charging'
                  : aiming
                    ? 'Guard'
                    : gun.cooldown
                      ? gun.attack
                      : 'Ready'}
          </p>
          {gun.charge > 0 ? (
            <progress className="w-full" max={0.55} value={gun.charge} />
          ) : gun.cooldown > 0 ? (
            <p>
              {gun.cooldown.toFixed(1)} s ·{' '}
              {gun.lastHit && gun.hitTime >= gun.lastAttack
                ? `${gun.lastHit.damage} HP`
                : 'Recover'}
            </p>
          ) : (
            <p>Hold to charge · Run to leap</p>
          )}
        </aside>
      )}
      {walking && !selected && !melee && gun.state !== 'holstered' && (
        <aside
          aria-label={spec.name}
          className="absolute right-6 bottom-24 w-48 border-r-2 border-instrument bg-space/90 px-3 py-2 text-xs uppercase tracking-widest"
        >
          <div className="flex justify-between text-instrument">
            <span>{spec.name}</span>
            <span>{spec.action}</span>
          </div>
          <div className="my-1 flex items-baseline justify-between">
            <span data-pistol-ammo="" className="text-xl tabular-nums">
              {loaded} / {reserve}
            </span>
            <span className="text-phosphor">
              {gun.state !== 'ready'
                ? gun.state
                : !loaded
                  ? reserve
                    ? 'Empty'
                    : 'No charge'
                  : aiming && sight.blocked
                    ? 'Blocked'
                    : gun.cooldown > 0
                      ? 'Cycling'
                      : 'Ready'}
            </span>
          </div>
          <div
            className="grid h-1.5 gap-px"
            style={{ gridTemplateColumns: `repeat(${spec.capacity}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: spec.capacity }, (_, i) => (
              <span
                key={String(spec.capacity - i)}
                className={i < loaded ? 'bg-instrument' : 'bg-line'}
              />
            ))}
          </div>
          <p className="mt-1 text-phosphor-dim">
            {spec.energy} · {spec.capacity} / cell
          </p>
          {gun.model === 'nova' && gun.charge ? (
            <>
              <progress
                aria-label="Nova charge"
                className="w-full"
                max={spec.charge}
                value={gun.charge}
              />
              <p>{gun.charge >= spec.charge ? 'Release to fire' : 'Charging'}</p>
            </>
          ) : gun.state === 'reloading' ? (
            <progress
              aria-label="Reload"
              className="mt-1 h-1 w-full"
              max={spec.reload}
              value={spec.reload - gun.remaining}
            />
          ) : (
            <p className="mt-1 text-phosphor-dim">
              {gun.model === 'nova' ? 'Hold LMB · R Cell' : 'R Cell · Tab Stow'}
            </p>
          )}
        </aside>
      )}
      {walking && gun.time - gun.hitTime < 0.24 && (
        <svg
          aria-hidden="true"
          data-hit-marker=""
          viewBox="-20 -20 40 40"
          className={`absolute top-1/2 left-1/2 size-10 -translate-1/2 ${gun.lastHit?.destroyed ? 'text-instrument' : 'text-phosphor'}`}
        >
          <path
            d="M-17 -17l7 7 M17 -17l-7 7 M17 17l-7 -7 M-17 17l7 -7"
            stroke="currentColor"
            strokeWidth={gun.lastHit?.destroyed ? 4 : 2}
          />
        </svg>
      )}
      {walking && !visit.wheel.open && (gun.injection || gun.boosted) && (
        <aside
          aria-label="Injector status"
          className="absolute top-12 left-1/2 -translate-x-1/2 bg-space/95 px-4 py-2 text-sm uppercase"
        >
          {gun.injection && (
            <div className={gun.injection === 'medshot' ? 'text-phosphor' : 'text-instrument'}>
              Applying {injectors[gun.injection].name} · {gun.applying.toFixed(1)} s
            </div>
          )}
          {gun.boosted && (
            <div className="text-instrument">Adrenaline · {gun.bag.boost.toFixed(1)} s</div>
          )}
        </aside>
      )}
      {walking && access.inventoryAccess && !visit.wheel.open && (
        <p className="absolute left-1/2 top-[18%] -translate-x-1/2 bg-space/90 px-3 py-1 text-xs uppercase tracking-widest text-phosphor">
          Collection · Hold Tab + scroll to change loadout
        </p>
      )}
      {walking && visit.atTurntable && !visit.wheel.open && (
        <p className="absolute bottom-28 left-1/2 -translate-x-1/2 bg-space/95 px-4 py-2 text-sm text-instrument">
          E · {visit.inspecting ? 'Leave inspection' : 'Inspect on turntable'} · Hold Tab to change
          model
        </p>
      )}
      {walking && access.atDispenser && (
        <p className="absolute bottom-28 left-1/2 -translate-x-1/2 bg-space/95 px-4 py-2 text-sm text-phosphor">
          E · Refill injectors · MedShot {gun.bag.medshot.doses}/3 · Adrenaline{' '}
          {gun.bag.adrenaline.doses}/3
        </p>
      )}
      {walking &&
        access.atGrenadeSupply &&
        access.walker &&
        !gun.supplyNear(access.walker.pose.position) &&
        !visit.presented && (
          <p className="absolute bottom-28 left-1/2 -translate-x-1/2 bg-space/95 px-4 py-2 text-instrument">
            E · Restock throwables
          </p>
        )}
      {walking && rack && (
        <aside className="absolute bottom-28 left-1/2 -translate-x-1/2 border-l-2 border-instrument bg-space/95 px-4 py-2 text-sm text-phosphor">
          {rackWeapon ? (
            <>
              <strong>
                {gun.equipped === rack ? 'Drawn' : 'E · Draw'} {rackWeapon.name}
              </strong>
              <p>
                {rackWeapon.fragments > 1 && `${rackWeapon.fragments} × `}
                {rackWeapon.damage} HP · {rackWeapon.capacity} shots/cell · {rackWeapon.effective} m
              </p>
            </>
          ) : (
            <strong>
              Hold Tab and scroll to equip a {rack === 'rifle' ? 'longarm' : 'sidearm'}
            </strong>
          )}
        </aside>
      )}
      {walking &&
        !access.atDispenser &&
        !visit.atTurntable &&
        !rack &&
        access.walker &&
        gun.supplyNear(access.walker.pose.position) && (
          <p className="absolute bottom-24 left-1/2 -translate-x-1/2 bg-space/90 px-3 py-2 text-instrument">
            {gun.loadout.pistol.reserve === pistol.reserve &&
            gun.loadout.rifle.reserve === rifle.reserve
              ? 'E · Restock throwables'
              : 'E · Refill charge and throwables'}
          </p>
        )}
      {aiming && !selected && !melee && sight.blocked && (
        <span className="absolute left-1/2 top-[calc(50%+44px)] -translate-x-1/2 bg-space/85 px-2 py-1 text-xs tracking-widest text-instrument">
          BLOCKED
        </span>
      )}
      {aiming && debugAim && session.developerTools && (
        <div
          className="absolute left-6 top-1/2 bg-space/90 p-3 text-xs leading-5 text-phosphor"
          data-aim-probes=""
        >
          <p>
            RAY ·{' '}
            {sight.eye
              .toArray()
              .map((n) => n.toFixed(2))
              .join(' / ')}
          </p>
          <p>CAMERA → {sight.hasTarget ? range(sight.eye.distanceTo(sight.point)) : 'CLEAR'}</p>
          <p>
            POINT ·{' '}
            {sight.point
              .toArray()
              .map((n) => n.toFixed(2))
              .join(' / ')}
          </p>
          <p>
            RANGE · {sight.hasTarget ? range(sight.distance) : '—'} · FACING ·{' '}
            {Math.round((Math.atan2(-sight.facing.x, -sight.facing.z) * 180) / Math.PI)}°
          </p>
          <p className="text-instrument">
            {sight.blocked
              ? `COVER · ${range(sight.obstruction.distanceTo(sight.origin))}`
              : 'PATH CLEAR'}
          </p>
        </div>
      )}
      <div className="absolute inset-x-6 top-6 flex items-start justify-between gap-4 text-xs uppercase tracking-widest">
        <div className="border-l-2 border-phosphor bg-space/85 px-4 py-2 leading-5">
          <p>
            {visit.field
              ? visit.offline || visit.shared
                ? visit.field.body.name
                : 'Pelagos / Field 01'
              : visit.station?.berthLabel}
          </p>
          <p className="my-1 font-sans text-lg font-semibold normal-case tracking-tight">
            {visit.room}
          </p>
          <p className="text-instrument">
            {access.layout.name} ·{' '}
            {walking ? 'Parked' : access.mode === 'exiting' ? 'Exiting' : 'Boarding'}
          </p>
          {local && <Conditions session={session} visit={visit} />}
        </div>
        {walking ? (
          <div className="border-r-2 border-phosphor bg-space/90 px-4 py-2 text-right leading-5">
            <WalkingMinimap session={session} visit={visit} />
            <p>{visit.destination ? route(visit) : hint}</p>
            {visit.destination && (
              <p className="text-instrument">
                Guide · <DestinationName id={visit.destination} />
              </p>
            )}
            <p className="text-instrument">
              {access.layout.code} · Exit point · {range(access.distance)}
            </p>
          </div>
        ) : null}
      </div>
      <div
        className={`absolute inset-x-0 grid justify-items-center gap-2 text-sm ${session.radioView ? 'bottom-64' : 'bottom-6'}`}
      >
        {status && (
          <p role="status" className="bg-space/90 px-3 py-1 text-instrument">
            {status}
          </p>
        )}
        {walking && (canBoard || offer) ? (
          <div className="flex flex-wrap justify-center gap-2">
            {canBoard && (
              <InstrumentButton
                primary={!offer}
                className="pointer-events-auto"
                onClick={() => session.visit === visit && access.inReach && session.requestAccess()}
              >
                F · Board {access.layout.name.slice(access.layout.code.length + 1)}
              </InstrumentButton>
            )}
            {offer && (
              <InstrumentButton
                primary
                className="pointer-events-auto disabled:cursor-default disabled:bg-console! disabled:text-phosphor!"
                disabled={offer.available !== 'ready'}
                onClick={() => session.activate(offer)}
              >
                {offer.target.verb === 'talk' && offer.available === 'ready' ? (
                  <PortraitName face={offer.target.id} size={22}>
                    {offer.prompt}
                  </PortraitName>
                ) : (
                  offer.prompt
                )}
              </InstrumentButton>
            )}
          </div>
        ) : null}
        <p
          hidden={!!session.radioView || session.realm.metadata.id === 'structure-lab'}
          id="scene-instructions"
          className="bg-space/85 px-3 py-2 text-xs"
        >
          {walking && (
            <>
              <span className="text-instrument">
                {capture === 'walking'
                  ? melee
                    ? 'Tab Arsenal · LMB Attack · RMB Guard · Alt Cursor'
                    : gun.scoped
                      ? 'Tab Arsenal · RMB Scope · Scroll Zoom · LMB Fire'
                      : 'Tab Arsenal · RMB Aim · LMB Fire · Q Shoulder · Alt Cursor'
                  : capture === 'denied'
                    ? 'Mouse unavailable · Arrows Orbit'
                    : gun.bag.carried.pistol
                      ? 'Click to look · Tab Arsenal · 1 Pistol · Arrows Orbit'
                      : 'Click to look · Tab Arsenal · Arrows Orbit'}
              </span>
              {
                ' · WASD Walk · Shift Run · Space Jump · E Interact · C Recenter · Y Radio · M Map · '
              }
            </>
          )}
          Esc Pause
        </p>
      </div>
    </section>
  );
}
