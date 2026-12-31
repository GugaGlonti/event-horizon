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
import { ContactMarkerSymbol } from '@/components/ui/ContactMarkerSymbol';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import {
  LAUNCH_WAYPOINT_MARKER_ID,
  type NavigationMarker,
  PLANET_MARKER_SIZE,
} from '@/features/exploration/planetMarkers';
import { RETICLE_RADIUS } from '@/features/flight/camera/ContactReticle';
import { GAME_CONFIG } from '@/features/flight/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useFlightStore } from '@/stores/flightStore';

type MarkerDistances = readonly { id: string; distance: number }[];

export interface NavigationMarkerView {
  hide(): void;
  getInstrumentInset(): number;
  present(
    markers: readonly Readonly<NavigationMarker>[],
    distances: MarkerDistances,
    viewport: { readonly width: number; readonly height: number },
    autopilotId: string | null,
    reticle?: { dots: string; candidate: boolean },
  ): void;
}

const labelPlacement =
  'group-data-[edge=none]:top-(--marker-label-top) group-data-[edge=none]:bottom-(--marker-label-bottom) group-data-[edge=none]:translate-x-[calc(-50%_+_var(--marker-label-shift))] ' +
  'group-data-[edge=top]:top-(--marker-edge-offset) group-data-[edge=top]:-translate-x-1/2 ' +
  'group-data-[edge=bottom]:bottom-(--marker-edge-offset) group-data-[edge=bottom]:-translate-x-1/2 ' +
  'group-data-[edge=left]:left-(--marker-edge-offset) group-data-[edge=left]:-translate-y-1/2 group-data-[edge=left]:text-left ' +
  'group-data-[edge=right]:right-(--marker-edge-offset) group-data-[edge=right]:-translate-y-1/2 group-data-[edge=right]:text-right';

