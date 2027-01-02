import { type PerspectiveCamera, type Quaternion, Vector2, Vector3 } from 'three';
import type { ShipModel } from '@/engine/fleet/definitions';
import { Vector3 as FlightVector, type VectorLike } from '@/engine/math/linear';
import { type CollisionHazard, sameHazard } from '@/engine/simulation/collisionForecast';
import { type ManeuverPreview, maneuverPointAt } from '@/engine/simulation/ManeuverForecast';
import { flightDeck, windshield } from '@/features/flight/cockpit/deck';
import { COCKPIT_HUD_GLASS, type CockpitPoint } from '@/features/flight/cockpitGeometry';
import { GAME_CONFIG } from '@/features/flight/config';
import { SIGHT_EDGE, SIGHT_HALF_HEIGHT } from './sightLayout';

const PATH_LEAD_M = { chase: 8, cockpit: 6 } as const;
const GATE_EDGE_INSET_PX = 42;
const GATE_END_BUFFER_PX = 28;
export const MAX_TRAJECTORY_GATES = 5;
export const MANEUVER_GATE_TIMES = [0.19, 0.4, 0.65, 0.9] as const;

function clipAxis(start: number, delta: number, min: number, max: number, range: Vector2) {
  if (delta === 0) return start >= min && start <= max;
  const a = (min - start) / delta;
  const b = (max - start) / delta;
  range.x = Math.max(range.x, Math.min(a, b));
  range.y = Math.min(range.y, Math.max(a, b));
  return range.x <= range.y;
}

export interface CollisionViewport {
  readonly width: number;
  readonly height: number;
}

interface CockpitPose {
  readonly currentModel?: Pick<ShipModel, 'asset' | 'camera'> | null;
  readonly renderPosition: Readonly<Vector3>;
  readonly orientation: Readonly<Quaternion>;
}

/** Reuses view-space scratch vectors after the camera and render origin have been updated. */
export class CollisionProjection {
  private readonly viewStart = new Vector3();
  private readonly viewEnd = new Vector3();
  private readonly point = new Vector3();
  private readonly displacement = new Vector3();
  private readonly visibleRange = new Vector2();
  private readonly cockpitOrigin = new Vector3();
  private readonly glass = COCKPIT_HUD_GLASS.map(() => new Vector2());
  private readonly glassEdges = COCKPIT_HUD_GLASS.map(() => ({ x: 0, y: 0, offset: 0 }));
  private cockpit = false;
  private glassVisible = false;
  private camera!: PerspectiveCamera;
  private origin!: VectorLike;
  private viewport!: CollisionViewport;
  readonly start = new Vector2();
  readonly end = new Vector2();
  private readonly maneuverPoint = new FlightVector();
  private readonly straightPoint = new FlightVector();
  private readonly straightScreen = new Vector2();
  readonly maneuverGates = MANEUVER_GATE_TIMES.map((fraction) => ({
    fraction,
    point: new Vector2(),
    visible: false,
    angle: 0,
  }));
  readonly maneuverRange = { from: new Vector2(), to: new Vector2(), visible: false, angle: 0 };
  readonly maneuverHazard = { point: new Vector2(), visible: false };
  readonly gates = Array.from({ length: MAX_TRAJECTORY_GATES }, () => ({
    point: new Vector2(),
    scale: 0,
  }));
  gateCount = 0;
  gateAngle = 0;

  begin(
    camera: PerspectiveCamera,
    origin: VectorLike,
    viewport: CollisionViewport,
    cockpitPose?: CockpitPose,
  ) {
    this.camera = camera;
    this.origin = origin;
    this.viewport = viewport;
    this.cockpit = cockpitPose !== undefined;
    if (cockpitPose) this.projectWindshield(cockpitPose);
  }

  private projectWindshield(pose: CockpitPose) {
    this.glassVisible = false;
    this.cockpitOrigin
      .fromArray(pose.currentModel?.camera ?? GAME_CONFIG.camera.cockpitOffset)
      .applyQuaternion(pose.orientation)
      .add(pose.renderPosition);
    const fitted = flightDeck(pose.currentModel ?? null);
    if (fitted) {
      const [lower, side, mid, upper, top, sill] = windshield[fitted];
      const { width, height } = this.viewport;
      const scaleX = Math.min(width / 1600, height / 900);
      const scaleY = height / 900;
      for (let i = 0; i < this.glass.length; i++) {
        const pair = Math.min(i, 6 - i);
        const x = pair === 0 ? lower : pair === 1 ? side : pair === 2 ? upper : 0;
        const y = pair === 0 ? -sill : pair === 1 ? mid : pair === 2 ? top : top + 10;
        this.glass[i]?.set(width / 2 + (i < 3 ? -x : x) * scaleX, height / 2 - y * scaleY);
      }
    } else
      for (let index = 0; index < this.glass.length; index++) {
        const vertex = COCKPIT_HUD_GLASS[index];
        const screen = this.glass[index];
        if (!vertex || !screen || !this.projectCanopyPoint(vertex, pose.orientation, screen))
          return;
      }

    // The projected outline is clockwise in screen coordinates. Inward unit normals
    // let the clip use pixel margins for the rendered line weight and gate size.
    for (let index = 0; index < this.glass.length; index++) {
      const a = this.glass[index];
      const b = this.glass[(index + 1) % this.glass.length];
      const edge = this.glassEdges[index];
      if (!a || !b || !edge) return;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      if (length < 1) return;
      edge.x = -dy / length;
      edge.y = dx / length;
      edge.offset = edge.x * a.x + edge.y * a.y;
    }
    this.glassVisible = true;
  }

