import {
  type BufferGeometry,
  Color,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  SkinnedMesh,
  SphereGeometry,
} from 'three';
import { type Appearance, appearance } from '@/engine/characters/appearance';

export { type Appearance, options, standard } from '@/engine/characters/appearance';

const key = 'event-horizon:character-lab:pilot:v1';
export function readAppearance(): Appearance | null {
  try {
    const saved = appearance.safeParse(JSON.parse(sessionStorage.getItem(key) ?? 'null'));
    return saved.success ? saved.data : null;
  } catch {
    return null;
  }
}
export function saveAppearance(value: Appearance) {
  try {
    sessionStorage.setItem(key, JSON.stringify(appearance.parse(value)));
    return true;
  } catch {
    return false;
  }
}

const coats = { Slate: '#303948', Cinnamon: '#bf643b', Silver: '#939aa8', Espresso: '#603a38' };
export const harnessColors = {
  Lagoon: '#127779',
  Rescue: '#d54923',
  Cobalt: '#3258bd',
  Orchid: '#904491',
};
const badges = { Gold: '#ffbd58', Chrome: '#b9e2ff', Jade: '#47ffc8' };

// Match the named paint islands and rigid joint weights in crew.py. Only the
// instance owns these edits. Neither the decoded skin nor a radio portrait changes.
export function dressPilot(scene: Object3D, look: Appearance) {
  const skins: BufferGeometry[] = [];
  const fur = new Color(coats[look.coat]);
  // The GLB keeps dye slots in U and baked light in V. Keep the shading
  // intact even when two adjacent vertices have different occlusion.
  const cream = new Color('#f2eadc');
  const dyes = [null, fur, new Color(harnessColors[look.harness]), new Color(badges[look.badge])];
  scene.traverse((part) => {
    if (!(part instanceof SkinnedMesh)) return;
    const geometry = part.geometry.clone();
    part.geometry = geometry;
    skins.push(geometry);
    const color = geometry.getAttribute('color'),
      position = geometry.getAttribute('position'),
      skin = geometry.getAttribute('skinIndex'),
      palette = geometry.getAttribute('uv');
    for (let i = 0; i < position.count; i++) {
      const region = Math.round(palette.getX(i) * 8);
      const bone = part.skeleton.bones[skin.getX(i)]?.name;
      const y = position.getY(i);
      if (look.ears === 'Short' && bone?.startsWith('Ear'))
        position.setY(i, 0.706 + (y - 0.706) * 0.63);
      const mask = look.markings === 'Mask' && bone === 'Head' && region === 4 && y > 0.64;
      const socks = look.markings === 'Socks' && region === 1 && y < 0.24;
      const dye = mask ? fur : socks ? cream : dyes[region];
      if (dye) {
        const gain = palette.getY(i);
        color.setXYZ(i, dye.r * gain, dye.g * gain, dye.b * gain);
      }
    }
  });
  const head = scene.getObjectByName('Head');
  const cap =
    look.helmet === 'Flight cap' && head
      ? new Mesh(
          new SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, 1.35),
          new MeshStandardMaterial({ color: harnessColors[look.harness], roughness: 0.62 }),
        )
      : null;
  if (cap && head) {
    cap.name = 'Flight cap';
    cap.position.set(0, 0.056, 0.105);
    cap.scale.set(0.141, 0.134, 0.126);
    cap.rotation.x = Math.PI / 2;
    head.add(cap);
  }
  return () => {
    for (const geometry of skins) geometry.dispose();
    if (cap) {
      cap.geometry.dispose();
      cap.material.dispose();
    }
  };
}

// The canine skin is a single draw. Keep the rig, harness and paws in place
// for the eye camera by excluding just the head's rigid islands.
export function cockpitMask(scene: Object3D) {
  const cap = scene.getObjectByName('Flight cap');
  const pieces: { part: SkinnedMesh; exterior: BufferGeometry; interior: BufferGeometry }[] = [];
  scene.traverse((part) => {
    if (!(part instanceof SkinnedMesh)) return;
    const exterior = part.geometry;
    const weights = exterior.getAttribute('skinIndex');
    const keep: number[] = [];
    const head = part.skeleton.bones.map((b) => /^(Head|Jaw|Brow|Eye|Ear|Gaze)/.test(b.name));
    const total = exterior.index?.count ?? weights.count;
    for (let i = 0; i < total; i += 3) {
      const a = exterior.index?.getX(i) ?? i;
      if (!head[weights.getX(a)])
        keep.push(a, exterior.index?.getX(i + 1) ?? i + 1, exterior.index?.getX(i + 2) ?? i + 2);
    }
    const interior = exterior.clone();
    interior.setIndex(keep);
    pieces.push({ part, exterior, interior });
  });
  return {
    set(inside: boolean) {
      if (cap) cap.visible = !inside;
      for (const piece of pieces) piece.part.geometry = inside ? piece.interior : piece.exterior;
    },
    dispose() {
      for (const piece of pieces) piece.interior.dispose();
    },
  };
}
