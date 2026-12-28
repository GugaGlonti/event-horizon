import { useEffect, useRef, useState } from 'react';
import { defaultGrowth, type GrowthOptions } from '@/engine/planetary/urbanGrowth';
import { type Site, sites } from '@/engine/realms/structureSites';
import { option, useAssetLink, useAssetParams } from '@/features/assets/assetLinks';
import { FormationPanel } from './FormationPanel';
import { layers, SurveyStage, type ViewAction } from './TerrainViewport';
import {
  buildTerrainSurvey,
  type TerrainMetrics,
  type TerrainMode,
  terrainModes,
} from './terrainSurvey';
import { ink } from './terrainSurveySurface';

type Survey = ReturnType<typeof buildTerrainSurvey>;
const button =
  'cursor-pointer px-2 py-1.5 border border-[#426369] tracking-wide hover:text-white hover:border-[#9dd5c4] focus-visible:outline-2 focus-visible:outline-focus aria-pressed:bg-[#382410] aria-pressed:border-[#ffc053] aria-pressed:text-[#ffc053]';
const field =
  'block w-full min-w-0 mt-1 border-b border-[#598880] bg-[#0f2a32] text-[#ffedcc] px-2 py-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-focus';
export function surveySite(site: Site) {
  const body = site.system.bodies.find((b) => b.id === site.station.parentId);
  const city = body?.settlements?.find((c) => `${c.id}-spaceport` === site.station.id);
  if (!city || !body || site.category !== 'Cities') throw Error('Missing city survey');
  return { body, city };
}

// Footprint uses are mutually exclusive. Grading can overlap every category.
const areaKeys = ['buildings', 'streets', 'vegetation', 'water', 'other'] as const;
const uses = {
  buildings: 'Buildings',
  streets: 'Streets',
  vegetation: 'Vegetation',
  water: 'Water',
  other: 'Plazas & paving',
};
const swatches = [ink.roof, ink.street, ink.crown, ink.water, '#afb7ac'];
const count = (n: number) => Math.round(n).toLocaleString('en-US');
const percent = (value: number, total: number) => (total > 0 ? (100 * value) / total : 0);

export function SurveyMetrics({ metrics: m }: { metrics: TerrainMetrics }) {
  return (
    <section
      aria-label="Land use and earthworks"
      className="space-y-2 border-t border-[#466e71] py-3 [@media(max-height:700px)]:space-y-1 [@media(max-height:700px)]:py-1"
    >
      <div className="flex items-center justify-between text-[#b3d3cf]">
        <h3 className="uppercase tracking-widest">Land use</h3>
        <span data-buildings={m.buildingCount}>{count(m.buildingCount)} buildings</span>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <strong data-footprint={m.actual} className="text-[1.4em] text-[#ffdf9a]">
          ≈ {count(m.actual)} m²
        </strong>
        <span>City footprint</span>
      </div>
      <div className="flex h-2 overflow-hidden bg-[#2b4449]" aria-hidden="true">
        {areaKeys.map((k, i) => (
          <div
            key={k}
            style={{ width: `${percent(m[k], m.actual)}%`, backgroundColor: swatches[i] }}
          />
        ))}
      </div>
      <dl className="space-y-1 [@media(max-height:700px)]:space-y-0">
        {areaKeys.map((k, i) => (
          <div
            data-use={k}
            data-area={m[k]}
            key={k}
            className="grid grid-cols-[1fr_auto_4.4em] items-center gap-1"
          >
            <dt className="flex items-center gap-2">
              <span className="size-2" style={{ backgroundColor: swatches[i] }} />
              {uses[k]}
            </dt>
            <dd>{count(m[k])} m²</dd>
            <dd className="text-right text-[#a0c2be]">{percent(m[k], m.actual).toFixed(1)}%</dd>
          </div>
        ))}
      </dl>
      <div className="flex justify-between border-t border-[#406367] pt-3 [@media(max-height:700px)]:pt-1">
        <h3 className="uppercase tracking-widest">Earthworks</h3>
        <span data-graded={m.graded} className="text-[#ffdf9a]">
          {count(m.graded)} m² graded
        </span>
      </div>
      <dl className="space-y-1 [@media(max-height:700px)]:space-y-0">
        {(['cut', 'fill'] as const).map((k) => (
          <div key={k} className="grid grid-cols-[.4fr_1fr_1fr] gap-1 text-right">
            <dt className="flex items-center gap-2 text-left capitalize">
              <span className="size-2" style={{ backgroundColor: ink[k] }} />
              {k}
            </dt>
            <dd>{count(m[k])} m²</dd>
            <dd>{count(k === 'cut' ? m.cutVolume : m.fillVolume)} m³</dd>
          </div>
        ))}
      </dl>
      <p
        className="text-[#b3d3cf]"
        data-preserved={m.preserved}
        data-dry={m.dryLand}
        data-extent={m.extent}
      >
        <strong className="text-[#9ee2ad]">
          {percent(m.preserved, m.dryLand).toFixed(1)}% preserved
        </strong>{' '}
        · {count(m.preserved)} of {count(m.dryLand)} m² of original dry ground retain their
        elevation.
      </p>
      <p className="text-[.91em] leading-snug text-[#94b7b5]">
        Survey square {count(m.extent)} m per side. Estimates use {m.cellSize.toFixed(1)} m land
        cells and {m.spacing.toFixed(1)} m terrain samples. Earthworks count changes above{' '}
        {m.threshold.toFixed(2)} m. Footprint overlaps count once, in order of buildings, streets,
        retained water, planting and other paving. Earthworks are measured separately.
      </p>
    </section>
  );
}

