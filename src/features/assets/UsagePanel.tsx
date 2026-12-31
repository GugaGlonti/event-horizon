import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { characterStarts } from '@/engine/realms/characterLab';
import { sites } from '@/engine/realms/structureSites';
import { assemblies } from '@/features/structures/assemblies';
import { UsageSelection } from './assetLinks';
import {
  type AssetTarget,
  type Category,
  categories,
  matches,
  matchesSearch,
  total,
  type Usage,
  type UsageIndex,
  unit,
  uses,
} from './usage';

const button =
  'cursor-pointer border border-[#426565] px-2 py-1 text-[#acf1dd] hover:bg-[#163740] hover:text-white focus-visible:outline-2 focus-visible:outline-focus aria-pressed:border-[#ffc053] aria-pressed:text-[#ffc053] aria-pressed:bg-[#382410]/70';
const field =
  'min-w-0 bg-[#102a32] border-b border-[#598880] px-2 py-1.5 text-[#ffedcc] focus-visible:outline-2 focus-visible:outline-focus';
const muted = 'text-[#9bbfbd]';
const format = (n: number) => n.toLocaleString('en-US');
const UsageContext = createContext<{
  index: UsageIndex | undefined;
  open: (key: string) => void;
  error: string | undefined;
  retry: () => void;
  navigate: Go;
} | null>(null);

export function useUsage() {
  const state = useContext(UsageContext);
  if (!state) throw Error('Missing Asset Library');
  return state;
}
export function UsageButton({
  item,
  title,
  compact = false,
  tabIndex,
}: {
  item?: string;
  title?: string;
  compact?: boolean;
  tabIndex?: number;
}) {
  const state = useContext(UsageContext);
  if (!state) return null;
  const row = item ? state.index?.get(item) : undefined;
  const hint = row
    ? row.scenario
      ? `${row.label} · ${row.indirect} lab roles`
      : `${row.label} · ${format(uses(row))} ${unit(row)} in ${row.locations} locations · ${row.indirect} lab uses`
    : title;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      tabIndex={tabIndex}
      data-usage={item}
      title={hint}
      aria-label={item ? `Usage of ${hint ?? item}` : 'Search Assets'}
      className={
        item
          ? 'shrink-0 cursor-pointer whitespace-nowrap border border-[#396264] bg-[#0b242c] px-1.5 py-0.5 text-[.92em] text-[#ffce85] tabular-nums hover:border-[#ffc053] hover:text-white focus-visible:outline-2 focus-visible:outline-focus'
          : `${button} uppercase tracking-wider`
      }
      onClick={() => state.open(item ?? '')}
    >
      {item ? (
        row ? (
          <>
            {row.scenario ? 'Lab ' : row.assembly ? '↗ ' : '×'}
            {format(row.scenario ? row.indirect : uses(row))}
            {row.assembly && !compact && ' shared'}
            {!compact && row.kit && (
              <span className="text-[#9bc7bf]">
                {' '}
                · {row.locations} {row.locations === 1 ? 'site' : 'sites'}
              </span>
            )}
          </>
        ) : (
          '—'
        )
      ) : (
        'Search Assets'
      )}
    </button>
  );
}

export function UsageProvider({
  children,
  navigate,
}: {
  children: ReactNode;
  navigate: (target: AssetTarget) => void;
}) {
  const [selected, open] = useState(() =>
    new URLSearchParams(globalThis.location?.search).get('usage'),
  );
  const [data, setData] = useState<{ index?: UsageIndex; error?: string }>({});
  const loaded = !!(data.index || data.error);
  useEffect(() => {
    if (loaded) return;
    const worker = new Worker(new URL('../structures/usage.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      setData(data);
    };
    worker.onerror = (e) => {
      worker.terminate();
      setData({ error: e.message || 'Usage worker unavailable' });
    };
    worker.postMessage(null);
    return () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    };
  }, [loaded]);
  return (
    <UsageContext.Provider
      value={{ index: data.index, open, error: data.error, retry: () => setData({}), navigate }}
    >
      <UsageSelection.Provider value={selected}>{children}</UsageSelection.Provider>
      {selected !== null && (
        <UsageDialog
          initial={selected}
          {...data}
          close={() => open(null)}
          retry={() => setData({})}
          go={(target) => {
            open(null);
            navigate(target);
          }}
        />
      )}
    </UsageContext.Provider>
  );
}

