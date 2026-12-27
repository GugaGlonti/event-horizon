import { useEffect, useMemo } from 'react';
import { DoubleSide, type MeshBasicMaterial } from 'three';
import { mantaOrigin } from '@/engine/stations/mantaLounge';
import { solaraId, surveyBerth } from '@/engine/stations/solara';
import { reserveVisualBytes } from '@/features/planets/rendering/visualBudget';
import { MantaLounge } from './MantaLounge';
import { passageBore } from './passageBore';
import { solaraExterior } from './solaraExterior';
import { orbitalPaint, orbitalWindows } from './solaraFinish';
import { solaraSigns } from './solaraSigns';
import { surveyHangar } from './surveyHangar';

const bore = passageBore(solaraId, surveyBerth);
const paint: MeshBasicMaterial['onBeforeCompile'] = (shader, renderer) => {
  orbitalPaint(shader, renderer);
  bore(shader);
};
const windows: MeshBasicMaterial['onBeforeCompile'] = (shader, renderer) => {
  orbitalWindows(shader, renderer);
  bore(shader);
};
const lobbyGlass: MeshBasicMaterial['onBeforeCompile'] = (shader) => {
  // Keep the station's shared distance fade separate from the tint.
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    '#include <color_fragment>\n diffuseColor.a*=.16;',
  );
};
export function SolaraOrbital() {
  const parts = useMemo(() => ({ ...solaraExterior(), ...surveyHangar() }), []);
  const signs = useMemo(solaraSigns, []);
  useEffect(() => {
    const meshes = [...Object.values(parts), signs.geometry];
    const bytes = meshes.reduce(
      (sum, g) =>
        sum +
        (g.index?.array.byteLength ?? 0) +
        Object.values(g.attributes).reduce((n, a) => n + a.array.byteLength, 0),
      0,
    );
    const release = reserveVisualBytes(
      bytes + Math.ceil((signs.texture.image.width * signs.texture.image.height * 16) / 3),
    );
    return () => {
      release?.();
      for (const mesh of meshes) mesh.dispose();
      signs.texture.dispose();
    };
  }, [parts, signs]);
  return (
    <>
      <group position={mantaOrigin}>
        <MantaLounge />
      </group>
      {[parts.hull, parts.bay].map((g) => (
        <mesh key={g.uuid}>
          <primitive attach="geometry" object={g} />
          <meshStandardMaterial
            vertexColors
            alphaHash
            roughness={0.44}
            metalness={0.23}
            onBeforeCompile={paint}
          />
        </mesh>
      ))}
      <mesh>
        <primitive attach="geometry" object={parts.windows} />
        <meshBasicMaterial alphaHash vertexColors toneMapped={false} onBeforeCompile={windows} />
      </mesh>
      <mesh>
        <primitive attach="geometry" object={parts.lamps} />
        <meshBasicMaterial
          alphaHash
          vertexColors
          toneMapped={false}
          onBeforeCompile={bore}
          customProgramCacheKey={() => solaraId}
        />
      </mesh>
      <mesh name="lab:hall">
        <primitive attach="geometry" object={parts.glass} />
        <meshBasicMaterial
          vertexColors
          side={DoubleSide}
          transparent
          depthWrite={false}
          forceSinglePass
          onBeforeCompile={lobbyGlass}
        />
      </mesh>
      <mesh name="lab:hangar">
        <primitive attach="geometry" object={signs.geometry} />
        <meshBasicMaterial
          map={signs.texture}
          transparent
          depthWrite={false}
          alphaTest={0.06}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}
