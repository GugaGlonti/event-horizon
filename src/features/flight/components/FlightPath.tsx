import {
  memo,
  type Ref,
  type RefObject,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
} from 'react';
import { type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { VectorLike } from '@/engine/math/linear';
import { useCombatStore } from '@/stores/combatStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useStationStore } from '@/stores/stationStore';
import type { CollisionViewport } from '../camera/CollisionProjection';
import {
  SIGHT_HALF_HEIGHT as halfHeight,
  SIGHT_EDGE,
  type SightPoint,
  VelocitySight,
} from '../camera/sightLayout';
import { LocalHorizon } from '../cockpit/flightReference';
import type { FlightSession } from '../FlightSession';
import { syntheticVision } from '../instrumentModes';

export interface FlightPathView {
  project(
    camera: PerspectiveCamera,
    viewport: CollisionViewport,
    impact: SightPoint | null,
  ): SightPoint | null;
}

// The sight spans 26% of the viewport height. Work in its own 200-unit coordinate system.
const degrees = 180 / Math.PI;
const steps = Array.from({ length: 37 }, (_, i) => (i - 18) * 5);

/** Project a direction, independent of the chase camera offset and floating render origin. */
export class PathProjection {
  private readonly inverse = new Quaternion();
  private readonly direction = new Vector3();
  x = 0;
  y = 0;
  edge = false;
  aft = false;

  project(
    velocity: VectorLike,
    camera: PerspectiveCamera,
    focal: number,
    limit = SIGHT_EDGE,
    floor = limit,
  ) {
    const v = this.direction.copy(velocity);
    if (v.lengthSq() < 0.05 ** 2) return false;
    v.normalize().applyQuaternion(this.inverse.copy(camera.quaternion).invert());
    this.aft = v.z > 1e-6;
    const distance = Math.hypot(v.x, v.y);
    const scale = focal / Math.max(1e-6, -v.z);
    // A downward off-glass vector must still indicate its bearing above the coaming.
    if (v.y < 0) limit = Math.min(limit, (floor * distance) / -v.y);
    this.edge = this.aft || distance * scale > limit;
    const factor = this.edge ? limit / Math.max(distance, 1e-6) : scale;
    this.x = v.x * factor;
    this.y = this.aft && distance < 1e-6 ? Math.min(floor, limit) : -v.y * factor;
    return true;
  }
}

export const FlightPath = memo(function FlightPath({
  session,
  emphasized,
  guide,
  pitch,
  instruments,
  ref,
}: {
  session: FlightSession;
  emphasized: boolean;
  guide: boolean;
  pitch: number;
  instruments: RefObject<HTMLElement | null> | null;
  ref: Ref<FlightPathView>;
}) {
  const cutout = useId();
  const cutoutArea = useRef<SVGRectElement>(null);
  const floor = useRef(120);
  // Reserve only the height used by the current route and weather. Never read layout in project().
  useEffect(() => {
    const glass = instruments?.current;
    const foot = glass?.querySelector('[data-glass-foot]');
    const measure = () => {
      const frame = glass?.getBoundingClientRect();
      floor.current =
        frame?.height && foot
          ? Math.max(
              34,
              Math.min(
                120,
                ((foot.getBoundingClientRect().top - frame.top - 3) / frame.height - 0.5) *
                  2 *
                  halfHeight,
              ),
            )
          : 120;
      cutoutArea.current?.setAttribute('height', String(120 + floor.current));
    };
    measure();
    if (!glass || !foot) return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(foot);
    watcher.observe(glass);
    return () => watcher.disconnect();
  }, [instruments]);
  const pitchGap = useId();
  const angle = Math.round(pitch);
  const pitchIndex = useRef<SVGGElement>(null);
  const pitchNotch = useRef<SVGPathElement>(null);
  const pitchWindow = useRef<SVGRectElement>(null);
  const trackGap = useRef<SVGCircleElement>(null);
  const impactGap = useRef<SVGCircleElement>(null);
  const ladderRef = useRef<SVGGElement>(null);
  const approach = useRef<SVGPathElement>(null);
  const marker = useRef<SVGGElement>(null);
  const edge = useRef<SVGPathElement>(null);
  useImperativeHandle(ref, () => {
    const horizon = new LocalHorizon();
    const path = new PathProjection();
    const waypoint = new Vector3();
    const sight = new VelocitySight();
    // Keep the entire pitch value on the zero line when a projected symbol crosses it.
    let right = pitchWindow.current?.getAttribute('x') === '56';
    function placePitch(blocked: boolean) {
      if (right === blocked) return;
      right = blocked;
      pitchWindow.current?.setAttribute('x', right ? '56' : '-100');
      pitchIndex.current?.setAttribute('transform', right ? 'translate(156 0)' : 'translate(0 0)');
      pitchNotch.current?.setAttribute('d', right ? 'M-93 -4l-5 4 5 4' : 'M-63 -4l5 4-5 4');
    }
    const nose = { x: 0, y: 0 };
    const velocity = { x: 0, y: 0 };
    return {
      project(camera, viewport, impact) {
        const planet = session.planetaryReadout;
        const centre = planet.bodyId && session.renderWorld.positions.get(planet.bodyId);
        const ladder = ladderRef.current;
        const vector = marker.current;
        if (!ladder || !vector || !centre) return null;
        const focal = halfHeight * camera.projectionMatrix.elements[5];
        horizon.sample(session.position, centre, camera.quaternion);
        ladder.setAttribute('transform', `rotate(${horizon.roll * degrees})`);
        for (let i = 0; i < steps.length; i++) {
          const tick = ladder.children[i];
          if (!tick) continue;
          const delta = horizon.pitch - (steps[i] ?? 0);
          const y = Math.abs(delta) < 45 ? Math.tan(delta / degrees) * focal : Infinity;
          if (Math.abs(y) > 85) {
            if (!tick.hasAttribute('display')) tick.setAttribute('display', 'none');
          } else {
            tick.removeAttribute('display');
            tick.setAttribute('transform', `translate(0 ${y})`);
          }
        }
        // A raised deck can obscure the ground track. Point at the assigned
        // moving waypoint and leave the velocity symbol and impact cue independent.
        const cue = approach.current;
        const { display } = usePlanetaryStore.getState();
        const station = useStationStore.getState().readout;
        if (
          cue &&
          !impact &&
          guide &&
          syntheticVision(display) &&
          station?.surfacePad &&
          station.waypoint &&
          path.project(
            waypoint.fromArray(station.waypoint).sub(session.position),
            camera,
            focal,
            72,
            floor.current - 16,
          ) &&
          !path.aft
        ) {
          cue.removeAttribute('display');
          const angle = path.edge ? Math.atan2(path.y, path.x) * degrees : 0;
          cue.setAttribute('transform', `translate(${path.x} ${path.y}) rotate(${angle})`);
          cue.setAttribute(
            'd',
            path.edge ? 'M-10 -7L-3 0L-10 7M-2 -7L5 0L-2 7' : 'M-7 -8L0 -15L7 -8M-7 8L0 15L7 8',
          );
        } else if (cue && !cue.hasAttribute('display')) cue.setAttribute('display', 'none');
        const unit = viewport.height / (2 * halfHeight);
        nose.x = viewport.width / 2;
        nose.y = viewport.height / 2;
        const hit = impactGap.current;
        if (hit && impact) {
          hit.setAttribute('cx', String((impact.x - nose.x) / unit));
          hit.setAttribute('cy', String((impact.y - nose.y) / unit));
          hit.setAttribute('r', String(16 / unit));
        } else hit?.setAttribute('r', '0');
        const margin = right ? 5 : 0;
        const blocked =
          !!impact &&
          Math.abs(impact.x - nose.x + 78 * unit) < 22 * unit + 16 + margin &&
          Math.abs(impact.y - nose.y) < 10 * unit + 16 + margin;
        const gap = trackGap.current;
        if (!path.project(planet.groundVelocity, camera, focal, SIGHT_EDGE, floor.current - 16)) {
          placePitch(blocked);
          gap?.setAttribute('r', '0');
          vector.setAttribute('display', 'none');
          return null;
        }
        // Keep the projection in ladder units. Compare footprints in the same CSS
        // pixels as collision and contact marks, regardless of desktop size or DPR.
        const scale = Math.min(1.25, Math.max(0.9, unit));
        velocity.x = nose.x + path.x * unit;
        velocity.y = nose.y + path.y * unit;
        const form = sight.resolve(
          velocity,
          nose,
          impact,
          scale,
          impact ? null : useCombatStore.getState().marker,
        );
        vector.toggleAttribute('data-aft', path.aft);
        vector.toggleAttribute('data-edge', path.edge);
        if (vector.dataset.velocity !== form) vector.dataset.velocity = form;
        const radius = form === 'masked' ? 0 : ((path.edge ? 12 : 21) * scale) / unit;
        placePitch(
          blocked ||
            (radius > 0 &&
              Math.abs(path.x + 78) < 22 + radius + margin &&
              Math.abs(path.y) < 10 + radius + margin),
        );
        if (gap) {
          gap.setAttribute('cx', String(path.x));
          gap.setAttribute('cy', String(path.y));
          gap.setAttribute('r', String(radius));
        }
        if (form === 'masked') {
          vector.setAttribute('display', 'none');
          return null;
        }
        vector.removeAttribute('display');
        vector.setAttribute('transform', `translate(${path.x} ${path.y}) scale(${scale / unit})`);
        if (path.edge && !path.aft)
          edge.current?.setAttribute(
            'transform',
            `rotate(${Math.atan2(path.y, path.x) * degrees})`,
          );
        return velocity;
      },
    };
  }, [session, guide]);
  return (
    <svg
      aria-hidden="true"
      className="absolute left-1/2 top-1/2 h-[26vh] -translate-1/2 overflow-visible [filter:drop-shadow(0_1px_1px_#00100e)_drop-shadow(0_0_1px_#00100e)]"
      viewBox="-120 -100 240 200"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <defs>
        <mask id={cutout} maskUnits="userSpaceOnUse" x="-120" y="-120" width="240" height="240">
          <rect
            x="-120"
            y="-120"
            width="240"
            ref={cutoutArea}
            height="240"
            stroke="none"
            fill="white"
          />
          <circle ref={trackGap} fill="black" stroke="none" />
          <circle ref={impactGap} fill="black" stroke="none" />
        </mask>
        <mask id={pitchGap} maskUnits="userSpaceOnUse" x="-120" y="-120" width="240" height="240">
          <rect x="-120" y="-120" width="240" height="240" stroke="none" fill="white" />
          <rect
            ref={pitchWindow}
            x="-100"
            y="-10"
            width="44"
            height="20"
            fill="black"
            stroke="none"
          />
        </mask>
      </defs>
      <g mask={`url(#${cutout})`}>
        <g ref={pitchIndex}>
          <text x="-78" y="4" textAnchor="middle" fontSize="13" fill="currentColor" stroke="none">
            {angle > 0 ? '+' : ''}
            {angle}°
          </text>
          <path ref={pitchNotch} d="M-63 -4l5 4-5 4" />
        </g>
        <g mask={`url(#${pitchGap})`}>
          <g ref={ladderRef} opacity={emphasized ? 1 : 0.94} strokeWidth={emphasized ? 2.5 : 1.5}>
            {steps.map((angle) => (
              <g key={angle} display="none">
                {angle % 10 ? (
                  <path d="M-65 0H-50M50 0H65" strokeDasharray={angle < 0 ? '5 3' : undefined} />
                ) : (
                  <>
                    <path
                      strokeDasharray={angle < 0 ? '6 3' : undefined}
                      d={angle ? 'M-76 0H-50M50 0H76' : 'M-98 0H-49M49 0H98'}
                    />
                    <path d={angle > 0 ? 'M-76 0v5M76 0v5' : 'M-76 0v-5M76 0v-5'} />
                    {angle !== 0 && (
                      <text x="82" y="4" fill="currentColor" stroke="none" fontSize="13">
                        {angle > 0 ? '+' : ''}
                        {angle}
                      </text>
                    )}
                  </>
                )}
              </g>
            ))}
          </g>
        </g>
      </g>
      <path ref={approach} className="text-instrument" display="none" strokeWidth="2.5" />
      <g ref={marker} display="none" className="group/path" strokeWidth="2">
        <path
          className="hidden group-data-[velocity=full]/path:block group-data-edge/path:invisible"
          d="M-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M-17 0h11M6 0h11M0-6v-7"
        />
        <path
          className="hidden group-data-[velocity=split]/path:block group-data-edge/path:invisible"
          d="M-12 0h6l2 3M4 3l2 -3h6"
        />
        <path
          ref={edge}
          className="invisible group-data-edge/path:visible group-data-aft/path:hidden"
          d="M-6 -6L2 0L-6 6"
        />
        <text
          className="invisible group-data-aft/path:visible"
          textAnchor="middle"
          fill="currentColor"
          stroke="none"
          fontSize="13"
        >
          AFT
        </text>
      </g>
    </svg>
  );
});
