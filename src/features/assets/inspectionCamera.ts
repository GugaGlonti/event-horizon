import { createContext } from 'react';
import type { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { z } from 'zod';

export const InspectionKey = createContext('');
const coordinate = z.number().min(-1e7).max(1e7);
const point = z.tuple([coordinate, coordinate, coordinate]);
const pose = z.object({
  eye: point,
  target: point.optional(),
  rotation: z
    .tuple([coordinate, coordinate, coordinate, coordinate])
    .refine((q) => Math.abs(Math.hypot(...q) - 1) < 0.001),
  zoom: z.number().min(0.01).max(100),
  // Character jump clips temporarily widen the orbit.
  widen: z.number().min(0).max(1).optional(),
});

const prefix = 'event-horizon:assets:camera:v1:';
const active = new Map<string, () => void>();

export function resetCamera(key: string) {
  // A replaced Fiber canvas can finish disposing after the new one has mounted.
  active.delete(key);
  try {
    sessionStorage.removeItem(prefix + key);
  } catch {
    // Storage is optional.
  }
}

export function rememberCamera(
  key: string,
  camera: PerspectiveCamera | OrthographicCamera,
  target?: Vector3,
  widen?: { current: number },
) {
  active.get(key)?.();
  try {
    const saved = pose.safeParse(JSON.parse(sessionStorage.getItem(prefix + key) ?? 'null'));
    if (saved.success && !!saved.data.target === !!target) {
      const value = saved.data;
      camera.position.fromArray(value.eye);
      camera.quaternion.fromArray(value.rotation).normalize();
      if (target && value.target) target.fromArray(value.target);
      if (widen) widen.current = value.widen ?? 0;
      camera.zoom = value.zoom;
      camera.updateProjectionMatrix();
    }
  } catch {
    // Keep the authored framing if storage is blocked or unreadable.
  }

  function save() {
    if (active.get(key) !== save) return;
    try {
      sessionStorage.setItem(
        prefix + key,
        JSON.stringify({
          eye: camera.position.toArray(),
          rotation: camera.quaternion.toArray(),
          target: target?.toArray(),
          zoom: camera.zoom,
          widen: widen?.current,
        }),
      );
    } catch {
      // The inspector still works without storage.
    }
  }
  active.set(key, save);
  window.addEventListener('pagehide', save);
  return () => {
    window.removeEventListener('pagehide', save);
    save();
    if (active.get(key) === save) active.delete(key);
  };
}