const kinds = [
  'All assets',
  'Production models',
  ...categories,
  'Interiors',
  'Furniture & Props',
] as const;
type Filter = Category | 'All assets';
type Go = (target: AssetTarget) => void;
function UsageDialog({
  initial,
  index,
  error,
  close,
  retry,
  go,
}: {
  initial: string;
  index?: UsageIndex;
  error?: string;
  close: () => void;
  retry: () => void;
  go: Go;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Asset usage"
      className="m-auto h-[82svh] w-[min(94vw,1160px)] overflow-hidden border border-[#78b8ab] bg-[#06141c] p-0 text-[clamp(12px,.96vw,16px)] text-[#acf1dd] backdrop:bg-black/70"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={close}
    >
      <div className="flex h-full flex-col gap-3 p-[1.4vw]">
        <header className="flex items-center justify-between border-b border-[#426565] pb-2">
          <h2 className="tracking-[.16em] text-[#ffedcc] uppercase">Asset usage</h2>
          <button type="button" className={button} onClick={close}>
            Close · Esc
          </button>
        </header>
        {error ? (
          <div role="alert">
            Usage unavailable · {error}{' '}
            <button type="button" className={button} onClick={retry}>
              Retry
            </button>
          </div>
        ) : index ? (
          <UsageBrowser index={index} initial={initial} go={go} />
        ) : (
          <p role="status">Counting placements and assignments…</p>
        )}
      </div>
    </dialog>
  );
}

function UsageBrowser({ index, initial, go }: { index: UsageIndex; initial: string; go: Go }) {
  const [kind, setKind] = useState<Filter>(index.get(initial)?.kind ?? 'All assets');
  const { open: select } = useUsage();
  const [query, search] = useState('');
  const [unused, filter] = useState(false);
  const [order, sort] = useState('Most used');
  const all = [...index.values()].filter((r) => kind === 'All assets' || matches(r, kind));
  const term = query.trim().toLowerCase();
  const rows = all.filter(
    (r) => (!unused || !uses(r)) && (matchesSearch(r, term) || r.kind.toLowerCase().includes(term)),
  );
  rows.sort((a, b) =>
    order === 'Name'
      ? a.label.localeCompare(b.label)
      : order === 'Lab uses'
        ? b.indirect - a.indirect
        : order === 'Locations'
          ? b.locations - a.locations
          : order === 'Least used'
            ? uses(a) - uses(b)
            : uses(b) - uses(a),
  );
  const selected = rows.find((r) => r.key === initial) ?? rows[0];
  const list = useRef<HTMLDivElement>(null);
  const selectedIndex = selected ? rows.indexOf(selected) : -1;
  useEffect(() => {
    list.current?.children[selectedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);
  const assembly = kind === 'Assemblies';
  const library = !assembly;
  const mixed = kind === 'All assets' || kind === 'Walking Scenarios';
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Usage category"
          className={field}
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as Filter);
            search('');
            select('');
            filter(false);
            if (order === 'Lab uses') sort('Most used');
          }}
        >
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <input
          type="search"
          aria-label="Search usage"
          placeholder="Search usage"
          value={query}
          className={`${field} w-32 flex-1`}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Sort usage"
          className={field}
          value={order}
          onChange={(e) => sort(e.target.value)}
        >
          {['Most used', 'Least used', 'Locations', ...(library ? ['Lab uses'] : []), 'Name'].map(
            (k) => (
              <option key={k}>{k}</option>
            ),
          )}
        </select>
        <button
          type="button"
          className={button}
          aria-pressed={unused}
          onClick={() => filter(!unused)}
        >
          {assembly ? 'No shared parts' : 'Unused'}
        </button>
      </div>
      <div className="flex min-h-0 flex-1 gap-4">
        <section className="flex min-h-0 w-[52%] flex-col">
          <p className="pb-2 text-[#ffce85]">
            {mixed ? (
              <>
                {rows.length} shown / {all.length} entries
              </>
            ) : (
              <>
                {all.filter((r) => uses(r) > 0).length} / {all.length} {kind.toLowerCase()}{' '}
                {assembly ? 'share parts with Main' : 'used in Main'} · {rows.length} shown
              </>
            )}
          </p>
          <div className={`flex gap-2 border-y border-[#426565] py-1 text-right ${muted}`}>
            <span className="flex-1 text-left">{kind}</span>
            <span className="w-16">{assembly ? 'Shared' : 'Main'}</span>
            <span className="w-12">Sites</span>
            {library && <span className="w-12 pr-1">Lab</span>}
          </div>
          <div
            ref={list}
            className="min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin]"
          >
            {rows.map((r, i) => (
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-2 border-b border-[#254244] py-2 text-right tabular-nums hover:bg-[#12303b] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus aria-pressed:bg-[#382410] aria-pressed:text-[#ffc053]"
                key={r.key}
                data-placements={r.direct}
                tabIndex={r === selected ? 0 : -1}
                onKeyDown={(event) => {
                  const next =
                    event.key === 'ArrowDown'
                      ? i + 1
                      : event.key === 'ArrowUp'
                        ? i - 1
                        : event.key === 'Home'
                          ? 0
                          : event.key === 'End'
                            ? rows.length - 1
                            : -1;
                  const row = rows[next];
                  if (!row) return;
                  event.preventDefault();
                  select(row.key);
                  list.current?.querySelectorAll('button')[next]?.focus();
                }}
                aria-pressed={r === selected}
                onClick={() => select(r.key)}
              >
                <span className="min-w-0 flex-1 pl-1 text-left break-words">
                  {kind === 'All assets' && <small className="mr-2 text-[#91bab5]">{r.kind}</small>}
                  {r.label}
                </span>
                <span className="w-16">
                  {r.assembly && mixed ? '↗ ' : ''}
                  {format(uses(r))}
                </span>
                <span className="w-12">{r.locations}</span>
                {library && <span className="w-12 pr-1">{r.indirect}</span>}
              </button>
            ))}
            {!rows.length && (
              <p role="status" className="py-4">
                No matches
              </p>
            )}
          </div>
        </section>
        <section
          key={selected?.key}
          className="min-w-0 flex-1 overflow-y-auto overscroll-contain border-l border-[#426565] pl-4 [scrollbar-width:thin]"
        >
          {selected && <WhereUsed row={selected} go={go} />}
        </section>
      </div>
      <p className={`border-t border-[#426565] pt-2 text-[.92em] ${muted}`}>
        Main counts permanent placements and gameplay assignments. Sites count physical locations
        only. Lab tracks example references. ↗ shows shared parts of lab assemblies.
      </p>
    </>
  );
}

