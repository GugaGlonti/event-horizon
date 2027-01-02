import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';

import { matchesAliases } from '@/features/assets/searchCatalogue';
import { UsageButton } from '@/features/assets/UsagePanel';

// Static views of the lab defaults. Browsing never builds an inactive scene.
const previews = import.meta.glob<string>('./previews/*.webp', {
  eager: true,
  import: 'default',
});

export function CatalogueToggle({
  open,
  toggle,
  children,
}: {
  open: boolean;
  toggle: () => void;
  children: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <button
        type="button"
        aria-label="Catalogue"
        aria-expanded={open}
        title={open ? 'Hide catalogue' : 'Show catalogue'}
        className="flex shrink-0 cursor-pointer items-center gap-2 border border-[#598880] px-2.5 py-1.5 tracking-wider uppercase hover:border-[#acf1dd] focus-visible:outline-2 focus-visible:outline-focus aria-expanded:bg-[#103036] aria-expanded:text-[#acf1dd]"
        onClick={(event) => {
          toggle();
          if (event.detail) event.currentTarget.blur();
        }}
      >
        <svg
          aria-hidden="true"
          width="17"
          height="14"
          viewBox="0 0 17 14"
          stroke="currentColor"
          fill="none"
        >
          <path d="M.5.5h16v13H.5zM6 .5v13" />
          <path d={open ? 'm12 4-3 3 3 3' : 'm10 4 3 3-3 3'} />
        </svg>
        <span className="max-[1100px]:hidden">Catalogue</span>
      </button>
      <span className="truncate tracking-wider text-[#ffedcc] uppercase" title={children}>
        {children}
      </span>
    </div>
  );
}

export function LabCatalogue({
  children,
  overlay = false,
}: {
  children: ReactNode;
  overlay?: boolean;
}) {
  return (
    <aside
      aria-label="Structure catalogue"
      className={`flex w-[clamp(210px,21vw,340px)] shrink-0 flex-col gap-3 border-r border-[#598880] pr-2.5 text-[clamp(12px,.97vw,16px)] ${overlay ? 'absolute top-17 bottom-16 left-0 z-10 bg-[#06141c]/95 p-2' : ''}`}
    >
      {children}
    </aside>
  );
}

interface Entry {
  id: string;
  name: string;
  detail?: string;
  group?: string;
  indent?: number;
  marker?: ReactNode;
  aliases?: readonly string[] | undefined;
  previewId?: string;
  usage?: string | undefined;
}

