import { Quaternion, Vector3 } from 'three';
import type { VectorLike } from '@/engine/math/linear';
import { SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import type { StationReadout } from '@/engine/stations/telemetry';
import type { FlightSession } from '../FlightSession';
import type { Deck } from './deck';

/** The engraved plate names also identify the installed instrument package. */
export const fittings: Record<Deck, readonly [string, string]> = {
  'meridian-osprey': ['Patrol', 'Sensors'],
  'meridian-swift': ['Thrust', 'Pursuit'],
  'foundry-gantry': ['Lift', 'Service'],
  'foundry-nomad': ['Drive', 'Freight'],
  'cinder-bastion': ['Assault', 'Armor'],
  'cinder-rampart': ['Escort', 'Flak'],
  'aster-finch': ['Flight', 'Recon'],
  'aster-parallax': ['Flight', 'Science'],
  'meridian-peregrine': ['Propulsion', 'Armament'],
  'foundry-tern': ['Drive', 'Loadout'],
  'foundry-mule': ['Drive', 'Loadout'],
  'cinder-harrow': ['Flight', 'Weapons'],
  'aster-wayfarer': ['Flight', 'Survey'],
};

/** Use the radial vertical, never the slope of the particular terrain triangle below us. */
export class LocalHorizon {
  private readonly up = new Vector3();
  private readonly inverse = new Quaternion();
  pitch = 0;
  roll = 0;

  sample(position: VectorLike, centre: VectorLike, orientation: Quaternion) {
    const up = this.up.subVectors(position, centre);
    if (!up.lengthSq()) return false;
    up.normalize().applyQuaternion(this.inverse.copy(orientation).invert());
    this.pitch = -Math.atan2(up.z, Math.hypot(up.x, up.y)) * (180 / Math.PI);
    this.roll = Math.atan2(up.x, up.y);
    return true;
  }

  update(session: FlightSession, planet: PlanetaryReadout | null, station: StationReadout | null) {
    if (
      !planet?.bodyId ||
      session.exploration.jump.busy ||
      (planet.altitude >= SURFACE_FLIGHT_CONFIG.liftMaxAltitude && planet.density <= 0.001)
    )
      return false;
    const world = session.renderWorld;
    if (
      station &&
      station.phase !== 'none' &&
      !world.definition.stations?.find((s) => s.id === station.stationId)?.surfaceAnchor
    )
      return false;
    const centre = world.positions.get(planet.bodyId);
    return !!centre && this.sample(session.position, centre, session.orientation);
  }
}

/** Fixed markings give the needle a continuous sweep over the fitted speed range. */
export function speedArc(speed: number, maximum: number) {
  return (
    Math.log1p(Math.max(0, Math.min(speed, maximum)) / 25) / Math.log1p(Math.max(1, maximum) / 25)
  );
}
