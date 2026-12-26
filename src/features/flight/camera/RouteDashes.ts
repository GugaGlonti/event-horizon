import {
  BufferAttribute,
  type OrthographicCamera,
  type PerspectiveCamera,
  Vector2,
  Vector3,
} from 'three';
import { MAX_ROUTE_SEGMENTS } from './RouteLine';

/** Clipped legs in CSS pixels from screen centre, retaining view Z for depth testing. */
export class RouteDashes {
  readonly positions = new BufferAttribute(new Float64Array(MAX_ROUTE_SEGMENTS * 6), 3);
  readonly distances = new BufferAttribute(new Float64Array(MAX_ROUTE_SEGMENTS * 2), 1);
  // At each shared vertex store the change in unit screen direction.
  readonly turns = Array.from({ length: MAX_ROUTE_SEGMENTS }, () => new Vector2());
  private readonly direction = new Vector2();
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
    const az = a.z,
      bz = b.z;
    a.applyMatrix4(camera.projectionMatrix);
    b.applyMatrix4(camera.projectionMatrix);
    const dx = (b.x - a.x) * width * 0.5;
    const dy = (b.y - a.y) * height * 0.5;
    const length = Math.hypot(dx, dy);
    if (this.pixels + length === this.pixels) return;
    positions.setXYZ(this.count, a.x * width * 0.5, a.y * height * 0.5, az);
    positions.setXYZ(this.count + 1, b.x * width * 0.5, b.y * height * 0.5, bz);
    this.turns[this.count / 2]?.set(dx / length, dy / length).sub(this.direction);
    this.direction.set(dx / length, dy / length);
    distances.setX(this.count, this.pixels);
    this.pixels += length;
    distances.setX(this.count + 1, this.pixels);
    this.count += 2;
  }
}
