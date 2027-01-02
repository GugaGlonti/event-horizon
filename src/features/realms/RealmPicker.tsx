import { useLayoutEffect, useRef, useState } from 'react';
import { DeckBrand } from '@/components/ui/DeckBrand';
import { FullscreenButton } from '@/components/ui/Fullscreen';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { LaunchDestination } from './launchDestinations';
import { groups, launcherCards, launcherGroup, searchLauncher } from './launcherCards';
import { RealmArrow, RealmCard } from './RealmCard';
import { lastMainSystem, recentRealms } from './realmStorage';
import { useRealmScroll } from './useRealmScroll';
import './realmPicker.css';

const accents = {
  Play: '[--color-phosphor:#ffd36b] [--color-line:#896731] [--color-focus:#ffedb9]',
  'Test Realms': '[--color-phosphor:#e7a372] [--color-line:#805338] [--color-focus:#ffd5b5]',
  'Development Tools': '[--color-phosphor:#c9d8e9] [--color-line:#61768f] [--color-focus:#edf6ff]',
};

export interface PickerPosition {
  query: string;
  id: string;
  left: number;
}

export function RealmPicker({
  onSelect,
  error,
  restore,
}: {
  onSelect: (destination: LaunchDestination, position: PickerPosition) => void;
  error?: string | undefined;
  restore?: PickerPosition | undefined;
}) {
  const [query, setQuery] = useState(restore?.query ?? '');
  const [recent] = useState(recentRealms);
  const search = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const testsEnabled = import.meta.env.DEV;
  const cards = launcherCards(testsEnabled, lastMainSystem());
  const matching = searchLauncher(cards, query);
  const sections = groups
    .map((group) => ({
      group,
      entries: matching.filter((entry) => launcherGroup(entry.destination) === group),
    }))
    .filter(({ entries }) => entries.length);
  const tests = sections.find(({ group }) => group === 'Test Realms')?.entries.length ?? 0;
  const { grid, slider, view, step } = useRealmScroll(tests);
  const canScroll = tests > 1 && !(view.start && view.end);
  useLayoutEffect(() => {
    if (!restore) return;
    if (grid.current) grid.current.scrollLeft = restore.left;
    picker.current
      ?.querySelector<HTMLButtonElement>(`[data-launch-id="${restore.id}"]`)
      ?.focus({ preventScroll: true });
  }, [restore, grid]);
  const clear = () => {
    setQuery('');
    search.current?.focus();
  };
  return (
    <main
      aria-label="Realm selection"
      className="flex min-h-svh items-center deck-backdrop font-mono text-copy"
    >
      <div
        className={`mx-auto w-full min-w-0 px-[3vw] py-3 ${testsEnabled ? 'max-w-[116rem]' : 'max-w-4xl'}`}
      >
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-3">
          <div>
            <DeckBrand />
            <h1 className="mt-1 font-sans text-[clamp(2rem,3.5vw,3rem)] font-semibold leading-none tracking-tight">
              Select realm
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {testsEnabled && (
              <div className="flex h-10 items-center gap-2 border border-line bg-console px-3 text-phosphor-dim focus-within:border-phosphor">
                <svg
                  aria-hidden="true"
                  width="15"
                  height="15"
                  viewBox="0 0 16 16"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  fill="none"
                >
                  <circle cx="6.5" cy="6.5" r="5" />
                  <path d="m10.5 10.5 4 4" />
                </svg>
                <input
                  ref={search}
                  type="search"
                  aria-label="Search realms"
                  placeholder="Search realms and tools"
                  value={query}
                  onChange={(event) => {
                    if (grid.current) grid.current.scrollLeft = 0;
                    setQuery(event.target.value);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') clear();
                    if (event.key === 'ArrowDown' || event.key === 'Enter') {
                      event.preventDefault();
                      const first =
                        picker.current?.querySelector<HTMLButtonElement>('[data-launch-id]');
                      if (event.key === 'Enter' && matching.length === 1) first?.click();
                      else first?.focus();
                    }
                  }}
                  className="w-[clamp(13rem,18vw,22rem)] text-sm text-focus outline-none placeholder:text-phosphor-dim [&::-webkit-search-cancel-button]:hidden"
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={clear}
                    className="cursor-pointer text-xl text-phosphor focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    ×
                  </button>
                )}
              </div>
            )}
            <FullscreenButton />
          </div>
        </header>
        {error && (
          <p
            role="alert"
            className="mt-3 border border-instrument/60 bg-instrument/10 p-3 text-sm text-instrument"
          >
            {error}
          </p>
        )}
        <div ref={picker} className="mt-3 flex gap-[1.4vw] [@media(max-height:680px)]:mt-1">
          {sections.map(({ group, entries }) => {
            const practice = group === 'Test Realms';
            const columns = practice ? Math.min(4, entries.length) : testsEnabled ? 1 : 2;
            const rows = Math.ceil(entries.length / columns);
            return (
              <section
                key={group}
                aria-label={group}
                style={practice ? { maxWidth: `${columns * 25}rem` } : undefined}
                className={`min-w-0 ${accents[group]} ${practice ? '@container/tests flex-[3]' : testsEnabled ? 'min-w-[13rem] max-w-[25rem] flex-1' : 'flex-1'}`}
              >
                <div className="mb-2 flex h-9 items-center gap-3">
                  <h2 className="text-sm font-bold uppercase tracking-[.14em] text-phosphor">
                    {group}
                  </h2>
                  <span className="h-px grow bg-line/75" />
                  {practice && canScroll && (
                    <div className="flex gap-1">
                      <InstrumentButton
                        aria-label="Previous realm"
                        className="h-8 w-10"
                        disabled={view.start}
                        onClick={() => step(-1)}
                      >
                        <RealmArrow back />
                      </InstrumentButton>
                      <InstrumentButton
                        aria-label="Next realm"
                        className="h-8 w-10"
                        disabled={view.end}
                        onClick={() => step(1)}
                      >
                        <RealmArrow />
                      </InstrumentButton>
                    </div>
                  )}
                </div>
                <div
                  ref={practice ? grid : undefined}
                  data-full-grid={
                    (practice && columns === 4 && entries.length % columns === columns - 1) ||
                    undefined
                  }
                  className="relative grid @min-[46rem]/tests:data-full-grid:[&>button:last-child]:col-span-2 [--column:100%] @min-[23rem]/tests:[--column:calc(50%_-_0.375rem)] @min-[35rem]/tests:[--column:calc(33.333%_-_0.5rem)] @min-[46rem]/tests:[--column:calc(25%_-_0.5625rem)] h-[clamp(23.5rem,100svh-13.25rem,46rem)] [@media(max-height:680px)]:h-[clamp(23.5rem,100svh-12rem,30rem)] content-start gap-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  style={{
                    maxHeight: testsEnabled ? undefined : '23rem',
                    gridTemplateColumns: practice
                      ? `repeat(${columns}, minmax(var(--column), 1fr))`
                      : `repeat(${columns},minmax(0,1fr))`,
                    gridTemplateRows: `repeat(${testsEnabled ? Math.max(rows, practice ? 3 : 2) : 1},minmax(0,1fr))`,
                  }}
                >
                  {entries.map((entry) => (
                    <RealmCard
                      key={entry.id}
                      entry={entry}
                      compact={practice}
                      recent={
                        !!entry.realmId &&
                        entry.realmId !== 'performance' &&
                        recent.includes(entry.realmId)
                      }
                      onEnter={() =>
                        onSelect(entry.destination, {
                          query,
                          id: entry.id,
                          left: grid.current?.scrollLeft ?? 0,
                        })
                      }
                    />
                  ))}
                </div>
                {practice && (
                  <input
                    ref={slider}
                    type="range"
                    aria-label="Scroll through realms"
                    disabled={!canScroll}
                    onInput={(event) => {
                      if (grid.current) grid.current.scrollLeft = event.currentTarget.valueAsNumber;
                    }}
                    className="realm-scroll mt-1 h-5 w-full cursor-ew-resize appearance-none outline-focus disabled:invisible"
                  />
                )}
              </section>
            );
          })}
          {!matching.length && (
            <p
              role="status"
              className="flex h-[clamp(23.5rem,100svh-13.25rem,46rem)] [@media(max-height:680px)]:h-[clamp(23.5rem,100svh-12rem,30rem)] items-center text-phosphor-dim"
            >
              No realms or tools match this search.
            </p>
          )}
        </div>
        <span className="sr-only" aria-live="polite">
          {matching.length} destinations
        </span>
      </div>
    </main>
  );
}
