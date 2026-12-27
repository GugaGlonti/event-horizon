import { type ReactNode, useMemo, useState } from 'react';
import { Concourse } from '@/engine/characters/concourse';
import { supportAt, treadHeight } from '@/engine/characters/deck';
import { walkingRoute } from '@/engine/characters/portDirectory';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import type { Box } from '@/engine/physics/capsule';
import type { Scope } from '@/engine/realms/structureAreas';
import type { Site, Viewpoint } from '@/engine/realms/structureSites';

export function SiteLayout({
  site,
  view,
  jump,
}: {
  site: Site;
  view: Viewpoint;
  jump: (index: number) => void;
}) {
  const port = walkingPorts[site.id];
  const deck = useMemo(() => new Concourse(site.id, 'standard', port.ports[0]), [site, port]);
  const solids = useMemo(() => deck.obstacles.map((b: Box, slot) => ({ ...b, slot })), [deck]);
  const levels = [...new Set(site.views.flatMap((v) => ('anchor' in v ? [v.level] : [])))];
  const [level, setLevel] = useState('anchor' in view ? view.level : 0);
  const stops = site.views.flatMap((v, i) =>
    'anchor' in v && v.level === level ? [{ ...v, i }] : [],
  );
  const catwalk = site.id === 'foundry';
  const split = catwalk ? 1 : 4;
  const spans = deck.floor
    .map((t, slot) => ({ ...t, slot }))
    .filter((t) =>
      level
        ? t.height + (t.depth * Math.abs(t.grade)) / 2 > split
        : t.height - (t.depth * Math.abs(t.grade)) / 2 < split + 1,
    );
  const left = Math.min(...spans.map((t) => t.x - t.width / 2)) - 6;
  const top = Math.min(...spans.map((t) => t.z - t.depth / 2)) - 6;
  const width = Math.max(...spans.map((t) => t.x + t.width / 2)) - left + 6;
  const height = Math.max(...spans.map((t) => t.z + t.depth / 2)) - top + 6;
  const route = stops.find((s) => s.i === site.views.indexOf(view)) ?? stops.at(-1);
  const patch = route && supportAt(deck, route.anchor.x, route.anchor.z);
  const position = route && patch && { ...route.anchor, y: treadHeight(patch, route.anchor.z) };
  const guide = position ? [position, ...walkingRoute(deck, 'ship', position)] : [];
  const scale = Math.max(width, height) / 105;
  // Separate nearby radio desk anchors while keeping the route endpoint exact.
  const markers = stops.map(({ anchor: a }, index) => {
    let x = a.x;
    for (const near of stops.slice(0, index)) {
      if (Math.hypot(x - near.anchor.x, a.z - near.anchor.z) < 4 * scale)
        x = near.anchor.x + 4 * scale;
    }
    return x;
  });
  return (
    <WalkingPlan
      title={`${port.name} walking plan`}
      frame={[left, top, width, height]}
      stops={stops.map(({ i, name, anchor }, n) => ({
        i,
        name,
        x: markers[n] ?? anchor.x,
        z: anchor.z,
      }))}
      active={route?.i}
      jump={jump}
      legend={
        <>
          <h2 className="text-[#ffedcc] uppercase tracking-widest">
            {port.name} · {deck.pad}
          </h2>
          <div className="my-3 flex gap-2">
            {levels.map((l) => (
              <button
                type="button"
                className="cursor-pointer border-b p-1 aria-pressed:text-[#ffc053]"
                key={l}
                aria-pressed={l === level}
                onClick={() => setLevel(l)}
              >
                {l ? (catwalk ? 'Catwalk · +4.5 m' : 'Relay · +12 m') : 'Main deck'}
              </button>
            ))}
          </div>
          <p className="mb-3 text-[.9em] leading-5 text-[#91bab4]">
            10 m grid · Gold obstacles · Cyan return guide from {route?.name}. Choose a stop to
            walk.
          </p>
        </>
      }
      footer={
        <p className="mt-4 text-[.9em] text-[#91bab4]">
          {deck.floor.length} support patches · {deck.contacts.length} contacts
        </p>
      }
    >
      {spans.map((t) => (
        <rect
          key={t.slot}
          x={t.x - t.width / 2}
          y={t.z - t.depth / 2}
          width={t.width}
          height={t.depth}
          stroke="#8ac4bc"
          strokeWidth={0.16}
          fill={t.grade ? '#61796f' : '#244450'}
        />
      ))}
      {solids.map(
        ({ center: c, half: h, axis, slot }) =>
          (level ? c.y + h.y > (catwalk ? 3 : 8) : c.y - h.y < split) && (
            <rect
              key={slot}
              transform={
                'translate(' +
                c.x +
                ' ' +
                c.z +
                ') rotate(' +
                (axis ? (Math.atan2(axis.z, axis.x) * 180) / Math.PI : 0) +
                ')'
              }
              x={-h.x}
              y={-h.z}
              width={2 * h.x}
              height={2 * h.z}
              fill="#b68e59"
              opacity={0.88}
            />
          ),
      )}
      <polyline
        points={guide.map((p) => `${p.x},${p.z}`).join(' ')}
        stroke="#7cf9f1"
        strokeWidth={0.35 * scale}
        strokeDasharray={scale}
        fill="none"
      />
    </WalkingPlan>
  );
}

