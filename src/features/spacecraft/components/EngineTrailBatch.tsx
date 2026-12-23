import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import {
  DynamicDrawUsage,
  type InstancedBufferAttribute,
  type InstancedBufferGeometry,
} from 'three';
import type { EngineTrail } from '../engineTrail';
import { exhaustColorGLSL } from '../shipEffects';

const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);

const vertexShader = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 aStart, aEnd;
  attribute float aTint;
  varying vec2 vUv;
  varying float vOpacity, vTint, vCap;
  void main() {
    vec3 start = (modelViewMatrix * vec4(aStart.xyz, 1.0)).xyz;
    vec3 end = (modelViewMatrix * vec4(aEnd.xyz, 1.0)).xyz;
    vec3 midpoint = (start + end) * 0.5;
    vec3 axis = end - start;
    float lengthMetres = length(axis);
    vec3 direction = axis / lengthMetres;
    vec3 across = cross(direction, -normalize(midpoint));
    across = dot(across, across) > 0.0001 ? normalize(across) : vec3(1.0, 0.0, 0.0);
    // Keep the overlap local even when a fast ship leaves a long segment.
    float overlap = min(lengthMetres * 0.07, 0.65);
    float halfLength = 0.5 * lengthMetres + overlap;
    vec3 point = midpoint + direction * (position.y * halfLength) + across * (position.x * aStart.w);
    vUv = position.xy;
    vTint = aTint;
    vCap = overlap / halfLength;
    vOpacity = aEnd.w * smoothstep(0.7, 3.0, -point.z)
      * (1.0 - smoothstep(2200.0, 4200.0, length(midpoint)));
    gl_Position = projectionMatrix * vec4(point, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec2 vUv;
  varying float vOpacity, vTint, vCap;
  ${exhaustColorGLSL}
  void main() {
    #include <logdepthbuf_fragment>
    float along = vUv.y * 0.5 + 0.5;
    float cap = smoothstep(0.0, vCap, along) * (1.0 - smoothstep(1.0 - vCap, 1.0, along));
    float waviness = sin(along * 19.0) * sin(along * 3.14159);
    float across = abs(vUv.x + waviness * 0.10);
    float skirt = exp(-across * across * 3.0) * (1.0 - smoothstep(0.56, 1.0, across));
    float core = skirt * skirt * skirt;
    float alpha = cap * (skirt * 0.84 + core * 0.16) * vOpacity * (0.90 + waviness * 0.10);
    if (alpha < 0.003) discard;
    vec3 color = mix(exhaustBodyColor(vTint) * 0.84, exhaustCoreColor(vTint), core * 0.76);
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

export function EngineTrailBatch({ trail }: { trail: EngineTrail }) {
  const geometry = useRef<InstancedBufferGeometry>(null);
  const start = useRef<InstancedBufferAttribute>(null);
  const end = useRef<InstancedBufferAttribute>(null);
  const tint = useRef<InstancedBufferAttribute>(null);
  const uploadRange = useRef({ start: 0, count: 0 });
  const tintUploadRange = useRef({ start: 0, count: 0 });
  useFrame(() => {
    if (!geometry.current || !start.current || !end.current || !tint.current) return;
    const count = trail.projectHistory();
    geometry.current.instanceCount = count;
    if (!count) return;
    uploadRange.current.count = count * 4;
    tintUploadRange.current.count = count;
    start.current.updateRanges[0] = end.current.updateRanges[0] = uploadRange.current;
    tint.current.updateRanges[0] = tintUploadRange.current;
    start.current.needsUpdate = end.current.needsUpdate = true;
    tint.current.needsUpdate = true;
  });
  return (
    <mesh frustumCulled={false} renderOrder={30}>
      <instancedBufferGeometry ref={geometry} instanceCount={0}>
        <bufferAttribute attach="attributes-position" args={[quad, 3]} />
        <bufferAttribute attach="index" args={[indices, 1]} />
        <instancedBufferAttribute
          ref={start}
          attach="attributes-aStart"
          args={[trail.starts, 4]}
          usage={DynamicDrawUsage}
        />
        <instancedBufferAttribute
          ref={end}
          attach="attributes-aEnd"
          args={[trail.ends, 4]}
          usage={DynamicDrawUsage}
        />
        <instancedBufferAttribute
          ref={tint}
          attach="attributes-aTint"
          args={[trail.tints, 1]}
          usage={DynamicDrawUsage}
        />
      </instancedBufferGeometry>
      <shaderMaterial
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
