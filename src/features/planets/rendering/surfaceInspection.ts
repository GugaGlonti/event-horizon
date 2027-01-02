import { createContext } from 'react';
import { Vector3 } from 'three';
import { Vector3 as Point, Quaternion } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { skyAt } from '@/engine/planetary/telemetry';
import { atmosphericDensity, surfaceHeight } from '@/engine/planetary/terrain';
import type { RenderOrigin } from '@/engine/world/RenderOrigin';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';

// Owned by one free city camera. Never move the pilot, ship, or render origin
// to request detail. In Main and on foot the session's viewer remains authoritative.
export class SurfaceInspection {
  readonly position = new Vector3();
  readonly focus = new Vector3();
  altitude = 0;
  density = 0;
  sky: ReturnType<typeof skyAt> | null = null;
  private sampledAt = -Infinity;
  blocks: readonly string[] = [];
  private readonly radial = new Point();
  private readonly spin = new Quaternion();

  readonly bodyId: string;
  constructor(bodyId: string) {
    this.bodyId = bodyId;
  }

  update(world: SystemRuntime, origin: RenderOrigin, eye: Vector3, direction: Vector3) {
    const body = world.definition.bodies.find((b) => b.id === this.bodyId);
    const center = world.positions.get(this.bodyId);
    if (!body || !center) return;
    origin.toLogical(eye, this.position);
    const radial = this.radial.subVectors(this.position, center);
    const distance = radial.length();
    radial.normalize();
    const down = -radial.dot(direction);
    radial.applyQuaternion(bodyRotation(body, world.time, this.spin).invert());
    this.altitude = Math.max(0, distance - body.radius - surfaceHeight(body, radial));

    this.density = atmosphericDensity(body, this.altitude);
    // Match the flight telemetry cadence for weather and local solar elevation.
    if (Math.abs(world.time - this.sampledAt) >= 0.1) {
      this.sky = skyAt(world, body, radial, this.altitude);
      this.sampledAt = world.time;
    }

    // At altitude the ground below the camera can be outside the city. Prioritize
    // the viewed district, limiting look-ahead near the horizon and at street level.
    const lead = down > 0 ? this.altitude * Math.min(1.5, 1 / down, 4 * down) : 0;
    this.focus.copy(this.position).addScaledVector(direction, lead);
  }
}

export const SurfaceInspectionContext = createContext<SurfaceInspection | null>(null);

// Reveal the lab only once terrain has replaced the orbital fallback.
export const SurfaceReadyContext = createContext<((bodyId: string) => void) | null>(null);
