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
import { GateClearance, near, type SightPoint } from '@/features/flight/camera/sightLayout';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { FlightPathView } from './FlightPath';

export interface CollisionGuidanceView {
  readonly hazardPoint: Readonly<Vector2> | null;
  readonly velocityPoint: SightPoint | null;
  hide(velocity: SightPoint | null): void;
  present(
    session: FlightSession,
    camera: PerspectiveCamera,
    viewport: CollisionViewport,
    mode: 'chase' | 'cockpit',
    path: FlightPathView | null | undefined,
  ): void;
}

const gateOutline = 'M-14 -14H-29V-4M14 -14H29V-4M-29 4V14H-14M29 4V14H14';
const impactOutline = 'M-7 -7L7 7M-7 7L7 -7';
const braceOutline = 'M-20 -6v12M20 -6v12';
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
  const bearingMark = useRef<SVGGElement>(null);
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
    const nose = new Vector2();
    const gateClearance = gates.map(() => new GateClearance());
    const heldClearance = MANEUVER_GATE_TIMES.map(() => new GateClearance());
    let velocity: SightPoint | null = null;
    let hazardPoint: Vector2 | null = null;

    const hide = (point: SightPoint | null) => {
      velocity = point;
      if (hazardPoint) {
        show(bearingMark.current, false);
        show(impactMark.current, false);
      }
      hazardPoint = null;
      if (layer.current) layer.current.hidden = true;
    };

    return {
      get hazardPoint() {
        return hazardPoint;
      },
      get velocityPoint() {
        return velocity;
      },
      hide,
      present(session, camera, viewport, mode, path) {
        const forecast = session.collisionForecast;
        if (!forecast || !layer.current) {
          hide(path?.project(camera, viewport, null) ?? null);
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

        const impactVisible =
          warning !== null &&
          projection.project(forecast.end, impact) &&
          projection.onScreen(impact, critical ? 24 : 14);
        nose.set(viewport.width / 2, viewport.height / 2);
        const bearing =
          !!warning && !impactVisible && projection.hazardBearing(forecast.end, impact);
        show(bearingMark.current, bearing);
        if (bearing) {
          const angle = (Math.atan2(impact.y - nose.y, impact.x - nose.x) * 180) / Math.PI;
          bearingMark.current?.setAttribute(
            'transform',
            `translate(${impact.x} ${impact.y}) rotate(${angle})`,
          );
        }
        const hit = impactVisible || bearing ? impact : null;
        hazardPoint = hit;
        velocity = path?.project(camera, viewport, hit) ?? null;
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

        let previous: SightPoint | null = null;
        for (const { index, node } of gates) {
          const element = node.current;
          const gate = projection.gates[index];
          const visible =
            index < projection.gateCount &&
            gate !== undefined &&
            !!gateClearance[index]?.allows(
              gate.point,
              33 * gate.scale + 2,
              nose,
              hit,
              velocity,
              previous,
              critical,
            );
          show(element, visible);
          if (!element || !visible || !gate) continue;
          previous = gate.point;
          element.setAttribute(
            'transform',
            `translate(${gate.point.x} ${gate.point.y}) rotate(${projection.gateAngle}) scale(${gate.scale})`,
          );
          element.setAttribute('opacity', String((critical ? 0.48 : 0.68) - index * 0.08));
        }

        projection.maneuver(maneuver, session.position, forecast.velocity, hazard);
        const holdPoint = projection.maneuverHazard;
        const showHold =
          holdPoint.visible && !near(holdPoint.point, hit, 30) && !near(holdPoint.point, nose, 16);
        show(heldHazard.current, showHold);
        if (showHold) markAt(heldHazard.current, holdPoint.point);
        heldGates.current?.toggleAttribute('data-blocked', Boolean(maneuver?.held.obstruction));
        previous = null;
        for (const [index, gate] of projection.maneuverGates.entries()) {
          const element = heldGates.current?.children[index];
          const visible =
            gate.visible &&
            !!heldClearance[index]?.allows(
              gate.point,
              cockpit ? 15 : 18,
              nose,
              hit,
              velocity,
              previous,
              critical,
            );
          element?.setAttribute('visibility', visible ? 'visible' : 'hidden');
          if (!visible) continue;
          previous = gate.point;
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
              !near(point, nose, 16) &&
              !near(point, velocity, 26) &&
              !near(point, hit, 40) &&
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
            data-trajectory=""
            className="text-phosphor"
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
          data-held=""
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
        <g ref={bearingMark} data-hazard-bearing="" visibility="hidden">
          <path d="M-6 -8L8 0L-6 8Z" fill="currentColor" className="stroke-space" strokeWidth="2" />
          <circle r="2" className="fill-space" />
        </g>
        <g data-impact="" ref={impactMark} stroke="currentColor" visibility="hidden">
          <path d={impactOutline} className="stroke-space" strokeWidth="5.5" />
          <path d={impactOutline} strokeWidth="2.6" />
          <g className="hidden group-data-critical:block">
            <path d={braceOutline} className="stroke-space" strokeWidth="6" />
            <path d={braceOutline} strokeWidth="3" />
          </g>
        </g>
      </svg>
    </div>
  );
});
