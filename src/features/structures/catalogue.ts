import type { Group } from 'three';
import {
  Box3,
  Color,
  OrthographicCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { type Part, parts, type Shop } from './fabrication';
import { rigLights } from './galleryLighting';

export type Thumbnails = Partial<Record<string, { image: string; dimensions: string }>>;

export const views: Record<Part, [number, number, number]> = {
  Frame: [-3, 2, 9],
  Deck: [2, 6, 9],
  Glazing: [-5, 2, 8],
  Airlock: [-3, 1, 8],
  Ceiling: [-2, -6, 8],
  Seating: [4, 3, 8],
};

export function catalogue(
  gl: WebGLRenderer,
  main: Scene,
  models: Record<string, Group>,
  shop: Shop,
  names: readonly string[] = parts,
  angles: Record<string, [number, number, number]> = views,
) {
  const w = 448,
    h = 310;
  const preview = new Scene();
  preview.environment = main.environment;
  preview.environmentIntensity = main.environmentIntensity * 0.91;
  preview.add(rigLights(shop.light, shop.style));
  const target = new WebGLRenderTarget(w, h);
  target.texture.colorSpace = SRGBColorSpace;
  const previous = gl.getRenderTarget(),
    alpha = gl.getClearAlpha(),
    color = gl.getClearColor(new Color());
  const pixels = new Uint8Array(w * h * 4);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const images: Thumbnails = {};
  if (!ctx) {
    target.dispose();
    return images;
  }
  const image = ctx.createImageData(w, h);
  const camera = new OrthographicCamera(-1, 1, h / w, -h / w, 0.1, 100);
  try {
    gl.setRenderTarget(target);
    gl.setClearColor(0, 0);
    for (const part of names) {
      const model = models[part]?.clone();
      if (!model) throw Error(`Missing catalogue part ${part}`);
      const bounds = new Box3().setFromObject(model, true);
      model.position.sub(bounds.getCenter(new Vector3()));
      preview.add(model);
      const distance = Math.max(48, bounds.getSize(new Vector3()).length());
      camera.far = distance * 2 + 4;
      camera.position.set(...(angles[part] ?? ([4, 3, 8] as const))).setLength(distance);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      const projected = new Box3();
      const point = new Vector3();
      for (const x of [bounds.min.x, bounds.max.x])
        for (const y of [bounds.min.y, bounds.max.y])
          for (const z of [bounds.min.z, bounds.max.z]) {
            projected.expandByPoint(
              point.set(x, y, z).add(model.position).applyMatrix4(camera.matrixWorldInverse),
            );
          }
      camera.zoom =
        1.89 /
        Math.max(projected.max.x - projected.min.x, ((projected.max.y - projected.min.y) * w) / h);
      camera.updateProjectionMatrix();
      gl.setRenderTarget(target);
      gl.render(preview, camera);
      gl.readRenderTargetPixels(target, 0, 0, w, h, pixels);
      for (let y = 0; y < h; y++)
        image.data.set(pixels.subarray(y * w * 4, (y + 1) * w * 4), (h - y - 1) * w * 4);
      ctx.putImageData(image, 0, 0);
      images[part] = {
        image: canvas.toDataURL(),
        dimensions: `${bounds
          .getSize(new Vector3())
          .toArray()
          .map((n) => n.toFixed(2))
          .join(' × ')} m`,
      };
      preview.remove(model);
    }
  } finally {
    gl.setRenderTarget(previous);
    gl.setClearColor(color, alpha);
    target.dispose();
  }
  return images;
}
