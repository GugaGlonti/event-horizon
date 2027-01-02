import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { characterStarts } from '@/engine/realms/characterLab';
import { sites } from '@/engine/realms/structureSites';
import { assemblies } from '@/features/structures/assemblies';
import { type BrowserSelection, type ResultPosition, readBrowser } from './assetLinks';
import { type GameTest, gameTests } from './gameTests';
import type { inspectorResults } from './inspectorResults';
import {
  type AssetRecord,
  type buildCatalogue,
  type CatalogueFilter,
  type CatalogueOrder,
  catalogueFilters,
  catalogueOrders,
  type InstalledAsset,
  installationKey,
  searchCatalogue,
} from './searchCatalogue';
import { type AssetTarget, total, type Usage, type UsageIndex, unit, uses } from './usage';
import type { useUsageSurvey } from './useUsageSurvey';

const button =
  'cursor-pointer border border-[#426565] px-2 py-1 text-[#acf1dd] hover:bg-[#163740] hover:text-white focus-visible:outline-2 focus-visible:outline-focus aria-pressed:border-[#ffc053] aria-pressed:text-[#ffc053] aria-pressed:bg-[#382410]/70';
const field =
  'min-w-0 bg-[#102a32] border-b border-[#598880] px-2 py-1.5 text-[#ffedcc] focus-visible:outline-2 focus-visible:outline-focus';
const muted = 'text-[#9bbfbd]';
const format = (n: number) => n.toLocaleString('en-US');
const UsageContext = createContext<{
  catalogue: ReturnType<typeof buildCatalogue>;
  results: ReturnType<typeof inspectorResults>;
  choices: Map<string, number>;
  choose: (key: string, index: number) => void;
  play: (test: GameTest) => void;
  searches: Map<string, { query: string; grouped: boolean }>;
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

type BrowserProps = {
  selection: BrowserSelection;
  position: ResultPosition;
  update: (next: BrowserSelection, push?: boolean) => void;
  go: Go;
};

export function UsageProvider({
  children,
  survey,
  navigate,
  searches,
  choices,
  choose,
  play,
  modal,
  notice,
  position,
  change,
}: {
  children: ReactNode;
  survey: ReturnType<typeof useUsageSurvey>;
  navigate: Go;
  searches: Map<string, { query: string; grouped: boolean }>;
  choices: Map<string, number>;
  choose: (key: string, index: number) => void;
  play: (test: GameTest) => void;
  modal: BrowserSelection | null;
  notice: string;
  position: ResultPosition;
  change: (next: BrowserSelection | null, push?: boolean) => void;
}) {
  const {
    data: { catalogue, results, index },
    error,
    retry,
  } = survey;
  return (
    <UsageContext.Provider
      value={{
        catalogue,
        results,
        searches,
        choices,
        choose,
        play,
        index,
        open: (key) =>
          change(readBrowser(new URLSearchParams(), key, catalogue.records.get(key)?.kind), true),
        error,
        retry,
        navigate,
      }}
    >
      {children}
      {modal && (
        <UsageDialog
          notice={notice}
          selection={modal}
          position={position}
          update={change}
          close={() => change(null)}
          go={navigate}
        />
      )}
    </UsageContext.Provider>
  );
}

type Go = (target: AssetTarget) => void;
function UsageDialog({
  close,
  notice,
  ...browser
}: BrowserProps & { close: () => void; notice: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    if (browser.position.focus)
      el?.querySelector<HTMLButtonElement>('[data-asset-key][aria-pressed=true]')?.focus({
        preventScroll: true,
      });
    else el?.querySelector('input')?.focus();
    return () => el?.close();
  }, [browser.position]);
  return (
    <dialog
      ref={ref}
      aria-label="Asset usage"
      className="m-auto h-[82svh] w-[min(94vw,1160px)] overflow-hidden border border-[#78b8ab] bg-[#06141c] p-0 text-[clamp(12px,.96vw,16px)] text-[#acf1dd] backdrop:bg-black/70"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          close();
        }
      }}
      onCancel={close}
    >
      <div className="flex h-full flex-col gap-3 p-[1.4vw]">
        <header className="flex items-center justify-between border-b border-[#426565] pb-2">
          <h2 className="tracking-[.16em] text-[#ffedcc] uppercase">Search Assets</h2>
          <button type="button" className={button} onClick={close}>
            Close · Esc
          </button>
        </header>
        {notice && (
          <p role="status" className="text-instrument">
            {notice}
          </p>
        )}
        <UsageBrowser {...browser} />
      </div>
    </dialog>
  );
}