function WhereUsed({ row, go }: { row: Usage; go: Go }) {
  const { kit, assembly } = row;
  const { index } = useUsage();
  const scenario = row.scenario;
  if (scenario)
    return (
      <>
        <h3 className="text-[#ffedcc]">{row.label}</h3>
        <p className={muted}>
          {row.indirect} lab roles ·{' '}
          {scenario.target.type === 'stage' ? 'Selectable actors' : 'Authored start'}
        </p>
        <button type="button" className={`${button} my-2`} onClick={() => go(scenario.target)}>
          Start ↗
        </button>
        {scenario.roles.map((role) => {
          const actor = index?.get(role.key);
          const stage = actor?.stage;
          return (
            stage && (
              <button
                type="button"
                className={`${button} my-1 block w-full text-left`}
                key={role.name}
                onClick={() => go(stage)}
              >
                {role.name} · {actor.label} ↗
              </button>
            )
          );
        })}
      </>
    );
  return (
    <>
      <h3 className="mb-1 text-[#ffedcc]">{row.label}</h3>
      <p className="text-[#ffce85]">
        {format(uses(row))} {unit(row)} · {row.locations} {row.locations === 1 ? 'site' : 'sites'}
      </p>
      {row.production && (
        <button
          type="button"
          className={`${button} mt-2 mr-2`}
          onClick={() => row.production && go(row.production)}
        >
          3D Models ↗
        </button>
      )}
      {(row.stage || row.production) && (
        <>
          {row.stage && (
            <button
              type="button"
              className={`${button} mt-2`}
              onClick={() => row.stage && go(row.stage)}
            >
              Inspect ↗
            </button>
          )}
          <h4 className="mt-4 text-[#ffce85]">
            {row.direct} placements · {row.assignments?.length} gameplay assignments
          </h4>
          {row.assignments?.map((name) => (
            <p className="py-1" key={name}>
              {name}
            </p>
          ))}
          {row.stage &&
            row.placements.map((p) => {
              const site = sites.find((s) => s.id === p.site);
              if (!site) return null;
              const start = characterStarts.find(
                (s) =>
                  'parked' in s &&
                  s.parked &&
                  s.location.kind === 'berth' &&
                  s.location.station === site.station.id,
              );
              return (
                <div
                  key={p.site + p.id}
                  className="flex items-center justify-between border-t border-[#345458] py-2"
                >
                  {site.name} · {p.label}
                  {start && (
                    <button
                      className={button}
                      type="button"
                      onClick={() => go({ type: 'visit', id: start.id })}
                    >
                      Visit ↗
                    </button>
                  )}
                </div>
              );
            })}
          {!uses(row) && <p className={muted}>No Main assignments or placements.</p>}
          {!!row.examples?.length && (
            <details className="mt-4">
              <summary className="cursor-pointer text-[#ffce85]">
                Lab examples · {row.indirect}
              </summary>
              {row.examples?.map((e) => (
                <button
                  type="button"
                  className={`${button} mt-1`}
                  key={e.name}
                  onClick={() => go(e.target)}
                >
                  {e.name} ↗
                </button>
              ))}
            </details>
          )}
          {!!row.members?.length && (
            <h4 className="mt-4 text-[#ffce85]">
              {row.kind === 'Families' ? 'Models' : 'Rig and clips'}
            </h4>
          )}
          {row.members?.map((key) => {
            const r = index?.get(key);
            return (
              r?.stage && (
                <button
                  className={`${button} mt-1 flex w-full justify-between`}
                  type="button"
                  key={key}
                  onClick={() => r.stage && go(r.stage)}
                >
                  {r.label}
                  <span>×{uses(r)} ↗</span>
                </button>
              )
            );
          })}
        </>
      )}
      {assembly && (
        <p className={muted}>
          The complete layout is lab-only. Shared counts each Main placement of its parts once.
        </p>
      )}
      {kit && (
        <button
          type="button"
          className={`${button} mt-2`}
          onClick={() => go({ type: 'kit', ...kit })}
        >
          Open {kit.part ? 'part' : row.kind === 'Variants' ? 'variant' : 'kit'} ↗
        </button>
      )}
      {assembly && (
        <button
          type="button"
          className={`${button} mt-2`}
          onClick={() => go({ type: 'assembly', id: assembly, section: 0 })}
        >
          Open assembly ↗
        </button>
      )}
      {row.kind === 'Kits' && kit && index && (
        <details className="mt-3">
          <summary className="cursor-pointer text-[#ffce85]">Compare variants</summary>
          {[...index.values()]
            .filter((r) => r.kind === 'Variants' && r.kit?.id === kit.id)
            .map((r) => {
              const variant = r.kit;
              return (
                variant && (
                  <button
                    type="button"
                    className={`${button} mt-1 flex w-full justify-between text-left`}
                    key={r.key}
                    onClick={() => go({ type: 'kit', ...variant })}
                  >
                    {r.label}
                    <span>×{r.direct} ↗</span>
                  </button>
                )
              );
            })}
        </details>
      )}
      {!row.stage && (!row.production || row.direct > 0) && (
        <>
          <h4 className="mt-4 mb-1 tracking-wider text-[#9bc7bf] uppercase">
            {assembly ? 'Shared parts in Main' : 'Direct · Main'}
          </h4>
          {!row.direct && <p className={muted}>No permanent placements found.</p>}
          {sites.map((site) => {
            const places = row.placements.filter((p) => p.site === site.id);
            if (!places.length) return null;
            const highlight = (ids: string[]) => go({ type: 'site', site, ids, label: row.label });
            return (
              <details key={site.id} className="border-t border-[#345458] py-2">
                <summary className="cursor-pointer hover:text-white focus-visible:outline-focus">
                  {site.name} · {format(total(places))}{' '}
                  <span className={muted}>/ {site.category}</span>
                </summary>
                <SiteUses places={places} site={site} highlight={highlight} go={go} />
              </details>
            );
          })}
        </>
      )}
      {kit && (
        <>
          <h4 className="mt-4 mb-1 tracking-wider text-[#9bc7bf] uppercase">
            Indirect · Lab assemblies · {row.indirect}
          </h4>
          {!row.indirect && <p className={muted}>No assembly references.</p>}
          {row.references.map(({ assembly, section, count }) => (
            <button
              key={assembly + section}
              type="button"
              className={`${button} mb-1 block w-full text-left`}
              onClick={() => go({ type: 'assembly', id: assembly, section })}
            >
              {assemblies.find((a) => a.id === assembly)?.name} · §{section + 1} ×{count} ↗
            </button>
          ))}
        </>
      )}
    </>
  );
}

