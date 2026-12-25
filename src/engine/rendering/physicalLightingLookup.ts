import { Mesh, Texture, type WebGLRenderer } from 'three';

let lookup: Texture | undefined;
let users = 0;
const tracked = new WeakSet<WebGLRenderer>();

/** Three r182 shares its BRDF lookup and keeps texture listeners after renderer disposal. */
export function trackPhysicalLightingLookup(renderer: WebGLRenderer) {
  if (tracked.has(renderer)) return;
  tracked.add(renderer);
  users++;
  const { render, dispose } = renderer;
  renderer.render = (scene, camera) => {
    render.call(renderer, scene, camera);
    if (lookup) return;
    scene.traverseVisible((object) => {
      if (lookup || !(object instanceof Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!renderer.properties.has(material)) continue;
        const properties = renderer.properties.get(material) as {
          uniforms?: { dfgLUT?: { value: unknown } };
        };
        const texture = properties.uniforms?.dfgLUT?.value;
        if (texture instanceof Texture) {
          lookup = texture;
          break;
        }
      }
    });
  };
  renderer.dispose = () => {
    renderer.render = render;
    renderer.dispose = dispose;
    tracked.delete(renderer);
    try {
      if (--users === 0) {
        lookup?.dispose();
        lookup = undefined;
      }
    } finally {
      dispose.call(renderer);
    }
  };
}