export function CatalogueList({
  label,
  entries,
  value,
  select,
  pictures,
  search,
  memory,
}: {
  label: string;
  entries: readonly Entry[];
  value: string;
  select: (id: string) => void;
  pictures?: boolean;
  search?: string;
  memory?: Map<string, { query: string; grouped: boolean }>;
}) {
  const scope = `${search}/${label}`;
  const [query, setQuery] = useState(() => memory?.get(scope)?.query ?? '');
  const [grouped, setGrouped] = useState(() => memory?.get(scope)?.grouped ?? false);
  useLayoutEffect(() => {
    memory?.set(scope, { query, grouped });
  }, [scope, memory, query, grouped]);
  const list = useRef<HTMLDivElement>(null);
  const term = query.trim().toLowerCase();
  const terms = term.split(/\s+/);
  const matches = term
    ? entries.filter(({ id, name, detail, aliases }) =>
        aliases
          ? matchesAliases(terms, [...aliases, name, detail ?? ''])
          : `${id} ${name} ${detail ?? ''}`.toLowerCase().includes(term),
      )
    : entries;
  const groups = grouped ? new Map<string, Entry[]>() : undefined;
  if (groups) {
    for (const entry of matches) {
      const name = entry.group ?? 'Other';
      const members = groups.get(name);
      if (members) members.push(entry);
      else groups.set(name, [entry]);
    }
  }
  const selectedIndex = matches.findIndex((entry) => entry.id === value);
  useLayoutEffect(() => {
    const target = list.current?.querySelector(
      selectedIndex < 0 ? 'button[value]' : 'button[value][aria-pressed="true"]',
    );
    if (grouped) {
      if (term) {
        for (const section of list.current?.querySelectorAll('details') ?? []) section.open = true;
      } else {
        const section = target?.closest('details');
        if (section) section.open = true;
      }
    }
    target?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, grouped, term]);

  function renderEntries(items: readonly Entry[]) {
    const tabStop = Math.max(
      0,
      items.findIndex((entry) => entry.id === value),
    );
    return items.map(({ id, name, detail, marker, usage, previewId, indent = 0 }, i) => {
      const image = pictures && previews[`./previews/${previewId ?? id}.webp`];
      return (
        <div key={id} className="flex items-center gap-1">
          <button
            type="button"
            value={id}
            data-inspector-key={usage}
            tabIndex={i === tabStop ? 0 : -1}
            aria-pressed={id === value}
            className="group flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 border-b border-b-[#36605d]/40 border-l-2 border-l-transparent px-2 py-2 text-left leading-tight text-[#c5e7df] hover:bg-[#103038] hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus aria-pressed:border-l-[#ffc053] aria-pressed:bg-[#382410]/70 aria-pressed:text-[#ffc053]"
            onClick={(event) => {
              if (event.detail) event.currentTarget.blur();
              if (id !== value) select(id);
            }}
            onKeyDown={(event) => {
              const keys: Record<string, number> = {
                ArrowDown: i + 1,
                ArrowUp: i - 1,
                Home: 0,
                End: items.length - 1,
              };
              const next = keys[event.key];
              if (next === undefined) return;
              event.preventDefault();
              event.stopPropagation();
              const section = event.currentTarget.closest('details') ?? list.current;
              section?.querySelectorAll<HTMLButtonElement>('button[value]')[next]?.focus();
            }}
          >
            {image && (
              <img
                alt=""
                src={image}
                loading="lazy"
                draggable={false}
                width="192"
                height="128"
                className="w-[32%] shrink-0 border border-[#355455] bg-[#06141c] group-aria-pressed:border-[#ba924e]"
              />
            )}
            {marker}
            <span className="min-w-0" style={{ paddingLeft: `${indent}em` }}>
              {!groups && detail && (
                <span className="mb-1 block text-[.85em] tracking-wider text-[#87b3ad] uppercase group-aria-pressed:text-[#ffce85]">
                  {detail}
                </span>
              )}
              {indent > 0 && <span aria-hidden="true">↳ </span>}
              {name}
            </span>
          </button>
          {usage && (
            <UsageButton item={usage} title={name} compact tabIndex={i === tabStop ? 0 : -1} />
          )}
        </div>
      );
    });
  }

  return (
    <section
      aria-label={label}
      className={`flex min-h-0 flex-col ${pictures ? 'flex-1' : 'max-h-[57%]'}`}
    >
      <h2 className="flex items-center justify-between gap-1 py-1.5 tracking-[.14em] text-[#9bc7bf] uppercase">
        {label}
        <span className="text-[#ffce85]">
          {term && `${matches.length} / `}
          {entries.length}
        </span>
      </h2>
      {search && (
        <label className="mb-2 flex items-center gap-2 border-b border-[#598880] bg-[#0c242d] px-2.5 focus-within:outline-2 focus-within:outline-focus">
          <svg
            aria-hidden="true"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            stroke="currentColor"
            fill="none"
            strokeWidth="1.5"
          >
            <circle cx="6.5" cy="6.5" r="5" />
            <path d="m10 10 5 5" />
          </svg>
          <input
            type="search"
            aria-label={search}
            placeholder={search}
            value={query}
            className="min-w-0 flex-1 py-2 text-[#ffedcc] outline-none placeholder:text-[#86aba6]"
            onChange={(e) => setQuery(e.currentTarget.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') {
                e.preventDefault();
                if (query) setQuery('');
                else e.currentTarget.blur();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                const first = list.current?.querySelector<HTMLElement>(
                  grouped ? 'details[open] button[value]' : 'button[value]',
                );
                (first ?? list.current?.querySelector('summary'))?.focus();
              } else if (e.key === 'Enter' && matches[0]) {
                e.preventDefault();
                if (matches[0].id !== value) select(matches[0].id);
                e.currentTarget.blur();
              }
            }}
          />
        </label>
      )}
      {entries.some((entry) => entry.group) && (
        <label className="mb-2 flex cursor-pointer items-center gap-2 px-2 py-1 text-phosphor hover:text-white">
          <input
            type="checkbox"
            checked={grouped}
            onChange={(event) => setGrouped(event.currentTarget.checked)}
            className="size-4 cursor-pointer accent-[#ffc053] focus-visible:outline-2 focus-visible:outline-focus"
          />
          Group by type
        </label>
      )}
      <div
        ref={list}
        className="min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin] [scrollbar-color:#426b6a_transparent] has-[details]:scroll-pt-10"
      >
        {matches.length === 0 && (
          <p role="status" className="py-3 text-[#ffce85]">
            No matches
          </p>
        )}
        {groups
          ? Array.from(groups, ([name, members]) => (
              <details key={name}>
                <summary className="sticky top-0 z-10 cursor-pointer border-b border-line bg-console px-2 py-2 tracking-wider text-phosphor uppercase hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
                  {name}
                  <span className="float-right text-instrument">{members.length}</span>
                </summary>
                {renderEntries(members)}
              </details>
            ))
          : renderEntries(matches)}
      </div>
    </section>
  );
}
