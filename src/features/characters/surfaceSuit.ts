import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  SkinnedMesh,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type SuitId, suits } from '@/engine/characters/surfacePilot';

// Use the dressed pilot's private skin. Leave facial markings, the harness,
// insignia and joint weights alone. Only upload colours on a change of gear.
export function coveralls(scene: Object3D) {
  const skins: Array<(id: SuitId) => void> = [];
  scene.traverse((part) => {
    if (!(part instanceof SkinnedMesh)) return;
    const geometry = part.geometry;
    const colour = geometry.getAttribute('color');
    const original = colour.clone();
    const insulated = colour.clone();
    const pressure = colour.clone();
    const uv = geometry.getAttribute('uv');
    const joints = geometry.getAttribute('skinIndex');
    const white = new Color('#dee8e7'),
      blue = new Color('#629fc0'),
      charcoal = new Color('#334559');
    for (let i = 0; i < colour.count; i++) {
      const bone = part.skeleton.bones[joints.getX(i)]?.name;
      if (!bone || /^(Head|Jaw|Brow|Eye|Ear|Gaze|Tail)/.test(bone)) continue;
      const island = Math.round(uv.getX(i) * 8);
      if (island !== 1 && island !== 4) continue;
      const boots = /Paw|Carpus|Hock/.test(bone);
      const shade = uv.getY(i);
      const warm = boots ? charcoal : white;
      const light = boots ? charcoal : blue;
      insulated.setXYZ(i, warm.r * shade, warm.g * shade, warm.b * shade);
      pressure.setXYZ(i, light.r * shade, light.g * shade, light.b * shade);
    }
    skins.push((id) => {
      const fabric = id === 'flight' ? original : suits[id].insulated ? insulated : pressure;
      colour.copyArray(fabric.array);
      colour.needsUpdate = true;
    });
  });
  return (id: SuitId) => {
    for (const update of skins) update(id);
  };
}

// Pilot bone space is +Y forward and +Z up. Batch rigid pieces by joint so
// the visor tracks the head while the air bottles stay fixed to the harness.
export function surfaceSuit(scene: Object3D) {
  const head = scene.getObjectByName('Head'),
    chest = scene.getObjectByName('Chest');
  if (!head || !chest) throw new Error('Missing suit attachments');
  const garment = coveralls(scene);
  const white = 0xe1eae7,
    trim = 0x30475a,
    amber = 0xff8430;
  const parts: BufferGeometry[] = [];
  function part(geometry: BufferGeometry, hex: number, x: number, y: number, z: number) {
    const c = new Color(hex);
    const color = new Float32BufferAttribute(
      new Float32Array(geometry.getAttribute('position').count * 3),
      3,
    );
    for (let i = 0; i < color.count; i++) color.setXYZ(i, c.r, c.g, c.b);
    geometry.setAttribute('color', color);
    parts.push(geometry.translate(x, y, z));
  }
  const enamel = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.12,
    emissive: 0x151b21,
  });
  function attach(joint: Object3D) {
    const mesh = new Mesh(mergeGeometries(parts), enamel);
    for (const piece of parts) piece.dispose();
    parts.length = 0;
    joint.add(mesh);
    return mesh;
  }
  const ring = (radius: number, tube: number) =>
    new TorusGeometry(radius, tube, 8, 36).rotateX(Math.PI / 2);
  part(
    new SphereGeometry(1, 32, 14, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44).scale(
      0.239,
      0.235,
      0.255,
    ),
    white,
    0,
    0.065,
    0.132,
  );
  part(ring(0.238, 0.015).scale(1, 1, 1.067), trim, 0, 0.026, 0.132);
  part(ring(0.237, 0.006).scale(1, 1, 1.067), amber, 0, 0.04, 0.132);
  for (const side of [-1, 1]) {
    part(
      new CylinderGeometry(0.076, 0.076, 0.034, 20).rotateZ(Math.PI / 2),
      white,
      side * 0.231,
      0.016,
      0.118,
    );
    part(
      new CylinderGeometry(0.055, 0.055, 0.038, 20).rotateZ(Math.PI / 2),
      trim,
      side * 0.234,
      0.016,
      0.118,
    );
    part(
      new CylinderGeometry(0.029, 0.029, 0.041, 20).rotateZ(Math.PI / 2),
      amber,
      side * 0.235,
      0.016,
      0.118,
    );
  }
  const helmet = attach(head);
  helmet.name = 'Pressure helmet';
  const visor = new Mesh(
    new SphereGeometry(1, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new MeshStandardMaterial({
      color: 0x79cbef,
      emissive: 0x12354d,
      roughness: 0.12,
      transparent: true,
      opacity: 0.23,
      depthWrite: false,
    }),
  );
  visor.scale.set(0.232, 0.295, 0.25);
  visor.position.set(0, 0.067, 0.132);
  head.add(visor);
  for (const side of [-1, 1]) {
    const x = side * 0.144;
    part(new CylinderGeometry(0.056, 0.056, 0.215, 16), white, x, -0.092, 0.147);
    for (const end of [-1, 1]) {
      part(new SphereGeometry(0.055, 16, 8), trim, x, -0.092 + end * 0.107, 0.147);
      part(new CylinderGeometry(0.059, 0.059, 0.025, 16), amber, x, -0.092 + end * 0.079, 0.147);
    }
  }
  const pack = attach(chest);
  pack.name = 'Suit pack';
  let equipped: SuitId | undefined;
  function update(id: SuitId = 'flight') {
    if (id === equipped) return;
    equipped = id;
    garment(id);
    pack.visible = helmet.visible = visor.visible = suits[id].sealed;
  }
  update();
  return {
    update,
    dispose() {
      update();
      for (const mesh of [helmet, visor, pack]) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      enamel.dispose();
      visor.material.dispose();
    },
  };
}