  private projectCanopyPoint(point: CockpitPoint, orientation: Readonly<Quaternion>, out: Vector2) {
    const view = this.viewStart
      .fromArray(point)
      .applyQuaternion(orientation)
      .add(this.cockpitOrigin)
      .applyMatrix4(this.camera.matrixWorldInverse);
    if (view.z > -this.camera.near) return false;
    this.toScreen(view, out);
    return true;
  }

  private toView(point: VectorLike, out: Vector3) {
    return out.copy(point).sub(this.origin).applyMatrix4(this.camera.matrixWorldInverse);
  }

  private toScreen(view: Vector3, out: Vector2) {
    const { width, height } = this.viewport;
    view.applyMatrix4(this.camera.projectionMatrix);
    out.set((1 + view.x) * width * 0.5, (1 - view.y) * height * 0.5);
  }

  project(position: VectorLike, out: Vector2) {
    const view = this.toView(position, this.viewStart);
    if (view.z > -this.camera.near) return false;
    this.toScreen(view, out);
    return true;
  }

  /** Off glass, show only the bearing. Project before dividing by depth
   * so turning past ninety degrees never mirrors a hazard behind the pilot. */
  hazardBearing(position: VectorLike, out: Vector2) {
    const view = this.toView(position, this.viewStart);
    const { width, height } = this.viewport;
    const lens = this.camera.projectionMatrix.elements;
    const x = view.x * lens[0] * width;
    const y = -view.y * lens[5] * height;
    const length = Math.hypot(x, y);
    if (length < 1e-6) return false;
    const scale = (height * SIGHT_EDGE) / (2 * SIGHT_HALF_HEIGHT * length);
    out.set(width / 2 + x * scale, height / 2 + y * scale);
    return this.onScreen(out, 12);
  }

  onScreen({ x, y }: Vector2, margin: number) {
    return this.inFlightView(x, y, margin);
  }

  private inFlightView(x: number, y: number, margin: number) {
    const { width, height } = this.viewport;
    if (!(x >= margin && x <= width - margin && y >= margin && y <= height - margin)) return false;
    if (!this.cockpit) return true;
    if (!this.glassVisible) return false;
    for (const edge of this.glassEdges) {
      if (x * edge.x + y * edge.y < edge.offset + margin) return false;
    }
    return true;
  }

  private clipFlightView(x: number, y: number, dx: number, dy: number, inset: number) {
    const { width, height } = this.viewport;
    const range = this.visibleRange.set(0, 1);
    if (
      width <= 2 * inset ||
      height <= 2 * inset ||
      !clipAxis(x, dx, inset, width - inset, range) ||
      !clipAxis(y, dy, inset, height - inset, range)
    )
      return false;
    if (!this.cockpit) return true;
    if (!this.glassVisible) return false;
    for (const edge of this.glassEdges) {
      const start = x * edge.x + y * edge.y - edge.offset - inset;
      const delta = dx * edge.x + dy * edge.y;
      if (delta > 0) range.x = Math.max(range.x, -start / delta);
      else if (delta < 0) range.y = Math.min(range.y, -start / delta);
      else if (start < 0) return false;
      if (range.x > range.y) return false;
    }
    return true;
  }

