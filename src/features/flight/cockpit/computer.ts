import { board, roster } from '@/engine/fleet/career';
import { formatBearing, formatDistance } from '@/features/exploration/components/LocalSystemMap';
import type { CombatReadout, TargetReadout } from '@/stores/combatStore';
import type { InstrumentPage, useFlightStore } from '@/stores/flightStore';
import type { FlightSession } from '../FlightSession';
import { formatBurnRate, formatRouteTime, getFuelRange } from '../flightInstruments';

type Line = [string, string, number?];
type Screen = { title: string; status: string; lines: Line[] };

export function targetScreen(target: TargetReadout, weapon: string, hostiles: number): Screen {
  const { turnBand, closingSpeed, distance, shields, hull } = target;
  const rate = Math.round(Math.abs(closingSpeed));
  const motion = !rate ? 'Steady' : closingSpeed > 0 ? 'Closing' : 'Opening';
  return {
    title: target.name,
    status: target.state,
    lines: [
      [formatDistance(distance), `${motion} ${rate} m/s`],
      [`SH ${Math.ceil(shields * 100)}%`, `Hull ${Math.ceil(hull * 100)}%`],
      [
        'Tight turn',
        turnBand && turnBand.high > 0
          ? `${Math.round(turnBand.low)}–${Math.round(turnBand.high)} m/s`
          : '—',
      ],
      [`${hostiles} hostile`, weapon],
    ],
  };
}

export function weaponLine(combat: CombatReadout, status: string) {
  const { weapon, systems, weaponCharge } = combat;
  const load = weapon === 2 ? systems?.missiles : weapon === 4 ? systems?.flak : undefined;
  const reading =
    weapon === 3 && weaponCharge > 0
      ? `Charge ${Math.round(weaponCharge * 100)}%`
      : status !== 'Ready' || !systems
        ? status
        : load !== undefined
          ? `${load} left`
          : `Heat ${Math.ceil(systems.heat)}%`;
  return `W${weapon} ${reading}`;
}

/** The same four-line insert fits every navigation aperture, including the Mule. */
export function computerScreen(
  page: InstrumentPage,
  session: FlightSession,
  flight: ReturnType<typeof useFlightStore.getState>,
  combat: CombatReadout,
  {
    weapon,
    status,
    destination,
    distance,
    track,
    suggested,
  }: {
    weapon: string;
    status: string;
    destination: string;
    distance: number | null;
    track: { range: number; bearing: number | null; elevation: number } | null;
    suggested: string | null;
  },
): Screen {
  const t = flight.telemetry;
  if (page === 'Drive') {
    const rate = flight.phase === 'flying' ? t.fuelBurnRate : null;
    const range = flight.destinationFuel?.range ?? getFuelRange(t.speed, t.fuel, rate);
    return {
      title: 'Drive',
      status: t.assistance ? 'Stab on' : 'Stab off',
      lines: [
        [
          'Power',
          `${Math.round(t.throttle * 100)}%  /  ${Math.round(t.continuousDrive?.acceleration ?? 0)} m/s²`,
          t.throttle,
        ],
        ['Limit', `${Math.round(t.sublightLimit)} m/s`],
        ['Fuel burn', formatBurnRate(rate)],
        [
          flight.destinationFuel ? 'Set range' : 'Est range',
          range === null ? '—' : formatDistance(range),
        ],
      ],
    };
  }
  if (page === 'Route') {
    const route = session.autopilotRoute;
    const brake = route?.stage === 'Cruising' && route.brakeIn != null && route.brakeIn > 0;
    return {
      title: destination,
      status: route?.stage ?? 'Manual',
      lines: [
        track
          ? ['Ground', `${formatDistance(track.range)} / ${formatBearing(track.bearing)}`]
          : ['Range', distance === null ? '—' : formatDistance(distance)],
        track
          ? ['Elevation', formatDistance(track.elevation)]
          : ['ETA', formatRouteTime(route?.seconds ?? null) ?? '—'],
        [
          'Stop',
          `${formatDistance(t.brakingDistance)}${t.continuousDrive ? ` / ${t.continuousDrive.stopSeconds.toFixed(1)} s` : ''}`,
        ],
        brake && route?.brakeIn != null
          ? ['AP brake in', formatDistance(route.brakeIn)]
          : suggested
            ? ['Suggested', suggested]
            : [
                'Cruise max',
                session.autopilotCruiseSpeed
                  ? `${Math.round(session.autopilotCruiseSpeed)} m/s`
                  : '—',
              ],
      ],
    };
  }
  if (page === 'Weapons') {
    const s = combat.systems;
    return {
      title: weapon,
      status,
      lines: [
        ['Heat', s ? `${Math.ceil(s.heat)}%` : '—', s ? s.heat / 100 : 0],
        ['Reserves', `${s?.missiles ?? '—'} MSL / ${s?.flak ?? '—'} flak`],
        ['Power', s?.power ?? '—'],
        ['Condition', s ? `${s.condition}%` : '—'],
      ],
    };
  }
  const career = session.fleet.getSnapshot().profile?.career;
  const job = career?.contract;
  const active = job ? board[job.job] : null;
  return {
    title: 'Operations',
    status: session.exploration.world.definition.name,
    lines: [
      ['Contract', active?.title ?? 'None'],
      ['Progress', active && job ? `${job.progress} / ${active.goal}` : '—'],
      ['Destination', job?.destination ?? '—'],
      ['Wing', career?.wing ? `${roster[career.wing].name} / ${career.order}` : 'Solo'],
    ],
  };
}
