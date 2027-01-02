import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  FramebufferTexture,
  LinearFilter,
  type Mesh,
  type PlaneGeometry,
  type ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { GroundArsenal } from '@/engine/characters/groundArsenal';
import type { Canister } from '@/engine/characters/throwables';

// Copy a small patch of the opaque scene only during local fire. Sampling the
// existing framebuffer avoids rendering the world a second time for refraction.
const size = 96;
const vertexShader = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 center = modelViewMatrix * vec4(0.,0.,0.,1.);
    center.xy += position.xy;
    gl_Position = projectionMatrix * center;
    #include <logdepthbuf_vertex>
  }
`;
const fragmentShader = `
  #include <logdepthbuf_pars_fragment>
  varying vec2 vUv;
  uniform sampler2D patchColor;
  uniform vec2 origin;
  uniform float age;
  void main() {
    #include <logdepthbuf_fragment>
    vec2 p = (gl_FragCoord.xy - origin) / ${size}.0;
    float radial = 1. - smoothstep(.08, .5, length(vUv - .5));
    float edge = 1. - smoothstep(.4, .49, max(abs(p.x - .5), abs(p.y - .5)));
    float fade = radial * edge * (1. - age / .35);
    if (fade <= 0.) discard;
    float wave = sin(vUv.y * 22. - age * 34. + 2. * sin(vUv.x * 8.));
    vec2 drift = vec2(wave, cos(vUv.x * 17. + age * 20.)) * (.022 * fade);
    // Already in the output color space.
    gl_FragColor = vec4(texture2D(patchColor, p + drift).rgb, .82 * fade);
  }
`;

export function MuzzleHeat({
  gun,
  visible,
  field,
  muzzle,
}: {
  muzzle?: Vector3;
  field?: Canister;
  gun: GroundArsenal;
  visible: () => boolean;
}) {
  const mesh = useRef<Mesh<PlaneGeometry, ShaderMaterial>>(null);
  const state = useMemo(() => {
    const patch = new FramebufferTexture(size, size);
    patch.minFilter = patch.magFilter = LinearFilter;
    return {
      point: new Vector3(),
      bounds: new Vector2(),
      patch,
      uniforms: {
        patchColor: { value: patch },
        origin: { value: new Vector2() },
        age: { value: 0 },
      },
    };
  }, []);
  useEffect(() => () => state.patch.dispose(), [state]);
  useFrame(() => {
    const haze = mesh.current;
    if (!haze) return;
    const age = field ? field.age % 0.35 : gun.time - gun.lastShot;
    haze.visible = age >= 0 && age < 0.35 && visible();
    if (!haze.visible) return;
    haze.position.copy(field?.point ?? muzzle ?? gun.muzzle);
    if (field?.kind === 'gravity') {
      const phase = field.age * 0.52;
      haze.position.x += Math.cos(phase) * field.spec.radius;
      haze.position.y += Math.sin(phase) * field.spec.radius * Math.cos(1.1);
      haze.position.z += Math.sin(phase) * field.spec.radius * Math.sin(1.1);
    } else haze.position.y += age * 0.43;
    const timer = haze.material.uniforms.age;
    if (timer) timer.value = age;
  }, -0.23);
  return (
    <mesh
      ref={mesh}
      visible={false}
      renderOrder={1}
      onBeforeRender={(gl, _, camera) => {
        const haze = mesh.current;
        if (!haze) return;
        const { point, bounds, patch } = state;
        const origin = haze.material.uniforms.origin?.value;
        if (!(origin instanceof Vector2)) return;
        gl.getDrawingBufferSize(bounds);
        if (gl.getRenderTarget() || bounds.x < size || bounds.y < size) {
          origin.set(-size, -size);
          return;
        }
        point.setFromMatrixPosition(haze.matrixWorld).project(camera);
        origin.set(
          Math.max(
            0,
            Math.min(bounds.x - size, Math.floor(((point.x + 1) * bounds.x) / 2 - size / 2)),
          ),
          Math.max(
            0,
            Math.min(bounds.y - size, Math.floor(((point.y + 1) * bounds.y) / 2 - size / 2)),
          ),
        );
        gl.copyFramebufferToTexture(patch, origin);
      }}
    >
      <planeGeometry args={field ? [1.6, 1.3] : [0.21, 0.29]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        toneMapped={false}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={state.uniforms}
      />
    </mesh>
  );
}
