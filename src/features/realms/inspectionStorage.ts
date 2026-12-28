import type { FlightSession } from '@/features/flight/FlightSession';

// The Flight & Ship lab has a separate scalar inspection camera, outside the asset canvases.
const key = 'event-horizon:flight-range:inspection:v1';
export function saveInspection(session: FlightSession) {
  if (!session.developerTools || !session.scenario?.inspection) return;
  try {
    if (session.inspection) sessionStorage.setItem(key, JSON.stringify(session.inspection));
    else sessionStorage.removeItem(key);
  } catch {
    // Inspection still works without storage.
  }
}

export function restoreInspection(session: FlightSession) {
  if (!session.developerTools || !session.scenario?.inspection) return;
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (saved && [saved.angle, saved.distance, saved.fov].every(Number.isFinite))
      session.setInspection((saved.angle * 180) / Math.PI, saved.distance, saved.fov);
  } catch {
    // Keep the normal flight camera.
  }
}
