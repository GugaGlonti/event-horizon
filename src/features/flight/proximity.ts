import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import {
  type CollisionHazard,
  type CollisionWarning,
  collisionSeverity,
} from '@/engine/simulation/collisionForecast';
import type { StationReadout } from '@/engine/stations/telemetry';
import { BRAKE_NOW_SECONDS } from './flightInstruments';
import { terrainDescent } from './instrumentModes';

const heights = [500, 200, 100, 50, 20, 10] as const;
type Height = (typeof heights)[number];
export type ProximityCall =
  | 'collision'
  | 'terrain'
  | 'pullUp'
  | 'sinkRate'
  | 'bankAngle'
  | `height${Height}`;

type AirData = Pick<
  PlanetaryReadout,
  | 'bodyId'
  | 'altitude'
  | 'phase'
  | 'landingAvailable'
  | 'verticalSpeed'
  | 'groundSpeed'
  | 'bank'
  | 'brakeNow'
  | 'descentLimit'
>;
type Pad = Pick<StationReadout, 'phase' | 'portId'> & {
  surfacePad: { height: number } | null;
};

export function landingPad(station: Pad | null) {
  return station?.portId && (station.phase === 'aligning' || station.phase === 'final')
    ? station.surfacePad
    : null;
}

/** One approach history for all cameras. Only compare consecutive readings on the same datum. */
export class ProximityWarnings {
  private body: string | null = null;
  private pad: string | null = null;
  private previous = NaN;
  private readonly passed = new Set<Height>();
  private height: ProximityCall | null = null;
  private bank = false;
  private sink = false;

  reset() {
    this.body = this.pad = this.height = null;
    this.previous = NaN;
    this.passed.clear();
    this.bank = this.sink = false;
  }

  sample(planet: AirData, station: Pad, landing = false) {
    const { bodyId, verticalSpeed, altitude } = planet;
    if (this.body !== bodyId || planet.phase !== 'flying') this.reset();
    if (!bodyId || planet.phase !== 'flying') return;
    this.body = bodyId;
    // The assigned height is already on the tape while lining up over the pad.
    const pad = landingPad(station);
    const reference = pad ? station.portId : null;
    const height = pad?.height ?? altitude;
    if (reference !== this.pad) {
      this.pad = reference;
      this.previous = NaN;
      this.height = null;
    }

    const low = height <= heights[0] && station.phase !== 'final';
    this.bank = low && Math.abs(planet.bank) >= (this.bank ? 35 : 45);
    this.sink =
      low &&
      verticalSpeed < 0 &&
      (planet.brakeNow || (this.sink && -verticalSpeed > planet.descentLimit));

    const approach = pad || (!station.surfacePad && terrainDescent(planet, landing));
    if (!approach || verticalSpeed >= 0) this.height = null;
    for (const threshold of heights) {
      // A go-around must recover some height. Bobbing across a mark cannot rearm it.
      if (verticalSpeed > 0 && height >= threshold + Math.max(5, threshold * 0.05))
        this.passed.delete(threshold);
      if (
        approach &&
        verticalSpeed < 0 &&
        this.previous > threshold &&
        height <= threshold &&
        !this.passed.has(threshold)
      ) {
        this.passed.add(threshold);
        // Consume every crossed mark but retain only the last, lowest one.
        this.height = `height${threshold}`;
      }
    }
    this.previous = height;
  }

  /** Resolve against the live maneuver on every forecast, including between altimeter samples. */
  current(
    warning: CollisionWarning | null,
    hazard: CollisionHazard | undefined | null,
    climb: boolean,
  ): ProximityCall | null {
    if (warning || this.sink || this.bank) this.height = null;
    if (warning) return impactCall(warning, hazard, climb);
    return this.sink ? 'sinkRate' : this.bank ? 'bankAngle' : this.height;
  }
}

/** The caption cannot wait for audio playback or depend on the pilot's sound settings. */
export function impactCall(
  warning: CollisionWarning,
  hazard: CollisionHazard | undefined | null,
  climb: boolean,
) {
  const imminent = collisionSeverity(warning) !== 'caution';
  const margin = warning.recovery?.brakeIn;
  if (climb && !warning.critical && (imminent || (margin != null && margin <= BRAKE_NOW_SECONDS)))
    return 'pullUp';
  if (imminent) return 'collision';
  return hazard?.kind === 'terrain' ? 'terrain' : null;
}
