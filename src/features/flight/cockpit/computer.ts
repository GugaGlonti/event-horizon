import { board, roster } from '@/engine/fleet/career';
import type { NavigationContact } from '@/engine/navigation/contacts';
import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import { freeBerthApproach, type StationReadout } from '@/engine/stations/telemetry';
import { weaponReadout } from '@/features/combat/weaponReadout';
import { formatBearing, formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { bodyLabel } from '@/features/exploration/mapContacts';
import { weatherLabel } from '@/features/planets/descentTape';
import type { CombatReadout, TargetReadout } from '@/stores/combatStore';
import type { useExplorationStore } from '@/stores/explorationStore';
import type { InstrumentPage, useFlightStore } from '@/stores/flightStore';
import type { FlightSession } from '../FlightSession';
import {
  formatBrakeTime,
  formatBurnRate,
  formatClearance,
  formatRouteTime,
  getFuelRange,
} from '../flightInstruments';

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

/** Four rows fit the smallest navigation aperture. Live readings may add or remove a sheet. */
export function screenSheet(screen: Screen, selected: number) {
  const count = Math.max(1, Math.ceil(screen.lines.length / 4));
  const index = Math.min(count - 1, selected);
  return {
    index,
    count,
    next: (index + 1) % count,
    lines: screen.lines.slice(index * 4, index * 4 + 4),
  };
}

export function computerScreen(
  page: InstrumentPage,
  session: FlightSession,
  flight: Pick<
    ReturnType<typeof useFlightStore.getState>,
    | 'telemetry'
    | 'phase'
    | 'destinationFuel'
    | 'collisionAdvisory'
    | 'collisionWarning'
    | 'planetBraking'
    | 'cameraMode'
  >,
  combat: CombatReadout,
  {
    navigation,
    departure,
  }: Pick<ReturnType<typeof useExplorationStore.getState>, 'navigation' | 'departure'>,
  planet: PlanetaryReadout | null,
  station: StationReadout | null,
  target: NavigationContact | undefined,
): Screen {
  const t = flight.telemetry;
  const stop = `${formatDistance(t.brakingDistance)}${t.continuousDrive ? ` / ${t.continuousDrive.stopSeconds.toFixed(1)} s` : ''}`;
  if (page === 'Drive') {
    const rate = flight.phase === 'flying' ? t.fuelBurnRate : null;
    const range = flight.destinationFuel?.range ?? getFuelRange(t.speed, t.fuel, rate);
    return {
      title: 'Drive',
      status: t.assistance ? 'Stab on' : 'Stab off',
      lines: [
        ['Power', `${Math.round(t.throttle * 100)}%`, t.throttle],
        ['Limit', `${Math.round(t.sublightLimit)} m/s`],
        ['Fuel burn', formatBurnRate(rate)],
        [
          flight.destinationFuel ? 'Set range' : 'Est range',
          range === null ? '—' : formatDistance(range),
        ],
        [
          'Acceleration',
          t.continuousDrive ? `${Math.round(t.continuousDrive.acceleration)} m/s²` : '—',
        ],
        ['Braking · inertial', stop],
        ['Set speed', `${Math.round(t.selectedThrottle * session.controller.throttleSpeed)} m/s`],
      ],
    };
  }
  if (page === 'Planet') {
    if (!planet?.bodyId) return { title: 'Planet', status: 'Out of range', lines: [] };
    const sun = planet.solarElevation;
    const weather = planet.weather;
    const lines: Line[] = [
      ['Gravity', `${planet.gravity.toFixed(1)} m/s²`],
      ['Air density', `${Math.round(planet.density * 100)}%`],
      [
        'Sun',
        sun === null
          ? '—'
          : `${sun.toFixed(1)}° / ${sun < -6 ? 'Night' : sun < 8 ? 'Twilight' : 'Day'}`,
      ],
      [
        'Reference alt.',
        `${planet.referenceAltitude < 0 ? '−' : ''}${formatDistance(Math.abs(planet.referenceAltitude))}`,
      ],
    ];
    if (planet.season) lines.push(['Season', planet.season]);
    if (weather) {
      lines.push([weatherLabel(weather), `Vis ${formatDistance(weather.visibility)}`]);
      if (weather.stormId && weather.intensity > 0.15)
        lines.push(['Cell', `${weather.stormId} · ${weather.stormStage}`]);
    }
    if (planet.freshSnowCm != null && planet.freshSnowCm >= 0.05)
      lines.push(['Fresh snow', `${planet.freshSnowCm.toFixed(1)} cm`]);
    if (planet.verticalSpeed < -3)
      lines.push(['Vertical stop', formatDistance(planet.brakingDistance)]);
    return { title: planet.bodyName, status: planet.phase.replace('-', ' '), lines };
  }
  if (page === 'Route') {
    const route = session.autopilotRoute;
    const pad = station?.portId && station.phase !== 'none' ? station : null;
    const ship = session.shipLock;
    const track = !departure && !pad && !ship ? navigation.groundTrack : null;
    const destination = departure
      ? session.exploration.systems.find((s) => s.id === departure.destinationId)?.name
      : ship
        ? (session.combat.targetNames?.get(ship.id) ?? ship.config.name)
        : pad?.portName || target?.name;
    const distance = departure
      ? departure.waypoint
        ? departure.distance
        : null
      : ship
        ? ship.position.distanceTo(session.position)
        : (pad?.captureDistance ?? (target ? navigation.surfaceDistance : null));
    const lines: Line[] = [
      track
        ? ['Ground', `${formatDistance(track.range)} / ${formatBearing(track.bearing)}`]
        : ['Range', distance === null ? '—' : formatDistance(distance)],
      ['ETA', formatRouteTime(route?.seconds ?? null) ?? '—'],
      ['Inertial stop', stop],
      [
        'Cruise max',
        session.autopilotCruiseSpeed ? `${Math.round(session.autopilotCruiseSpeed)} m/s` : '—',
      ],
    ];
    const turn = flight.collisionAdvisory?.maneuver;
    if (turn && flight.cameraMode !== 'rear') {
      lines.push(
        ['Turn / best', `${Math.round(turn.turnRate)} / ${Math.round(turn.availableTurnRate)}°/s`],
        [
          'Clear / best',
          `${formatClearance(turn.clearance)} / ${formatClearance(turn.bestClearance)} m`,
        ],
      );
    }
    const recovery = flight.collisionWarning?.recovery;
    const margin = recovery ? recovery.brakeIn : flight.planetBraking?.brakeIn;
    if (margin != null)
      lines.push(['Brake margin', `${margin < 0 ? '−' : '+'}${formatBrakeTime(Math.abs(margin))}`]);
    else if (recovery) lines.push(['Braking', 'No power']);
    if (route?.stage === 'Cruising' && route.brakeIn != null && route.brakeIn > 0)
      lines.push(['AP brake in', formatDistance(route.brakeIn)]);
    if (track) lines.push(['Elevation', formatDistance(track.elevation)]);
    if (target && !departure && !ship && !pad)
      lines.push([
        bodyLabel(target),
        navigation.behind ? 'Astern' : navigation.aligned ? 'Aligned' : 'Off axis',
      ]);
    if (station?.stationId && station.phase === 'none') {
      const berths = freeBerthApproach(station.ports);
      lines.push([
        station.stationName,
        `${berths.count} free ${berths.count === 1 ? 'berth' : 'berths'}`,
      ]);
      if (berths.ready) lines.push(['Approach', formatDistance(berths.distance)]);
    }
    if (planet?.bodyId)
      lines.push([
        'Suggested',
        planet.density > 0
          ? `Air ${Math.round(session.controller.planetaryConfig.handlingSpeed)} m/s`
          : `Orbit ${Math.round(session.controller.orbitalSpeed)} m/s`,
      ]);
    return { title: destination || 'Free flight', status: route?.stage ?? 'Manual', lines };
  }
  if (page === 'Weapons') {
    const { name: weapon, status } = weaponReadout(combat);
    const s = combat.systems;
    return {
      title: weapon,
      status,
      lines: [
        ['Heat', s ? `${Math.ceil(s.heat)}%` : '—', s ? s.heat / 100 : 0],
        ['Reserves', `${s?.missiles ?? '—'} MSL / ${s?.flak ?? '—'} flak`],
        ['Power', s?.power ?? '—'],
        ['Condition', s ? `${s.condition}%` : '—'],
        ['Hostiles', String(combat.hostiles)],
        ['Kills', String(combat.kills)],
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
