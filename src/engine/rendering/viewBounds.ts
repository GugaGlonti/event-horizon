import { Box3, type Camera, Frustum, Matrix4, Vector3 } from 'three';
import type { deckInputs } from './indirectShader';
import { focalPixels } from './renderLod';

type Cover = ReturnType<typeof deckInputs>;
export type Rejection = 'frustum' | 'floor' | 'ceiling' | 'disc' | 'horizon';

// Transform the six planes into the batch's coordinates once. A box straddling
// the near plane (including the eye) is never projected onto an occluder.
export class ViewBounds {
  private planes = new Frustum();
  private clip = new Matrix4();
  private local = new Matrix4();
  private toDeck = new Matrix4();
  private box = new Box3();
  private eye = new Vector3();
  private cover: Cover | undefined;
  private cameraPosition = new Vector3();
  private localCamera = new Vector3();
  private clearance = 0;

  private pixelScale = Infinity;
  private depth = new Matrix4();
  private view = new Matrix4();

  begin(camera: Camera, cover?: Cover, height = 0) {
    this.view.copy(camera.matrixWorldInverse);
    const p = camera.projectionMatrix.elements;
    // Bound perspective magnification at the most oblique viewport corner.
    this.pixelScale =
      height > 0 && p[11] === -1
        ? focalPixels(height, p[5]) *
          Math.hypot(1, (1 + Math.abs(p[8])) / p[0], (1 + Math.abs(p[9])) / p[5])
        : Infinity;
    this.cameraPosition.setFromMatrixPosition(camera.matrixWorld);
    this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.cover = cover?.uDeck.value.x ? cover : undefined;
    if (this.cover) {
      this.eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this.cover.uCoverFrame.value);
      this.clearance = Math.max(0.4, ('near' in camera ? Number(camera.near) : 0) + 0.05);
    }
  }

  errorPixels(box: Box3, error: number, scale: number) {
    const m = this.depth.elements;
    const z =
      -m[14] -
      Math.max(m[2] * box.min.x, m[2] * box.max.x) -
      Math.max(m[6] * box.min.y, m[6] * box.max.y) -
      Math.max(m[10] * box.min.z, m[10] * box.max.z);
    const near = this.planes.planes[5];
    if (z <= 0 || !near || near.intersectsBox(box)) return Infinity;
    return (error * scale * this.pixelScale) / z;
  }

  batch(matrix: Matrix4) {
    this.depth.multiplyMatrices(this.view, matrix);
    this.planes.setFromProjectionMatrix(this.local.multiplyMatrices(this.clip, matrix));
    this.localCamera.copy(this.cameraPosition).applyMatrix4(this.local.copy(matrix).invert());
    if (this.cover) this.toDeck.multiplyMatrices(this.cover.uCoverFrame.value, matrix);
  }

  reject(box: Box3): Rejection | null {
    if (box.isEmpty() || box.containsPoint(this.localCamera)) return null;
    const near = this.planes.planes[5];
    if (near?.intersectsBox(box)) return null;
    if (!this.planes.intersectsBox(box)) return 'frustum';
    if (!this.cover) return null;
    const { min, max } = this.box.copy(box).applyMatrix4(this.toDeck);
    const { x, y, z } = this.eye;
    const { uCeiling, uDeck, uDisc } = this.cover;
    const up = min.y > y;
    const slab = up ? uCeiling.value : uDeck.value;
    const disc = uDisc.value;
    let rectangle =
      slab.x > 0 &&
      (up
        ? slab.y > y + this.clearance && min.y > slab.y + 0.05
        : slab.y < y - this.clearance && max.y < slab.y - 0.05);
    let circle = disc.w > 0.05 && disc.y < y - this.clearance && max.y < disc.y - 0.05;
    // Projection onto an intervening plane preserves convexity. All eight
    // corners must lie strictly inside the SAME inset slab or inscribed disc.
    for (let i = 0; i < 8 && (rectangle || circle); i++) {
      const dy = (i & 2 ? max.y : min.y) - y;
      const dx = (i & 1 ? max.x : min.x) - x;
      const dz = (i & 4 ? max.z : min.z) - z;
      if (rectangle) {
        const t = (slab.y - y) / dy;
        const hit = z + dz * t;
        rectangle =
          Math.abs(x + dx * t) < slab.x - 0.55 && hit > slab.z + 0.55 && hit < slab.w - 0.55;
      }
      if (circle) {
        const t = (disc.y - y) / dy;
        circle = (x + dx * t - disc.x) ** 2 + (z + dz * t - disc.z) ** 2 < (disc.w - 0.05) ** 2;
      }
    }
    return circle ? 'disc' : rectangle ? (up ? 'ceiling' : 'floor') : null;
  }
}