export const NavigationMarkers = memo(function NavigationMarkers({
  session,
  ref,
  instruments,
}: {
  session: FlightSession;
  ref: Ref<NavigationMarkerView>;
  instruments: RefObject<HTMLDivElement | null>;
}) {
  const combat = useFlightStore((state) => state.contextAction?.kind === 'combat-target');
  const markerColors = combat
    ? 'text-marker-combat-ready data-[lock=manual]:text-marker-combat-locked'
    : 'text-marker-travel-ready data-[lock=manual]:text-marker-travel-locked';
  const reticleCandidateColor = combat
    ? 'group-data-candidate:text-marker-combat-ready'
    : 'group-data-candidate:text-marker-travel-ready';
  const layer = useRef<HTMLUListElement>(null);
  const scope = useRef<HTMLDivElement>(null);
  const dots = useRef<SVGPathElement>(null);
  const instrumentInset = useRef(0);
  useLayoutEffect(() => {
    const panel = instruments.current;
    // Absolutely positioned instruments use the flight deck, not their zero-height wrapper.
    const deck = panel?.offsetParent;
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
    let lastAutopilotId: string | null = null;
    let lockAnimation: Animation | undefined;
    return {
      hide() {
        layer.current?.toggleAttribute('hidden', true);
        scope.current?.toggleAttribute('hidden', true);
      },
      getInstrumentInset() {
        return instrumentInset.current;
      },
      present(markers, distances, viewport, autopilotId, reticle) {
        scope.current?.toggleAttribute('hidden', !reticle);
        scope.current?.toggleAttribute('data-candidate', !!reticle?.candidate);
        if (reticle) dots.current?.setAttribute('d', reticle.dots);
        layer.current?.toggleAttribute('hidden', !markers.length);
        let selectedId: string | null = null;
        let selectedSymbol: HTMLSpanElement | null = null;
        const locked = markers.find((marker) => marker.role === 'selected');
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
            const overlapsLock =
              marker.role === 'suggested' &&
              locked &&
              !locked.edge &&
              Math.abs(marker.x - locked.x) < PLANET_MARKER_SIZE.width &&
              Math.abs(marker.y - locked.y) < PLANET_MARKER_SIZE.height;
            const abovePanel = viewport.height - instrumentInset.current;
            const showAbove = overlapsLock || marker.y + 72 > abovePanel;
            const missionLabel =
              session.storyPin?.site.station === marker.id && marker.role === 'selected';
            element.style.setProperty('--marker-label-shift', `${labelX - marker.x}px`);
            const labelOffset =
              marker.role === 'suggested'
                ? '22px'
                : missionLabel && showAbove
                  ? `${Math.max(40, marker.y - abovePanel + 12)}px`
                  : '40px';
            element.style.setProperty('--marker-label-top', showAbove ? 'auto' : labelOffset);
            element.style.setProperty('--marker-label-bottom', showAbove ? labelOffset : 'auto');
          }
          const roleChanged = element.dataset.role !== marker.role;
          if (roleChanged) element.dataset.role = marker.role;
          const waypoint = marker.id === LAUNCH_WAYPOINT_MARKER_ID;
          element.toggleAttribute('data-waypoint', waypoint);
          const autopiloted = marker.role === 'selected' && marker.id === autopilotId;
          const lock = marker.role === 'selected' ? (autopiloted ? 'auto' : 'manual') : 'none';
          const lockChanged = element.dataset.lock !== lock;
          if (lockChanged) element.dataset.lock = lock;
          if (marker.role === 'selected') {
            selectedId = marker.id;
            selectedSymbol = symbol.current;
          }
          const aftChanged = element.hasAttribute('data-behind') !== marker.behind;
          element.toggleAttribute('data-behind', marker.behind);
          const newContact = element.dataset.contact !== marker.id;
          const updateDistance = newContact || roleChanged || lastDistances !== distances;
          if (updateDistance) {
            element.dataset.contact = marker.id;
            const lead = session.storyPin;
            const label =
              lead?.site.station === marker.id && marker.role === 'selected'
                ? `${lead.emblem} · ${lead.name}`
                : marker.name;
            element.toggleAttribute('data-mission', label !== marker.name);
            if (name.current && name.current.textContent !== label)
              name.current.textContent = label;
            const metres = distances.find(({ id }) => id === marker.id)?.distance;
            const range = formatDistance(metres ?? marker.surfaceDistance);
            if (distance.current && distance.current.textContent !== range)
              distance.current.textContent = range;
          }
          if (updateDistance || aftChanged || roleChanged || lockChanged) {
            const label = `${marker.name}, ${distance.current?.textContent}${marker.behind ? ', behind you' : ''}${marker.role === 'selected' ? (autopiloted ? ', autopilot engaged' : ', target locked') : marker.role === 'suggested' ? ', Tab to lock' : ''}`;
            if (element.ariaLabel !== label) element.ariaLabel = label;
          }
        }
        lastDistances = distances;
        if (selectedId !== lastSelectedId || (autopilotId && autopilotId !== lastAutopilotId)) {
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
        lastAutopilotId = autopilotId;
      },
    };
  }, [slots, session]);

  return (
    <>
      <div
        ref={scope}
        hidden
        aria-hidden="true"
        className="group pointer-events-none absolute inset-0"
      >
        <svg aria-hidden="true" className="absolute inset-0 size-full text-phosphor/70">
          <path
            ref={dots}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
        <svg
          aria-hidden="true"
          data-flight-reticle
          viewBox="-38 -38 76 76"
          className={`absolute top-1/2 left-1/2 size-[76px] -translate-1/2 text-phosphor/75 [filter:drop-shadow(0_0_2px_var(--color-space))] ${reticleCandidateColor}`}
        >
          <circle
            r={RETICLE_RADIUS}
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.55"
            fill="none"
          />
          <path d="M-38 0h12m52 0h12M0-38v12m0 52v12" fill="none" stroke="currentColor" />
          <circle r="1.25" fill="currentColor" />
        </svg>
      </div>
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
            className={`group absolute top-0 left-0 font-mono [--marker-edge-offset:20px] data-waypoint:[--marker-edge-offset:34px] data-[lock=auto]:text-marker-autopilot data-waypoint:data-[lock=none]:text-marker-travel-ready data-waypoint:data-[lock=manual]:text-marker-travel-locked ${markerColors}`}
          >
            <span ref={symbol} aria-hidden="true" className="absolute top-0 left-0 size-0">
              <span className="absolute hidden group-data-[edge=none]:block group-data-waypoint:block">
                <ContactMarkerSymbol
                  state="ready"
                  className="absolute hidden size-9 -translate-1/2 group-data-[lock=none]:block"
                />
                <ContactMarkerSymbol
                  state="locked"
                  className="absolute hidden size-16 -translate-1/2 group-data-[lock=manual]:block"
                />
                <ContactMarkerSymbol
                  state="autopilot"
                  className="absolute hidden size-16 -translate-1/2 group-data-[lock=auto]:block"
                />
              </span>
              <span className="absolute size-8 -translate-1/2 [filter:drop-shadow(0_0_1px_#080b10)_drop-shadow(0_0_2px_#080b10)] group-data-[edge=none]:hidden group-data-waypoint:hidden">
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
              className={`absolute text-center group-data-mission:bg-space/85 [paint-order:stroke_fill] [-webkit-text-stroke:2px_var(--color-space)] ${labelPlacement}`}
            >
              <span ref={name} className="block truncate text-[13px]/4 tracking-[0.12em]" />
              <span className="block whitespace-nowrap text-[11px]/3 tracking-wide">
                <span ref={distance} />
                <span className="hidden group-data-behind:inline"> / AFT</span>
                <span className="hidden group-data-[lock=manual]:inline"> / LOCKED</span>
                <span className="hidden group-data-[lock=auto]:inline"> / AUTO</span>
                <kbd className="ml-1.5 hidden font-mono group-data-[role=suggested]:inline">
                  TAB
                </kbd>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
});