  maneuver(
    preview: ManeuverPreview | null,
    start: VectorLike,
    velocity: VectorLike,
    primaryHazard?: CollisionHazard | null,
  ) {
    const range = this.maneuverRange;
    range.visible = false;
    this.maneuverHazard.visible = false;
    for (const gate of this.maneuverGates) gate.visible = false;
    if (!preview) return;

    const { held, best, comparisonSeconds } = preview;
    if (held.obstruction && !sameHazard(held.obstruction, primaryHazard)) {
      const { point } = this.maneuverHazard;
      maneuverPointAt(held.points, held.obstruction.seconds, this.maneuverPoint);
      this.maneuverHazard.visible =
        this.project(this.maneuverPoint, point) && this.onScreen(point, 16);
    }
    const end = Math.min(comparisonSeconds, held.obstruction?.seconds ?? comparisonSeconds);
    let previous: Vector2 | null = null;
    for (const gate of this.maneuverGates) {
      const time = gate.fraction * end;
      maneuverPointAt(held.points, time, this.maneuverPoint);
      if (!this.project(this.maneuverPoint, gate.point) || !this.onScreen(gate.point, 24)) continue;
      this.straightPoint.copy(start).addScaledVector(velocity, time);
      const separates =
        !this.project(this.straightPoint, this.straightScreen) ||
        this.straightScreen.distanceToSquared(gate.point) >= 11 ** 2;
      gate.visible = separates && (!previous || previous.distanceToSquared(gate.point) >= 14 ** 2);
      if (gate.visible) {
        maneuverPointAt(held.points, Math.min(end, time + 0.075), this.maneuverPoint);
        if (this.project(this.maneuverPoint, this.straightScreen)) {
          const dx = this.straightScreen.x - gate.point.x;
          const dy = this.straightScreen.y - gate.point.y;
          gate.angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
        }
        previous = gate.point;
      }
    }
    if (preview.action === 'brake' || best === held || best.obstruction || !best.comparisonPoint)
      return;
    this.straightPoint.copy(start).addScaledVector(velocity, comparisonSeconds);
    const from = this.toView(held.comparisonPoint ?? this.straightPoint, this.viewStart);
    const to = this.toView(best.comparisonPoint, this.viewEnd);
    const near = -this.camera.near;
    if (from.z > near) return;
    if (to.z > near) to.lerp(from, (near - to.z) / (from.z - to.z));
    this.toScreen(from, range.from);
    this.toScreen(to, range.to);
    if (!this.onScreen(range.from, 18)) return;
    const dx = range.to.x - range.from.x;
    const dy = range.to.y - range.from.y;
    if (!this.clipFlightView(range.from.x, range.from.y, dx, dy, 24)) return;
    range.to.set(range.from.x + dx * this.visibleRange.y, range.from.y + dy * this.visibleRange.y);
    if (range.from.distanceToSquared(range.to) < 18 ** 2) return;
    range.visible = true;
    range.angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  }

  private spaceGates() {
    const { x, y } = this.start;
    const dx = this.end.x - x;
    const dy = this.end.y - y;
    if (!this.clipFlightView(x, y, dx, dy, this.cockpit ? 34 : GATE_EDGE_INSET_PX)) return;
    const range = this.visibleRange;
    const length = Math.hypot(dx, dy);
    // Keep the terminal symbol clear and distribute gates over the visible projection.
    const end = Math.min(range.y, 1 - GATE_END_BUFFER_PX / Math.max(1, length));
    const span = (end - range.x) * length;
    if (span < 12) return;
    this.gateCount = Math.min(
      this.cockpit ? 4 : MAX_TRAJECTORY_GATES,
      1 + Math.floor(span / (this.cockpit ? 24 : 28)),
    );
    this.gateAngle = (Math.atan2(dx, -dy) * 180) / Math.PI;
    const baseScale = Math.min(1, Math.max(0.52, span / 104)) * (this.cockpit ? 0.8 : 1);
    for (let index = 0; index < this.gateCount; index++) {
      const gate = this.gates[index];
      if (!gate) continue;
      const progress = index / Math.max(1, this.gateCount - 1);
      const fraction = range.x + (end - range.x) * progress * (1.22 - 0.22 * progress);
      gate.point.set(x + dx * fraction, y + dy * fraction);
      gate.scale = baseScale * (1 - progress * 0.58);
    }
  }

  /** Clip to the near plane before dividing by depth, so the path never flips across the camera. */
  trajectory(
    position: VectorLike,
    endpoint: VectorLike,
    seconds: number,
    mode: keyof typeof PATH_LEAD_M = 'chase',
  ) {
    this.gateCount = 0;
    const displacement = this.displacement.subVectors(endpoint, position);
    const distance = displacement.length();
    const leadMetres = PATH_LEAD_M[mode];
    if (distance <= leadMetres || seconds <= 0) return false;
    const lead = leadMetres / distance;
    const from = this.toView(
      this.point.copy(position).addScaledVector(displacement, lead),
      this.viewStart,
    );
    const to = this.toView(endpoint, this.viewEnd);
    const clip = -this.camera.near;
    if (from.z > clip && to.z > clip) return false;
    if (from.z > clip) from.lerp(to, (clip - from.z) / (to.z - from.z));
    else if (to.z > clip) to.lerp(from, (clip - to.z) / (from.z - to.z));
    this.toScreen(from, this.start);
    this.toScreen(to, this.end);
    this.spaceGates();

    return true;
  }
}
