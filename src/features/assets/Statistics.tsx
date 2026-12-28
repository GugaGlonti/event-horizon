import { useEffect, useRef, useState } from 'react';
import { sites } from '@/engine/realms/structureSites';
import { AssetPreview } from './AssetPreview';
import { option, useAssetLink, useAssetParams } from './assetLinks';
import {
  type Metric,
  opportunity,
  percent,
  type Ranking,
  ranking,
  rankings,
  summarize,
} from './assetStatistics';
import { categoryButton } from './assetStyles';
import { useUsage } from './UsagePanel';
import {
  type Category,
  characterKinds,
  inspection,
  matches,
  productionKinds,
  type UsageIndex,
  uses,
} from './usage';

const sections = ['Overview', 'Rankings', 'Reuse Opportunities', 'Distribution'] as const;
type Section = (typeof sections)[number];
const groups: Category[] = [
  'Kits',
  'Variants',
  'Parts',
  'Interiors',
  'Furniture & Props',
  'Cities',
  'Space Stations',
  'Landing Spots',
  ...characterKinds,
  'Production models',
  ...productionKinds,
];
const siteName = (id: string) => sites.find((s) => s.id === id)?.name ?? id;
const button =
  'cursor-pointer px-2.5 py-1.5 border border-[#396264] hover:bg-[#153840] hover:border-[#88cabc] focus-visible:outline-2 focus-visible:outline-focus aria-pressed:bg-[#382410] aria-pressed:text-[#ffc053] aria-pressed:border-[#ba924e]';
const input =
  'min-w-0 bg-[#102a32] border-b border-[#598880] px-3 py-2 text-[#ffedcc] focus-visible:outline-2 focus-visible:outline-focus';
const dim = 'text-[#97bebb]';
const amber = 'text-[#ffce85]';
const format = (n: number) => n.toLocaleString('en-US');

