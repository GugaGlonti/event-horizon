import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { AdditiveBlending, BackSide, type Mesh, type ShaderMaterial, type Vector4 } from 'three';
import type { HullMarker } from '../navigationLights';

// Short visible cones on each lens. SystemScene owns the single projected pool on the deck.
function Beam({ mount, signals }: { mount: HullMarker; signals: Vector4 }) {
  const mesh = useRef<Mesh>(null);
  const material = useRef<ShaderMaterial>(null);
  useFrame(() => {
    if (!mesh.current || !material.current) return;
    mesh.current.visible = signals.z > 0;
    if (!mesh.current.visible) return;
    const power = material.current.uniforms.uPower;
    if (power) power.value = signals.z;
    mesh.current.rotation.set(
      Math.atan2(8, signals.z > 1 ? 2.1 : 3.4),
      -mount.position.x * 0.046,
      0,
      'YXZ',
    );
  });
  return (
    <mesh ref={mesh} position={mount.position} visible={false} renderOrder={29}>
      <coneGeometry args={[1.11, 6, 24, 1, true]} />
      <shaderMaterial
        ref={material}
        side={BackSide}
        transparent
        depthWrite={false}
        toneMapped={false}
        blending={AdditiveBlending}
        uniforms={{ uPower: { value: 0 } }}
        vertexShader={`
          #include <common>
          #include <logdepthbuf_pars_vertex>
          varying float vFalloff;
          void main(){
            vFalloff = uv.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position - vec3(0.,3.,0.),1.);
            #include <logdepthbuf_vertex>
          }`}
        fragmentShader={`
          #include <logdepthbuf_pars_fragment>
          uniform float uPower;
          varying float vFalloff;
          void main(){
            #include <logdepthbuf_fragment>
            gl_FragColor = vec4(.53,.71,1.,.105*uPower*pow(vFalloff,3.8));
            #include <colorspace_fragment>
          }`}
      />
    </mesh>
  );
}

export function ApproachBeams({
  markers,
  signals,
}: {
  markers: readonly HullMarker[];
  signals: Vector4;
}) {
  return markers.map(
    (m) => m.name.startsWith('approach-') && <Beam key={m.name} mount={m} signals={signals} />,
  );
}