type Props = {
  site: Site;
  hidden: boolean;
  hide: () => void;
  select: (id: string) => void;
  close: (architecture: boolean) => void;
};
export default function TerrainInspection({ site, hidden, hide, select, close }: Props) {
  const params = useAssetParams('architecture', 'Cities');
  const [mode, setMode] = useState<TerrainMode>(
    () => option(terrainModes, params.get('layer')) ?? 'complete',
  );
  useAssetLink('architecture', { category: 'Cities', asset: site.id, layer: mode });
  return (
    <>
      {!hidden && (
        <header className="py-2">
          <div className="flex items-center gap-[1.2vw] pb-2 text-[.93em]">
            <label className="flex items-center gap-2">
              City
              <select
                aria-label="City"
                className={`${field} !mt-0`}
                value={site.id}
                onChange={(e) => {
                  select(e.target.value);
                  e.target.blur();
                }}
              >
                {sites
                  .filter((s) => s.category === 'Cities')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </label>
            <h2 className="font-bold uppercase tracking-widest text-[#ffd493]">
              Terrain &amp; Foundations
            </h2>
            <button type="button" className={`${button} ml-auto`} onClick={() => close(true)}>
              Architecture Breakdown
            </button>
            <button type="button" className={button} onClick={() => close(false)}>
              Return to city
            </button>
          </div>
          <fieldset aria-label="Survey layer" className="grid grid-cols-8 gap-1 text-[.92em]">
            {terrainModes.map((m) => (
              <button
                type="button"
                key={m}
                className={`${button} text-balance leading-tight`}
                data-layer={m}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {layers[m]}
              </button>
            ))}
          </fieldset>
        </header>
      )}
      <TerrainPreview key={site.id} site={site} mode={mode} hidden={hidden} hide={hide} />
    </>
  );
}

function TerrainPreview({
  site,
  mode,
  hidden,
  hide,
}: Pick<Props, 'site' | 'hidden' | 'hide'> & { mode: TerrainMode }) {
  const { body, city } = surveySite(site);
  const baseline = city.growth ?? defaultGrowth;
  const [draft, edit] = useState(baseline);
  const [run, apply] = useState(baseline);
  const [result, setResult] = useState<{ options: GrowthOptions; survey: Survey }>();
  const [error, setError] = useState('');
  const action = useRef<((a: ViewAction) => void) | null>(null);
  const pending = run !== result?.options && !error;
  const dirty =
    draft.pattern !== run.pattern ||
    draft.density !== run.density ||
    draft.stage !== run.stage ||
    draft.direction !== run.direction;
  useEffect(() => {
    // Let the pending state paint. A superseded or unmounted preview owns no job.
    const timer = window.setTimeout(() => {
      try {
        const survey = buildTerrainSurvey(body, city, run);
        setResult({ options: run, survey });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not prepare terrain');
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [body, city, run]);
  useEffect(() => () => result?.survey.dispose(), [result]);
  function generate(options: GrowthOptions) {
    setError('');
    edit(options);
    apply({ ...options });
  }
  return (
    <>
      <div className="flex min-h-0 flex-1 border-y border-[#466e71]">
        <div className="relative flex min-w-0 flex-1">
          {result && (
            <SurveyStage
              siteId={site.id}
              survey={result.survey}
              mode={mode}
              hidden={hidden}
              action={action}
            />
          )}
          {(pending || error) && (
            <p
              role={error ? 'alert' : 'status'}
              className="absolute inset-0 grid place-items-center bg-[#071720]/85 p-6 text-[#ffd493]"
            >
              {error || 'Surveying terrain…'}
            </p>
          )}
        </div>
        {!hidden && (
          <aside
            aria-label="Terrain & Foundations"
            aria-busy={!!pending}
            className="w-[clamp(298px,25vw,415px)] shrink-0 overflow-y-auto border-l border-[#466e71] bg-[#091d26] px-4 text-[clamp(11px,.87vw,14px)] text-[#d3e2dd] [@media(max-height:700px)]:leading-tight"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                generate(draft);
              }}
              className="space-y-3 py-3 [@media(max-height:700px)]:space-y-1 [@media(max-height:700px)]:py-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h3 className="uppercase tracking-widest text-[#ffc053]">Growth preview</h3>
                <span className="text-[.92em] text-[#9abfbc]">Seed {city.seed}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-[#b0d7d0] [@media(max-height:700px)]:gap-y-1">
                <label>
                  Pattern
                  <select
                    className={field}
                    value={draft.pattern}
                    onChange={(e) =>
                      edit({ ...draft, pattern: e.target.value as GrowthOptions['pattern'] })
                    }
                  >
                    <option value="local">Local</option>
                    <option value="grid">Grid</option>
                    <option value="branching">Branching</option>
                  </select>
                </label>
                <label>
                  Direction
                  <select
                    className={field}
                    value={draft.direction}
                    onChange={(e) =>
                      edit({ ...draft, direction: e.target.value as GrowthOptions['direction'] })
                    }
                  >
                    {(['balanced', 'north', 'east', 'south', 'west'] as const).map((d) => (
                      <option value={d} key={d}>
                        {d.charAt(0).toUpperCase() + d.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Growth stage
                  <select
                    className={field}
                    value={draft.stage}
                    onChange={(e) =>
                      edit({ ...draft, stage: Number(e.target.value) as GrowthOptions['stage'] })
                    }
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n} of 4
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Density{' '}
                  <span className="float-right text-[#ffdf9a]">
                    {Math.round(draft.density * 100)}%
                  </span>
                  <input
                    type="range"
                    aria-label="Density"
                    min={30}
                    max={100}
                    step={1}
                    value={Math.round(draft.density * 100)}
                    className="mt-1 block h-7 w-full cursor-pointer accent-[#ffc053] focus-visible:outline-2 focus-visible:outline-focus"
                    onChange={(e) => edit({ ...draft, density: Number(e.target.value) / 100 })}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  className={`${button} text-[#ffc053] border-[#bf8f4e]`}
                  type="submit"
                  disabled={!!pending}
                >
                  Regenerate
                </button>
                <button className={button} type="button" onClick={() => generate(baseline)}>
                  Reset growth
                </button>
              </div>
              <p aria-live="polite" className={dirty ? 'text-[#ffcf82]' : 'text-[#94b7b5]'}>
                {dirty ? 'Regenerate to apply your changes.' : 'Lab only · Main remains unchanged.'}
              </p>
            </form>
            {result?.survey.profiles && (
              <FormationPanel key={site.id} profile={result.survey.profiles} />
            )}
            {result && <SurveyMetrics metrics={result.survey.metrics} />}
          </aside>
        )}
      </div>
      {!hidden && (
        <footer className="flex items-center gap-[.6vw] py-2 text-[.9em]">
          <button type="button" className={button} onClick={() => action.current?.('oblique')}>
            Reset view
          </button>
          <button type="button" className={button} onClick={() => action.current?.('plan')}>
            Top view
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            className={button}
            onClick={() => action.current?.('out')}
          >
            −
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            className={button}
            onClick={() => action.current?.('in')}
          >
            +
          </button>
          <span className="ml-2 text-[#91bab4]" id="scene-instructions">
            Drag to orbit · Right drag to pan · Wheel to zoom
          </span>
          <button type="button" className={`${button} ml-auto`} onClick={hide}>
            I · Hide
          </button>
        </footer>
      )}
    </>
  );
}
