import {
  EqualStencilFunc,
  GreaterDepth,
  type PerspectiveCamera,
  ReplaceStencilOp,
  type Vector3Like,
} from 'three';
import { sweepSphere } from '@/engine/physics/spheres';
import type { RenderOrigin } from '@/engine/world/RenderOrigin';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

// Draw solid bodies last in the opaque queue. Only surfaces that pass the depth test
// against the ship, cockpit and other foreground objects mark the flight canvas stencil.
export const PLANET_SURFACE_ORDER = 1;
export const planetSurfaceStencil = {
  stencilWrite: true,
  stencilRef: 1,
  stencilZPass: ReplaceStencilOp,
} as const;

// Read that mask after transparent weather, without changing either buffer.
export const behindPlanet = {
  stencilWrite: true,
  stencilWriteMask: 0,
  stencilFunc: EqualStencilFunc,
  stencilFuncMask: 1,
  stencilRef: planetSurfaceStencil.stencilRef,
  depthFunc: GreaterDepth,
  depthWrite: false,
} as const;

// The single detailed ocean follows all ordinary opaque surfaces. Its
// depth-only pass tags surviving samples in a second bit, retaining the
// planet bit used by guidance. Canvas clear resets both bits every frame.
const oceanBit = 2;
export const waterCoverage = {
  colorWrite: false,
  ...planetSurfaceStencil,
  stencilRef: planetSurfaceStencil.stencilRef | oceanBit,
} as const;
export const coveredWater = {
  depthWrite: false,
  depthTest: false,
  stencilWrite: true,
  stencilFunc: EqualStencilFunc,
  stencilFuncMask: oceanBit,
  stencilWriteMask: 0,
  stencilRef: oceanBit,
} as const;

// The active atmosphere shades the back of a convex sphere. Use the same
// vertices and log depth to reject hidden samples before integrating the sky.
// Keep the solid and water bits intact for subsequent transparent passes.
const skyBit = 4;
export const skyCoverage = {
  colorWrite: false,
  depthWrite: false,
  stencilWrite: true,
  stencilWriteMask: skyBit,
  stencilRef: skyBit,
  stencilZPass: ReplaceStencilOp,
} as const;

export const coveredSky = {
  ...coveredWater,
  stencilFuncMask: skyBit,
  stencilRef: skyBit,
} as const;

// Composite whole bodies back to front between the stars (-6) and local lights (-4).
// Projected centre depth reverses when looking away from inside an atmosphere.
// Use camera distance instead, with metre-scale tie breaks for concentric layers.
const layerOffset = { orbital: 4, coverage: 3, sky: 2, rings: 1, surface: 0.5, clouds: 0 } as const;
export function celestialOrder(distance: number, far: number, layer: keyof typeof layerOffset) {
  const depth = distance + layerOffset[layer];
  return -4 - depth / (far + depth);
}

export function atmosphereRadius(body: CelestialDefinition) {
  const air = body.atmosphere;
  return air ? body.radius + (air.height ?? (air.scale - 1) * body.radius) : 0;
}

export const cloudTopFraction = 0.8;

// The orbital cloud shader's lower deck starts at 47% of its outer height.
// Draw low objects before that deck when looking down from above it. The
// distant sky pass still only applies to objects beyond the entire shell.
export function cloudBaseRadius(body: CelestialDefinition, radius: number, eyeDistance: number) {
  const top = (radius - body.radius) * cloudTopFraction;
  if (!body.climate?.cloudCover || body.kind === 'gas-giant' || eyeDistance < body.radius + top)
    return 0;
  return body.radius + top * 0.47;
}

// Point and eye are relative to the body centre.
export function effectLayer(
  x: number,
  y: number,
  z: number,
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  radius: number,
  cloudBase: number,
) {
  const squared = x * x + y * y + z * z;
  if (squared < cloudBase * cloudBase) return 'surface';
  if (squared <= radius * radius) return null;
  return eyeX * eyeX + eyeY * eyeY + eyeZ * eyeZ < radius * radius ||
    sweepSphere(x, y, z, eyeX - x, eyeY - y, eyeZ - z, radius) !== null
    ? 'orbital'
    : null;
}

// An overhead station can be closer than the planet's centre but beyond the
// entire sky. Match the opaque hull by drawing its glass and lights before
// each intervening shell. Keep the normal order for foreground objects.
export function orbitalEffectOrder(
  world: SystemRuntime,
  origin: RenderOrigin,
  camera: Pick<PerspectiveCamera, 'position' | 'far'>,
  target: Vector3Like,
) {
  let order = 0;
  for (const body of world.definition.bodies) {
    const radius = atmosphereRadius(body);
    if (!radius) continue;
    const centre = world.positions.get(body.id);
    if (!centre) continue;
    const x = camera.position.x + origin.position.x - centre.x;
    const y = camera.position.y + origin.position.y - centre.y;
    const z = camera.position.z + origin.position.z - centre.z;
    const distance = Math.hypot(x, y, z);
    const layer = effectLayer(
      target.x - centre.x,
      target.y - centre.y,
      target.z - centre.z,
      x,
      y,
      z,
      radius,
      cloudBaseRadius(body, radius, distance),
    );
    if (layer) order = Math.min(order, celestialOrder(distance, camera.far, layer));
  }
  return order;
}

// Ocean colour and depth both intersect the analytical water sphere along
// the view ray. Its proxy only needs to enclose it, including at the limb.
// A latitude/longitude cell's radial projection on its centre direction
// is bounded below by the product of the two half-angle cosines.
export const oceanSegments = { width: 24, height: 16 } as const;
export const oceanEnvelope =
  1.001 /
  (Math.cos(Math.PI / oceanSegments.width) * Math.cos(Math.PI / (2 * oceanSegments.height)));