export function Statistics({ active, onLeave }: { active: boolean; onLeave: () => void }) {
  const { index, error, retry } = useUsage();
  const params = useAssetParams('statistics');
  const [section, show] = useState<Section>(
    () => option(sections, params.get('section')) ?? 'Overview',
  );
  const [category, choose] = useState<Category>(
    () => option([...groups, 'Assemblies'] as const, params.get('category')) ?? 'Kits',
  );
  const [query, search] = useState('');
  const [order, sort] = useState<Ranking>(
    () => option(rankings, params.get('order')) ?? 'Most used',
  );
  const [systems, group] = useState(false);
  const [limit, more] = useState(40);
  useAssetLink('statistics', active ? { section, category, order } : null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !(event.target instanceof HTMLInputElement)) onLeave();
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [active, onLeave]);
  if (!active) return null;
  if (!index)
    return (
      <div className="p-8" role="status">
        {error ? (
          <>
            {error}{' '}
            <button type="button" className={button} onClick={retry}>
              Retry
            </button>
          </>
        ) : (
          'Counting placements and assignments…'
        )}
      </div>
    );
  function reset() {
    more(40);
    list.current?.scrollTo(0, 0);
  }
  function change(next: Section, kind = category, rank: Ranking = 'Most used') {
    show(next);
    choose(kind);
    sort(rank);
    search('');
    reset();
  }
  const distribution = section === 'Distribution';
  const reuse = section === 'Reuse Opportunities';
  const assembly = category === 'Assemblies';
  const all = [...index.values()].filter((r) => matches(r, category));
  const stats = summarize(all);
  const rows = ranking(index, category, order, query).filter(
    (m) => (!reuse || opportunity(m, siteName)) && (!distribution || uses(m.row)),
  );
  const columns = [...new Set(sites.map((s) => (systems ? s.system.name : s.name)))];
  if (all.some((r) => r.assignments?.length)) columns.unshift('Assignments');
  const max = Math.max(1, ...rows.map((m) => uses(m.row)));
  return (
    <main className="mx-auto flex h-full max-w-[1640px] flex-col gap-3 px-[2.4vw] pb-3 tabular-nums">
      <nav
        className="flex justify-center gap-[.6vw] border-b border-[#598880] py-1"
        aria-label="Statistics views"
      >
        {sections.map((s) => (
          <button
            type="button"
            className={categoryButton}
            aria-pressed={section === s}
            key={s}
            onClick={() => change(s)}
          >
            {s}
          </button>
        ))}
      </nav>
      {section === 'Overview' ? (
        <Overview index={index} change={change} />
      ) : (
        <>
          <div className="flex items-center gap-3">
            <select
              aria-label="Asset category"
              className={input}
              value={category}
              onChange={(e) => change(section, e.target.value as Category)}
            >
              {[...groups, 'Assemblies'].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <input
              type="search"
              aria-label="Search statistics"
              value={query}
              className={`${input} flex-1`}
              placeholder={`Search ${category.toLowerCase()}`}
              onChange={(e) => {
                search(e.target.value);
                reset();
              }}
            />
            {distribution && (
              <button
                type="button"
                className={button}
                aria-pressed={systems}
                onClick={() => group(!systems)}
              >
                Group by system
              </button>
            )}
            <select
              aria-label="Rank assets"
              className={input}
              value={order}
              onChange={(e) => {
                sort(e.target.value as Ranking);
                reset();
              }}
            >
              {rankings
                .filter(
                  (r) =>
                    (r !== 'Variant coverage' || category === 'Kits') &&
                    (!assembly || r !== 'Lab only') &&
                    (!distribution || !['Never used', 'Lab only'].includes(r)),
                )
                .map((r) => (
                  <option key={r}>{r}</option>
                ))}
            </select>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <span className={amber}>
              {rows.length} shown / {all.length} {category.toLowerCase()}
            </span>
            <span>
              {assembly ? 'Share parts with Main' : 'Utilization'} {stats.utilization} · Reuse{' '}
              {stats.reuse}
            </span>
            <span className={dim}>
              {assembly ? (
                'Shared parts only'
              ) : (
                <>
                  {stats.unused} unused · {stats.once} used once
                </>
              )}
            </span>
          </div>
          <div ref={list} className="min-h-0 flex-1 overflow-auto [scrollbar-width:thin]">
            <table className="w-full border-separate border-spacing-0 text-right">
              <thead
                className={`sticky top-0 z-10 bg-[#102932] text-[.9em] tracking-wider uppercase ${dim}`}
              >
                <tr>
                  <th className="p-2 text-left">Asset</th>
                  {distribution ? (
                    columns.map((name) => (
                      <th
                        key={name}
                        className="max-w-24 px-1 py-2 text-center text-[.85em] font-normal tracking-normal normal-case"
                      >
                        {name}
                      </th>
                    ))
                  ) : (
                    <>
                      {reuse ? <th className="text-left">Opportunity</th> : null}
                      <th className="px-2">
                        <button
                          type="button"
                          className="cursor-pointer hover:text-white"
                          onClick={() => {
                            sort(order === 'Most used' ? 'Least used' : 'Most used');
                            reset();
                          }}
                        >
                          {assembly ? 'Shared' : 'Main'} ↕
                        </button>
                      </th>
                      <th className="px-2">
                        <button
                          type="button"
                          className="cursor-pointer hover:text-white"
                          onClick={() => {
                            sort('Most widespread');
                            reset();
                          }}
                        >
                          Sites ↕
                        </button>
                      </th>
                      <th className="px-2">Lab</th>
                      <th className="px-2">
                        {order === 'Most concentrated'
                          ? 'Peak share'
                          : category === 'Kits'
                            ? 'Variants'
                            : category === 'Families'
                              ? 'Models'
                              : category === 'Characters'
                                ? 'Clips'
                                : 'Peak share'}
                      </th>
                      <th className="px-2">Actions</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limit).map((m) => (
                  <Result
                    key={m.row.key}
                    m={m}
                    max={max}
                    reuse={reuse}
                    peak={order === 'Most concentrated'}
                    columns={distribution ? columns : []}
                    systems={systems}
                    category={category}
                  />
                ))}
              </tbody>
            </table>
            {!rows.length && (
              <p className="py-8 text-center" role="status">
                {distribution
                  ? 'No Main placements or assignments for this selection.'
                  : 'No matches for this selection.'}
              </p>
            )}
            {limit < rows.length && (
              <button
                type="button"
                className={`${button} my-2 w-full`}
                onClick={() => more(limit + 40)}
              >
                Show more · {rows.length - limit} remaining
              </button>
            )}
          </div>
          <p className={`${dim} border-t border-[#396264] pt-2 text-[.92em]`}>
            {assembly
              ? 'Lab layouts count distinct Main placements of shared parts. The layouts themselves are examples.'
              : distribution
                ? 'Select a destination to highlight a structure. Assignment, system and crew counts open usage details.'
                : 'Main includes placements and gameplay assignments. Lab examples count separately. Peak share is the largest site’s share of placements.'}
          </p>
        </>
      )}
    </main>
  );
}

