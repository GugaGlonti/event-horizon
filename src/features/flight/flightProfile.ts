import type { collisionSeverity } from '@/engine/simulation/collisionForecast';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { instrumentHeight } from '@/features/planets/descentTape';
import type { useFlightStore } from '@/stores/flightStore';
import { cockpitBrakePlot, flightPathScale } from './flightInstruments';

export function distance(metres: number) {
  return metres > 0 && metres < 10 ? `${instrumentHeight(metres)} m` : formatDistance(metres);
}

type Flight = ReturnType<typeof useFlightStore.getState>;

/** One along-track ruler for the fitted screen, projected glass and Chase. */
export function flightProfile(
  scan: Flight['terrainProfile'],
  planet: Flight['planetBraking'],
  severity: ReturnType<typeof collisionSeverity> | null,
  { recessed, expanded, orbital }: { recessed: boolean; expanded: boolean; orbital: boolean },
) {
  // A selected world across the system must never extend the current body's profile.
  const cue = scan && scan.bodyId !== planet?.bodyId ? null : planet;
  if (
    !scan &&
    (!cue || (recessed && !cockpitBrakePlot(cue)) || (!expanded && cue.path === 'stationary'))
  )
    return null;

  const closest = scan?.closest;
  const last = scan?.returns.at(-1);
  const extent = last?.distance ?? 0;
  // Keep the readable local window until the long-range brake point becomes relevant.
  // Planetary and inertial distance differ on rotating bodies. Contact time is shared.
  const projected =
    cue?.contactSeconds != null && cockpitBrakePlot(cue) && scan && scan.speed > 0
      ? cue.contactSeconds * scan.speed
      : null;
  const impact = scan ? (scan.impact?.distance ?? projected) : (cue?.contactDistance ?? null);
  // A moving berth takes priority over a distant clear surface scan.
  if (orbital && !severity && impact === null && !expanded) return null;
  const stop = scan ? scan.stopDistance : (cue?.stopDistance ?? null);
  const braking = scan?.braking ?? cue?.braking;
  const axis = flightPathScale(extent, impact, stop);
  const late = axis.margin !== null && axis.margin <= 0;
  const danger = impact !== null && (severity ? severity !== 'caution' : late);
  const tone = danger ? 'text-combat' : impact !== null ? 'text-instrument' : 'text-phosphor';
  const plot = extent > 0 || impact !== null;
  const unscanned = scan && axis.range > extent;
  const pass =
    cue?.path === 'flyby' ? 'Clear flyby' : cue?.path === 'receding' ? 'Range opening' : null;
  const scaleTime = scan && scan.speed > 0 && !unscanned ? extent / scan.speed : null;
  const brakeIn = severity ? null : cue?.brakeIn;
  let bottom = 10;
  for (const point of scan?.returns ?? []) bottom = Math.max(bottom, point.clearance);
  const top = Math.min(-bottom * 0.2, closest?.clearance ?? 0);
  const y = (gap: number) => 12 + (44 * (gap - top)) / (bottom - top);
  const path = closest ? y(0) : 29;
  return {
    reference: scan ? 'Terrain · rel' : 'Path · inertial',
    scan,
    cue,
    closest,
    extent,
    impact,
    stop,
    braking,
    axis,
    late,
    danger,
    tone,
    plot,
    unscanned,
    pass,
    scaleTime,
    brakeIn,
    y,
    path,
  };
}

export type FlightProfile = NonNullable<ReturnType<typeof flightProfile>>;

/** Draw in a 256 × 72 face, independent of atlas packing or canvas pixel density. */
export function paintTrace(
  c: CanvasRenderingContext2D,
  { axis, unscanned, closest, scan, y, path }: FlightProfile,
  ink: string,
  white: string,
  amber: string,
  red: string,
  cyan = '#b7edf0',
) {
  c.save();
  function stroke(d: string, color: string, width: number) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(new Path2D(d));
  }
  c.globalAlpha = 0.25;
  stroke('M12 5V66H244M70 5V66M128 5V66M186 5V66M244 5V66M12 35H244', ink, 1);
  if (unscanned) {
    c.save();
    c.beginPath();
    c.rect(axis.scanEnd, 5, 244 - axis.scanEnd, 61);
    c.clip();
    for (let x = axis.scanEnd; x < 305; x += 8) stroke(`M${x} 5l-61 61`, ink, 1.5);
    c.restore();
  }
  c.globalAlpha = 1;
  if (closest && scan) {
    c.beginPath();
    for (const point of scan.returns) c.lineTo(axis.x(point.distance), y(point.clearance));
    c.lineWidth = 2;
    c.strokeStyle = ink;
    c.stroke();
    c.lineTo(axis.scanEnd, 66);
    c.lineTo(12, 66);
    c.globalAlpha = 0.18;
    c.fillStyle = ink;
    c.fill();
    c.globalAlpha = 1;
    c.beginPath();
    c.arc(axis.x(closest.distance), y(closest.clearance), 3, 0, Math.PI * 2);
    c.fill();
  }
  c.translate(0, path);
  c.setLineDash([5, 4]);
  stroke('M12 0H244', white, 1.6);
  c.setLineDash([]);
  c.fillStyle = white;
  c.fill(new Path2D('M0 -5l9 5-9 5Z'));
  if (axis.stop !== null) stroke(`M12 10H${axis.stop}m-2 -5v10m4 0v-10`, cyan, 2.4);
  if (axis.brakePoint !== null) {
    c.fillStyle = amber;
    c.fill(new Path2D(`M${axis.brakePoint - 5} -11h10l-5 7Z`));
  }
  if (axis.impact !== null) {
    c.translate(axis.impact, 0);
    const cross = 'M-5 -5L5 5M-5 5L5 -5';
    stroke(cross, '#01060e', 5);
    stroke(cross, red, 3);
  }
  c.restore();
}
