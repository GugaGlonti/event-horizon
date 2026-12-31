import {
  AnimationMixer,
  Bone,
  Box3,
  BufferGeometry,
  Float32BufferAttribute,
  MathUtils,
  Matrix4,
  MeshStandardMaterial,
  type Object3D,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { SuitId } from '@/engine/characters/surfacePilot';
import type { LoadedProductionAsset } from '@/features/assets/useProductionAsset';
import { type Appearance, dressPilot } from './pilotAppearance';
import { coveralls } from './surfaceSuit';

// Bend the loaded paw around the cylindrical grip without stretching the outer
// coat to the full contact angle. The wrist leaves the grip on a tangent.
function grip(v: Vector3, side: number, radius: number) {
  const tilt = -side * 0.32;
  // The toe pads sit slightly above the heel pad in the seated pose.
  if (v.z < 0) v.y = Math.max(0, v.y - 0.007 * MathUtils.smoothstep(-v.z, 0.016, 0.042));
  const height = v.x * Math.cos(tilt) - v.z * Math.sin(tilt);
  const distance = -v.z * Math.cos(tilt) - v.x * Math.sin(tilt);
  const arc = radius + 0.7 * v.y;
  const angle = MathUtils.clamp(distance / arc, -0.35, 1.24);
  const extension = distance - angle * arc;
  const r = radius + v.y;
  // Start 60° outboard from the aft rest and curl the toes around the front.
  // Reversing both local X and Z raises the medial toe without mirroring the skin.
  const around = angle + Math.PI / 3;
  const s = Math.sin(around),
    c = Math.cos(around);
  v.set(-height + side * 0.003, r * c - radius - extension * s, r * s + extension * c);
}

// Sample the actual seated skin once. Keep its painted vertices, toe pads, claws
// and topology, discarding the torso above each elbow, outside the camera gate.
function forelimbs(skin: SkinnedMesh, radius: number) {
  const { index } = skin.geometry;
  const count = skin.geometry.getAttribute('position').count;
  const skinIndex = skin.geometry.getAttribute('skinIndex');
  const joints = skin.skeleton.bones.map((b) => b.name);
  const position: number[] = [],
    color: number[] = [],
    indices: number[] = [];
  const bones: number[] = [],
    weights: number[] = [];
  const point = new Vector3();
  const colors = skin.geometry.getAttribute('color');
  const vertices = new Map<number, number>();
  const bounds = [new Box3(), new Box3()] as const;
  const sampled = new Map<number, Vector3>();
  for (let i = 0; i < count; i++) {
    const name = joints[skinIndex.getX(i)];
    if (!name || !/^(ForePaw|Carpus|Elbow)[LR]$/.test(name)) continue;
    skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld);
    sampled.set(i, point.clone());
    if (name.startsWith('ForePaw')) bounds[point.x < 0 ? 0 : 1].expandByPoint(point);
  }
  function sole(box: Box3) {
    if (box.isEmpty()) throw new Error('Pilot forepaw has no contact surface');
    return box.getCenter(new Vector3()).setY(box.min.y);
  }
  const soles = [sole(bounds[0]), sole(bounds[1])] as const;
  for (const [i, v] of sampled) {
    // The exported character's joint suffixes are mirrored relative to the pilot eye.
    const side = v.x < 0 ? 0 : 1;
    v.sub(soles[side]);
    vertices.set(i, position.length / 3);
    const shade = 0.54 + 0.46 * MathUtils.smoothstep(v.y, 0, 0.026);
    color.push(colors.getX(i) * shade, colors.getY(i) * shade, colors.getZ(i) * shade);
    // Keep every toe locked to the rest. Fade motion through the wrist to a seated elbow.
    const fixed = MathUtils.smoothstep(v.z, 0.058, 0.195);
    bones.push(side, side + 2, 0, 0);
    weights.push(1 - fixed, fixed, 0, 0);
    grip(v, side ? 1 : -1, radius);
    position.push(v.x, v.y, v.z);
  }
  const vertex = (i: number) => vertices.get(index ? index.getX(i) : i);
  for (let i = 0; i < (index?.count ?? count); i += 3) {
    const a = vertex(i),
      b = vertex(i + 1),
      c = vertex(i + 2);
    if (a !== undefined && b !== undefined && c !== undefined) indices.push(a, b, c);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(bones, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function pilotControls(
  asset: LoadedProductionAsset,
  interior: Object3D,
  look: Appearance,
  suit: SuitId = 'flight',
) {
  const leftRest = interior.getObjectByName('PawRestL');
  const rightRest = interior.getObjectByName('PawRestR');
  if (
    !leftRest?.parent ||
    !rightRest?.parent ||
    leftRest.position.z <= 0 ||
    leftRest.position.y <= 0 ||
    // Exporting an offset cabin can round the two local anchors differently.
    Math.abs(leftRest.position.z - rightRest.position.z) > 1e-6 ||
    Math.abs(leftRest.position.y - rightRest.position.y) > 1e-6
  )
    throw new Error('Missing matching paw grips');
  const scene = clone(asset.gltf.scene);
  const skin = scene.getObjectByName('Crew');
  const pose = asset.gltf.animations.find((clip) => clip.name === 'Controls');
  if (!(skin instanceof SkinnedMesh) || !pose) throw new Error('Missing seated pilot');
  const undress = dressPilot(scene, look);
  let geometry: BufferGeometry;
  try {
    if (suit !== 'flight') coveralls(scene)(suit);
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(pose).play();
    mixer.update(0);
    scene.updateMatrixWorld(true);
    geometry = forelimbs(skin, leftRest.position.z);
  } finally {
    undress();
    skin.skeleton.dispose();
  }
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  const mesh = new SkinnedMesh(geometry, material);
  mesh.name = 'PilotForearms';
  // The paw bones follow controls in cabin space. The mesh is a sibling of
  // Interior in the flight scene, so apply the cab offset (notably Nomad) once.
  mesh.applyMatrix4(interior.matrix);
  mesh.frustumCulled = false;
  const bones = [new Bone(), new Bone(), new Bone(), new Bone()] as const;
  for (const bone of bones) {
    bone.matrixAutoUpdate = false;
    mesh.add(bone);
  }
  const skeleton = new Skeleton([...bones]);
  mesh.bind(skeleton, new Matrix4());
  function mount(rest: Object3D, base: Object3D, moving: Bone, fixed: Bone) {
    const seat = rest.matrix;
    function follow(control: Object3D) {
      control.updateMatrix();
      moving.matrix.multiplyMatrices(control.matrix, seat);
      moving.matrixWorldNeedsUpdate = true;
    }
    fixed.matrix.multiplyMatrices(base.matrix, seat);
    moving.matrix.copy(fixed.matrix);
    return follow;
  }
  const left = mount(leftRest, leftRest.parent, bones[0], bones[2]);
  const right = mount(rightRest, rightRest.parent, bones[1], bones[3]);
  return {
    mesh,
    follow(throttle: Object3D, stick: Object3D) {
      left(throttle);
      right(stick);
    },
    dispose() {
      skeleton.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
