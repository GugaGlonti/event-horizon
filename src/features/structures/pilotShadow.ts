import {
  Color,
  LinearMipmapLinearFilter,
  Matrix4,
  OrthographicCamera,
  type Scene,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { createShadowDepthMaterial } from '@/engine/rendering/shadowDepth';

// Only the pilot crosses the sunlight. Render the animated rig alone into
// a small footprint so the port never needs a full-scene shadow pass.
export function pilotShadow() {
  const target = new WebGLRenderTarget(256, 256, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  });
  const material = createShadowDepthMaterial();
  const camera = new OrthographicCamera(-1.75, 1.75, 1.75, -1.75, 0.1, 10);
  const matrix = new Matrix4();
  const clear = new Color();
  const strength = { value: 0 };
  return {
    matrix,
    texture: target.texture,
    strength,
    update(gl: WebGLRenderer, actor: Scene, feet: number) {
      const { x, z } = actor.position;
      camera.position.set(x - 6, feet + 2.52, z - 3.36);
      camera.lookAt(x, feet, z);
      camera.updateMatrixWorld();
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const previous = gl.getRenderTarget(),
        alpha = gl.getClearAlpha();
      gl.getClearColor(clear);
      const override = actor.overrideMaterial;
      try {
        actor.overrideMaterial = material;
        gl.setClearColor(0xffffff, 1);
        gl.setRenderTarget(target);
        gl.render(actor, camera);
        strength.value = 1;
      } finally {
        actor.overrideMaterial = override;
        gl.setClearColor(clear, alpha);
        gl.setRenderTarget(previous);
      }
    },
    dispose() {
      target.dispose();
      material.dispose();
    },
  };
}
