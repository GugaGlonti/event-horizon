import {
  createRef,
  memo,
  type Ref,
  type RefObject,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { type NavigationMarker, PLANET_MARKER_SIZE } from '@/features/exploration/planetMarkers';
import { GAME_CONFIG } from '@/features/flight/config';

type MarkerDistances = readonly { id: string; distance: number }[];

export interface NavigationMarkerView {
  hide(): void;
  getInstrumentInset(): number;
  present(
    markers: readonly Readonly<NavigationMarker>[],
    distances: MarkerDistances,
    viewport: { readonly width: number; readonly height: number },
  ): void;
}

const corners = [
  'top-0 left-0 border-t-2 border-l-2',
  'top-0 right-0 border-t-2 border-r-2',
  'bottom-0 right-0 border-b-2 border-r-2',
  'bottom-0 left-0 border-b-2 border-l-2',
];

const labelPlacement =
  'group-data-[edge=none]:top-(--marker-label-top) group-data-[edge=none]:bottom-(--marker-label-bottom) group-data-[edge=none]:translate-x-[calc(-50%_+_var(--marker-label-shift))] ' +
  'group-data-[edge=top]:top-5 group-data-[edge=top]:-translate-x-1/2 ' +
  'group-data-[edge=bottom]:bottom-5 group-data-[edge=bottom]:-translate-x-1/2 ' +
  'group-data-[edge=left]:left-5 group-data-[edge=left]:-translate-y-1/2 group-data-[edge=left]:text-left ' +
  'group-data-[edge=right]:right-5 group-data-[edge=right]:-translate-y-1/2 group-data-[edge=right]:text-right';

export const NavigationMarkers = memo(function NavigationMarkers({
  ref,
  instruments,
}: {
  ref: Ref<NavigationMarkerView>;
  instruments: RefObject<HTMLDivElement | null>;
}) {
  const layer = useRef<HTMLUListElement>(null);
  const instrumentInset = useRef(0);
  useLayoutEffect(() => {
    const panel = instruments.current;
    const deck = panel?.parentElement;
    if (!panel || !deck) return;
    const measure = () => {
      instrumentInset.current = deck.clientHeight - panel.offsetTop;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    observer.observe(deck);
    return () => observer.disconnect();
  }, [instruments]);
  const [slots] = useState(() =>
    Array.from({ length: GAME_CONFIG.planetMarkers.limit + 2 }, (_, index) => ({
      index,
      node: createRef<HTMLLIElement>(),
      symbol: createRef<HTMLSpanElement>(),
      arrow: createRef<SVGSVGElement>(),
      name: createRef<HTMLSpanElement>(),
      distance: createRef<HTMLSpanElement>(),
    })),
  );

  useImperativeHandle(ref, () => {
    let lastDistances: MarkerDistances | undefined;
    let lastSelectedId: string | null = null;
    let lockAnimation: Animation | undefined;
    return {
      hide() {
        layer.current?.toggleAttribute('hidden', true);
      },
      getInstrumentInset() {
        return instrumentInset.current;
      },
      present(markers, distances, viewport) {
        layer.current?.toggleAttribute('hidden', !markers.length);
        let selectedId: string | null = null;
        let selectedSymbol: HTMLSpanElement | null = null;
        for (const { index, node, symbol, arrow, name, distance } of slots) {
          const element = node.current;
          if (!element) continue;
          const marker = markers[index];
          element.toggleAttribute('hidden', !marker);
          if (!marker) {
            element.removeAttribute('data-contact');
            continue;
          }

          element.style.transform = `translate3d(${marker.x}px, ${marker.y}px, 0)`;
          if (marker.edge && arrow.current)
            arrow.current.style.transform = `rotate(${marker.angle}deg)`;
          const edge = marker.edge ?? 'none';
          if (element.dataset.edge !== edge) element.dataset.edge = edge;
          if (!marker.edge) {
            const labelMargin = PLANET_MARKER_SIZE.width / 2 + 8;
            const labelX = Math.max(labelMargin, Math.min(viewport.width - labelMargin, marker.x));
            const showAbove = marker.y + 72 > viewport.height - instrumentInset.current;
            element.style.setProperty('--marker-label-shift', `${labelX - marker.x}px`);
            element.style.setProperty('--marker-label-top', showAbove ? 'auto' : '40px');
            element.style.setProperty('--marker-label-bottom', showAbove ? '40px' : 'auto');
          }
          const roleChanged = element.dataset.role !== marker.role;
          if (roleChanged) element.dataset.role = marker.role;
          if (marker.role === 'selected') {
            selectedId = marker.id;
            selectedSymbol = symbol.current;
          }
          const aftChanged = element.hasAttribute('data-behind') !== marker.behind;
          element.toggleAttribute('data-behind', marker.behind);
          const newContact = element.dataset.contact !== marker.id;
          const updateDistance = newContact || lastDistances !== distances;
          if (updateDistance) {
            element.dataset.contact = marker.id;
            if (name.current && name.current.textContent !== marker.name)
              name.current.textContent = marker.name;
            const metres = distances.find(({ id }) => id === marker.id)?.distance;
            const range = formatDistance(metres ?? marker.surfaceDistance);
            if (distance.current && distance.current.textContent !== range)
              distance.current.textContent = range;
          }
          if (updateDistance || aftChanged || roleChanged) {
            const label = `${marker.name}, ${distance.current?.textContent}${marker.behind ? ', behind you' : ''}${marker.role === 'selected' ? ', navigation target locked' : marker.role === 'suggested' ? ', Tab to select' : ''}`;
            if (element.ariaLabel !== label) element.ariaLabel = label;
          }
        }
        lastDistances = distances;
        if (selectedId !== lastSelectedId) {
          lastSelectedId = selectedId;
          lockAnimation?.cancel();
          lockAnimation = undefined;
          if (selectedSymbol && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            lockAnimation = selectedSymbol.animate([{ scale: '1.35' }, { scale: '1' }], {
              duration: 240,
              easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
            });
          }
        }
      },
    };
  }, [slots]);

  return (
    <ul
      ref={layer}
      hidden
      aria-label="Navigation markers"
      className="pointer-events-none absolute inset-0 m-0 list-none p-0"
    >
      {slots.map(({ index, node, symbol, arrow, name, distance }) => (
        <li
          key={index}
          ref={node}
          hidden
          className="group absolute top-0 left-0 font-mono text-phosphor data-[role=selected]:text-instrument"
        >
          <span ref={symbol} aria-hidden="true" className="absolute top-0 left-0 size-0">
            <span className="absolute hidden size-10 -translate-1/2 [filter:drop-shadow(0_0_1px_#080b10)_drop-shadow(0_0_2px_#080b10)] group-data-[edge=none]:block group-data-[role=selected]:size-16">
              {corners.map((corner) => (
                <span
                  key={corner}
                  className={`absolute size-2.5 border-current group-data-[role=selected]:size-3.5 ${corner}`}
                />
              ))}
              <span className="absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full border border-current group-data-[role=selected]:bg-current" />
              <span className="absolute top-1/2 left-1/2 hidden size-7 -translate-1/2 rotate-45 border-2 border-current group-data-[role=selected]:block" />
            </span>
            <span className="absolute size-8 -translate-1/2 [filter:drop-shadow(0_0_1px_#080b10)_drop-shadow(0_0_2px_#080b10)] group-data-[edge=none]:hidden">
              <svg
                ref={arrow}
                aria-hidden="true"
                viewBox="0 0 20 20"
                className="size-full"
                fill="none"
              >
                <path
                  d="m3 5 5 5-5 5m7-12 7 7-7 7"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  className="group-data-[role=selected]:hidden"
                />
                <g className="hidden group-data-[role=selected]:inline">
                  <path d="m2 6 4 4-4 4" stroke="currentColor" strokeWidth="1.7" />
                  <path d="M8 3h4l7 7-7 7H8l7-7Z" fill="currentColor" />
                </g>
              </svg>
            </span>
          </span>
          <span
            style={{ width: PLANET_MARKER_SIZE.width }}
            className={`absolute text-center [paint-order:stroke_fill] [-webkit-text-stroke:2px_var(--color-space)] ${labelPlacement}`}
          >
            <span ref={name} className="block truncate text-[13px]/4 tracking-[0.12em]" />
            <span className="block whitespace-nowrap text-[11px]/3 tracking-wide">
              <span ref={distance} />
              <span className="hidden group-data-behind:inline"> / AFT</span>
              <span className="hidden group-data-[role=selected]:inline"> / LOCKED</span>
              <kbd className="ml-1.5 hidden font-mono text-instrument group-data-[role=suggested]:inline">
                TAB
              </kbd>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
});
