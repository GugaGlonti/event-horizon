import { type PerspectiveCamera, Vector3 } from 'three';
import { sweepSphere } from '@/engine/physics/spheres';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { NavigationMarker } from '@/features/exploration/planetMarkers';

export const RETICLE_RADIUS = 32;
const SWITCH_MARGIN = 4;
const RADIUS_SQUARED = RETICLE_RADIUS ** 2;

/** Uses the same rendered camera for the contact dots and the Tab candidate. */
export class ContactReticle {
  private readonly cameraPosition = new Vector3();
  private readonly view = new Vector3();
  private readonly segment = new Vector3();
  private readonly offset = new Vector3();
  private readonly candidates: NavigationMarker[] = [];
  private candidateCount = 0;
  private previous: string | null = null;
  private dots = '';

  begin(camera: PerspectiveCamera, origin: { x: number; y: number; z: number }) {
    this.cameraPosition.copy(camera.position).add(origin);
    this.candidateCount = 0;
    this.dots = '';
  }

  reset() {
    this.previous = null;
  }

  visible(id: string, position: { x: number; y: number; z: number }, world: SystemRuntime) {
    // Charted points on the far side of a body stay on the chart until they come over the horizon.
    this.segment.copy(position).sub(this.cameraPosition);
    const length = this.segment.length();
    this.segment.multiplyScalar(Math.max(0, 1 - 25 / Math.max(1, length)));
    for (const body of world.definition.bodies) {
      if (body.id === id) continue;
      const center = world.positions.get(body.id);
      if (!center) continue;
      this.offset.subVectors(this.cameraPosition, center);
      if (this.offset.lengthSq() <= body.radius ** 2) continue;
      if (
        sweepSphere(
          this.offset.x,
          this.offset.y,
          this.offset.z,
          this.segment.x,
          this.segment.y,
          this.segment.z,
          body.radius,
        ) !== null
      )
        return false;
    }

    return true;
  }

  add(
    contact: { id: string; name: string },
    position: { x: number; y: number; z: number },
    world: SystemRuntime,
    camera: PerspectiveCamera,
    origin: { x: number; y: number; z: number },
    viewport: { width: number; height: number },
    instrumentInset: number,
    distance: number,
  ) {
    const view = this.view.copy(position).sub(origin).applyMatrix4(camera.matrixWorldInverse);
    if (view.z >= -camera.near || view.z < -camera.far) return;
    const { width, height } = viewport;
    const halfWidth = width / 2;
    const halfHeight = height / 2;
    const x =
      halfWidth + ((view.x * (camera.projectionMatrix.elements[0] ?? 1)) / -view.z) * halfWidth;
    const y =
      halfHeight - ((view.y * (camera.projectionMatrix.elements[5] ?? 1)) / -view.z) * halfHeight;
    if (x < 0 || x > width || y < 0 || y > height - instrumentInset) return;

    if (!this.visible(contact.id, position, world)) return;

    this.dots += `M${Math.round(x)} ${Math.round(y)}h.01`;
    const distanceSquared = (x - halfWidth) ** 2 + (y - halfHeight) ** 2;
    if (distanceSquared > RADIUS_SQUARED) return;
    const index = this.candidateCount++;
    this.candidates[index] ??= {
      id: '',
      name: '',
      surfaceDistance: 0,
      x: 0,
      y: 0,
      angle: 0,
      behind: false,
      edge: null,
      role: 'suggested',
    };
    const marker = this.candidates[index];
    marker.id = contact.id;
    marker.name = contact.name;
    marker.surfaceDistance = distance;
    marker.x = x;
    marker.y = y;
  }

  finish(viewport: { width: number; height: number }, lockedId: string | null) {
    let best: NavigationMarker | null = null;
    let bestScore = Infinity;
    for (let index = 0; index < this.candidateCount; index++) {
      const marker = this.candidates[index];
      if (!marker) continue;
      const distance = Math.hypot(marker.x - viewport.width / 2, marker.y - viewport.height / 2);
      const score = distance - (marker.id === this.previous ? SWITCH_MARGIN : 0);
      if (score < bestScore || (score === bestScore && marker.id < (best?.id ?? ''))) {
        best = marker;
        bestScore = score;
      }
    }
    this.previous = best?.id ?? null;
    return { dots: this.dots, candidate: best?.id === lockedId ? null : best };
  }
}
