import {
  type Group,
  LinearMipmapLinearFilter,
  Matrix4,
  PerspectiveCamera,
  type Scene,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

// The sampling shader keeps the matrix of the last capture. This allows
// the camera to move between captures without sliding the reflection.
export class ReflectionCadence {
  private elapsed = Infinity;
  private frames = 1;

  due(dt: number, moving: boolean, force: boolean) {
    this.elapsed += dt;
    this.frames++;
    if (!force && (this.frames < 2 || this.elapsed < (moving ? 1 / 30 - 0.001 : 0.25)))
      return false;
    this.elapsed = 0;
    this.frames = 0;
    return true;
  }
}

export function floorReflection() {
  const buffer = new WebGLRenderTarget(512, 288, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  });
  const matrix = new Matrix4(),
    eye = new PerspectiveCamera(),
    target = new Vector3();
  const previousView = new Matrix4();
  const cadence = new ReflectionCadence();
  let gatePosition = Number.NaN;
  let aspect = 0;
  const height = { value: 0 };
  return {
    matrix,
    height,
    texture: buffer.texture,
    dispose: () => buffer.dispose(),
    capture(
      gl: WebGLRenderer,
      scene: Scene,
      camera: PerspectiveCamera,
      floor: Group,
      dt: number,
      gate: number,
      level = 0,
    ) {
      camera.updateMatrixWorld();
      const moved = !previousView.equals(camera.matrixWorld);
      const force = aspect !== camera.aspect || gatePosition !== gate;
      if (!cadence.due(dt, moved, force)) return;
      gatePosition = gate;
      height.value = level;
      aspect = camera.aspect;
      previousView.copy(camera.matrixWorld);
      camera.getWorldDirection(target);
      eye.position.copy(camera.position);
      eye.position.y = 2 * level - eye.position.y;
      target.y *= -1;
      eye.up.set(0, -1, 0);
      eye.lookAt(target.add(eye.position));
      eye.projectionMatrix.copy(camera.projectionMatrix);
      eye.far = camera.far;
      eye.updateMatrixWorld();
      matrix.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      const previous = gl.getRenderTarget();
      // Only the deck samples the target. Exclude it from this pass.
      floor.visible = false;
      try {
        gl.setRenderTarget(buffer);
        gl.render(scene, eye);
      } finally {
        gl.setRenderTarget(previous);
        floor.visible = true;
      }
    },
  };
}
