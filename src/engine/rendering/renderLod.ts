/** Shared apparent-size convention, in CSS pixels. Terrain can pass drawing-buffer height. */
export function focalPixels(height: number, projectionScale: number) {
  return Math.max(0, height * projectionScale * 0.5);
}

export function projectedRadius(radius: number, distance: number, focal: number) {
  return (radius * focal) / Math.max(distance, radius, 0.01);
}

export function smoothLod(low: number, high: number, value: number) {
  const x = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return x * x * (3 - 2 * x);
}

export function advanceBlend(current: number, target: number, delta: number, duration: number) {
  const step = Math.min(1, Math.max(0, delta) / duration);
  return current < target ? Math.min(target, current + step) : Math.max(target, current - step);
}

/** A complementary two-representation window. Pending replacements cannot reduce coverage. */
export class DetailTransition {
  weight = 0;
  detailed = false;

  update(
    pixels: number,
    enter: number,
    leave: number,
    ready: boolean,
    dt: number,
    duration: number,
  ) {
    if (this.detailed ? pixels < leave : pixels >= enter && ready) this.detailed = !this.detailed;
    this.weight = advanceBlend(this.weight, this.detailed ? 1 : 0, dt, duration);
    return this.weight;
  }
}

// Identical pixel ownership for both opaque representations, with native depth writes.
export const lodDither = /* glsl */ `
  float lodNoise() {
    return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056,.00583715))));
  }
`;
