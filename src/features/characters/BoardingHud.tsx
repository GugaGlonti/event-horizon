import { useLayoutEffect } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { boardingLabel } from '@/engine/characters/boardingLayout';
import { destinations, walkingRoute } from '@/engine/characters/portDirectory';
import {
  exposureRate,
  fullHealth,
  recommendedSuit,
  suitIds,
  suits,
} from '@/engine/characters/surfacePilot';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { HangarVisit } from './hangarVisit';
import { WorkshopDialog } from './WorkshopDialog';

function route(visit: HangarVisit) {
  const pose = visit.access.walker?.pose;
  if (!pose || !visit.destination) return '';
  if (visit.outdoors?.roaming) {
    const { bearing, distance } = visit.outdoors.guidance(pose.position, true);
    return guideArrow(
      bearing - pose.orbit,
      visit.station ? 'Apron ramp' : boardingLabel(visit.access.layout),
      distance,
    );
  }
  if (visit.destination === 'ship' && visit.access.inReach) return 'Ship · In reach';
  const { x, z } = pose.position;
  if (visit.room === 'Street exit') {
    const tx = z > 28 ? 30 : 18;
    return guideArrow(
      Math.atan2(x - tx, z - 26) - pose.orbit,
      'Public apron',
      Math.hypot(x - tx, z - 26),
    );
  }
  const path = walkingRoute(visit.station, visit.destination, pose.position, visit.access.layout);
  const next = path[0];
  if (!next) return '';
  const { x: tx, z: tz, label: name } = next;
  if (path.length === 1 && Math.hypot(tx - x, tz - z) < 0.6) {
    if (visit.destination === 'ship') return name;
    if (visit.station?.site === visit.destination) return `${name} · Arrived`;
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
        <span>Run {Math.round(gear.runFactor * 100)}%</span>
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
  if (visit.outdoors?.roaming) return 'B · Find ship';
  if (
    station?.terminal &&
    (room === station.terminal.name ||
      room === `${station.terminal.name} terminal` ||
      room === 'Boarding gallery')
  )
    return 'B · Guide to your gate';
  if (room === 'Berth link' || room === 'Station exchange')
    return 'Cyan · Station / B · Return to ship';
  if (room === 'Street exit') return 'Follow green to streets';
  if (room === 'Public apron' && visit.outdoors) return 'Street exit · Follow green';
  if (station?.wing && room === station.wing.name) return 'E · Interact / B · Return';
  if (room === 'Public apron') return 'Ramp · Return to lounge';
  if (room === 'Observation lounge') {
    if (station?.port.standard === 'orbital') return 'Cyan · Station exchange';
    if (station?.terminal && !station.surface) return `Cyan · ${station.terminal.name}`;
    if (station?.terminal) return 'Cyan · Terminal / Amber · Apron';
    return station?.surface ? 'Follow amber to apron' : 'Observation lounge · B to return';
  }
  if (room === 'Pressure corridor') return 'Pressure door · E';
  if (visit.field)
    return visit.offline || visit.shared ? 'B · Find ship' : 'Riverbank · A toward water';
  return station?.surface ? 'Lounge · S then A' : 'Workshop · W / Lounge · S then A';
}

export function BoardingHud({ session }: { session: FlightSession }) {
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
  const local = visit.outdoors?.conditions;
  if (focus) return <WorkshopDialog session={session} focus={focus} />;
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
        <InstrumentButton
          onClick={() => session.visit === visit && !access.away && session.requestAccess()}
          disabled={visit.rig === 'loading'}
        >
          {visit.rig === 'failed'
            ? 'F · Retry model load'
            : visit.rig === 'ready'
              ? 'F · Exit ship'
              : 'Preparing pilot…'}
        </InstrumentButton>
        {status && <p className="bg-space/90 px-2 py-1 text-xs text-instrument">{status}</p>}
      </div>
    );
  }
  return (
    <section
      aria-label={visit.room}
      className="pointer-events-none absolute inset-0 font-mono text-phosphor"
    >
      <div className="absolute inset-x-6 top-6 flex items-start justify-between gap-4 text-xs uppercase tracking-widest">
        <div className="border-l-2 border-phosphor bg-space/85 px-4 py-2 leading-5">
          <p>
            {visit.field
              ? visit.offline || visit.shared
                ? visit.field.body.name
                : 'Pelagos / Field 01'
              : visit.station?.berthLabel}
          </p>
          <p>{visit.room}</p>
          <p className="text-instrument">
            {access.layout.name} ·{' '}
            {walking ? 'Parked' : access.mode === 'exiting' ? 'Exiting' : 'Boarding'}
          </p>
          {local && <Conditions session={session} visit={visit} />}
        </div>
        {walking ? (
          <div className="bg-space/85 px-4 py-2 text-right leading-5">
            <p>{visit.destination ? route(visit) : hint}</p>
            {visit.destination && !visit.guide && (
              <p className="text-instrument">Guide · {destinations[visit.destination]}</p>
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
                {offer.prompt}
              </InstrumentButton>
            )}
          </div>
        ) : walking ? (
          <p hidden={!!session.radioView} className="bg-space/90 px-4 py-2 text-phosphor">
            {visit.guide
              ? 'Return guidance active · B to hide'
              : visit.destination
                ? 'B · Switch guide to ship'
                : visit.field
                  ? `${visit.room}  /  B · Guide to ship`
                  : visit.room === 'Observation lounge'
                    ? 'Directory · Face the counter and press E'
                    : 'B · Guide to ship  /  E · Interact'}
          </p>
        ) : null}
        <p
          hidden={!!session.radioView || session.realm.metadata.id === 'structure-lab'}
          id="scene-instructions"
          className="bg-space/85 px-3 py-2 text-xs"
        >
          {walking
            ? 'WASD Walk · Shift Run · Space Jump · Arrows Orbit · B Return guide · C Recenter · Y Radio · M Map · '
            : ''}
          Esc Pause
        </p>
      </div>
    </section>
  );
}