const pageSize = 60;
export function UsageBrowser({ selection, position, update, go }: BrowserProps) {
  const {
    index,
    catalogue: { records, installations },
    choices,
    play,
    error,
    retry,
  } = useUsage();
  const { key: initial, kind, query, unused, order } = selection;
  const input = useRef<HTMLInputElement>(null);
  const restoring = useRef(true);
  function patch(changes: Partial<BrowserSelection>, push = false) {
    update({ ...selection, ...changes }, push);
  }
  function select(key: string, push = false) {
    patch({ key }, push);
  }
  const { rows, all } = useMemo(
    () => searchCatalogue(records, kind, query, index ? order : 'Name', !!index && unused),
    [records, kind, query, index, order, unused],
  );
  const waiting = initial && !records.has(initial) && !index;
  const missing = initial && index && !records.has(initial);
  useEffect(() => {
    if (missing) update({ ...selection, key: '' });
  }, [missing, selection, update]);
  const selected = waiting ? undefined : (rows.find((r) => r.key === initial) ?? rows[0]);
  const list = useRef<HTMLDivElement>(null);
  const focusRow = useRef(false);
  const selectedIndex = selected ? rows.indexOf(selected) : -1;
  const offset = Math.max(0, Math.floor(selectedIndex / pageSize) * pageSize);
  useEffect(() => {
    if (restoring.current && !position.focus) input.current?.focus();
    if (waiting || (!index && unused)) return;
    const node = list.current;
    const row = node?.children[selectedIndex - offset];
    if (!node || !(row instanceof HTMLButtonElement) || row.dataset.assetKey !== selected?.key)
      return;
    if (restoring.current) {
      node.scrollTop = position.scroll;
      if (position.focus) row.focus({ preventScroll: true });
      restoring.current = false;
    }
    if (focusRow.current) row.focus();
    focusRow.current = false;
    if (initial) row.scrollIntoView({ block: 'nearest' });
  }, [initial, selected?.key, selectedIndex, offset, position, waiting, index, unused]);
  function inspect() {
    if (!selected) return;
    if (selected.scenario) {
      const test = gameTests(selected)[choices.get(selected.key) ?? 0];
      if (test) play(test);
      return;
    }
    const target =
      kind === 'Production models'
        ? selected.production
        : (selected.targets.find((t) => t.type === 'stage') ?? selected.targets[0]);
    if (target)
      go(
        target.type === 'kit' && (kind === 'Interiors' || kind === 'Furniture & Props')
          ? { ...target, catalogue: kind }
          : target,
      );
    else list.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
  }
  function move(next: number) {
    const row = rows[next];
    if (!row) return;
    if (row === selected) {
      list.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
      if (row.key === initial) return;
    } else focusRow.current = true;
    select(row.key);
  }
  function follow(key: string) {
    focusRow.current = true;
    update(readBrowser(new URLSearchParams(), key, records.get(key)?.kind), true);
  }
  const assembly = kind === 'Assemblies';
  const library = !assembly;
  const surveyOnly = !index && (kind === 'Areas' || kind === 'Sources');
  const mixed = kind === 'All assets' || kind === 'Walking Scenarios';
  return (
    <>
      {error ? (
        <div role="alert">
          Usage unavailable · {error}{' '}
          <button type="button" className={button} onClick={retry}>
            Retry
          </button>
        </div>
      ) : (
        !index && <p role="status">Counting placements and assignments…</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Usage category"
          className={field}
          value={kind}
          onChange={(e) => {
            patch({
              kind: e.target.value as CatalogueFilter,
              key: '',
              query: '',
              unused: false,
              order: order === 'Lab uses' ? 'Most used' : order,
            });
          }}
        >
          {catalogueFilters.map((k) => (
            <option key={k} value={k}>
              {k === 'Production models' ? '3D Models · Production models' : k}
            </option>
          ))}
        </select>
        <input
          ref={input}
          onFocus={() => {
            position.focus = false;
          }}
          type="search"
          aria-label="Search usage"
          placeholder="Name, ID, role or place"
          value={query}
          className={`${field} w-32 flex-1`}
          onChange={(e) => patch({ query: e.target.value, key: '' })}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && rows.length) {
              e.preventDefault();
              move(Math.max(selectedIndex, 0));
            }
            if (e.key === 'Enter') {
              e.preventDefault();
              inspect();
            }
            if (e.key === 'Escape' && query && !e.currentTarget.closest('dialog')) {
              e.preventDefault();
              patch({ query: '', key: '' });
            }
          }}
        />
        <select
          aria-label="Sort usage"
          className={`${field} disabled:opacity-60`}
          value={order}
          disabled={!index}
          onChange={(e) => patch({ order: e.target.value as CatalogueOrder })}
        >
          {catalogueOrders
            .filter((name) => library || name !== 'Lab uses')
            .map((k) => (
              <option key={k}>{k}</option>
            ))}
        </select>
        <button
          type="button"
          className={`${button} disabled:cursor-default disabled:opacity-60`}
          disabled={!index}
          aria-pressed={unused}
          onClick={() => patch({ unused: !unused, key: '' })}
        >
          {assembly ? 'No shared parts' : 'Unused'}
        </button>
      </div>
      <div className="flex min-h-0 flex-1 gap-4">
        <section className="flex min-h-0 w-[52%] flex-col">
          <p className="pb-2 text-[#ffce85]">
            {surveyOnly ? (
              <>{kind} require the placement survey.</>
            ) : mixed || !index ? (
              <>
                {rows.length} matching / {all.length} entries
              </>
            ) : (
              <>
                {all.filter((r) => r.usage && uses(r.usage) > 0).length} / {all.length}{' '}
                {kind.toLowerCase()} {assembly ? 'share parts with Main' : 'used in Main'} ·{' '}
                {rows.length} matching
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
            onScroll={(e) => {
              position.scroll = e.currentTarget.scrollTop;
            }}
            className="min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin]"
          >
            {rows.slice(offset, offset + pageSize).map((r, i) => (
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-2 border-b border-[#254244] py-2 text-right tabular-nums hover:bg-[#12303b] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus aria-pressed:bg-[#382410] aria-pressed:text-[#ffc053]"
                key={r.key}
                data-asset-key={r.key}
                onFocus={() => {
                  position.focus = true;
                }}
                data-placements={r.usage?.direct}
                tabIndex={r === (selected ?? rows[0]) ? 0 : -1}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    inspect();
                    return;
                  }
                  const next =
                    event.key === 'ArrowDown'
                      ? offset + i + 1
                      : event.key === 'ArrowUp'
                        ? offset + i - 1
                        : event.key === 'Home'
                          ? 0
                          : event.key === 'End'
                            ? rows.length - 1
                            : -1;
                  if (!rows[next]) return;
                  event.preventDefault();
                  move(next);
                }}
                aria-pressed={r === selected}
                onClick={() => select(r.key, true)}
              >
                <span className="min-w-0 flex-1 pl-1 text-left break-words">
                  {kind !== r.kind && <small className="mr-2 text-[#91bab5]">{r.kind}</small>}
                  {r.label}
                </span>
                <span className="w-16">
                  {r.assembly && mixed ? '↗ ' : ''}
                  {r.usage ? format(uses(r.usage)) : '—'}
                </span>
                <span className="w-12">{r.usage?.locations ?? '—'}</span>
                {library && <span className="w-12 pr-1">{r.usage?.indirect ?? '—'}</span>}
              </button>
            ))}
            {!rows.length && !surveyOnly && (
              <p role="status" className="py-4">
                No matches
              </p>
            )}
          </div>
          {rows.length > pageSize && (
            <div className="flex items-center justify-between border-t border-[#426565] pt-2">
              <button
                type="button"
                className={button}
                disabled={!offset}
                onClick={() => move(offset - pageSize)}
              >
                Previous
              </button>
              <span>
                {offset + 1}–{Math.min(rows.length, offset + pageSize)} of {rows.length}
              </span>
              <button
                type="button"
                className={button}
                disabled={offset + pageSize >= rows.length}
                onClick={() => move(offset + pageSize)}
              >
                Next
              </button>
            </div>
          )}
        </section>
        <section
          key={selected?.key}
          className="min-w-0 flex-1 overflow-y-auto overscroll-contain border-l border-[#426565] pl-4 [scrollbar-width:thin]"
        >
          {waiting && <p className={muted}>Placement details for {initial} require the survey.</p>}
          {selected && (
            <>
              <h3 className="mb-1 text-[#ffedcc]">{selected.label}</h3>
              <p className={`${muted} break-words`}>
                {selected.kind} · {selected.key}
              </p>
              <TestInGame item={selected} />
              <AssetActions item={selected} kind={kind} go={go} />
              {selected.parent && (
                <button
                  type="button"
                  className={`${button} mt-2`}
                  onClick={() => selected.parent && follow(selected.parent)}
                >
                  Parent · {records.get(selected.parent)?.label}
                </button>
              )}
              {selected.usage && (
                <WhereUsed
                  row={selected.usage}
                  go={go}
                  installations={installations}
                  follow={follow}
                />
              )}
            </>
          )}
        </section>
      </div>
      <p className={`border-t border-[#426565] pt-2 text-[.92em] ${muted}`}>
        Main counts permanent placements and gameplay assignments. Sites count physical locations
        only. Lab tracks example references. ↗ shows shared parts of lab assemblies.
      </p>
    </>
  );
}

