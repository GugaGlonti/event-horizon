import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, type InstancedMesh, Matrix4, type MeshStandardMaterial, Vector3 } from 'three';

export function createPanels() {
  const size = new Vector3();
  const pieces: { matrix: Matrix4; color: Color; lit: boolean }[] = [];
  function panel(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: string,
    lit = false,
    angle = 0,
    pitch = 0,
  ) {
    const matrix = new Matrix4().makeRotationY(angle);
    if (pitch) matrix.multiply(new Matrix4().makeRotationX(pitch));
    matrix.scale(size.set(w, h, d));
    matrix.setPosition(x, y, z);
    pieces.push({ matrix, color: new Color(paint), lit });
  }
  return { pieces, panel };
}

type Items = ReturnType<typeof createPanels>['pieces'];

// A single instanced draw carries both the painted metal and the self-lit strips.
// Substitute the strip colour before the standard output conversion and fog.
const panelLighting: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
  shader.vertexShader = `attribute float panelLit;
    varying float vPanelLit;
    ${shader.vertexShader}`.replace(
    '#include <begin_vertex>',
    '#include <begin_vertex>\nvPanelLit = panelLit;',
  );
  shader.fragmentShader = `varying float vPanelLit;
    ${shader.fragmentShader}`.replace(
    '#include <opaque_fragment>',
    'outgoingLight = mix(outgoingLight, diffuseColor.rgb, vPanelLit);\n#include <opaque_fragment>',
  );
};
const fillDeck: MeshStandardMaterial['onBeforeCompile'] = (shader, renderer) => {
  panelLighting(shader, renderer);
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    'totalEmissiveRadiance += diffuseColor.rgb * 0.19;',
  );
};

export function HangarPanels({ items, deck = false }: { items: Items; deck?: boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  const lights = useMemo(() => Float32Array.from(items, (item) => Number(item.lit)), [items]);
  useLayoutEffect(() => {
    const target = mesh.current;
    if (!target) return;
    items.forEach((item, index) => {
      target.setMatrixAt(index, item.matrix);
      target.setColorAt(index, item.color);
    });
    target.instanceMatrix.needsUpdate = true;
    if (target.instanceColor) target.instanceColor.needsUpdate = true;
    target.computeBoundingSphere();
  }, [items]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, items.length]}>
      <boxGeometry>
        <instancedBufferAttribute attach="attributes-panelLit" args={[lights, 1]} />
      </boxGeometry>
      <meshStandardMaterial
        roughness={deck ? 0.72 : 0.69}
        onBeforeCompile={deck ? fillDeck : panelLighting}
      />
    </instancedMesh>
  );
}
