import type { PlanetaryReadout } from '@/engine/planetary/telemetry';

/** Use the same approach stages and pass classification as the flight computer. */
export function surfaceInstruments(planet: PlanetaryReadout, passing: boolean, docking = false) {
  if (planet.phase === 'landed') return 'parked';
  if (
    planet.phase !== 'flying' ||
    planet.travelMode === 'surface' ||
    planet.approachStage === 'FINAL APPROACH' ||
    planet.approachStage === 'SURFACE APPROACH'
  )
    return 'landing';
  if (planet.restricted || (planet.density > 0.001 && (planet.weather?.intensity ?? 0) > 0.15))
    return 'flight';
  if (passing) return 'hidden';
  return planet.brakeNow || (!docking && planet.verticalSpeed < -3) || planet.density > 0.001
    ? 'flight'
    : 'hidden';
}

/** Supplemental surface and landing guidance beside the primary instruments. */
export function cockpitSurfaceCue(planet: PlanetaryReadout, passing: boolean) {
  return (
    planet.phase !== 'flying' ||
    planet.altitude < 250 ||
    planet.approachStage === 'FINAL APPROACH' ||
    (!passing && planet.brakeNow) ||
    !!planet.restricted ||
    (planet.density > 0.001 && (planet.weather?.intensity ?? 0) > 0.15)
  );
}

/** Preserve tenths near touchdown while keeping the high-speed readout compact. */
export function formatVerticalSpeed(speed: number) {
  const value = Math.abs(speed) < 0.05 ? 0 : speed;
  return value.toFixed(Math.abs(value) >= 100 ? 0 : 1);
}

export function signedRate(speed: number) {
  return (speed >= 0.05 ? '+' : '') + formatVerticalSpeed(speed);
}

export function instrumentHeight(metres: number) {
  return (Math.abs(metres) < 0.05 ? 0 : metres).toFixed(Math.abs(metres) < 10 ? 1 : 0);
}

export function landingAttitudeCue({ roll, pitch }: { roll: number; pitch: number }) {
  // Pitch first when the nose points steeply into or away from the surface.
  if (Math.abs(pitch) >= 70 || Math.abs(roll) < 5) {
    return {
      key: pitch < 0 ? '↑' : '↓',
      text: `Pitch ${pitch < 0 ? 'down' : 'up'} ${Math.round(Math.abs(pitch))}°`,
    };
  }
  return {
    key: roll < 0 ? '←' : '→',
    text: `Roll ${roll < 0 ? 'left' : 'right'} ${Math.round(Math.abs(roll))}°`,
  };
}

export function descentTape(verticalSpeed: number, descentLimit: number) {
  // Keep the live needle and the limit tick apart from the ends, including during overspeed.
  const range = Math.max(1, descentLimit * 1.5, Math.abs(verticalSpeed) * 1.1);
  return {
    needle: 50 - (verticalSpeed / range) * 50,
    limit: 50 + (descentLimit / range) * 50,
  };
}

export function weatherLabel(weather: NonNullable<PlanetaryReadout['weather']>) {
  return weather.electrical ? 'Thunderstorm' : weather.intensity > 0.15 ? weather.kind : 'Clear';
}
