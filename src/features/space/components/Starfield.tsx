import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, type ShaderMaterial, Vector2, Vector3 } from 'three';
import { smoothLod } from '@/engine/rendering/renderLod';
import {
  jumpBeamWidening,
  jumpStarVisibility,
  jumpStretch,
} from '@/features/exploration/hyperspaceVisuals';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { CameraMode } from '@/stores/flightStore';
import { useSceneStore } from '@/stores/sceneStore';

const STAR_COUNT = 12000;

/** Each star is one billboard: its original point stretches into its own radial trail. */
function createStars(radius: number) {
  const positions = new Float32Array(STAR_COUNT * 4 * 3);
  const corners = new Float32Array(STAR_COUNT * 4 * 2);
  const seeds = new Float32Array(STAR_COUNT * 4);
  const sizes = new Float32Array(STAR_COUNT * 4);
  const indices = new Uint16Array(STAR_COUNT * 6);
  // The distant galactic sky persists across local systems and their masked handoff.
  let value = 1201;
  const random = () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
  for (let i = 0; i < STAR_COUNT; i += 1) {
    const y = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const brightness = random();
    const size = 0.65 + random() ** 3 * 1.15;
    const distance = radius * (0.35 + random() ** 0.7 * 0.65);
    const horizontal = Math.sqrt(1 - y * y) * distance;
    for (let corner = 0; corner < 4; corner += 1) {
      const vertex = i * 4 + corner;
      positions.set(
        [Math.cos(angle) * horizontal, y * distance, Math.sin(angle) * horizontal],
        vertex * 3,
      );
      corners.set([corner === 0 || corner === 3 ? -1 : 1, corner < 2 ? -1 : 1], vertex * 2);
      seeds[vertex] = brightness;
      sizes[vertex] = size;
    }
    indices.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  }
  return { positions, corners, seeds, sizes, indices };
}

