import { useLayoutEffect, useRef } from 'react';
import {
  destinations,
  type WalkingDestination,
  walkingRoute,
} from '@/engine/characters/walkingRoutes';
import { type CrewId, crewProfiles } from '@/engine/characters/walkingTargets';
import { apronGate, mantaLifts, wingGate } from '@/engine/stations/mantaPromenade';
import { Portrait, PortraitName, PortraitSelect } from '@/features/fleet/Portrait';
import type { FlightSession } from '@/features/flight/FlightSession';
import { HeliosCrewMap } from './HeliosCrewMap';
import type { HangarVisit } from './hangarVisit';

const amber = '#ffc673',
  mint = '#85ffce',
  cyan = '#77d7ff';
const width = 240,
  height = 152,
  stationScale = 5;

function crewDestination(id: WalkingDestination): id is CrewId {
  return Object.hasOwn(crewProfiles, id);
}

export function DestinationName({ id }: { id: WalkingDestination }) {
  return crewDestination(id) ? <PortraitName face={id} size={18} /> : destinations[id];
}

export function minimapRoute(visit: HangarVisit) {
  const { access, outdoors, destination, station } = visit;
  const p = access.walker?.pose.position;
  if (!p || !destination) return [];
  if (outdoors?.roaming) {
    const { bearing, distance } = outdoors.apronGuidance(p);
    return [
      {
        x: p.x - Math.sin(bearing) * distance,
        z: p.z - Math.cos(bearing) * distance,
        label: 'Apron ramp',
      },
    ];
  }
  if (visit.room === 'Street exit')
    return [{ x: p.z > 28 ? 30 : 18, z: 26, label: 'Public apron' }];
  return walkingRoute(station, destination, p);
}

function draw(
  ctx: CanvasRenderingContext2D,
  visit: HangarVisit,
  entries: readonly WalkingDestination[],
) {
  const { access, deck, outdoors, destination } = visit;
  const pose = access.walker?.pose;
  if (!pose) return;
  const p = pose.position;
  const station = outdoors?.roaming ? null : visit.station;
  const scale = station ? stationScale : 8;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.fillStyle = '#071319';
  ctx.fillRect(0, 0, width, height);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);
  ctx.translate(-p.x, -p.z);
  function slab(x: number, z: number, w: number, d: number, axis?: { x: number; z: number }) {
    if (
      Math.abs(x - p.x) > width / 2 / scale + w + d ||
      Math.abs(z - p.z) > height / 2 / scale + w + d
    )
      return;
    if (axis) {
      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(Math.atan2(axis.z, axis.x));
      ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.restore();
    } else ctx.fillRect(x - w / 2, z - d / 2, w, d);
  }
  if (!station && outdoors) {
    const { dry, width: cols, left, back } = outdoors.current();
    for (let i = 0; i < dry.length; i++) {
      ctx.fillStyle = dry[i] ? '#163633' : '#103451';
      ctx.fillRect(left + (i % cols), back + Math.floor(i / cols), 1.02, 1.02);
    }
  }
  // Draw adjacent levels first so the hangar below a raised pad stays legible.
  for (const nearby of [false, true])
    for (const t of deck.floor) {
      if (Math.abs(t.height - p.y) < 2.5 !== nearby) continue;
      ctx.fillStyle = nearby ? '#204944' : '#10292e';
      if (Math.abs(t.height - p.y) > 5 + Math.abs((t.grade * t.depth) / 2)) continue;
      slab(t.x, t.z, t.width + 0.03, t.depth + 0.03, t.axis);
    }
  ctx.fillStyle = '#598081';
  for (const { center: c, half: h, axis } of deck.obstacles) {
    if (c.y - h.y > p.y + 2 || c.y + h.y < p.y - 0.4) continue;
    slab(c.x, c.z, Math.max(0.26, h.x * 2), Math.max(0.26, h.z * 2), axis);
  }
  function dot(x: number, z: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, z, 3 / scale, 0, Math.PI * 2);
    ctx.fill();
  }
  if (station) {
    for (const c of [...station.contacts, ...station.staff, station.crate]) {
      if (!c || Math.abs(c.body.center.y - p.y) > 3) continue;
      if (c.verb === 'talk' && entries.includes(c.id)) continue;
      dot(c.body.center.x, c.body.center.z, c.verb === 'chat' || c.verb === 'talk' ? amber : mint);
    }
    const bank = station.mantaLifts;
    if (bank)
      for (const lift of mantaLifts) {
        const x = (lift.side * (apronGate + wingGate)) / 2 - bank.originX,
          z = lift.z - bank.originZ;
        ctx.fillStyle = cyan;
        ctx.font = 'bold 2px monospace';
        ctx.fillText(`↕${lift.id}`, x - 1.6, z + 0.6);
      }
  }
  if (destination) {
    const path = minimapRoute(visit);
    ctx.lineWidth = 2 / scale;
    ctx.strokeStyle = amber;
    ctx.beginPath();
    ctx.moveTo(p.x, p.z);
    for (const mark of path) ctx.lineTo(mark.x, mark.z);
    ctx.stroke();
    if (path[0]) dot(path[0].x, path[0].z, amber);
  }
  const theta = outdoors?.roaming
    ? outdoors.exitBearing(p)
    : Math.atan2(p.x - access.layout.entryX, p.z - access.layout.entryZ);
  const dx = -Math.sin(theta),
    dz = -Math.cos(theta);
  const distance = Math.min(
    access.distance * scale,
    (width / 2 - 9) / Math.abs(dx),
    (height / 2 - 9) / Math.abs(dz),
  );
  ctx.setTransform(2, 0, 0, 2, width, height);
  ctx.fillStyle = cyan;
  ctx.font = 'bold 13px monospace';
  ctx.fillText('◆', dx * distance - 4, dz * distance + 4);
  ctx.fillStyle = mint;
  ctx.fillRect(9 - width / 2, height / 2 - 9, 5 * scale, 2);
  ctx.font = '11px monospace';
  ctx.fillText('5 m', 14 - width / 2 + 5 * scale, height / 2 - 6);
  ctx.rotate(-pose.orbit);
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(6, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 6);
  ctx.closePath();
  ctx.strokeStyle = '#071319';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fill();
}

