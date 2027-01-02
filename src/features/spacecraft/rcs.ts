import { Raycaster, Vector3 } from 'three';
import type { VectorLike } from '@/engine/math/linear';
import type { LoadedProductionAsset } from '@/features/assets/useProductionAsset';

export interface ManeuverDemand {
  readonly revision?: number;
  readonly inactive?: boolean;
  readonly commanded?: boolean;
  readonly torque: VectorLike;
  readonly force: VectorLike;
}

export interface RcsPort {
  readonly position: Vector3;
  readonly exhaust: Vector3;
  readonly rotation: Vector3;
  readonly share: number;
}

export const MAX_RCS_PORTS = 16;

// Aim points in ship metres, measured on LOD0. Nose (x,z), wing (x,z), retro
// (x,y). Wide split bows need two pitch ports to clear the canopy or cargo bay.
type PanelTargets = [number, number, number, number, number, number];
const panels: Record<string, PanelTargets> = {
  'aster-finch': [0, -2.55, 2.51, 0.44, 2.18, 0.14],
  'aster-parallax': [0, -3.1, 2.74, 1.32, 2.65, 0.73],
  'aster-wayfarer': [0, -2.85, 2.65, 0.19, 2.36, 0.39],
  'cinder-bastion': [2.13, -1.98, 2.44, -0.09, 2.17, -0.3],
  'cinder-harrow': [0, -1.98, 1.68, 0.06, 1.49, -0.39],
  'cinder-rampart': [0, -2.66, 2.49, -0.22, 2.21, 0.32],
  'foundry-gantry': [1.84, -1.8, 2.22, -1.7, 1.97, 0.25],
  'foundry-tern': [0, -2.32, 2.88, 0.5, 2.86, -0.19],
  'foundry-mule': [2.13, -2.02, 2.45, 0.64, 2.35, -0.25],
  'foundry-nomad': [0, -2.85, 1.55, 1.57, 1.71, -0.07],
  'meridian-osprey': [0, -2.33, 2.37, 2.61, 2.11, 0.09],
  'meridian-peregrine': [0, -2.57, 2.94, 1.55, 2.55, -0.17],
  'meridian-swift': [0, -2.7, 2.9, 1.48, 2.5, 0],
};

const cache = new WeakMap<LoadedProductionAsset, readonly RcsPort[]>();

/** One ray per port at load, including the asymmetric freighter hulls. */
export function hullPorts(asset: LoadedProductionAsset) {
  const cached = cache.get(asset);
  if (cached) return cached;
  const targets = panels[asset.entry.id];
  const lod = asset.gltf.scene.getObjectByName(asset.entry.lods[0]?.node ?? 'LOD0');
  if (!targets || !lod) return [];
  lod.updateWorldMatrix(true, true);
  const [nose, front, wing, sweep, brake, level] = targets;
  const aft = asset.entry.dimensions[2] * 0.32;
  const ray = new Raycaster();
  const ports: RcsPort[] = [];
  const mount = (anchor: Vector3, exhaust: Vector3, rotation = new Vector3(), share = 1) => {
    ray.ray.origin.copy(anchor).addScaledVector(exhaust, 10);
    ray.ray.direction.copy(exhaust).negate();
    const hit = ray.intersectObject(lod)[0];
    if (hit) ports.push({ position: hit.point, exhaust, rotation, share });
  };
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      // On the Peregrine, clear the wing instead of firing across its upper panel.
      const height = end > 0 && asset.entry.id === 'meridian-peregrine' ? -0.23 : 0;
      mount(
        new Vector3(0, height, end * aft),
        new Vector3(side, 0, 0),
        new Vector3(0, -side * end, 0),
      );
      mount(
        new Vector3(side * wing, 0, sweep),
        new Vector3(0, end, 0),
        new Vector3(0, 0, -side * end),
      );
      if (nose || side === 1)
        mount(
          new Vector3(side * nose, 0, front),
          new Vector3(0, end, 0),
          new Vector3(-end, 0, 0),
          nose ? 0.5 : 1,
        );
    }
    mount(new Vector3(0, 0, aft), new Vector3(0, side, 0), new Vector3(side, 0, 0));
    mount(new Vector3(side * brake, level, 0), new Vector3(0, 0, -1));
  }
  cache.set(asset, ports);
  return ports;
}

export function portPower(port: RcsPort, demand: ManeuverDemand) {
  const turn = port.rotation.dot(demand.torque);
  // Reserve authority for the turning pair during strong lateral speed corrections.
  const linear = -port.exhaust.dot(demand.force);
  const power = Math.max(0, turn + linear * (1 - Math.abs(turn)));
  return port.share * Math.min(1, power);
}