export function Starfield({
  radius,
  session,
  cameraMode,
}: {
  radius: number;
  session: FlightSession;
  cameraMode: CameraMode;
}) {
  const field = useMemo(() => createStars(radius), [radius]);
  const material = useRef<ShaderMaterial>(null);
  const visible = useSceneStore((state) => state.starsVisible);
  const reduced = useReducedMotion();
  const viewAxis = useMemo(() => new Vector3(), []);
  const uniforms = useMemo(
    () => ({
      uStretch: { value: 0 },
      uBeamWidening: { value: 0 },
      uVisibility: { value: 1 },
      uAtmosphere: { value: 0 },
      uDirection: { value: new Vector3(0, 0, -1) },
      uViewport: { value: new Vector2(1000, 1000) },
    }),
    [],
  );
  useFrame(({ size, camera }) => {
    const target = material.current?.uniforms;
    if (!target) return;
    const jump = session.exploration.jump;
    if (target.uStretch) target.uStretch.value = reduced ? 0 : jumpStretch(jump);
    if (target.uBeamWidening) target.uBeamWidening.value = jumpBeamWidening(jump, reduced);
    if (target.uVisibility)
      target.uVisibility.value = reduced ? 1 - jump.coverage : jumpStarVisibility(jump);
    if (target.uAtmosphere)
      target.uAtmosphere.value = jump.busy
        ? 0
        : Math.min(1, session.planetaryReadout.density * 1.4) *
          (0.14 + 0.86 * smoothLod(-12, 9, session.planetaryReadout.solarElevation ?? 90));
    uniforms.uViewport.value.set(size.width, size.height);
    if (jump.busy) {
      // During the overlap the ship can still be pointing across the launch lane.
      const direction = uniforms.uDirection.value;
      if (jump.alignmentProgress < 1) direction.set(0, 0, -1).applyQuaternion(session.orientation);
      else direction.copy(session.journey.direction);
      if (cameraMode === 'rear') direction.negate();
      if (cameraMode === 'cinematic' && jump.phase === 'ACCELERATING' && target.uStretch) {
        // Broadside trails overlap across the whole sky. Shorten the exposure as
        // the vanishing point leaves the picture, keeping the ignition visible.
        const alignment = camera.getWorldDirection(viewAxis).dot(direction);
        const exposure = 0.26 + 0.74 * smoothLod(0.52, 0.88, alignment);
        target.uStretch.value *= exposure;
        if (target.uBeamWidening) target.uBeamWidening.value *= exposure;
      }
    }
  });
  return (
    <mesh visible={visible} renderOrder={-6} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[field.positions, 3]} />
        <bufferAttribute attach="attributes-aCorner" args={[field.corners, 2]} />
        <bufferAttribute attach="attributes-aSeed" args={[field.seeds, 1]} />
        <bufferAttribute attach="attributes-aSize" args={[field.sizes, 1]} />
        <bufferAttribute attach="index" args={[field.indices, 1]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        transparent
        blending={AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
        vertexShader={`
          uniform float uStretch, uBeamWidening;
          uniform vec3 uDirection;
          uniform vec2 uViewport;
          attribute vec2 aCorner; attribute float aSeed, aSize;
          varying float vBrightness, vAlong, vTrailLength, vSize, vWidth, vAcross, vHeadRadius;
          void main() {
            vec3 travelAxis = (viewMatrix * vec4(uDirection, 0.0)).xyz;
            // A direction at infinity has no chase-camera translation or finite-anchor parallax.
            // Use the same current projection for the vanishing point and both ray endpoints.
            vec4 axisClip = projectionMatrix * vec4(travelAxis, 0.0);
            vec2 vanishing = axisClip.xy / max(axisClip.w, 0.001);
            // The source is always the original star. Only its exposed endpoint moves closer.
            vec4 view = modelViewMatrix * vec4(position, 1.0);
            vec4 clip = projectionMatrix * view;
            vec2 ndc = clip.xy / max(clip.w, 0.001);
            vec2 radialPixels = (ndc - vanishing) * uViewport * 0.5;
            float headRadius = length(radialPixels);
            vec2 direction = headRadius > 0.001 ? radialPixels / headRadius : vec2(0.0, 1.0);
            vec2 normal = vec2(-direction.y, direction.x);
            // Bring every star's endpoint toward the camera relative to its own depth.
            // A radius-based displacement left distant stars' tails stranded on screen.
            float travel = max(1.0, -view.z) * uStretch * (0.98 + aSeed * 0.015)
              / max(0.1, -travelAxis.z);
            vec3 exposed = view.xyz - travelAxis * travel;
            exposed.z = min(exposed.z, view.z * 0.005);
            vec4 exposedClip = projectionMatrix * vec4(exposed, 1.0);
            vec2 exposedNdc = exposedClip.xy / max(exposedClip.w, 0.001);
            // Signed distance rejects any projection toward the vanishing point.
            float trail = clamp(dot((exposedNdc - ndc) * uViewport * 0.5, direction),
              0.0, length(uViewport) * 1.5);
            float outward = (aCorner.x + 1.0) * 0.5;
            float width = aSize * 2.35 + min(uViewport.x, uViewport.y) * 0.05 * uBeamWidening
              * (0.45 + aSeed * 0.55);
            // A circular source halo has room to bloom around the star. The ray itself starts
            // at zero and has no negative-length segment.
            float sourceExtent = mix(aSize * 2.0, width * 2.5, uStretch);
            float along = mix(-sourceExtent, trail + aSize * 2.0, outward);
            float perspective = mix(1.0,
              clamp(1.0 + max(0.0, along) / max(1.0, headRadius), 1.0, 3.0), uStretch);
            vec2 offset = (direction * along + normal * aCorner.y * width * perspective)
              * 2.0 / uViewport;
            clip.xy = (ndc + offset) * clip.w;
            // Stars and their stretched exposures stay at sky depth. Solid bodies occlude
            // every part of a ray; atmosphere and the tunnel composite over it afterward.
            clip.z = clip.w * 0.9999999;
            gl_Position = view.z < -1.0 ? clip : vec4(2.0, 2.0, 2.0, 1.0);
            vBrightness = 0.3 + pow(aSeed, 2.0) * 0.7;
            vAlong = along; vTrailLength = trail; vSize = aSize;
            vWidth = width; vAcross = aCorner.y * width * perspective;
            vHeadRadius = headRadius;
          }
        `}
        fragmentShader={`
          uniform float uStretch, uVisibility, uAtmosphere;
          varying float vBrightness, vAlong, vTrailLength, vSize, vWidth, vAcross, vHeadRadius;
          void main() {
            if (uVisibility < 0.001) discard;
            // Pixel offsets interpolate affinely across both triangles of the tapered quad.
            // Normalized corner coordinates bend the core along their shared diagonal.
            float perspective = mix(1.0,
              clamp(1.0 + max(0.0, vAlong) / max(1.0, vHeadRadius), 1.0, 3.0), uStretch);
            float across = abs(vAcross) / max(0.001, vWidth * perspective);
            float feather = 1.0 - smoothstep(0.7, 1.0, across);
            float sourceRadius = mix(vSize * 0.85, vWidth * 0.35, uStretch);
            float sourceDistance = vAlong * vAlong + vAcross * vAcross;
            float source = exp(-sourceDistance / (sourceRadius * sourceRadius) * 0.9);
            float sourceHalo = exp(-sourceDistance / (vWidth * vWidth * 2.25))
              * (1.0 - smoothstep(2.0, 2.5, -vAlong / vWidth)) * feather;
            float tail = 1.0 - smoothstep(0.5, 1.0, max(0.0, vAlong) / max(1.0, vTrailLength));
            float beam = step(0.001, vTrailLength) * smoothstep(0.0, max(1.0, vWidth * 0.5), vAlong)
              * tail * feather;
            // Soft white cores and pale cyan bloom merge through width, without hard borders.
            float core = exp(-across * across * 20.0);
            float edge = exp(-across * across * 5.5);
            float halo = exp(-across * across * 1.4);
            vec3 beamColor = vec3(2.2) * core + vec3(0.42, 0.72, 1.0) * edge * 0.42
              + vec3(0.18, 0.45, 0.8) * halo * 0.18;
            // One stretch factor drives both the ray and its glow on entry and exit.
            // Keep the original star visible even when the trail is fully retracted.
            vec3 color = max(vec3(0.9, 0.96, 1.0) * source,
              beamColor * beam * uStretch)
              + vec3(0.2, 0.48, 0.72) * sourceHalo * 0.35 * uStretch;
            float fade = uVisibility * (1.0 - uAtmosphere);
            gl_FragColor = vec4(color, vBrightness * fade);
          }
        `}
      />
    </mesh>
  );
}