function Result({
  m,
  max,
  reuse,
  peak,
  columns,
  systems,
  category,
}: {
  m: Metric;
  max: number;
  reuse: boolean;
  peak: boolean;
  columns: string[];
  systems: boolean;
  category: Category;
}) {
  const { open, navigate } = useUsage();
  const { row, variants } = m;
  const target = inspection(row, category);
  function inspect() {
    if (target) navigate(target);
    else open(row.key);
  }
  const counts = columns.map((name) =>
    name === 'Assignments'
      ? (row.assignments?.length ?? 0)
      : sites.reduce(
          (sum, s) =>
            sum + ((systems ? s.system.name : s.name) === name ? (m.locations.get(s.id) ?? 0) : 0),
          0,
        ),
  );
  return (
    <tr className="hover:bg-[#0d2832] [&>td]:border-b [&>td]:border-[#234348] [&>td]:px-2 [&>td]:py-2">
      <td className="text-left">
        <button
          type="button"
          className="flex cursor-pointer items-center gap-3 text-left hover:text-white focus-visible:outline-focus"
          onClick={inspect}
        >
          <AssetPreview row={row} />
          {row.label}
        </button>
      </td>
      {columns.length ? (
        columns.map((col, i) => {
          const count = counts[i] ?? 0;
          return (
            <td key={col} className="!p-0.5">
              {count ? (
                <button
                  type="button"
                  className="h-10 w-full cursor-pointer text-center text-[#edfffc] hover:outline"
                  style={{
                    backgroundColor: `rgba(30,145,128,${0.18 + 0.7 * Math.sqrt(count / max)})`,
                  }}
                  aria-label={`${row.label} · ${col} · ${count}`}
                  title={`${row.label} · ${col} · ${count}`}
                  onClick={() => {
                    const site = sites.find((s) => s.name === col);
                    if (systems || row.stage || !site) return open(row.key);
                    const ids = row.placements.filter((p) => p.site === site.id).map((p) => p.id);
                    navigate({ type: 'site', site, ids, label: row.label });
                  }}
                >
                  {format(count)}
                </button>
              ) : (
                <span className="block text-center text-[#466464]">·</span>
              )}
            </td>
          );
        })
      ) : (
        <>
          {reuse && <td className={`max-w-64 text-left ${dim}`}>{opportunity(m, siteName)}</td>}
          <td className={`${amber} min-w-20`}>
            <button
              type="button"
              className="cursor-pointer hover:underline"
              aria-label={`Usage of ${row.label}`}
              onClick={() => open(row.key)}
            >
              {format(uses(row))}
            </button>
            <div className="mt-1 h-1 bg-[#19353c]">
              <div
                className="ml-auto h-full bg-[#ffc053]"
                style={{ width: `${(uses(row) / max) * 100}%` }}
              />
            </div>
          </td>
          <td>{row.locations}</td>
          <td>{row.indirect}</td>
          <td>
            {!peak &&
            (category === 'Kits' || category === 'Families' || category === 'Characters') &&
            variants.count
              ? `${variants.used} / ${variants.count}`
              : percent(m.peak, row.direct)}
          </td>
          <td className="whitespace-nowrap">
            <button type="button" className={button} onClick={inspect}>
              Inspect
            </button>{' '}
            <button type="button" className={button} onClick={() => open(row.key)}>
              Where used
            </button>
          </td>
        </>
      )}
    </tr>
  );
}

