import { createRef, memo, type Ref, useId, useImperativeHandle, useRef, useState } from 'react';
import { type PerspectiveCamera, Quaternion, Vector2, Vector3 } from 'three';
import {
  COLLISION_WARNING_SECONDS,
  collisionSeverity,
  MAX_COLLISION_TRAFFIC,
} from '@/engine/simulation/collisionForecast';
import {
  CollisionProjection,
  type CollisionViewport,
  MANEUVER_GATE_TIMES,
  MAX_TRAJECTORY_GATES,
} from '@/features/flight/camera/CollisionProjection';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { CameraMode } from '@/stores/flightStore';

export interface CollisionGuidanceView {
  readonly impactPoint: Readonly<Vector2> | null;
  hide(): void;
  present(
    session: FlightSession,
    camera: PerspectiveCamera,
    viewport: CollisionViewport,
    mode: CameraMode,
  ): void;
}

const gateOutline = 'M-14 -14H-26L-34 -6V6L-26 14H-14 M14 -14H26L34 -6V6L26 14H14';
const impactOutline = 'M-8 -14h-8l-5 5v18l5 5h8 M8 -14h8l5 5v18l-5 5h-8 M0 -8 8 0 0 8 -8 0Z';
const braceOutline = 'M-34 -12v-11h11 M23 -23h11v11 M34 12v11H23 M-23 23h-11V12';
const maneuverGate = 'M-16 3 -12 -3h6 M16 3 12 -3H6';
const maneuverLimit = 'M-7 -10h6l6 6v8l-6 6h-6';

function show(element: SVGElement | null | undefined, visible: boolean) {
  element?.setAttribute('visibility', visible ? 'visible' : 'hidden');
}

function markAt(element: SVGElement | null | undefined, point: Readonly<Vector2>) {
  element?.setAttribute('transform', `translate(${point.x} ${point.y})`);
}