function SiteUses({
  site,
  places,
  highlight,
  go,
}: {
  site: (typeof sites)[number];
  places: Usage['placements'];
  highlight: (ids: string[]) => void;
  go: Go;
}) {
  const [limit, more] = useState(30);
  return (
    <>
      <button
        type="button"
        className={`${button} my-2`}
        onClick={() => highlight(places.map((p) => p.id))}
      >
        Highlight at {site.name} ↗
      </button>
      {places.slice(0, limit).map(({ id, label, port, count }) => (
        <div key={id} className="flex items-center justify-between gap-2 border-t border-[#1c393d]">
          <button
            type="button"
            className="min-w-0 cursor-pointer py-1.5 text-left break-words hover:text-white focus-visible:outline-focus"
            onClick={() => highlight([id])}
          >
            {label} {count > 1 && `×${count}`}{' '}
            <span className={muted}>{id.includes('#') ? id.split('#').at(-1) : id} ↗</span>
          </button>
          {port && (
            <button
              type="button"
              className={`${button} shrink-0`}
              onClick={() => go({ type: 'pad', site, port })}
            >
              Spot ↗
            </button>
          )}
        </div>
      ))}
      {places.length > limit && (
        <button type="button" className={button} onClick={() => more(limit + 30)}>
          Show more
        </button>
      )}
    </>
  );
}
