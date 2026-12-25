import { createRef, type Ref, useId, useImperativeHandle, useRef, useState } from 'react';
import { type PerspectiveCamera, Quaternion, Vector2, Vector3 } from 'three';
import {
  COLLISION_IMMINENT_SECONDS,
  COLLISION_WARNING_SECONDS,
  type CollisionPass,
  type CollisionWarning,
  MAX_COLLISION_TRAFFIC,
} from '@/engine/simulation/collisionForecast';
import {
  CollisionProjection,
  type CollisionViewport,
  MAX_TRAJECTORY_GATES,
} from '@/features/flight/camera/CollisionProjection';
import type { FlightSession } from '@/features/flight/FlightSession';
import { type CameraMode, useFlightStore } from '@/stores/flightStore';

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

const labelWidth = 144;
const gateOutline = 'M-14 -14H-26L-34 -6V6L-26 14H-14 M14 -14H26L34 -6V6L26 14H14';
const gateTips = 'M-40 0h3 M37 0h3 M-7 -14h3 M4 -14h3';
const impactOutline = 'M-8 -14h-8l-5 5v18l5 5h8 M8 -14h8l5 5v18l-5 5h-8 M0 -8 8 0 0 8 -8 0Z';
const line = (from: Vector2, to: Vector2) => `M${from.x} ${from.y}L${to.x} ${to.y}`;
const move = (element: HTMLElement, x: number, y: number) => {
  element.style.transform = `translate3d(${x}px,${y}px,0)`;
};

