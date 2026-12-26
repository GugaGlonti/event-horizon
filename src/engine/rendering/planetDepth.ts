import { EqualStencilFunc, GreaterDepth, ReplaceStencilOp } from 'three';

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
  stencilRef: planetSurfaceStencil.stencilRef,
  depthFunc: GreaterDepth,
  depthWrite: false,
} as const;