/** Spatial collision cues projected through the live camera. The instrument strip owns the text. */
export const CollisionGuidance = memo(function CollisionGuidance({
  ref,
}: {
  ref: Ref<CollisionGuidanceView>;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const impactMark = useRef<SVGGElement>(null);
  const heldGates = useRef<SVGGElement>(null);
  const rangeMark = useRef<SVGPathElement>(null);
  const heldHazard = useRef<SVGGElement>(null);
  const gateId = useId();
  const [gates] = useState(() =>
    Array.from({ length: MAX_TRAJECTORY_GATES }, (_, index) => ({
      index,
      node: createRef<SVGGElement>(),
    })),
  );
  const [traffic] = useState(() =>
    Array.from({ length: MAX_COLLISION_TRAFFIC }, (_, index) => ({
      index,
      mark: createRef<SVGGElement>(),
    })),
  );

  useImperativeHandle(ref, () => {
    const projection = new CollisionProjection();
    const endpoint = new Vector3();
    const shipPosition = new Vector3();
    const shipOrientation = new Quaternion();
    const impact = new Vector2();
    const trafficPoints = traffic.map(() => new Vector2());
    let impactVisible = false;

    const hide = () => {
      impactVisible = false;
      if (layer.current) layer.current.hidden = true;
    };

    return {
      get impactPoint() {
        return impactVisible ? impact : null;
      },
      hide,
      present(session, camera, viewport, mode) {
        const forecast = session.collisionForecast;
        if (!forecast || !layer.current || mode === 'rear' || mode === 'cinematic') {
          hide();
          return;
        }
        const { warning, hazard } = forecast;
        const severity = warning ? collisionSeverity(warning) : null;
        const critical = severity === 'critical';
        const maneuver = critical ? null : session.collisionManeuver;
        const cockpit = mode === 'cockpit';
        projection.begin(camera, session.origin.position, viewport, cockpit ? session : undefined);
        layer.current.toggleAttribute('data-imminent', severity === 'imminent');
        layer.current.toggleAttribute('data-critical', critical);

        impactVisible =
          warning !== null &&
          projection.project(forecast.end, impact) &&
          projection.onScreen(impact, critical ? 38 : 24);
        show(impactMark.current, impactVisible);
        if (impactVisible) markAt(impactMark.current, impact);

        const pathEnd = warning
          ? forecast.end
          : endpoint
              .copy(forecast.velocity)
              .multiplyScalar(COLLISION_WARNING_SECONDS)
              .add(session.position);
        projection.trajectory(
          session.position,
          pathEnd,
          warning?.seconds ?? COLLISION_WARNING_SECONDS,
          mode,
        );

        for (const { index, node } of gates) {
          const element = node.current;
          const gate = projection.gates[index];
          const visible = index < projection.gateCount && gate !== undefined;
          show(element, visible);
          if (!element || !visible) continue;
          element.setAttribute(
            'transform',
            `translate(${gate.point.x} ${gate.point.y}) rotate(${projection.gateAngle}) scale(${gate.scale})`,
          );
          const final = impactVisible && index === projection.gateCount - 1;
          element.toggleAttribute('data-impact-gate', final);
          element.setAttribute(
            'opacity',
            String(final ? 0.9 : (critical ? 0.5 : 0.74) - index * 0.09),
          );
        }

        projection.maneuver(maneuver, session.position, forecast.velocity, hazard?.name);
        const holdPoint = projection.maneuverHazard;
        show(heldHazard.current, holdPoint.visible);
        if (holdPoint.visible) markAt(heldHazard.current, holdPoint.point);
        heldGates.current?.toggleAttribute('data-blocked', Boolean(maneuver?.held.obstruction));
        for (const [index, gate] of projection.maneuverGates.entries()) {
          const element = heldGates.current?.children[index];
          element?.setAttribute('visibility', gate.visible ? 'visible' : 'hidden');
          if (gate.visible)
            element?.setAttribute(
              'transform',
              `translate(${gate.point.x} ${gate.point.y}) rotate(${gate.angle}) scale(${cockpit ? 0.8 : 1})`,
            );
        }
        const range = projection.maneuverRange;
        show(rangeMark.current, range.visible);
        if (range.visible)
          rangeMark.current?.setAttribute(
            'transform',
            `translate(${range.to.x} ${range.to.y}) rotate(${range.angle})`,
          );

        const simulation = session.combat.simulation;
        let lastTrafficPoint: Vector2 | null = null;
        for (const { index, mark } of traffic) {
          const pass = critical ? undefined : forecast.traffic[index];
          const ship = pass ? simulation.ships.get(pass.id) : undefined;
          const point = trafficPoints[index];
          let visible = false;
          if (point && ship && !ship.health.destroyed && !ship.transferring) {
            session.presentShip(ship, shipPosition, shipOrientation);
            visible =
              projection.project(shipPosition, point) &&
              projection.onScreen(point, 14) &&
              (!impactVisible || point.distanceToSquared(impact) > 40 ** 2) &&
              (!holdPoint.visible || point.distanceToSquared(holdPoint.point) > 24 ** 2) &&
              (!lastTrafficPoint || point.distanceToSquared(lastTrafficPoint) > 48 ** 2);
            if (visible) {
              markAt(mark.current, point);
              lastTrafficPoint = point;
            }
          }
          show(mark.current, visible);
        }
        layer.current.hidden = !hazard && !lastTrafficPoint;
      },
    };
  }, [gates, traffic]);

  return (
    <div
      ref={layer}
      hidden
      aria-hidden="true"
      className="group pointer-events-none absolute inset-0 overflow-hidden text-instrument data-imminent:text-combat data-critical:text-collision-critical"
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 size-full"
        fill="none"
        strokeLinecap="round"
      >
        <defs>
          <path id={gateId} d={gateOutline} vectorEffect="non-scaling-stroke" />
        </defs>
        {gates.map(({ index, node }) => (
          <g
            key={index}
            ref={node}
            className="text-phosphor data-impact-gate:text-inherit"
            visibility="hidden"
          >
            <use href={`#${gateId}`} className="stroke-space/85" strokeWidth="3" />
            <use href={`#${gateId}`} stroke="currentColor" strokeWidth="1.5" />
          </g>
        ))}
        {traffic.map(({ index, mark }) => (
          <g key={index} ref={mark} className="stroke-traffic/85" visibility="hidden">
            <path d="M0 -5 5 0 0 5 -5 0Z" className="stroke-space/85" strokeWidth="3" />
            <path d="M0 -5 5 0 0 5 -5 0Z" strokeWidth="1.4" />
          </g>
        ))}
        <g
          ref={heldGates}
          className="stroke-traffic/80 data-blocked:stroke-instrument/85"
          strokeWidth="1.45"
        >
          {MANEUVER_GATE_TIMES.map((fraction) => (
            <g key={fraction} visibility="hidden">
              <path d={maneuverGate} className="stroke-space/85" strokeWidth="3.5" />
              <path d={maneuverGate} />
            </g>
          ))}
        </g>
        <g ref={heldHazard} className="stroke-instrument" strokeWidth="1.3" visibility="hidden">
          <path d="M0 -6 6 0 0 6 -6 0Z" className="fill-space/75" />
          <path d="M-2 -2 2 2M2 -2 -2 2" />
        </g>
        <path
          ref={rangeMark}
          d={maneuverLimit}
          className="stroke-traffic/70"
          strokeWidth="1.5"
          visibility="hidden"
        />
        <g ref={impactMark} stroke="currentColor" visibility="hidden">
          <path d={impactOutline} className="stroke-space" strokeWidth="4.5" />
          <path d={impactOutline} strokeWidth="1.8" />
          <path d="M0 -3 3 0 0 3 -3 0Z" fill="currentColor" stroke="none" />
          <g className="hidden group-data-critical:block">
            <path d={braceOutline} className="stroke-space" strokeWidth="6" />
            <path d={braceOutline} strokeWidth="3" />
          </g>
        </g>
      </svg>
    </div>
  );
});
