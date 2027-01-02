import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PortraitName } from '@/features/fleet/Portrait';
import type { ExplorationSession } from '../ExplorationSession';
import { type MapDestination, mapDestinations, searchDestinations } from '../mapContacts';
import { CapitalName } from './CapitalName';
import { DestinationWeather } from './WeatherIndicators';

const initialRows = 12;

export function MapSearch({
  exploration,
  query,
  setQuery,
  onSelect,
  returnFocus,
}: {
  exploration: ExplorationSession;
  query: string;
  setQuery: (query: string) => void;
  onSelect: (destination: MapDestination) => void;
  returnFocus: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const option = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const { systems, world } = exploration;
  const systemsById = useMemo(
    () => new Map([...systems, world.definition].map((s) => [s.id, s])),
    [systems, world.definition],
  );
  const galaxy = exploration.canOpenMap('galaxy');
  const open = !!query.trim();
  const entries = useMemo(
    () => (open ? mapDestinations(systems, world.definition, galaxy) : []),
    [open, systems, world.definition, galaxy],
  );
  const results = useMemo(() => searchDestinations(entries, query), [entries, query]);
  const active = results[index];
  // Debounce only offscreen rows. Keyboard selection always uses the current query.
  const rows = expanded || index >= initialRows ? results : results.slice(0, initialRows);
  useEffect(() => {
    if (results.length <= initialRows) return;
    const timer = window.setTimeout(() => setExpanded(true), 150);
    return () => window.clearTimeout(timer);
  }, [results]);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (
        event.key !== '/' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.target === input.current && input.current?.value)
      )
        return;
      event.preventDefault();
      input.current?.focus();
    }
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  useLayoutEffect(() => {
    if (active) option.current?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function choose(destination: MapDestination) {
    onSelect(destination);
    returnFocus();
  }

  return (
    <div className="relative z-30 w-full">
      <div className="flex h-10 items-center gap-3 rounded-sm border border-line bg-console px-3 text-phosphor-dim focus-within:border-phosphor focus-within:text-phosphor">
        <svg
          aria-hidden="true"
          className="size-4 shrink-0"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <circle cx="8" cy="8" r="5.5" />
          <path d="m12 12 6 6" />
        </svg>
        <input
          ref={input}
          role="combobox"
          aria-label="Search destinations"
          aria-keyshortcuts="/"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? 'map-results' : undefined}
          aria-activedescendant={active ? `map-result-${index}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search destinations or crew"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
            setExpanded(false);
          }}
          onBlur={() => setQuery('')}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey)
              return;
            if (event.key === 'Escape' && query) {
              event.preventDefault();
              returnFocus();
            } else if (event.key === 'Enter') {
              event.preventDefault();
              if (active && !event.repeat && !event.shiftKey) choose(active);
            } else if (active && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
              event.preventDefault();
              const step = event.key === 'ArrowDown' ? 1 : -1;
              setIndex((index + step + results.length) % results.length);
            }
          }}
          className="min-w-0 flex-1 font-sans text-sm text-copy outline-none placeholder:text-phosphor-dim"
        />
        <kbd className="border border-line px-1 text-xs">{open ? 'Esc' : '/'}</kbd>
      </div>
      {open && (
        <div className="absolute top-full left-0 mt-1 w-[max(100%,min(65vw,46rem))] border border-line bg-console shadow-[0_12px_30px_#000b]">
          <div
            role="listbox"
            tabIndex={-1}
            aria-label="Destinations"
            id="map-results"
            className="max-h-[min(45svh,27rem)] overflow-y-auto overscroll-contain"
          >
            {rows.map((result, i) => {
              const system = systemsById.get(result.systemId);
              return (
                <button
                  type="button"
                  role="option"
                  key={`${result.systemId}:${result.contactId}:${result.crew ?? ''}`}
                  id={`map-result-${i}`}
                  ref={i === index ? option : null}
                  aria-selected={i === index}
                  aria-posinset={i + 1}
                  aria-setsize={results.length}
                  tabIndex={-1}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(result)}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,.9fr)_minmax(12rem,1.3fr)] items-center gap-3 w-full cursor-pointer border-l-2 border-transparent px-3 py-2 text-left uppercase hover:bg-phosphor/10 aria-selected:border-phosphor aria-selected:bg-phosphor/10 aria-selected:text-phosphor"
                >
                  <span className="block text-sm">
                    {result.crew ? (
                      <PortraitName face={result.crew} size={24}>
                        {result.name}
                      </PortraitName>
                    ) : result.capital ? (
                      <CapitalName name={result.name} />
                    ) : (
                      result.name
                    )}
                  </span>
                  <span className="text-xs text-phosphor-dim">{result.path}</span>
                  <span className="grid min-w-0 justify-items-end text-right text-xs text-phosphor-dim">
                    <span>{result.label}</span>
                    {system && result.contactId && (
                      <DestinationWeather system={system} id={result.contactId} />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <div
            role="status"
            className="flex justify-between border-t border-line px-3 py-2 text-xs text-phosphor-dim"
          >
            {active ? (
              <>
                <span>
                  {results.length} {results.length === 1 ? 'match' : 'matches'}
                </span>
                <span>↑ ↓ Navigate · Enter Select</span>
              </>
            ) : (
              'No destinations found'
            )}
          </div>
        </div>
      )}
    </div>
  );
}
