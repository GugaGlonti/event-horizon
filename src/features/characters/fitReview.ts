import {
  AnimationMixer,
  Bone,
  Box3,
  Mesh,
  type Object3D,
  Raycaster,
  SkinnedMesh,
  Vector3,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { surveyPort } from '@/engine/realms/characterLab';
import { SOLARA_STATION } from '@/engine/stations/stations';
import type { LoadedProductionAsset } from '@/features/assets/useProductionAsset';
import { clipFor } from './studyClip';

function requiredNode(root: Object3D, name: string) {
  const part = root.getObjectByName(name);
  if (!part) throw new Error(`Missing model anchor ${name}.`);
  return part;
}

// Keep posing and measurement off the live lease. No animation clock or changes to flight.
function sample(asset: LoadedProductionAsset, name: string) {
  const scene = clone(asset.gltf.scene);
  const clip = clipFor(asset, name);
  if (!clip) throw new Error(`Missing pose ${name}.`);
  const mixer = new AnimationMixer(scene);
  const action = mixer.clipAction(clip).play();
  action.paused = true;
  action.time = clip.duration;
  mixer.update(0);
  scene.updateMatrixWorld(true);
  return scene;
}

// Sample the posed head and ear vertices against the actual triangulated roof.
// This is an inspection metric, not a swept boarding or collision test.
export function headroom(seated: Object3D, offset: Vector3, canopy: Mesh) {
  const skin = requiredNode(seated, 'Crew');
  if (!(skin instanceof SkinnedMesh)) throw new Error('Missing crew skin.');
  const indices = skin.geometry.getAttribute('skinIndex');
  const head = requiredNode(seated, 'Head');
  const cranial = new Set<number>();
  head.traverse((node) => {
    if (node instanceof Bone) cranial.add(skin.skeleton.bones.indexOf(node));
  });
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  const point = new Vector3();
  let gap = Infinity;
  for (let i = 0; i < indices.count; i++) {
    if (!cranial.has(indices.getX(i))) continue;
    skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld).add(offset);
    ray.ray.origin.set(point.x, 3, point.z);
    const roof = ray.intersectObject(canopy, false)[0];
    if (!roof) throw new Error('Head extends outside the canopy footprint.');
    gap = Math.min(gap, roof.point.y - point.y);
  }
  if (!Number.isFinite(gap)) throw new Error('No head samples.');
  return gap;
}

export function inspectFit(ship: LoadedProductionAsset, actor: LoadedProductionAsset) {
  const [x, y, z] = surveyPort.position;
  const deck = Math.max(
    ...SOLARA_STATION.boxes
      .filter(
        (box) =>
          box.role === 'hangar' &&
          Math.abs(x - box.center[0]) < box.size[0] / 2 &&
          Math.abs(z - box.center[2]) < box.size[2] / 2 &&
          box.center[1] + box.size[1] / 2 < y,
      )
      .map((box) => box.center[1] + box.size[1] / 2),
  );
  if (!Number.isFinite(deck)) throw new Error('No supporting hangar floor.');
  const hull = sample(ship, 'LandingGear');
  const feet = ['nose', 'port', 'starboard'].map(
    (leg) => new Box3().setFromObject(requiredNode(hull, `Gear_${leg}`), true).min.y,
  );
  const seat = requiredNode(hull, 'AP_cockpit_seat').getWorldPosition(new Vector3());
  const canopy = requiredNode(hull, 'LOD0').children.find(
    (child) => child instanceof Mesh && child.material.name === 'Canopy',
  );
  if (!(canopy instanceof Mesh)) throw new Error('Missing P-8 canopy.');
  const height = new Box3().setFromObject(canopy, true).max.y;
  const seated = sample(actor, 'Controls');
  const offset = seat.clone().sub(requiredNode(seated, 'Seat').getWorldPosition(new Vector3()));
  const clearance = headroom(seated, offset, canopy);
  const crown = new Box3().setFromObject(seated, true).max.y + offset.y;
  // Fit the two mock controls to the loaded toe pads, including breed scale.
  const skin = requiredNode(seated, 'Crew');
  if (!(skin instanceof SkinnedMesh)) throw new Error('Missing crew skin.');
  const indices = skin.geometry.getAttribute('skinIndex');
  const paws = ['ForePawL', 'ForePawR'].map((name) => {
    const bone = skin.skeleton.getBoneByName(name);
    if (!bone) throw new Error(`Missing ${name}.`);
    const digits = new Set([bone, ...bone.children]);
    const bounds = new Box3();
    const point = new Vector3();
    for (let i = 0; i < indices.count; i++) {
      const joint = skin.skeleton.bones[indices.getX(i)];
      if (joint && digits.has(joint))
        bounds.expandByPoint(skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld));
    }
    if (bounds.isEmpty()) throw new Error(`Unbound ${name}.`);
    const contact = bounds.getCenter(new Vector3());
    contact.y = bounds.min.y;
    return contact.add(offset);
  });
  seated.traverse((node) => {
    if (node instanceof SkinnedMesh) node.skeleton.dispose();
  });
  return {
    deck,
    seat,
    offset,
    feet,
    paws,
    canopy,
    height,
    crown,
    clearance,
    gap: y - deck + Math.min(...feet),
    originHeight: y - deck,
  };
}
