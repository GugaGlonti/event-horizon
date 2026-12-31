import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { MapView } from '@/stores/explorationStore';

export type Chart = MapView | 'planet';

export interface ChartLayout {
  expanded: Chart | null;
  show: (chart: Chart | null) => void;
}

const labels = {
  galaxy: ['Galaxy', 'Galaxy chart'],
  local: ['Local system', 'Local system chart'],
  planet: ['Planet', 'Planet survey'],
} as const;

export const chartInspector =
  'flex min-h-0 flex-col group-data-[expanded]/chart:col-start-2 group-data-[expanded]/chart:row-start-1 group-data-[expanded]/chart:row-span-3 group-data-[expanded]/chart:border-l group-data-[expanded]/chart:border-line/60 group-data-[expanded]/chart:pl-[1.7vw]';

export function MapPanel({
  chart,
  layout,
  name,
  detail,
  children,
  empty = false,
}: {
  chart: Chart;
  layout: ChartLayout;
  name: string;
  detail: ReactNode;
  children: ReactNode;
  empty?: boolean;
}) {
  const [label, region] = labels[chart];
  const expanded = layout.expanded === chart;
  const action = expanded ? 'Restore overview' : `Expand ${label}`;
  return (
    <section
      aria-label={region}
      hidden={!!layout.expanded && !expanded}
      data-expanded={expanded || undefined}
      className={`group/chart grid ${
        expanded
          ? 'h-full min-h-[350px] min-w-[690px] grid-cols-[minmax(0,1fr)_clamp(17rem,31%,27rem)] grid-rows-[auto_minmax(215px,1fr)_auto] gap-x-[1.7vw] px-[2vw] py-[clamp(10px,2vh,24px)]'
          : 'row-span-4 min-w-0 grid-rows-subgrid border-line/60 px-[1.2vw] not-last:border-r'
      }`}
    >
      <header className="mb-2 flex items-center justify-between gap-2">
        <h3 className="min-w-0 shrink-0 leading-tight">
          <span className="block font-mono text-xs uppercase tracking-[.16em] text-phosphor">
            {label}
          </span>
          <span
            aria-live="polite"
            className={`block font-sans font-semibold tracking-tight text-copy ${expanded ? 'text-2xl xl:text-3xl' : 'text-base xl:text-xl'}`}
          >
            {name}
          </span>
        </h3>
        <span className="ml-auto min-w-0 max-w-[43%] text-right text-balance leading-tight text-xs text-phosphor-dim max-xl:text-[11px]">
          {detail}
        </span>
        {!empty && (
          <button
            type="button"
            aria-label={action}
            title={action}
            aria-expanded={expanded}
            onClick={() => layout.show(expanded ? null : chart)}
            className="grid size-7 xl:size-8 shrink-0 cursor-pointer place-items-center rounded-sm border border-line/70 text-phosphor hover:border-phosphor hover:bg-phosphor/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Icon name={expanded ? 'collapse' : 'expand'} />
          </button>
        )}
      </header>
      {children}
    </section>
  );
}