/** Draws the sampled forecast with the live camera without subscribing React to frame updates. */
export function CollisionGuidance({
  ref,
  active,
}: {
  ref: Ref<CollisionGuidanceView>;
  active: boolean;
}) {
  const alert = useFlightStore((state) => {
    const warning = active ? state.collisionWarning : null;
    if (!warning) return '';
    const severity = warning.seconds <= COLLISION_IMMINENT_SECONDS ? 'imminent' : 'warning';
    return `Collision ${severity}. ${warning.name}.`;
  });
  const layer = useRef<HTMLDivElement>(null);
  const impactMark = useRef<SVGGElement>(null);
  const impactLeader = useRef<SVGPathElement>(null);
  const impactLabel = useRef<HTMLDivElement>(null);
  const countdown = useRef<HTMLSpanElement>(null);
  const impactName = useRef<HTMLSpanElement>(null);
  const passStatus = useRef<HTMLSpanElement>(null);
  const gateId = useId();
  const [gates] = useState(() =>
    Array.from({ length: MAX_TRAJECTORY_GATES }, (_, index) => ({
      index,
      node: createRef<SVGGElement>(),
    })),
  );
  const [ticks] = useState(() =>
    Array.from({ length: COLLISION_WARNING_SECONDS }, (_, index) => ({
      seconds: index + 1,
      label: createRef<SVGTextElement>(),
    })),
  );
  const [traffic] = useState(() =>
    Array.from({ length: MAX_COLLISION_TRAFFIC }, (_, index) => ({
      index,
      mark: createRef<SVGGElement>(),
      trail: createRef<SVGPathElement>(),
      label: createRef<HTMLDivElement>(),
      name: createRef<HTMLSpanElement>(),
      clearance: createRef<HTMLSpanElement>(),
    })),
  );

  useImperativeHandle(ref, () => {
    const projection = new CollisionProjection();
    const endpoint = new Vector3();
    const shipPosition = new Vector3();
    const shipOrientation = new Quaternion();
    const impact = new Vector2();
    const trackEnd = new Vector2();
    const trafficPoints = traffic.map(() => new Vector2());
    const previousPasses: (CollisionPass | undefined)[] = [];
    let previousWarning: CollisionWarning | null = null;
    let impactVisible = false;

    return {
      get impactPoint() {
        return impactVisible ? impact : null;
      },
      hide() {
        impactVisible = false;
        layer.current?.toggleAttribute('hidden', true);
        if (passStatus.current?.textContent) passStatus.current.textContent = '';
      },
      present(session, camera, viewport, mode) {
        const forecast = session.collisionForecast;
        if (!forecast || !layer.current) return;
        const { warning, hazard } = forecast;
        const closePass = warning ? null : hazard;
        const readoutName = warning?.name ?? closePass?.name;
        const { width, height } = viewport;
        const forward = mode !== 'rear';
        const cockpit = mode === 'cockpit';
        projection.begin(camera, session.origin.position, viewport, cockpit ? session : undefined);
        layer.current.toggleAttribute('data-cockpit', cockpit);
        impactVisible =
          warning !== null &&
          forward &&
          projection.project(forecast.end, impact) &&
          projection.onScreen(impact, 24);
        const pathEnd = warning
          ? forecast.end
          : endpoint
              .copy(forecast.velocity)
              .multiplyScalar(COLLISION_WARNING_SECONDS)
              .add(session.position);
        const pathVisible =
          forward &&
          projection.trajectory(
            session.position,
            pathEnd,
            warning?.seconds ?? COLLISION_WARNING_SECONDS,
            mode,
          );
        const gateCount = pathVisible ? projection.gateCount : 0;
        for (const { index, node } of gates) {
          const element = node.current;
          if (!element) continue;
          const gate = projection.gates[index];
          const visible = index < gateCount && gate !== undefined;
          element.setAttribute('visibility', visible ? 'visible' : 'hidden');
          if (!visible) continue;
          element.setAttribute(
            'transform',
            `translate(${gate.point.x} ${gate.point.y}) rotate(${projection.gateAngle}) scale(${gate.scale})`,
          );
          const final = warning !== null && index === gateCount - 1;
          element.toggleAttribute('data-impact-gate', final);
          element.setAttribute('opacity', String(final ? 0.94 : 0.88 - index * 0.1));
        }

        for (let index = 0; index < ticks.length; index++) {
          const label = ticks[index]?.label.current;
          const tick = projection.ticks[index];
          if (!label || !tick) continue;
          const { x, y } = tick.point;
          const offset = cockpit ? 22 : 32;
          const toRight = cockpit
            ? projection.labelFits(x + offset, y - 8, 24, 14)
            : x + 54 <= width;
          const visible =
            pathVisible &&
            tick.visible &&
            (toRight || !cockpit || projection.labelFits(x - offset - 24, y - 8, 24, 14));
          label.setAttribute('visibility', visible ? 'visible' : 'hidden');
          if (!visible) continue;
          label.setAttribute('text-anchor', toRight ? 'start' : 'end');
          label.setAttribute('x', String(x + (toRight ? offset : -offset)));
          label.setAttribute('y', String(y + 3));
        }
        layer.current.toggleAttribute(
          'data-imminent',
          warning !== null && warning.seconds <= COLLISION_IMMINENT_SECONDS,
        );
        impactMark.current?.setAttribute('visibility', impactVisible ? 'visible' : 'hidden');
        let impactLabelX = width * 0.5 - labelWidth / 2;
        let impactLabelY = height * 0.38;
        if (impactVisible) {
          impactMark.current?.setAttribute('transform', `translate(${impact.x} ${impact.y})`);
        }
        if (cockpit) {
          const anchor = projection.cockpitReadout;
          impactLabelX = Math.max(12, Math.min(width - labelWidth - 12, anchor.x - labelWidth / 2));
          impactLabelY = Math.max(80, Math.min(height - 104, anchor.y - 20));
        }
        if (impactVisible && !cockpit) {
          const side = impact.x + labelWidth + 48 <= width ? 1 : -1;
          impactLabelX = side === 1 ? impact.x + 37 : impact.x - labelWidth - 37;
          impactLabelY = Math.max(70, Math.min(height - 104, impact.y - 28));
          impactLeader.current?.setAttribute(
            'd',
            `M${impact.x + side * 21} ${impact.y}L${impact.x + side * 30} ${impactLabelY + 10}h${side * 5}`,
          );
        } else impactLeader.current?.setAttribute('d', '');
        if (impactLabel.current) {
          impactLabel.current.hidden = !readoutName;
          impactLabel.current.toggleAttribute('data-detached', cockpit || !impactVisible);
          impactLabel.current.toggleAttribute('data-close-pass', closePass !== null);
          if (readoutName) move(impactLabel.current, impactLabelX, impactLabelY);
        }
        if (warning && warning !== previousWarning && countdown.current)
          countdown.current.textContent = `${Math.max(0.1, warning.seconds).toFixed(1)} s`;
        if (impactName.current && readoutName && impactName.current.textContent !== readoutName)
          impactName.current.textContent = readoutName;
        const status = closePass ? `Close pass. ${closePass.name}.` : '';
        if (passStatus.current && passStatus.current.textContent !== status)
          passStatus.current.textContent = status;
        previousWarning = warning;

        const simulation = session.combat.simulation;
        let lastTrafficPoint: Vector2 | null = null;
        for (let index = 0; index < traffic.length; index++) {
          const slot = traffic[index];
          const point = trafficPoints[index];
          if (!slot || !point || !slot.label.current) continue;
          const pass = forward ? forecast.traffic[index] : undefined;
          const ship = pass ? simulation.ships.get(pass.id) : undefined;
          let visible = false;
          if (ship && !ship.health.destroyed && !ship.transferring) {
            simulation.present(ship, shipPosition, shipOrientation);
            visible =
              projection.project(shipPosition, point) &&
              projection.onScreen(point, 30) &&
              (!impactVisible || point.distanceToSquared(impact) > 40 ** 2) &&
              (!readoutName ||
                point.x < impactLabelX - 40 ||
                point.x > impactLabelX + labelWidth + 40 ||
                Math.abs(point.y - impactLabelY) > 48) &&
              (!lastTrafficPoint || point.distanceToSquared(lastTrafficPoint) > 85 ** 2);
          }
          slot.mark.current?.setAttribute('visibility', visible ? 'visible' : 'hidden');
          slot.label.current.hidden = !visible;
          if (!visible || !pass) {
            slot.trail.current?.setAttribute('d', '');
            continue;
          }
          lastTrafficPoint = point;
          slot.mark.current?.setAttribute('transform', `translate(${point.x} ${point.y})`);
          const drawTrail =
            projection.project(shipPosition.add(pass.travel), trackEnd) &&
            projection.clipTrafficTrail(point, trackEnd) &&
            trackEnd.distanceToSquared(point) > 8 ** 2;
          slot.trail.current?.setAttribute('d', drawTrail ? line(point, trackEnd) : '');
          const labelX = Math.max(8, Math.min(width - 120, point.x - 56));
          let labelY = point.y - 36;
          if (cockpit && !projection.labelFits(labelX, labelY, 112, 24)) labelY = point.y + 10;
          slot.label.current.hidden = cockpit && !projection.labelFits(labelX, labelY, 112, 24);
          move(slot.label.current, labelX, labelY);
          if (previousPasses[index] !== pass) {
            if (slot.name.current) slot.name.current.textContent = pass.name;
            if (slot.clearance.current)
              slot.clearance.current.textContent = `${Math.max(1, Math.round(pass.clearance))} m pass`;
            previousPasses[index] = pass;
          }
        }
        layer.current.hidden = !readoutName && !lastTrafficPoint;
      },
    };
  }, [gates, ticks, traffic]);

  return (
    <>
      <span role="alert" className="sr-only">
        {alert}
      </span>
      <span ref={passStatus} role="status" className="sr-only" />
      <div
        ref={layer}
        hidden
        aria-hidden="true"
        className="group pointer-events-none absolute inset-0 overflow-hidden text-instrument data-imminent:text-combat"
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
            <g key={index} ref={node} className="text-phosphor data-impact-gate:text-inherit">
              <use href={`#${gateId}`} className="stroke-space/85" strokeWidth="4" />
              <use href={`#${gateId}`} stroke="currentColor" strokeWidth="1.65" />
              <path
                d={gateTips}
                stroke="currentColor"
                strokeWidth="1.4"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}
          {ticks.map(({ seconds, label }) => (
            <text
              key={seconds}
              ref={label}
              className="fill-phosphor stroke-space/85 stroke-3 text-[11px] [paint-order:stroke_fill]"
            >
              {seconds} s
            </text>
          ))}
          {traffic.map(({ index, mark, trail }) => (
            <g key={index} className="stroke-traffic/90" strokeWidth="1.35">
              <path ref={trail} strokeDasharray="3 5" />
              <g ref={mark}>
                <path d="M0 -6 6 0 0 6 -6 0Z" className="fill-space/75" />
              </g>
            </g>
          ))}
          <g ref={impactMark} stroke="currentColor">
            <path d={impactOutline} className="stroke-space" strokeWidth="4.5" />
            <path d={impactOutline} strokeWidth="1.8" />
            <path d="M0 -3 3 0 0 3 -3 0Z" fill="currentColor" stroke="none" />
          </g>
          <path ref={impactLeader} stroke="currentColor" strokeWidth="1.2" />
        </svg>
        <div
          ref={impactLabel}
          style={{ width: labelWidth }}
          className="group/impact absolute top-0 left-0 tracking-wider data-detached:text-center group-data-cockpit:border-t group-data-cockpit:border-current/60 group-data-cockpit:bg-space/65 group-data-cockpit:py-1"
        >
          <span className="flex items-baseline gap-2 group-data-detached/impact:justify-center group-data-close-pass/impact:hidden">
            <span ref={countdown} className="text-[22px]/6 tracking-wide tabular-nums" />
            <span className="text-[10px]">Impact</span>
          </span>
          <span className="hidden text-[13px]/6 group-data-close-pass/impact:block">
            Close pass
          </span>
          <span ref={impactName} className="block truncate text-[11px]/4" />
        </div>
        {traffic.map(({ index, label, name, clearance }) => (
          <div
            key={index}
            ref={label}
            className="absolute top-0 left-0 w-28 text-center text-[11px]/3 tracking-wide text-traffic"
          >
            <span ref={name} className="block truncate" />
            <span ref={clearance} className="text-[10px]" />
          </div>
        ))}
      </div>
    </>
  );
}
