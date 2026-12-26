import {
  BufferAttribute,
  DynamicDrawUsage,
  type OrthographicCamera,
  type PerspectiveCamera,
  Vector3,
} from 'three';
import { MAX_ROUTE_SEGMENTS } from './RouteLine';

/** Accumulate CSS pixels from the destination so passing a waypoint doesn't shift the dashes. */
export class RouteDashes {
  readonly positions = new BufferAttribute(new Float32Array(MAX_ROUTE_SEGMENTS * 6), 3).setUsage(
    DynamicDrawUsage,
  );
  readonly distances = new BufferAttribute(new Float32Array(MAX_ROUTE_SEGMENTS * 2), 1).setUsage(
    DynamicDrawUsage,
  );
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private pixels = 0;
  count = 0;

  reset() {
    this.count = 0;
    this.pixels = 0;
  }

  append(
    from: Vector3,
    to: Vector3,
    camera: PerspectiveCamera | OrthographicCamera,
    width: number,
    height: number,
  ) {
    const { a, b, positions, distances } = this;
    a.copy(from).applyMatrix4(camera.matrixWorldInverse);
    b.copy(to).applyMatrix4(camera.matrixWorldInverse);
    // Clip before dividing by perspective W, including when switching to the rear camera.
    const near = -camera.near;
    if (a.z > near && b.z > near) return;
    if (a.z > near) a.lerp(b, (near - a.z) / (b.z - a.z));
    if (b.z > near) b.lerp(a, (near - b.z) / (a.z - b.z));
    positions.setXYZ(this.count, a.x, a.y, a.z);
    positions.setXYZ(this.count + 1, b.x, b.y, b.z);
    a.applyMatrix4(camera.projectionMatrix);
    b.applyMatrix4(camera.projectionMatrix);
    distances.setX(this.count, this.pixels);
    this.pixels += Math.hypot((a.x - b.x) * width, (a.y - b.y) * height) * 0.5;
    distances.setX(this.count + 1, this.pixels);
    this.count += 2;
  }
}

// Positions are already in view space. Cancel perspective interpolation only for dash spacing.
export const dashVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute float lineDistance;
  varying float vPixels;
  void main() {
    gl_Position = projectionMatrix * vec4(position, 1.);
    vPixels = lineDistance * gl_Position.w;
    #include <logdepthbuf_vertex>
  }
`;

export const dashFragment = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying float vPixels;
  uniform vec3 uColor;
  void main() {
    if (mod(vPixels * gl_FragCoord.w, 13.) > 7.) discard;
    #include <logdepthbuf_fragment>
    gl_FragColor = vec4(uColor, .8);
    #include <colorspace_fragment>
  }
`;
