import {
  type Camera,
  GLSL3,
  type IUniform,
  Matrix3,
  Matrix4,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  Quaternion,
  RGFormat,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { smoothLod } from '@/engine/rendering/renderLod';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { QualityLevel } from './celestialQuality';
import { acceptsCloudHistory, CLOUD_BYTES_PER_PIXEL, CloudPacing, cloudSize } from './cloudPolicy';
import { skyFragment, skyVertex } from './cloudVolume';
import { reserveVisualBytes, visualMetrics } from './visualBudget';

type CloudRenderer = Pick<WebGLRenderer, 'getRenderTarget' | 'render'> & {
  setRenderTarget(target: WebGLRenderTarget | null): void;
  domElement: Pick<HTMLCanvasElement, 'width' | 'height'>;
};

function target(width: number, height: number) {
  const rt = new WebGLRenderTarget(width, height, {
    count: 2,
    depthBuffer: false,
    generateMipmaps: false,
  });
  const depth = rt.textures[1];
  if (depth) depth.format = RGFormat;
  return rt;
}

export function cloudInputs() {
  return {
    uSkyColor: { value: null as Texture | null },
    uSkyDepth: { value: null as Texture | null },
    uSkyWeight: { value: 0 },
    uSkyScreen: { value: new Vector2() },
  };
}

// Only the selected terrain body may allocate this pair. No scene colour copy,
// main depth attachment, world-space camera matrix or per-frame React updates.
export function createCloudPass(body: CelestialDefinition, base: Record<string, IUniform>) {
  const u = {
    ...base,
    uRay: { value: new Matrix3() },
    uHistoryProjection: { value: new Matrix3() },
    uLastEye: { value: new Vector3() },
    uJitter: { value: 0 },
    uFlash: { value: 0 },
    uSteps: { value: 0 },
    uHistory: { value: 0 },
    uClimate: {
      value:
        body.archetype === 'frozen'
          ? 1
          : body.archetype === 'desert'
            ? 2
            : body.archetype === 'volcanic'
              ? 3
              : 0,
    },
    uLastColor: { value: null as Texture | null },
    uLastDepth: { value: null as Texture | null },
  };
  const scene = new Scene();
  if (import.meta.env.DEV) scene.userData.profilePass = 'cloud';
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mesh = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      uniforms: u,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.frustumCulled = false;
  scene.add(mesh);
  const pacing = new CloudPacing();
  const orientation = new Quaternion(),
    lastRotation = new Quaternion(),
    matrix = new Matrix4(),
    scale = new Matrix3();
  let lastTime = -1,
    lastFov = 0,
    frame = 0,
    lastWidth = 0,
    lastHeight = 0,
    lastLevel = -1,
    deniedBytes = 0;
  let front: WebGLRenderTarget | undefined, back: WebGLRenderTarget | undefined;
  let release: (() => void) | null = null;
  function clear() {
    front?.dispose();
    back?.dispose();
    front = back = undefined;
    release?.();
    release = null;
    frame = 0;
    u.uLastColor.value = u.uLastDepth.value = null;
    visualMetrics.cloudPixels = visualMetrics.cloudSteps = 0;
  }
  function resize(w: number, h: number, level: QualityLevel) {
    clear();
    lastWidth = w;
    lastHeight = h;
    lastLevel = level;
    deniedBytes = visualMetrics.bytes;
    for (let quality = level; quality >= 0; quality--) {
      const { width, height } = cloudSize(w, h, quality as QualityLevel);
      release = reserveVisualBytes(width * height * CLOUD_BYTES_PER_PIXEL);
      if (!release) continue;
      front = target(width, height);
      back = target(width, height);
      visualMetrics.cloudPixels = width * height;
      return;
    }
  }
  return {
    render(
      gl: CloudRenderer,
      view: Camera,
      inverse: Quaternion,
      eye: Vector3,
      time: number,
      dt: number,
      level: QualityLevel,
      material: ShaderMaterial,
      animate: boolean,
    ) {
      const out = material.uniforms;
      if (!out.uSkyWeight || !out.uSkyScreen || !out.uSkyColor || !out.uSkyDepth) return;
      const w = gl.domElement.width,
        h = gl.domElement.height;
      out.uSkyWeight.value = 0;
      const weight = 1 - smoothLod(1.47, 2.1, eye.length());
      if (weight <= 0 || !w || !h) {
        if (front) {
          clear();
          lastWidth = 0;
        }
        out.uSkyColor.value = out.uSkyDepth.value = null;
        return;
      }
      if (
        lastWidth !== w ||
        lastHeight !== h ||
        lastLevel !== level ||
        (!front && visualMetrics.bytes < deniedBytes)
      )
        resize(w, h, level);
      if (!front || !back) {
        // A sampler can still be bound when its blend weight is zero.
        out.uSkyColor.value = out.uSkyDepth.value = null;
        return;
      }
      const projection = view.projectionMatrix.elements;
      orientation.copy(inverse).multiply(view.quaternion);
      const valid =
        frame > 0 &&
        acceptsCloudHistory(
          dt,
          time - lastTime,
          eye.distanceTo(u.uLastEye.value) * body.radius,
          Math.abs(lastRotation.dot(orientation)),
          Math.abs(projection[5] - lastFov),
        );
      u.uRay.value.setFromMatrix4(matrix.makeRotationFromQuaternion(orientation));
      u.uRay.value.multiply(scale.set(1 / projection[0], 0, 0, 0, 1 / projection[5], 0, 0, 0, -1));
      u.uHistory.value = valid ? 0.9 : 0;
      u.uJitter.value = (frame * 0.61803398875) % 1;
      u.uSteps.value = pacing.samples(level, dt);
      visualMetrics.cloudSteps = u.uSteps.value;
      u.uLastColor.value = frame ? front.texture : null;
      u.uLastDepth.value = frame ? (front.textures[1] ?? null) : null;
      // Sparse, single diffuse pulses in the storm core. Suppress when motion is reduced.
      const flashTime = (time + (body.surface.seed % 11)) % 13.4;
      u.uFlash.value = animate ? Math.exp(-((flashTime - 0.8) ** 2) / 0.058) * 1.24 : 0;
      const prior = gl.getRenderTarget();
      try {
        gl.setRenderTarget(back);
        gl.render(scene, camera);
      } finally {
        gl.setRenderTarget(prior);
      }
      const old = front;
      front = back;
      back = old;
      out.uSkyScreen.value.set(1 / w, 1 / h);
      out.uSkyColor.value = front.texture;
      out.uSkyDepth.value = front.textures[1];
      out.uSkyWeight.value = weight;
      u.uHistoryProjection.value.copy(u.uRay.value).invert();
      u.uLastEye.value.copy(eye);
      lastRotation.copy(orientation);
      lastFov = projection[5];
      lastTime = time;
      frame++;
    },
    dispose() {
      clear();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
