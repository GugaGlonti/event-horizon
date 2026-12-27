import { Vector3 } from '@/engine/math/linear';
import { daylightAt } from '@/engine/planetary/environment';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { Round } from './residentRoutine';

// Project sunlight onto the equator. A polar winter must not stop the clock.
export function localHour(
  time: number,
  world?: SystemRuntime,
  body?: CelestialDefinition,
  up?: Vector3,
) {
  if (world && body && up) {
    const noon = new Vector3(up.x, 0, up.z).normalize();
    const east = new Vector3(-noon.z, 0, noon.x);
    const x = daylightAt(world, body, noon),
      z = daylightAt(world, body, east);
    if (Math.hypot(x, z) > 1e-6) return (12 + (Math.atan2(z, x) * 12) / Math.PI) % 24;
  }
  return (((time / 3600 + 9) % 24) + 24) % 24;
}

export type Agenda = 'briefing' | 'rounds' | 'meal' | 'handover' | 'off duty';
export function agendaAt(route: Round, hour: number): Agenda {
  const age = (hour - route.starts + 24) % 24;
  if (age < 0.5) return 'briefing';
  if (age >= 11.5 && age < 12) return 'handover';
  if (age >= 12) return 'off duty';
  if (age >= route.meal && age < route.meal + 0.5) return 'meal';
  return 'rounds';
}

export function clockLabel(hour: number) {
  const minutes = Math.floor(hour * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
