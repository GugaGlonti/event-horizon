import { type RefObject, useContext, useLayoutEffect } from 'react';
import { type BufferGeometry, Mesh, type Object3D } from 'three';
import { FlightLightingContext } from './flightLighting';
import type { BlockTriangles } from './viewCulling';

// Register only the explicitly owned batches, never children added later
// by room visits, auxiliary views or debug tooling.
export function useViewBatches(
  root: RefObject<Object3D | null>,
  batches: Record<string, BufferGeometry>,
  triangles?: BlockTriangles,
) {
  const field = useContext(FlightLightingContext);
  useLayoutEffect(() => {
    if (!field || !root.current) return;
    const remove: (() => void)[] = [];
    const names = new Map(Object.entries(batches).map(([name, g]) => [g, name]));
    root.current.traverse((node) => {
      if (node instanceof Mesh) {
        const name = names.get(node.geometry);
        if (name) remove.push(field.visibility.mount(node, name, undefined, triangles));
      }
    });
    return () => {
      for (const release of remove) release();
    };
  }, [field, root, batches, triangles]);
}