// The street is authored in city metres. Walking landmarks use berth coordinates.
export function StreetLayout({
  street: { plan, pad },
  label,
  views,
  view,
  jump,
}: {
  street: NonNullable<Scope['street']>;
  label: string;
  views: readonly Viewpoint[];
  view: Viewpoint;
  jump: (index: number) => void;
}) {
  const stops = views.flatMap((v, i) =>
    'anchor' in v ? [{ i, name: v.name, x: v.anchor.x + pad[0], z: v.anchor.z + pad[2] }] : [],
  );
  const left = Math.min(...stops.map((s) => s.x)) - 22;
  const top = Math.min(...stops.map((s) => s.z)) - 22;
  const width = Math.max(...stops.map((s) => s.x)) - left + 22;
  const height = Math.max(...stops.map((s) => s.z)) - top + 22;
  const transform = ([x, , z]: readonly number[], yaw: number) =>
    `translate(${x} ${z}) rotate(${(-yaw * 180) / Math.PI})`;
  return (
    <WalkingPlan
      title={`${label} street plan`}
      frame={[left, top, width, height]}
      stops={stops}
      active={views.indexOf(view)}
      jump={jump}
      legend={
        <>
          <h2 className="text-[#ffedcc] uppercase tracking-widest">{label}</h2>
          <p className="my-3 text-[.9em] leading-5 text-[#91bab4]">
            10 m grid · Gold obstacles · Blue walkways. Choose a stop to walk.
          </p>
        </>
      }
    >
      {plan.decks.map((t) => (
        <rect
          key={t.id}
          transform={transform(t.center, t.yaw)}
          x={-t.width / 2}
          y={-t.depth / 2}
          width={t.width}
          height={t.depth}
          stroke="#8ac4bc"
          strokeWidth={0.16}
          fill={t.grade ? '#61796f' : '#244450'}
        />
      ))}
      {plan.solids
        .filter((b) => b.center[1] - b.size[1] / 2 < plan.street[1] + 2.5)
        .map((b) => (
          <rect
            key={b.id}
            transform={transform(b.center, b.yaw)}
            x={-b.size[0] / 2}
            y={-b.size[2] / 2}
            width={b.size[0]}
            height={b.size[2]}
            fill="#b68e59"
            opacity={0.88}
          />
        ))}
    </WalkingPlan>
  );
}

function WalkingPlan({
  title,
  frame,
  stops,
  active,
  jump,
  legend,
  footer,
  children,
}: {
  title: string;
  frame: [number, number, number, number];
  stops: { name: string; i: number; x: number; z: number }[];
  active: number | undefined;
  jump: (index: number) => void;
  legend: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const [left, top, width, height] = frame;
  const scale = Math.max(width, height) / 105;
  return (
    <section className="flex h-full border-y border-[#598880] py-3">
      <svg
        className="min-w-0 flex-1 bg-[#081b25]"
        viewBox={frame.join(' ')}
        role="img"
        aria-label={title}
      >
        <defs>
          <pattern id="grid" width={10} height={10} patternUnits="userSpaceOnUse">
            <path d="M0 10V0H10" fill="none" stroke="#1b3842" strokeWidth={0.2} />
          </pattern>
        </defs>
        <rect x={left} y={top} width={width} height={height} fill="url(#grid)" />
        {children}
        {stops.map(({ i, x, z, name }, n) => (
          <g key={name} transform={`translate(${x} ${z}) scale(${scale})`}>
            <title>{name}</title>
            <circle
              r={1.7}
              stroke="#071a23"
              strokeWidth={0.2}
              fill={i === active ? '#ffc053' : '#adf3e4'}
            />
            <text textAnchor="middle" y={0.73} fontSize={2.2} fill="#071a23">
              {n + 1}
            </text>
          </g>
        ))}
      </svg>
      <aside className="w-[30%] overflow-y-auto px-5">
        {legend}
        {stops.map(({ name, i }, n) => (
          <button
            type="button"
            key={name}
            onClick={() => jump(i)}
            className="block w-full cursor-pointer border-b border-[#598880]/40 py-2 text-left hover:text-white focus-visible:outline-2 focus-visible:outline-focus"
          >
            <span className="mr-3 text-[#ffc053]">{String(n + 1).padStart(2, '0')}</span>
            {name}
          </button>
        ))}
        {footer}
      </aside>
    </section>
  );
}
