import { useEffect, useMemo, useState } from 'react';
import { Box3, Vector3 } from 'three';
import type { Scope } from '@/engine/realms/structureAreas';
import type { Site } from '@/engine/realms/structureSites';
import { UsageButton, useUsage } from '@/features/assets/UsagePanel';
import type { Filter } from './architectureMask';
import {
  type Metric,
  metrics,
  origins,
  type Placement,
  scoped,
  shares,
} from './architectureMetrics';
import { kits } from './registry';
import { sourceKey, type UsageTarget } from './structureUsage';

const colors = ['#79ebb0', '#ffae69', '#7dc6ff', '#b3bec6', '#facc76'];
const unit = { coverage: 'm³', instances: 'instances', triangles: 'triangles' };
const button =
  'border border-[#476567] px-2 py-1 hover:bg-[#24444a] text-[#c5e1df] cursor-pointer focus-visible:outline-2 focus-visible:outline-focus aria-pressed:bg-[#4b301c] aria-pressed:border-[#f5b169] aria-pressed:text-[#ffc483] disabled:opacity-40 disabled:cursor-default';
function families(items: Placement[]) {
  const count = new Set(items.map((p) => p.family)).size;
  return count === 1 ? '1 family' : `${count} families`;
}
const number = (n: number) => n.toLocaleString('en-US');
function percent(value: number, total: number) {
  const n = total ? (value / total) * 100 : 0;
  return n > 0 && n < 0.1 ? '<0.1%' : n > 99.9 && n < 100 ? '>99.9%' : `${n.toFixed(1)}%`;
}
function group(rows: Placement[], name: (p: Placement) => string) {
  const map = new Map<string, Placement[]>();
  for (const p of rows) {
    const key = name(p);
    if (!map.has(key)) map.set(key, []);
    map.get(key)?.push(p);
  }
  return Array.from(map);
}
function branches(rows: Placement[], depth: number): [string, Placement[]][] {
  if (!rows.length) return [];
  if (depth === 0)
    return group(rows, (p) =>
      p.kit ? `${p.kit.id} · ${kits.find((k) => k.id === p.kit?.id)?.name}` : p.family,
    );
  if (depth === 1 && rows[0]?.kit)
    return group(rows, (p) => {
      const kit = p.kit;
      return kit
        ? (kits.find((k) => k.id === kit.id)?.variants[kit.variant] ?? 'Unknown variant') +
            (kit.adapted ? ' · adapted' : '')
        : '';
    });
  if (depth === 1 || (depth === 2 && rows[0]?.kit))
    return rows.map((p) => [
      p.kit ? `${p.family} · ${p.id.split('#').at(-1)}` : (p.id.split('#').at(-1) ?? p.id),
      [p],
    ]);
  return [];
}