function NearbyCrew({
  session,
  visit,
  entries,
}: {
  session: FlightSession;
  visit: HangarVisit;
  entries: readonly WalkingDestination[];
}) {
  const pilot = visit.access.walker?.pose.position;
  if (!pilot || !visit.station || visit.outdoors?.roaming) return null;
  return visit.station.contacts.map(({ id, verb, body: { center } }) => {
    if (verb !== 'talk' || !entries.includes(id) || Math.abs(center.y - pilot.y) > 3) return null;
    const dx = (center.x - pilot.x) * stationScale;
    const dy = (center.z - pilot.z) * stationScale;
    if (Math.abs(dx) > width / 2 || Math.abs(dy) > height / 2) return null;

    // Keep the whole portrait inside the frame and the pilot arrow clear at talk range.
    const distance = Math.hypot(dx, dy);
    const push = distance > 0 ? Math.max(1, 26 / distance) : 1;
    const x = Math.max(16, Math.min(width - 16, width / 2 + dx * push));
    const y = Math.max(16, Math.min(height - 16, height / 2 + (distance ? dy * push : -26)));
    return (
      <button
        key={id}
        type="button"
        title={destinations[id]}
        aria-label={`Walk to ${destinations[id]}`}
        aria-pressed={visit.destination === id}
        disabled={!!visit.focus}
        onClick={() => session.guideTo(visit, id)}
        style={{ left: `${(x / width) * 100}%`, top: `${(y / height) * 100}%` }}
        className="pointer-events-auto absolute size-[30px] -translate-1/2 cursor-pointer overflow-hidden rounded-full border-2 border-current bg-console text-phosphor shadow-sm shadow-black hover:text-white focus-visible:outline-2 focus-visible:outline-focus disabled:pointer-events-none aria-pressed:text-instrument"
      >
        <Portrait face={id} size={26} />
      </button>
    );
  });
}

export function WalkingMinimap({ session, visit }: { session: FlightSession; visit: HangarVisit }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const entries = visit.entries;
  // BoardingHud already follows the flight instrument refresh cadence.
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (ctx) draw(ctx, visit, entries);
  });
  return (
    <section aria-label="Walking minimap" className="ml-auto w-60 bg-space text-xs text-phosphor">
      <div className="relative border border-phosphor/40">
        <canvas
          ref={canvas}
          width={width * 2}
          height={height * 2}
          className="block w-full"
          aria-label="Local terrain and deck plan"
        />
        <NearbyCrew session={session} visit={visit} entries={entries} />
      </div>
      <div className="flex justify-between px-1 py-1 uppercase">
        <span className="text-sky-300">◆ Ship</span>
        {visit.station?.terminal?.site === 'helios' ? (
          <span className="text-instrument">◯ Crew</span>
        ) : (
          <span className="text-engine-amber">● Crew</span>
        )}
        <span>▲ You</span>
      </div>
      {!!entries.length && !visit.focus && (
        <PortraitSelect
          aria-label="Walking route"
          className="pointer-events-auto w-full cursor-pointer border border-line bg-console px-2 py-1 text-phosphor focus-visible:outline-2 focus-visible:outline-focus"
          value={visit.destination ?? ''}
          onChange={(e) => {
            session.guideTo(
              visit,
              entries.find((id) => id === e.currentTarget.value),
            );
            e.currentTarget.blur();
          }}
        >
          <option value="">Choose route</option>
          {entries.map((id) => (
            <option key={id} value={id}>
              <DestinationName id={id} />
            </option>
          ))}
        </PortraitSelect>
      )}
      {visit.station?.terminal?.site === 'helios' && !visit.focus && !visit.outdoors?.roaming && (
        <HeliosCrewMap session={session} visit={visit} site={visit.station} />
      )}
    </section>
  );
}
