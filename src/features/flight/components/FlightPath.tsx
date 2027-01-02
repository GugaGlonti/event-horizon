import { memo, type Ref, useImperativeHandle, useRef } from 'react';
import { type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { VectorLike } from '@/engine/math/linear';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useStationStore } from '@/stores/stationStore';
import { LocalHorizon } from '../cockpit/flightReference';
import type { FlightSession } from '../FlightSession';
import { syntheticVision } from '../instrumentModes';

export interface FlightPathView {
  project(camera: PerspectiveCamera): void;
}

// The sight spans 26% of the viewport height. Work in its own 200-unit coordinate system.
const halfHeight = 100 / 0.26;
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

  project(velocity: VectorLike, camera: PerspectiveCamera, focal: number, limit = 87) {
    const v = this.direction.copy(velocity);
    if (v.lengthSq() < 0.05 ** 2) return false;
    v.normalize().applyQuaternion(this.inverse.copy(camera.quaternion).invert());
    this.aft = v.z > 1e-6;
    const distance = Math.hypot(v.x, v.y);
    const scale = focal / Math.max(1e-6, -v.z);
    this.edge = this.aft || distance * scale > limit;
    const factor = this.edge ? limit / Math.max(distance, 1e-6) : scale;
    this.x = v.x * factor;
    this.y = this.aft && distance < 1e-6 ? limit : -v.y * factor;
    return true;
  }
}

export const FlightPath = memo(function FlightPath({
  session,
  emphasized,
  guide,
  ref,
}: {
  session: FlightSession;
  emphasized: boolean;
  guide: boolean;
  ref: Ref<FlightPathView>;
}) {
  const scale = useRef<SVGGElement>(null);
  const approach = useRef<SVGPathElement>(null);
  const marker = useRef<SVGGElement>(null);
  const edge = useRef<SVGPathElement>(null);
  useImperativeHandle(ref, () => {
    const horizon = new LocalHorizon();
    const path = new PathProjection();
    const waypoint = new Vector3();
    return {
      project(camera) {
        const planet = session.planetaryReadout;
        const centre = planet.bodyId && session.renderWorld.positions.get(planet.bodyId);
        const ladder = scale.current;
        const vector = marker.current;
        if (!ladder || !vector || !centre) return;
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
          guide &&
          syntheticVision(display) &&
          station?.surfacePad &&
          station.waypoint &&
          path.project(
            waypoint.fromArray(station.waypoint).sub(session.position),
            camera,
            focal,
            72,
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
        if (!path.project(planet.groundVelocity, camera, focal)) {
          vector.setAttribute('display', 'none');
          return;
        }
        vector.removeAttribute('display');
        vector.setAttribute('transform', `translate(${path.x} ${path.y})`);
        vector.toggleAttribute('data-aft', path.aft);
        vector.toggleAttribute('data-edge', path.edge);
        if (path.edge && !path.aft)
          edge.current?.setAttribute(
            'transform',
            `rotate(${Math.atan2(path.y, path.x) * degrees})`,
          );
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
      <g ref={scale} opacity={emphasized ? 1 : 0.94} strokeWidth={emphasized ? 2.5 : 1.5}>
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
      <path ref={approach} className="text-instrument" display="none" strokeWidth="2.5" />
      <g ref={marker} display="none" className="group/path" strokeWidth="2">
        <path
          className="group-data-edge/path:hidden"
          d="M-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M-21 0h12M9 0h12M0-9v-9"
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