export type Choice = { label: string; ids: string[]; key: string; highlight?: string };
export function useInventory(site: Site, open: boolean, initial?: Placement[]) {
  const [cache, setCache] = useState<{ site: Site; data?: Placement[]; error?: string }>(() =>
    initial ? { site, data: initial } : { site },
  );
  const data = cache.site === site ? cache.data : undefined;
  useEffect(() => {
    if (!open || data) return;
    const w = new Worker(new URL('./architecture.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: { data: { rows?: Placement[]; error?: string } }) => {
      w.terminate();
      if (data.rows) {
        for (const row of data.rows) row.bounds = new Box3().copy(row.bounds);
        setCache({ site, data: data.rows });
      } else setCache({ site, error: data.error ?? 'No inventory' });
    };
    w.onerror = (e) => {
      w.terminate();
      setCache({ site, error: e.message || 'Worker unavailable' });
    };
    w.postMessage(site.id);
    return () => {
      w.onmessage = null;
      w.onerror = null;
      w.terminate();
    };
  }, [site, open, data]);
  return { data, error: cache.site === site ? cache.error : undefined };
}
type Props = {
  area: Scope;
  areas: Scope[];
  site: Site;
  metric: Metric;
  setMetric: (m: Metric) => void;
  inventory: ReturnType<typeof useInventory>;
  choice: Choice | null;
  choose: (choice: Choice | null) => void;
  filter: Filter | null;
  apply: (f: Filter | null) => void;
  locate: (item: Placement) => void;
  inspectKit: (target: Extract<UsageTarget, { type: 'kit' }>) => void;
  safe: boolean;
};
export function ArchitectureBreakdown({
  area,
  areas,
  site,
  metric,
  setMetric,
  inventory,
  choice,
  choose,
  filter,
  apply,
  locate,
  inspectKit,
  safe,
}: Props) {
  const { data, error } = inventory;
  const rows = useMemo(() => (data ? scoped(data, areas, area.id) : []), [data, areas, area.id]);
  const [expanded, setExpanded] = useState(
    () => new Set(choice?.key.split('|').map((_, i, a) => a.slice(0, i + 1).join('|'))),
  );
  const [detail, setDetail] = useState(!!choice);
  const groups = useMemo(() => origins.map((o) => rows.filter((p) => p.origin === o)), [rows]);
  const { total, missing } = shares(rows, metric);
  const selection = useMemo(() => {
    const ids = new Set(choice?.ids);
    return rows.filter((p) => ids.has(p.id));
  }, [choice, rows]);
  const item = selection.length === 1 ? selection[0] : undefined;
  const first = selection[0];
  const {
    catalogue: { records },
  } = useUsage();
  const kit = first?.kit;
  // Adapted installations can have a different family label from their kit part.
  const source =
    first && selection.every((p) => sourceKey(p) === sourceKey(first))
      ? records.get(sourceKey(first))?.kit
      : undefined;
  const planning =
    first?.file === 'rimeApron' && first.family === 'Insulated gallery'
      ? '21'
      : first?.file === 'rimeExterior' && first.family === 'Vaulted terminal'
        ? '18'
        : null;
  const select = (key: string, label: string, items: Placement[]) => {
    if (
      items.length === 1 &&
      items[0] &&
      label !== items[0].family &&
      !label.startsWith(`${items[0].family} · `)
    )
      label = `${items[0].family} · ${label}`;
    choose({ key, label, ids: items.map((p) => p.id) });
    setDetail(false);
    if (filter) apply({ ...filter, ids: new Set(items.map((p) => p.id)), name: label });
  };
  function row(
    key: string,
    name: string,
    items: Placement[],
    depth: number,
    color: string,
  ): React.ReactNode {
    const open = expanded.has(key),
      n = shares(items, metric);
    const value = n.missing === items.length && n.missing ? 'N/A' : number(n.total);
    const expandable =
      depth === 0 ||
      (depth === 1 && (items.length > 1 || !!items[0]?.kit)) ||
      (depth === 2 && !!items[0]?.kit);
    return (
      <div
        key={key}
        className="border-t border-[#253f45]"
        style={{ paddingLeft: depth ? '0.8em' : 0 }}
      >
        <div className={`flex items-stretch ${choice?.key === key ? 'bg-[#264449]' : ''}`}>
          {expandable && items.length ? (
            <button
              type="button"
              className="w-6 shrink-0 cursor-pointer hover:bg-[#38555c] focus-visible:outline-focus"
              aria-label={`Expand ${name}`}
              aria-expanded={open}
              onClick={() => {
                const next = new Set(expanded);
                if (open) next.delete(key);
                else next.add(key);
                setExpanded(next);
              }}
            >
              {open ? '▾' : '▸'}
            </button>
          ) : (
            <span className="w-6 shrink-0" />
          )}
          <button
            type="button"
            data-origin={depth === 0 ? name : undefined}
            data-value={n.total}
            data-missing={n.missing}
            data-family={depth === 1 ? name : undefined}
            data-placement={!expandable && items.length === 1 ? items[0]?.id : undefined}
            aria-pressed={choice?.key === key}
            disabled={!items.length}
            className="min-w-0 flex-1 py-1 pr-1 text-left hover:enabled:bg-white/5 enabled:cursor-pointer focus-visible:outline-focus"
            onClick={() => select(key, name, items)}
          >
            <span className="flex items-center justify-between gap-1">
              <span className="truncate" title={name} style={{ color }}>
                {depth === 0 ? '● ' : ''}
                {name}
              </span>
              <span>{value === 'N/A' ? '—' : percent(n.total, total)}</span>
            </span>
            <span className="flex justify-between gap-1 text-[.91em] text-[#9ebbbd]">
              <span>
                {metric === 'instances'
                  ? families(items)
                  : `${number(shares(items, 'instances').total)} placed`}
              </span>
              <span>
                {value}
                {n.missing && value !== 'N/A' ? '+' : ''} {unit[metric]}
              </span>
            </span>
          </button>
        </div>
        {open &&
          expandable &&
          branches(items, depth).map(([label, group]) =>
            row(`${key}|${label}`, label, group, depth + 1, color),
          )}
      </div>
    );
  }
  return (
    <aside
      aria-label="Architecture Breakdown"
      className="flex w-[clamp(310px,25vw,450px)] shrink-0 flex-col overflow-y-auto border-l border-[#507578] bg-[#081b22] px-3 py-2 text-[clamp(11px,.83vw,14px)] text-[#d3e2dd]"
    >
      <div className="flex items-center justify-between gap-1 text-[#ffce89]">
        <h2 className="truncate font-bold">{area.name}</h2>
        <span className="text-[.85em] tracking-wider">SCOPE</span>
      </div>
      <select
        aria-label="Measurement"
        value={metric}
        onChange={(e) => setMetric(e.target.value as Metric)}
        className="my-2 w-full border border-[#426369] bg-[#0f2a32] px-2 py-1.5 focus-visible:outline-focus"
      >
        {Object.entries(metrics).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
      {!data ? (
        <p role="status">{error ?? 'Measuring reference geometry…'}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-1">
            <strong data-total={total} className="text-[1.3em] text-[#fff1d2]">
              {metric === 'coverage' ? '≈ ' : ''}
              {number(total)} {unit[metric]}
            </strong>
            <span>
              {metric === 'instances'
                ? families(rows)
                : `${number(shares(rows, 'instances').total)} placed`}
            </span>
          </div>
          <div
            className="mt-2 mb-1 flex h-2.5 shrink-0 overflow-hidden bg-[#2b4449]"
            aria-hidden="true"
          >
            {groups.map((list, i) => (
              <div
                key={origins[i]}
                style={{
                  width: `${total ? (100 * shares(list, metric).total) / total : 0}%`,
                  background: colors[i],
                }}
              />
            ))}
          </div>
          <p className="mb-1 text-[#9bbabd]">
            {missing ? `Known subtotal · ${missing} unavailable. ` : ''}Shares of measured scope
          </p>
          <div className="min-h-28 flex-1 overflow-y-auto overscroll-contain">
            {groups.map((items, i) =>
              i === 4 && !items.length
                ? null
                : row(String(i), origins[i] ?? '', items, 0, colors[i] ?? 'white'),
            )}
            <details className="border-t border-[#446066] py-2 text-[#a6c5c6]">
              <summary className="cursor-pointer text-[#ffca86]">Method &amp; limits</summary>
              <p className="py-2">
                Estimated shell coverage samples transformed surfaces on a 1 m grid. A shared cell
                belongs to the first component. Thin trim can be overstated. Solid cores and empty
                interiors are excluded.
              </p>
              <p>
                One placement per named assembly or independent fixture. Full builder triangles
                count every placement once. Imported assets use LOD0. Missing geometry has no
                coverage estimate. Excludes actors, temporary equipment, visit-only mechanisms,
                landscaping, terrain and effects. The scene streams detail normally.
              </p>
              <p className="pt-2">
                A module counts only when the builder places its geometry. A zero can also mean
                another surface already owns those cells.
              </p>
              {site.id === 'rime' && (
                <p className="pt-2">
                  Rime uses planning data from 18 and 21. Its terminal and galleries have custom
                  meshes.
                </p>
              )}
            </details>
          </div>
          {choice && first ? (
            <div className="max-h-[48%] shrink-0 overflow-y-auto border-t border-[#6c8c8a] pt-2">
              <div className="flex justify-between gap-2">
                <strong className="truncate text-[#ffc78c]">{choice.label}</strong>
                <button
                  type="button"
                  aria-label="Clear selection"
                  className="cursor-pointer"
                  onClick={() => {
                    choose(null);
                    apply(null);
                  }}
                >
                  ✕
                </button>
              </div>
              {filter && (
                <button
                  type="button"
                  className="my-1 w-full cursor-pointer bg-[#393123] text-[#ffcf83]"
                  onClick={() => apply(null)}
                >
                  {filter.action} active · Restore
                </button>
              )}
              <div className="my-1 flex flex-wrap gap-1">
                {(['Highlight', 'Isolate', 'Hide'] as const).map((action) => (
                  <button
                    type="button"
                    key={action}
                    disabled={!safe}
                    aria-pressed={filter?.action === action}
                    className={button}
                    onClick={() => apply({ name: choice.label, ids: new Set(choice.ids), action })}
                  >
                    {action}
                  </button>
                ))}
                {item && <UsageButton item={sourceKey(item)} />}
                {item && (
                  <button type="button" className={button} onClick={() => locate(item)}>
                    Locate
                  </button>
                )}
                <button
                  type="button"
                  className={button}
                  aria-expanded={detail}
                  onClick={() => setDetail(!detail)}
                >
                  Inspect source
                </button>
              </div>
              {!safe && <p>Filters resume in exterior views. Locate leaves the walking visit.</p>}
              {detail && (
                <div className="break-words text-[#b8d5d5]">
                  <p>
                    {[...new Set(selection.map((p) => p.origin))].join(', ')} ·{' '}
                    {[...new Set(selection.map((p) => p.placement))].join(', ')} placement
                  </p>
                  <p>{[...new Set(selection.map((p) => p.file))].join(' · ')}</p>
                  {!item && (
                    <p>
                      {[
                        ...new Set(selection.map((p) => areas.find((a) => a.id === p.area)?.name)),
                      ].join(' · ')}
                    </p>
                  )}
                  {item && (
                    <>
                      <p>
                        {areas.find((s) => s.id === item.area)?.name} / {item.id}
                      </p>
                      <p>
                        Centre{' '}
                        {item.bounds
                          .getCenter(new Vector3())
                          .toArray()
                          .map((c) => c.toFixed(1))
                          .join(', ')}{' '}
                        m
                      </p>
                    </>
                  )}
                  {planning && item && (
                    <>
                      <p>Planning reference only · custom geometry</p>
                      <button
                        className={button}
                        type="button"
                        onClick={() => inspectKit({ type: 'kit', id: planning, variant: 0 })}
                      >
                        View Kit {planning} reference
                      </button>
                    </>
                  )}
                  {kit &&
                    selection.every(
                      (p) => p.kit?.id === kit.id && p.kit?.variant === kit.variant,
                    ) && (
                      <button
                        type="button"
                        className={button}
                        onClick={() => inspectKit({ type: 'kit', ...(source ?? kit) })}
                      >
                        Open Kit {kit.id}
                      </button>
                    )}
                </div>
              )}
            </div>
          ) : (
            <p className="border-t border-[#446066] pt-2 text-[#9bbabd]">
              Select a row to inspect. Use ▸ for placements.
            </p>
          )}
        </>
      )}
    </aside>
  );
}
