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
import type { Deck } from '@/features/flight/cockpit/deck';
import type { CollisionGuidanceView } from '@/features/flight/components/CollisionGuidance';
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
  deck,
  ref,
  instruments,
  rightInstruments,
  guidanceRef,
}: {
  session: FlightSession;
  deck: Deck | null;
  ref: Ref<NavigationMarkerView>;
  instruments: RefObject<HTMLDivElement | null>;
  rightInstruments: RefObject<HTMLDivElement | null>;
  guidanceRef: RefObject<CollisionGuidanceView | null>;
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
  const rightPanel = useRef({ left: Infinity, bottom: 0 });
  useLayoutEffect(() => {
    const panel = instruments.current;
    const wing = rightInstruments.current;
    // Absolutely positioned instruments use the flight deck, not their zero-height wrapper.
    const boundsParent = panel?.offsetParent;
    if (!panel || !boundsParent || !wing) return;
    const measure = () => {
      // Preserve the reticle corridor when a radio message fills the lower deck.
      instrumentInset.current = Math.min(
        boundsParent.clientHeight / 2 - 60,
        deck ? boundsParent.clientHeight * 0.35 : boundsParent.clientHeight - panel.offsetTop,
      );
      const bounds = wing.getBoundingClientRect();
      const viewport = boundsParent.getBoundingClientRect();
      rightPanel.current.left = bounds.left - viewport.left;
      // In a fitted cockpit the navigation plot sits on the same side of the glass.
      rightPanel.current.bottom =
        deck && panel.offsetHeight > 0
          ? Math.max(bounds.bottom - viewport.top, panel.offsetTop + panel.offsetHeight)
          : bounds.bottom - viewport.top;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    observer.observe(wing);
    observer.observe(boundsParent);
    return () => observer.disconnect();
  }, [instruments, rightInstruments, deck]);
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
        const impact = guidanceRef.current?.impactPoint;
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

          // A lock behind the instrument column becomes a directional edge cue.
          // Keep the true projection for aiming and never displace a Tab candidate.
          const insetRight =
            marker.role === 'selected' && marker.y < rightPanel.current.bottom + 36;
          const rightEdge = insetRight ? rightPanel.current.left - 34 : viewport.width;
          const covered = marker.x > rightEdge;
          const edge = covered ? 'right' : (marker.edge ?? 'none');
          element.style.transform = `translate3d(${Math.min(marker.x, rightEdge)}px, ${marker.y}px, 0)`;
          if (edge !== 'none' && arrow.current)
            arrow.current.style.transform = `rotate(${marker.angle}deg)`;
          // Keep the contact label and lock. Give the projected impact cross the sight.
          const overlapsImpact =
            edge === 'none' &&
            impact &&
            Math.abs(marker.x - impact.x) < 40 &&
            Math.abs(marker.y - impact.y) < 40;
          symbol.current?.toggleAttribute('hidden', !!overlapsImpact);
          if (element.dataset.edge !== edge) element.dataset.edge = edge;
          if (edge === 'none') {
            const labelMargin = PLANET_MARKER_SIZE.width / 2 + 8;
            const labelX = Math.max(labelMargin, Math.min(rightEdge - labelMargin, marker.x));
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
  }, [slots, session, guidanceRef]);

  return (
    <>
      <div
        ref={scope}
        data-sight=""
        hidden
        aria-hidden="true"
        className="group pointer-events-none absolute inset-0"
      >
        {deck && (
          <svg
            aria-hidden="true"
            data-aim=""
            viewBox="-250 -200 500 400"
            className="absolute top-1/2 left-1/2 h-[44.44%] max-w-[32%] -translate-1/2 text-phosphor [filter:drop-shadow(0_1px_2px_#000)]"
            stroke="currentColor"
            fill="none"
            strokeWidth="1.7"
          >
            {(deck.startsWith('meridian-') || deck.startsWith('cinder-')) && (
              <path
                d="M-199 117V-90l42-46h314l42 46v207"
                strokeOpacity=".36"
                fill="currentColor"
                fillOpacity=".028"
              />
            )}
            <path d="M-92-64v-7h48m88 0h48v7M-92 64v7h48m88 0h48v-7" opacity=".8" />
            {deck.startsWith('cinder-') && <circle r="30" strokeWidth="1.3" />}
          </svg>
        )}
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
          className={`absolute top-1/2 left-1/2 size-[76px] -translate-1/2 text-copy [filter:drop-shadow(0_0_2px_var(--color-space))] ${reticleCandidateColor}`}
        >
          <g data-aim="">
            <circle
              r={RETICLE_RADIUS}
              stroke="currentColor"
              strokeWidth="1"
              opacity="0.22"
              fill="none"
            />
            <path
              d="M-36 0h20M16 0h20M0-18v7"
              strokeWidth="1.6"
              fill="none"
              stroke="currentColor"
            />
            <circle r="6" stroke="currentColor" strokeWidth="1.6" fill="none" />
          </g>
          <circle r={deck ? 2 : 1.25} fill="currentColor" />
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
            className={`group absolute top-0 left-0 [--marker-edge-offset:16px] data-waypoint:[--marker-edge-offset:34px] data-[lock=auto]:text-marker-autopilot data-waypoint:data-[lock=none]:text-marker-travel-ready data-waypoint:data-[lock=manual]:text-marker-travel-locked ${markerColors}`}
          >
            <span ref={symbol} aria-hidden="true" className="absolute top-0 left-0 size-0">
              <span className="absolute hidden group-data-[edge=none]:block group-data-waypoint:block">
                <ContactMarkerSymbol
                  state="ready"
                  className="absolute hidden size-9 -translate-1/2 group-data-[lock=none]:block"
                />
                <ContactMarkerSymbol
                  state="locked"
                  className="absolute hidden size-12 -translate-1/2 group-data-[lock=manual]:block"
                />
                <ContactMarkerSymbol
                  state="autopilot"
                  className="absolute hidden size-12 -translate-1/2 group-data-[lock=auto]:block"
                />
              </span>
              <span className="absolute size-5 -translate-1/2 [filter:drop-shadow(0_0_1px_#080b10)_drop-shadow(0_0_2px_#080b10)] group-data-[edge=none]:hidden group-data-waypoint:hidden">
                <svg
                  ref={arrow}
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  className="size-full"
                  fill="none"
                >
                  <path d="M7 3l7 7-7 7" stroke="currentColor" strokeWidth="2" />
                </svg>
              </span>
            </span>
            <span
              style={{ width: PLANET_MARKER_SIZE.width }}
              className={`absolute text-center group-data-mission:bg-space/85 [text-shadow:0_1px_3px_#000,0_0_4px_#000,0_0_8px_#000] ${labelPlacement}`}
            >
              <span
                ref={name}
                className="block truncate text-[13px]/4 font-semibold tracking-wide"
              />
              <span className="block whitespace-nowrap font-mono text-xs leading-4 text-phosphor-dim">
                <span ref={distance} />
                <span className="hidden group-data-behind:inline"> / AFT</span>
                <span className="hidden group-data-[lock=manual]:sr-only group-data-[lock=manual]:inline">
                  {' '}
                  / LOCKED
                </span>
                <span className="hidden group-data-[lock=auto]:sr-only group-data-[lock=auto]:inline">
                  {' '}
                  / AUTO
                </span>
                <kbd className="ml-1.5 hidden rounded bg-space/55 px-1 text-phosphor group-data-[role=suggested]:inline">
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
