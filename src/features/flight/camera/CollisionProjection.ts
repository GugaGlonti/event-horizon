import { type PerspectiveCamera, type Quaternion, Vector2, Vector3 } from 'three';
import type { VectorLike } from '@/engine/math/linear';
import { COLLISION_WARNING_SECONDS } from '@/engine/simulation/collisionForecast';
import {
  COCKPIT_COLLISION_READOUT,
  COCKPIT_HUD_GLASS,
  type CockpitPoint,
} from '@/features/flight/cockpitGeometry';
import { GAME_CONFIG } from '@/features/flight/config';

const PATH_LEAD_M = { chase: 8, cockpit: 6 } as const;
const TICK_SPACING_PX = 25;
const GATE_EDGE_INSET_PX = 42;
const GATE_END_BUFFER_PX = 28;
export const MAX_TRAJECTORY_GATES = 5;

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
  readonly cockpitReadout = new Vector2();
  readonly gates = Array.from({ length: MAX_TRAJECTORY_GATES }, () => ({
    point: new Vector2(),
    scale: 0,
  }));
  gateCount = 0;
  gateAngle = 0;
  readonly ticks = Array.from({ length: COLLISION_WARNING_SECONDS }, () => ({
    point: new Vector2(),
    visible: false,
  }));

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
    const { width, height } = this.viewport;
    this.glassVisible = false;
    this.cockpitReadout.set(width * 0.5, height * 0.7);
    this.cockpitOrigin
      .fromArray(GAME_CONFIG.camera.cockpitOffset)
      .applyQuaternion(pose.orientation)
      .add(pose.renderPosition);
    for (let index = 0; index < this.glass.length; index++) {
      const vertex = COCKPIT_HUD_GLASS[index];
      const screen = this.glass[index];
      if (!vertex || !screen || !this.projectCanopyPoint(vertex, pose.orientation, screen)) return;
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
    this.projectCanopyPoint(COCKPIT_COLLISION_READOUT, pose.orientation, this.cockpitReadout);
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

  onScreen({ x, y }: Vector2, margin: number) {
    return this.inFlightView(x, y, margin);
  }

  labelFits(x: number, y: number, width: number, height: number) {
    return (
      this.inFlightView(x, y, 4) &&
      this.inFlightView(x + width, y, 4) &&
      this.inFlightView(x, y + height, 4) &&
      this.inFlightView(x + width, y + height, 4)
    );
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

  clipTrafficTrail(from: Vector2, end: Vector2) {
    if (!this.cockpit) return true;
    const dx = end.x - from.x;
    const dy = end.y - from.y;
    if (!this.clipFlightView(from.x, from.y, dx, dy, 7)) return false;
    end.set(from.x + dx * this.visibleRange.y, from.y + dy * this.visibleRange.y);
    return true;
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
    for (const tick of this.ticks) tick.visible = false;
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

    let last = this.start;
    for (let index = 0; index < this.ticks.length; index++) {
      const tick = this.ticks[index];
      const time = index + 1;
      if (time >= seconds) break;
      const fraction = time / seconds;
      if (!tick || fraction <= lead) continue;
      this.point.copy(position).addScaledVector(displacement, fraction);
      if (
        this.project(this.point, tick.point) &&
        this.onScreen(tick.point, 24) &&
        tick.point.distanceToSquared(last) >= TICK_SPACING_PX ** 2 &&
        tick.point.distanceToSquared(this.end) >= 14 ** 2
      ) {
        tick.visible = true;
        last = tick.point;
      }
    }
    return true;
  }
}
