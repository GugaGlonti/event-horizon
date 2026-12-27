import {
  type BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  type MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  Uint8BufferAttribute,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { TransitLine } from '@/engine/planetary/urbanTransit';
import { Fabricator, paintShop } from '@/features/structures/fabrication';

export const enamel = 0xefe1c9,
  rubber = 0x212633,
  bronze = 0xad743c,
  slate = 0x31414f,
  snow = 0xe0ebff;
export const sides = [-1, 1] as const;
export type Site = TransitLine['site'];
export function livery(site: Site) {
  return site === 'haven'
    ? { paint: 0xffb425, trim: 0x176060, seat: 0xb96831, roof: 0xffca52 }
    : site === 'rime'
      ? { paint: 0xcd4f23, trim: 0x333e4b, seat: 0xb84d21, roof: snow }
      : { paint: 0xee671b, trim: 0x114353, seat: 0x215361, roof: enamel };
}

function shellFinish() {
  const mat = new MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.22,
    roughness: 0.36,
    side: DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float beacon; varying float lit;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n lit=beacon;',
      );
    shader.fragmentShader =
      'varying float lit;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      outgoingLight = mix(outgoingLight + diffuseColor.rgb * vec3(.145,.112,.095),
                          diffuseColor.rgb * 2.45, lit);
      #include <opaque_fragment>`,
      );
  };
  return mat;
}

// Bake the same Kit 16 finishes into one opaque draw per independently moving
// or inspectable assembly. The beacon attribute keeps safety lamps emissive.
export function transitShop(site: Site) {
  const shop = paintShop(
    site === 'haven' ? 'Pelagos Haven' : site === 'helios' ? 'Port Helios' : 'Signature',
    'Daylight',
    false,
  );
  const builder = new Fabricator(shop);
  const paint = shellFinish();
  let usedGlass = false;
  const glass = new MeshStandardMaterial({
    color: new Color(0x74bcce),
    transparent: true,
    opacity: 0.23,
    depthWrite: false,
    side: DoubleSide,
    roughness: 0.14,
    metalness: 0.28,
    forceSinglePass: true,
  });
  function bake(...groups: Group[]) {
    const group = new Group(),
      solid: BufferGeometry[] = [],
      panes: BufferGeometry[] = [];
    for (const source of groups) {
      source.updateMatrixWorld(true);
      source.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const g: BufferGeometry = node.geometry;
        g.applyMatrix4(node.matrixWorld);
        g.deleteAttribute('profile');
        g.deleteAttribute('uv');
        if (node.material === shop.materials.glass) {
          g.deleteAttribute('color');
          usedGlass = true;
          panes.push(g);
        } else {
          const data = new Uint8Array(g.getAttribute('position').count);
          if (node.material === shop.materials.lampBatch) data.fill(1);
          g.setAttribute('beacon', new Uint8BufferAttribute(data, 1));
          solid.push(g);
        }
      });
    }
    for (const [items, mat] of [
      [solid, paint],
      [panes, glass],
    ] as const) {
      if (!items.length) continue;
      const merged = mergeGeometries(items);
      for (const g of items) g.dispose();
      group.add(new Mesh(merged, mat));
    }
    return group;
  }
  return {
    builder,
    bake,
    finish: () => {
      if (!usedGlass) glass.dispose();
      shop.dispose();
    },
  };
}

export function disposeTransit(root: Object3D) {
  const paints = new Set<MeshBasicMaterial | MeshStandardMaterial>();
  const geometries = new Set<BufferGeometry>();
  root.traverse((node) => {
    if (node instanceof InstancedMesh) node.dispose();
    if (node instanceof Mesh) {
      geometries.add(node.geometry);
      paints.add(node.material);
    }
  });
  for (const g of geometries) g.dispose();
  const maps = new Set([...paints].map((mat) => mat.map));
  for (const texture of maps) texture?.dispose();
  for (const mat of paints) mat.dispose();
}