function Overview({
  index,
  change,
}: {
  index: UsageIndex;
  change: (s: Section, k: Category, r?: Ranking) => void;
}) {
  const rows = [...index.values()];
  const tiles = groups.map((category) => ({
    category,
    stats: summarize(rows.filter((r) => matches(r, category))),
  }));
  const examples: [Category, Ranking, string][] = [
    ['Kits', 'Variant coverage', 'Explore unused variants'],
    ['Characters', 'Never used', 'Cast a new character'],
    ['Furniture & Props', 'Used only once', 'Reuse a prop'],
    ['Animations', 'Never used', 'Try an unassigned clip'],
    ['Buildings', 'Never used', 'Place a production building'],
    ['Parts', 'Lab only', 'Bring a lab part into Main'],
  ];
  return (
    <div className="overflow-auto [scrollbar-width:thin]">
      <div className="mb-5 mt-2">
        <h2 className="text-[1.65em] text-[#ffedcc]">Asset utilization</h2>
        <p className={dim}>
          Compare categories separately. Interiors and furniture share kit records. Production
          models include the character roster.
        </p>
      </div>
      <div className="grid grid-cols-[minmax(0,1.9fr)_minmax(290px,1fr)] items-start gap-[3vw]">
        <section>
          <div
            className={
              'grid grid-cols-[1.2fr_1.7fr_1fr_.8fr_.8fr] border-y border-[#396264] py-2 text-right text-[.9em] tracking-wider uppercase ' +
              dim
            }
          >
            <span className="text-left">Category</span>
            <span>Utilization</span>
            <span>Used / All</span>
            <span>Reuse</span>
            <span>Unused</span>
          </div>
          {tiles.map(({ category, stats: s }) => (
            <button
              type="button"
              key={category}
              className="grid w-full cursor-pointer grid-cols-[1.2fr_1.7fr_1fr_.8fr_.8fr] items-center border-b border-[#254244] py-2.5 text-right hover:bg-[#10303b] focus-visible:outline-focus"
              onClick={() => change('Rankings', category)}
            >
              <span className="text-left">{category}</span>
              <span className="flex items-center gap-1">
                <span className="h-2 flex-1 bg-[#17373e]">
                  <span className="block h-full bg-[#69d8ba]" style={{ width: s.utilization }} />
                </span>
                <span className="w-12">{s.utilization}</span>
              </span>
              <span className={dim}>
                {s.used} / {s.used + s.unused}
              </span>
              <span>{s.reuse}</span>
              <span className={amber}>{s.unused} ↗</span>
            </button>
          ))}
        </section>
        <aside className="border-l border-[#396264] pl-[2vw]">
          <h3 className="mb-3 text-[1.1em] uppercase tracking-wider text-[#ffce85]">
            Reuse opportunities
          </h3>
          {examples.map(([category, rank, title]) => {
            const candidates = ranking(index, category, rank, '').filter((m) =>
              opportunity(m, siteName),
            );
            const first = candidates[0];
            return (
              first && (
                <button
                  type="button"
                  className="mb-2 flex w-full cursor-pointer items-center gap-3 border-b border-[#254244] py-2 text-left hover:bg-[#14333d] focus-visible:outline-focus"
                  key={category}
                  onClick={() => change('Reuse Opportunities', category, rank)}
                >
                  <AssetPreview row={first.row} />
                  <span className="min-w-0 flex-1">
                    {title}
                    <span className={`block truncate text-[.9em] ${dim}`}>{first.row.label}</span>
                  </span>
                  <span className={amber}>{candidates.length} ↗</span>
                </button>
              )
            );
          })}
        </aside>
      </div>
      <p className={`mt-4 border-t border-[#396264] pt-3 ${dim}`}>
        Utilization counts assets placed or assigned in Main. Reuse measures the share of those
        assets placed at two or more destinations. Lab examples are excluded.
      </p>
    </div>
  );
}
