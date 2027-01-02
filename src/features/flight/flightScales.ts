import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import type { StationReadout } from '@/engine/stations/telemetry';
import { surfaceTurn } from './instrumentModes';

// Four major divisions fit the 100 px scale. Minor divisions stay anchored to real values
// as the tape scrolls, including through zero at touchdown.
export function flightScale(value: number) {
  if (!Number.isFinite(value)) return [];
  const size = Math.max(1, Math.abs(value) / 8);
  const decade = 10 ** Math.floor(Math.log10(size));
  const step = decade * (size <= decade ? 1 : size <= 2 * decade ? 2 : size <= 5 * decade ? 5 : 10);
  const centre = (value / step) * 5;
  const marks = [];
  for (let i = Math.ceil(centre - 10); i <= centre + 10; i++) {
    if (i < 0 && value >= 0) continue;
    const y = (centre - i) * 5;
    const major = i % 5 === 0;
    marks.push({
      tick: i,
      y,
      major,
      label: major && Math.abs(y) >= 25 ? String((i / 5) * step) : '',
    });
  }
  return marks;
}

export function courseIndex(heading: number, bearing: number) {
  const turn = surfaceTurn(heading, bearing);
  return {
    turn,
    percent: 50 + Math.max(-23, Math.min(23, turn)) * 2,
    outside: Math.abs(turn) > 23,
  };
}

// The deck target is a command, not the touchdown envelope. A ready ship can
// legitimately be a little ahead of the target as the director flares.
export function verticalGuidance(
  planet: Pick<PlanetaryReadout, 'verticalSpeed' | 'descentLimit'>,
  station: Pick<StationReadout, 'phase' | 'approach'> | null,
) {
  const pad = station?.phase === 'final' && station.approach?.surface ? station.approach : null;
  const rate = pad ? -pad.sink : planet.verticalSpeed;
  const target = pad ? pad.targetVertical : -planet.descentLimit;
  const unsafe = pad ? !pad.ready && rate < target - 0.1 : rate < target;
  return { pad, rate, target, unsafe };
}