const actionLabels = {
  stage: 'Inspect',
  production: '3D Models',
  assembly: 'Open assembly',
  pad: 'Open landing spot',
  site: 'Open site',
  visit: 'Start',
  kit: 'Open kit',
} satisfies Record<AssetTarget['type'], string>;

export function TestInGame({ item }: { item: AssetRecord | undefined }) {
  const { choices, choose, play } = useUsage();
  const tests = useMemo(() => (item ? gameTests(item) : []), [item]);

  if (!item) return null;
  const index = choices.get(item.key) ?? 0;
  const test = tests[index];
  if (!test) return null;
  return (
    <section className="my-2 space-y-1 border-y border-line py-2 text-xs">
      {tests.length > 1 ? (
        <select
          aria-label="Test destination"
          className={`${field} w-full`}
          value={index}
          onChange={(event) => choose(item.key, Number(event.target.value))}
        >
          {tests.map((entry, i) => (
            <option key={entry.name + entry.subject} value={i}>
              {entry.name} · {entry.subject}
            </option>
          ))}
        </select>
      ) : (
        <p>{test.name}</p>
      )}
      <p className="text-instrument">{test.subject} · Solo · Disposable</p>
      <button className={`${button} text-sm`} type="button" onClick={() => play(test)}>
        Test in Game
      </button>
    </section>
  );
}

