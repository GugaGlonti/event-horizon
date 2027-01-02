import {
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
import { animalGrip, type GripFit } from './animalGrip';
import { type Appearance, dressPilot } from './pilotAppearance';
import { coveralls } from './surfaceSuit';

// Bend the loaded paw around the cylindrical grip without stretching the outer
// coat to the full contact angle. The wrist leaves the grip on a tangent.
function grip(v: Vector3, side: number, radius: number, scale: number) {
  const tilt = -side * 0.21;
  const height = v.x * Math.cos(tilt) + v.z * Math.sin(tilt);
  const reach = -v.z * Math.cos(tilt) + v.x * Math.sin(tilt);
  const r = radius + v.y;
  const angle = 0.74 * scale - reach / (radius + 0.34 * v.y);
  // The wrist turns away from the stick and down toward the lap. Use
  // distance up the leg so the thick poodle coat flexes as a single cuff.
  const wrist = MathUtils.smoothstep(v.y, 0.042, 0.12);
  const rise = Math.max(0, v.y - 0.045);
  const depth = v.z - 0.032 - rise * 0.26;
  v.set(
    height - side * (0.004 + rise * 1.08 * wrist),
    MathUtils.lerp(r * Math.cos(angle), 0.044 + rise * 1.4 - depth * 0.88, wrist) - radius,
    MathUtils.lerp(r * Math.sin(angle), 0.086 + rise * 0.58 + depth * 0.86, wrist),
  );
}

// The open hand lies palm down in the bind pose. Follow the handle outwards
// with the fingers and inwards with the thumb, keeping the wrist behind it.
function handGrip(skin: SkinnedMesh, suffix: string, radius: number) {
  function landmark(name: string) {
    const index = skin.skeleton.bones.findIndex((b) => b.name === name + suffix);
    const inverse = skin.skeleton.boneInverses[index];
    if (!inverse) throw new Error(`Missing pilot joint ${name}${suffix}`);
    return new Vector3().setFromMatrixPosition(inverse.clone().invert());
  }
  const wrist = landmark('Hand');
  const fingers = landmark('Fingers');
  const thumb = landmark('Thumb');
  const tip = landmark('MiddleTip');
  const side = Math.sign(wrist.x);
  // The bind landmarks are 58 mm along the palm and 31 mm across it
  // before the primate generator applies stature and build.
  const size = (wrist.z - fingers.z) / 0.058;
  const width = Math.abs(thumb.x - wrist.x) / 0.031;
  if (!(size > 0 && width > 0)) throw new Error('Degenerate pilot hand');
  const drop = (fingers.y - tip.y) / size;
  const span = Math.min(1.05, width);
  const reach = 0.45 + 0.55 * size;
  return (v: Vector3, opposition: number) => {
    const across = (-side * (v.x - wrist.x)) / width;
    const forward = (wrist.z - v.z) / size;
    const back = (v.y - fingers.y) / size;
    const forearm = MathUtils.smoothstep(back - forward, 0.02, 0.13);
    const stem = Math.max(0, -forward);
    const finger = MathUtils.smoothstep(forward, 0.055, 0.111);
    // The thumb web belongs partly to the palm. Ease from its position
    // across the hand into the three thumb joints' combined influence.
    const saddle =
      MathUtils.smoothstep(across - forward * 0.35, 0.009, 0.054) *
      MathUtils.smoothstep(forward, 0.001, 0.037);
    const branch = MathUtils.lerp(saddle, opposition, MathUtils.smoothstep(forward, 0.031, 0.066));
    // Compress the fleshy pads against the shaft. The open bind pose has
    // extra clearance under the thumb, especially on the smaller monkeys.
    const contact = back + 0.017 + (drop - 0.01) * finger;
    const out = Math.max(0, contact - branch * 0.0045);
    const r = radius + out * reach;
    // Opposite signed arcs on the handle. Straighten the surface behind
    // the wrist into a tangent so the forearm cannot wrap around the shaft.
    const arc = 0.96 * Math.max(0, forward) - 0.27 * across * (1 - forearm);
    const thumbArc = 0.036 - 1.03 * forward - 0.47 * (across - 0.035);
    const theta = 0.59 + (MathUtils.lerp(arc, thumbArc, branch) * reach) / (radius + 0.011);
    const thumbHeight = 0.022 + 0.39 * (forward - 0.055) + (0.068 - across) * 1.03;
    const height = MathUtils.lerp(across * (1 - 0.2 * finger), thumbHeight, branch) * span - 0.006;
    const tangent = stem * size;
    v.set(
      side * (height - (back + stem) * forearm * size * 0.27),
      r * Math.cos(theta) + tangent * Math.sin(theta) - radius,
      r * Math.sin(theta) - tangent * Math.cos(theta),
    );
    return MathUtils.smoothstep(back - forward, 0.063, 0.37);
  };
}

// Wrap the authored skin once from its straight bind pose. Starting with an
// already bent seated wrist would fold it a second time around the grip.
function forelimbs(skin: SkinnedMesh, radius: number, animal?: GripFit) {
  const rest = skin.geometry.getAttribute('position');
  const { index } = skin.geometry;
  const count = rest.count;
  const skinIndex = skin.geometry.getAttribute('skinIndex');

  const influence = skin.geometry.getAttribute('skinWeight');
  const thumb = skin.skeleton.bones.map((b) => b.name.startsWith('Thumb'));
  // Include all articulated descendants in the hand or paw cut.
  const armJoint = animal?.joints ?? /^(ForePaw|Hand|Carpus|Elbow)[LR]$/;
  const joints = skin.skeleton.bones.map((bone) => {
    let root = bone;
    while (root.parent instanceof Bone && !armJoint.test(root.name)) {
      root = root.parent;
    }
    return root.name;
  });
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
    if (!name || !armJoint.test(name)) continue;
    point.fromBufferAttribute(rest, i);
    sampled.set(i, point.clone());
    if (name.startsWith('ForePaw')) bounds[point.x < 0 ? 0 : 1].expandByPoint(point);
  }

  // Measure from the sole to the wrist. The same grip has to accommodate
  // everything from a sand cat to a tiger without bending through the toes.
  function gripFit(box: Box3) {
    const height = box.max.y - box.min.y;
    if (height <= 0) throw new Error('Pilot forepaw has no thickness');
    return {
      sole: box.getCenter(new Vector3()).setY(box.min.y),
      scale: height / 0.066,
      // Let broad paws gather between the trigger housing and the lower stop.
      gather: Math.min(1, 0.123 / (box.max.x - box.min.x)),
    };
  }
  const fit = animal
    ? undefined
    : skin.skeleton.getBoneByName('HandL')
      ? ([handGrip(skin, 'L', radius), handGrip(skin, 'R', radius)] as const)
      : ([gripFit(bounds[0]), gripFit(bounds[1])] as const);
  for (const [i, v] of sampled) {
    // The exported character's joint suffixes are mirrored relative to the pilot eye.
    const side = animal?.side(v, i) ?? (v.x < 0 ? 0 : 1);
    vertices.set(i, position.length / 3);
    let fixed: number;
    let shade = 1;
    const pose = fit?.[side];
    if (!pose && animal) {
      fixed = animal.pose(v, i, side);
    } else if (typeof pose === 'function') {
      let opposition = 0;
      for (let k = 0; k < 4; k++) {
        if (thumb[skinIndex.getComponent(i, k)]) opposition += influence.getComponent(i, k);
      }
      fixed = pose(v, opposition);
    } else {
      if (!pose) throw new Error('Missing grip fit');
      const { scale, gather, sole } = pose;
      v.sub(sole).divideScalar(scale);
      v.x *= MathUtils.lerp(gather, 1, MathUtils.smoothstep(v.y, 0.045, 0.12));
      shade = 0.54 + 0.46 * MathUtils.smoothstep(v.y, 0, 0.026);
      fixed = MathUtils.smoothstep(v.y, 0.066, 0.225);
      grip(v, side ? 1 : -1, radius / scale, scale);
      v.multiplyScalar(scale);
    }
    color.push(colors.getX(i) * shade, colors.getY(i) * shade, colors.getZ(i) * shade);
    bones.push(side, side + 2, 0, 0);
    weights.push(1 - fixed, fixed, 0, 0);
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
  if (!(skin instanceof SkinnedMesh)) throw new Error('Missing pilot skin');
  const undress = asset.entry.id === 'crew-pilot' ? dressPilot(scene, look) : undefined;
  let geometry: BufferGeometry;
  try {
    // The grip uses the bind pose, including on rigs without a seated clip.
    const animal = animalGrip(skin, leftRest.position.z);
    const required = animal
      ? []
      : skin.skeleton.getBoneByName('HandL')
        ? ['HandL', 'HandR', 'ElbowL', 'ElbowR']
        : ['ForePawL', 'ForePawR', 'CarpusL', 'CarpusR'];
    for (const name of required) {
      if (!skin.skeleton.getBoneByName(name)) throw new Error(`Missing pilot joint ${name}`);
    }
    if (undress && suit !== 'flight') coveralls(scene)(suit);
    geometry = forelimbs(skin, leftRest.position.z, animal);
  } finally {
    undress?.();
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
