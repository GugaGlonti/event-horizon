import { useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { pictures } from './catalogue';
import { input, panel, title } from './presentation';
import type { Report, Route } from './reports';

export function preferredView(views: ReturnType<typeof pictures>, route: Route) {
  const find = (key: string) => views.find((v) => v.key === key);
  switch (route) {
    case 'course':
      return;
    case 'approach':
      return find('solara');
    case 'visit':
      return find('gallery');
    case 'held':
    case 'walk':
      return find('arrivals');
    case 'surface':
      return find('approach') ?? find('helios-steady') ?? find('helios');
    case 'capital':
      return find('helios-steady') ?? find('helios');
  }
}
export function Screens({ report, route }: { report: Report; route: Route }) {
  const views = pictures(report.id);
  const [key, setKey] = useState(preferredView(views, route)?.key);
  const [split, setSplit] = useState(50);
  const view = views.find((v) => v.key === key) ?? views[0];
  if (!view) return <p>No paired screenshots were saved for this report.</p>;
  const live = ['landed', 'approach'].includes(view.key);
  return (
    <section className={`${panel} p-4`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className={title}>Screenshot comparison</h2>
        <select
          aria-label="View"
          className={input}
          value={view.key}
          onChange={(e) => setKey(e.target.value)}
        >
          {views.map((v) => (
            <option key={v.key} value={v.key}>
              {v.title}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-4 text-sm">
          <a href={view.before} target="_blank" rel="noreferrer" className="hover:underline">
            Before ↗
          </a>
          <a href={view.after} target="_blank" rel="noreferrer" className="hover:underline">
            After ↗
          </a>
          <InstrumentButton onClick={() => setSplit(50)}>Center</InstrumentButton>
        </div>
      </div>
      <div className="relative mx-auto w-full max-w-[108svh] overflow-hidden border border-line focus-within:outline-2 focus-within:outline-focus">
        <img
          src={view.after}
          alt={`${view.title} after`}
          className="block h-auto w-full"
          draggable={false}
        />
        <img
          src={view.before}
          alt={`${view.title} before`}
          draggable={false}
          className="absolute inset-0 size-full"
          style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
        />
        <span className="absolute top-3 left-3 bg-console/90 px-2 py-1 text-sm text-instrument">
          Before
        </span>
        <span className="absolute top-3 right-3 bg-console/90 px-2 py-1 text-sm text-phosphor">
          After
        </span>
        <div className="absolute inset-y-0 w-0.5 bg-white shadow-lg" style={{ left: `${split}%` }}>
          <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 border border-white bg-console px-2 text-xl text-white">
            ↔
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          value={split}
          aria-label="Before image coverage"
          aria-valuetext={`${split}% before`}
          onChange={(e) => setSplit(Number(e.target.value))}
          className="absolute inset-0 size-full cursor-ew-resize appearance-none opacity-0 [&::-webkit-slider-thumb]:w-px [&::-webkit-slider-thumb]:appearance-none"
        />
      </div>
      <p className="mt-3 text-center text-sm text-phosphor-dim">
        Drag across the image or use the arrow keys · {split}% before · {100 - split}% after
      </p>
      <p className="mt-1 text-center text-sm text-phosphor-dim">
        {live
          ? 'Live docking captures from the 13.11.2 AC retest have slightly different simulation times.'
          : view.key === 'helios'
            ? 'Cloud sampling can differ between these skyline captures.'
            : 'Saved inspection views. Lighting, sky and pilot movement may vary.'}
      </p>
    </section>
  );
}
