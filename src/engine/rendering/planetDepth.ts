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

// Ocean colour and depth both intersect the analytical water sphere along
// the view ray. Its proxy only needs to enclose it, including at the limb.
// A latitude/longitude cell's radial projection on its centre direction
// is bounded below by the product of the two half-angle cosines.
export const oceanSegments = { width: 24, height: 16 } as const;
export const oceanEnvelope =
  1.001 /
  (Math.cos(Math.PI / oceanSegments.width) * Math.cos(Math.PI / (2 * oceanSegments.height)));
