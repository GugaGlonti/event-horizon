import { type BufferGeometry, type Material, Mesh, type Object3D, Texture } from 'three';

const leases = new WeakMap<Object3D, { users: number; disposed: boolean }>();

/** Loaded scenes share GPU resources. Final teardown also evicts the matching loader entry. */
export function retainSceneResources(scene: Object3D, evict: () => void) {
  const lease = leases.get(scene) ?? { users: 0, disposed: false };
  leases.set(scene, lease);
  lease.users++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lease.users--;
    // Strict Mode immediately reacquires the same resources during its effect replay.
    queueMicrotask(() => {
      if (lease.users || lease.disposed) return;
      lease.disposed = true;
      const geometries = new Set<BufferGeometry>();
      const materials = new Set<Material>();
      const textures = new Set<Texture>();
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        geometries.add(object.geometry);
        for (const material of Array.isArray(object.material)
          ? object.material
          : [object.material]) {
          materials.add(material);
          for (const value of Object.values(material) as unknown[])
            if (value instanceof Texture) textures.add(value);
        }
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      const images = new Set<ImageBitmap>();
      for (const texture of textures) {
        texture.dispose();
        const image: unknown = texture.source.data;
        if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) images.add(image);
      }
      for (const image of images) image.close();
      evict();
      leases.delete(scene);
    });
  };
}
