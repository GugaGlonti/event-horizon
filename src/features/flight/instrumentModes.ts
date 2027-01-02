import { Vector3 } from '@/engine/math/linear';
import type { NavigationSnapshot } from '@/engine/navigation/NavigationComputer';
import { surfaceNavigation } from '@/engine/navigation/surfaceNavigation';
import { PLANETARY_FLIGHT_CONFIG, SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import type { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import type { StationReadout } from '@/engine/stations/telemetry';

interface Course {
  id: string;
  name: string;
  bearing: number | null;
  groundRange: number;
  distance: number;
}

export interface InstrumentDisplay {
  bodyId: string | null;
  manual: boolean;
  vision: boolean | null;
  dark: boolean;
  lowVisibility: boolean;
  landing: boolean;
  approach: boolean;
  course: Course | null;
  nearest: number;
}

export const spaceDisplay: InstrumentDisplay = {
  bodyId: null,
  manual: false,
  vision: null,
  dark: false,
  lowVisibility: false,
  landing: false,
  approach: false,
  course: null,
  nearest: Infinity,
};

export function instrumentEmphasis(display: InstrumentDisplay) {
  return display.manual || display.dark || display.lowVisibility;
}

/** Null follows the existing night, visibility and manual instrument decision. */
export function syntheticVision(display: InstrumentDisplay) {
  return !!display.bodyId && (display.vision ?? instrumentEmphasis(display));
}

export function toggleVision(display: InstrumentDisplay) {
  const next = !syntheticVision(display);
  return { ...display, vision: next === instrumentEmphasis(display) ? null : next };
}

/** Surface headings increase toward ship-left in the body-local tangent frame.
 * Return the shortest turn, positive to the right, matching the projected waypoint. */
export function surfaceTurn(heading: number, bearing: number) {
  return Math.round(((heading - bearing + 540) % 360) - 180);
}

export function landingScale(display: InstrumentDisplay, planet: PlanetaryReadout) {
  return display.landing || planet.approachStage === 'FINAL APPROACH';
}

export function instrumentMode(display: InstrumentDisplay) {
  if (!display.bodyId) return 'Space';
  if (display.landing) return 'Landing';
  if (display.approach) return 'Approach';
  return instrumentEmphasis(display) ? 'Instrument flight' : 'Atmospheric';
}

/** Follow the assigned corridor waypoint in preference to the centre of the facility. */
export function surfaceCourse(
  sample: SurfaceSample,
  station: StationReadout,
  navigation: NavigationSnapshot,
): Course | null {
  if (!sample.body) return null;
  if (station.approach && !station.approach.cleared) return null;
  if (station.surfacePad && station.waypoint && station.portId) {
    const offset = new Vector3().fromArray(station.waypoint).sub(sample.center);
    const local = offset.applyQuaternion(sample.rotation.clone().invert());

    const track = surfaceNavigation(sample.body.radius, sample.local, local);
    return {
      id: station.portId,
      name: station.portName,
      bearing: track.bearing,
      groundRange: track.range,
      distance: station.surfacePad.waypointDistance,
    };
  }
  const { groundTrack, targetId, distance } = navigation;
  return targetId && groundTrack?.bodyId === sample.body.id
    ? {
        id: targetId,
        name: groundTrack.name,
        bearing: groundTrack.bearing,
        groundRange: groundTrack.range,
        distance,
      }
    : null;
}

/** Shared entry conditions for the landing display and early height calls. */
export function terrainDescent(
  planet: Pick<PlanetaryReadout, 'landingAvailable' | 'verticalSpeed' | 'groundSpeed'>,
  established: boolean,
) {
  return (
    planet.landingAvailable &&
    planet.groundSpeed < (established ? 35 : 25) &&
    planet.verticalSpeed < (established ? 3 : -0.2)
  );
}

/** A 10 Hz display decision only. No commands are sent to the pilot or the autopilot. */
export function instrumentDisplay(
  previous: InstrumentDisplay,
  planet: Pick<
    PlanetaryReadout,
    | 'bodyId'
    | 'altitude'
    | 'density'
    | 'solarElevation'
    | 'weather'
    | 'phase'
    | 'verticalSpeed'
    | 'landingAvailable'
    | 'clearance'
    | 'groundSpeed'
  >,
  station: Pick<StationReadout, 'phase' | 'surfacePad'>,
  target: Course | null,
  departure: boolean,
): InstrumentDisplay {
  const { bodyId, altitude, density, solarElevation, weather, phase } = planet;
  const last = previous.bodyId === bodyId ? previous : spaceDisplay;
  const ceiling = SURFACE_FLIGHT_CONFIG.liftMaxAltitude + (last.bodyId ? 2000 : 0);
  if (
    !bodyId ||
    (station.phase !== 'none' && !station.surfacePad) ||
    (altitude >= ceiling && density <= (last.bodyId ? 0.0005 : 0.001))
  )
    return spaceDisplay;

  const departing = departure || phase === 'taking-off' || station.phase === 'taking-off';
  const touchdown =
    phase === 'landing' ||
    phase === 'landed' ||
    station.phase === 'landing' ||
    station.phase === 'landed';
  const dark = solarElevation !== null && solarElevation <= (last.dark ? -3 : -6);
  const lowVisibility =
    density > 0 && !!weather && weather.visibility <= (last.lowVisibility ? 1500 : 1000);

  // Hold through the flare and small climbs, but shed final guidance on a go-around.
  const finalHeight = PLANETARY_FLIGHT_CONFIG.descentFinalAltitude;
  const terrainFinal =
    !station.surfacePad &&
    planet.clearance <= finalHeight + (last.landing ? 25 : 0) &&
    terrainDescent(planet, last.landing);
  const landing = touchdown || (!departing && (station.phase === 'final' || terrainFinal));

  // Use slant range so a vertical descent also counts as closing. A short hold does not lose the approach.
  const course = departing || landing ? null : target;
  const prior = last.course;
  const same = !!course && prior !== null && course.id === prior.id;
  const nearest = course
    ? Math.min(course.distance, same && last.approach ? last.nearest : Infinity)
    : Infinity;
  const approach =
    !!course &&
    (!!station.surfacePad ||
      (same &&
        (last.approach
          ? course.distance < nearest + 20
          : course.distance < prior.distance - 0.01)));
  return {
    bodyId,
    dark,
    lowVisibility,
    landing,
    approach,
    course,
    nearest,
    vision: departing || touchdown ? null : last.vision,
    manual: !departing && !touchdown && last.manual,
  };
}
