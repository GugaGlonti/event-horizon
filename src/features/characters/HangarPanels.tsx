import { useContext, useLayoutEffect, useMemo, useRef } from 'react';
import { Color, type InstancedMesh, Matrix4, type MeshStandardMaterial, Vector3 } from 'three';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { lightSurface } from '@/engine/rendering/surfaceLighting';
import { instanceSelection } from '@/features/planets/rendering/inspectionInstances';

export function createPanels() {
  const size = new Vector3();
  const pieces: { matrix: Matrix4; color: Color; lit: boolean; switched?: boolean }[] = [];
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
    switched = false,
  ) {
    const matrix = new Matrix4().makeRotationY(angle);
    if (pitch) matrix.multiply(new Matrix4().makeRotationX(pitch));
    matrix.scale(size.set(w, h, d));
    matrix.setPosition(x, y, z);
    pieces.push({ matrix, color: new Color(paint), lit, switched });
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
  shader.fragmentShader = `uniform float uPanelSupply; varying float vPanelLit;
    ${shader.fragmentShader}`.replace(
    '#include <opaque_fragment>',
    'outgoingLight = mix(outgoingLight, diffuseColor.rgb*(vPanelLit>1.5?smoothstep(.045,.14,uPanelSupply):1.), min(vPanelLit,1.));\n#include <opaque_fragment>',
  );
};
const fillDeck: MeshStandardMaterial['onBeforeCompile'] = (shader, renderer) => {
  panelLighting(shader, renderer);
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    'totalEmissiveRadiance += diffuseColor.rgb * 0.19;',
  );
};

export function HangarPanels(props: {
  supply?: { value: number } | undefined;
  items: Items;
  deck?: boolean;
  owners?: string[] | null;
}) {
  // The inspection shader has a 2048-bit mask. Only split in inspection.
  const chunks = useMemo(() => {
    if (!props.owners || props.items.length <= 2048) return null;
    const result = [];
    for (let i = 0; i < props.items.length; i += 2048)
      result.push({
        key: i,
        items: props.items.slice(i, i + 2048),
        owners: props.owners.slice(i, i + 2048),
      });
    return result;
  }, [props.items, props.owners]);
  return chunks ? (
    chunks.map((c) => (
      <PanelBatch
        supply={props.supply}
        key={c.key}
        items={c.items}
        deck={!!props.deck}
        owners={c.owners}
      />
    ))
  ) : (
    <PanelBatch {...props} />
  );
}
function PanelBatch({
  items,
  supply,
  deck = false,
  owners = null,
}: {
  items: Items;
  supply?: { value: number } | undefined;
  deck?: boolean;
  owners?: string[] | null;
}) {
  const incident = useContext(FlightLightingContext);
  const mask = useMemo(
    () => (import.meta.env.DEV && owners ? instanceSelection(owners) : null),
    [owners],
  );
  const mesh = useRef<InstancedMesh>(null);
  const lights = useMemo(
    () => Float32Array.from(items, (item) => (item.switched ? 2 : Number(item.lit))),
    [items],
  );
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
    <instancedMesh
      userData={mask ? { mask } : {}}
      ref={mesh}
      args={[undefined, undefined, items.length]}
    >
      <boxGeometry>
        <instancedBufferAttribute attach="attributes-panelLit" args={[lights, 1]} />
      </boxGeometry>
      <meshStandardMaterial
        roughness={deck ? 0.72 : 0.69}
        customProgramCacheKey={() => `panels/${!!mask}/${deck}/${!!incident}`}
        onBeforeCompile={(shader, renderer) => {
          shader.uniforms.uPanelSupply = supply ?? { value: 1 };
          if (incident) lightSurface(shader, incident);
          if (deck && !incident) fillDeck(shader, renderer);
          else panelLighting(shader, renderer);
          mask?.compile(shader);
        }}
      />
    </instancedMesh>
  );
}