function AssetActions({ item, kind, go }: { item: AssetRecord; kind: CatalogueFilter; go: Go }) {
  if (item.scenario) return null;
  return item.targets.map((target) => {
    let label: string = actionLabels[target.type];

    if (item.kind === 'Variants') label = 'Open variant';
    if (item.kind === 'Parts') label = 'Open part';
    return (
      <button
        key={target.type}
        type="button"
        className={`${button} my-2 mr-2`}
        onClick={() =>
          go(
            target.type === 'kit' && (kind === 'Interiors' || kind === 'Furniture & Props')
              ? { ...target, catalogue: kind }
              : target,
          )
        }
      >
        {label} ↗
      </button>
    );
  });
}

type SourceLinks = {
  installations: ReadonlyMap<string, InstalledAsset>;
  follow: (key: string) => void;
};

function WhereUsed({ row, go, ...links }: { row: Usage; go: Go } & SourceLinks) {
  const { kit, assembly } = row;
  const {
    index,
    catalogue: { records },
  } = useUsage();
  const scenario = row.scenario;
  if (scenario)
    return (
      <>
        <p className={muted}>
          {row.indirect} lab roles ·{' '}
          {scenario.target.type === 'stage' ? 'Selectable actors' : 'Authored start'}
        </p>
        {scenario.roles.map((role) => {
          const actor = records.get(role.key);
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
      <p className="text-[#ffce85]">
        {format(uses(row))} {unit(row)} · {row.locations} {row.locations === 1 ? 'site' : 'sites'}
      </p>
      {(row.stage || row.production) && (
        <>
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
                    <div className="text-right">
                      <p className={muted}>{start.name} · Flight pilot · fixed P-8 · Disposable</p>
                      <button
                        className={button}
                        type="button"
                        onClick={() => go({ type: 'visit', id: start.id })}
                      >
                        Visit ↗
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          {!uses(row) && <p className={muted}>No Main assignments or placements.</p>}
          {!!row.members?.length && (
            <h4 className="mt-4 text-[#ffce85]">
              {row.kind === 'Families' ? 'Models' : 'Rig and clips'}
            </h4>
          )}
          {row.members?.map((key) => {
            const r = records.get(key);
            return (
              r?.stage &&
              r.usage && (
                <button
                  className={`${button} mt-1 flex w-full justify-between`}
                  type="button"
                  key={key}
                  onClick={() => r.stage && go(r.stage)}
                >
                  {r.label}
                  <span>×{uses(r.usage)} ↗</span>
                </button>
              )
            );
          })}
        </>
      )}
      {!!row.examples?.length && (
        <details className="mt-4">
          <summary className="cursor-pointer text-[#ffce85]">
            Lab examples · {row.examples.length}
          </summary>
          {row.examples?.map((e) => (
            <button
              type="button"
              className={`${button} mt-1`}
              key={e.name}
              onClick={() => go(e.target)}
            >
              {e.name} ↗
              {e.target.type === 'visit' && (
                <span className="block text-xs text-instrument">
                  Flight pilot · fixed P-8 · Disposable
                </span>
              )}
              {e.target.type === 'stage' &&
                e.target.course &&
                e.target.course !== 'motion-review' && (
                  <span className="block text-xs text-instrument">On foot · Disposable</span>
                )}
            </button>
          ))}
        </details>
      )}
      {assembly && (
        <p className={muted}>
          The complete layout is lab-only. Shared counts each Main placement of its parts once.
        </p>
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
            return (
              <details key={site.id} className="border-t border-[#345458] py-2">
                <summary className="cursor-pointer hover:text-white focus-visible:outline-focus">
                  {site.name} · {format(total(places))}{' '}
                  <span className={muted}>/ {site.category}</span>
                </summary>
                <SiteUses {...links} current={row.key} places={places} site={site} go={go} />
              </details>
            );
          })}
        </>
      )}
      {kit && (
        <>
          <h4 className="mt-4 mb-1 tracking-wider text-[#9bc7bf] uppercase">
            Indirect · Lab assemblies · {total(row.references)}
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
  installations,
  follow,
  current,
  site,
  places,
  go,
}: {
  current: string;
  site: (typeof sites)[number];
  places: Usage['placements'];
  go: Go;
} & SourceLinks) {
  const [limit, more] = useState(30);
  return (
    <>
      <button
        type="button"
        className={`${button} my-2`}
        onClick={() => go({ type: 'site', site, highlight: current })}
      >
        Highlight at {site.name} ↗
      </button>
      {places.slice(0, limit).map((place) => {
        const { id, label, port, count } = place;
        const source = installations.get(installationKey(place))?.source;
        return (
          <div
            key={id}
            className="flex items-center justify-between gap-2 border-t border-[#1c393d]"
          >
            <button
              type="button"
              className="min-w-0 cursor-pointer py-1.5 text-left break-words hover:text-white focus-visible:outline-focus"
              onClick={() => go({ type: 'site', site, highlight: installationKey(place) })}
            >
              {label} {count > 1 && `×${count}`}{' '}
              <span className={muted}>{id.includes('#') ? id.split('#').at(-1) : id} ↗</span>
            </button>
            {source && source !== current && (
              <button type="button" className={button} onClick={() => follow(source)}>
                Source
              </button>
            )}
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
        );
      })}
      {places.length > limit && (
        <button type="button" className={button} onClick={() => more(limit + 30)}>
          Show more
        </button>
      )}
    </>
  );
}
