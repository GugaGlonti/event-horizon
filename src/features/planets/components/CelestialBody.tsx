import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BackSide,
  Color,
  type CubeTexture,
  DoubleSide,
  type Group,
  Matrix3,
  Matrix4,
  Quaternion,
  type SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { ENVIRONMENT_ART, environmentArt } from '@/engine/planetary/environmentArt';
import type { RenderOrigin } from '@/engine/world/RenderOrigin';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import {
  atmosphereFragment,
  atmosphereUniforms,
} from '@/features/planets/rendering/atmosphereMaterial';
import {
  celestialVertex,
  oceanFragment,
  solidSurfaceVertex,
  surfaceFragment,
} from '@/features/planets/rendering/celestialShaders';
import { cloudFragment } from '@/features/planets/rendering/cloudMaterial';
import { gasGiantFragment } from '@/features/planets/rendering/gasGiantMaterial';
import { RingDust } from '@/features/planets/rendering/RingDust';
import { ringFragment } from '@/features/planets/rendering/ringMaterial';
import { sampleStarlight, stellarUniforms } from '@/features/planets/rendering/stellarLighting';
import { coronaFragment, stellarFragment } from '@/features/planets/rendering/stellarMaterial';
import { useRotationEnabled } from '@/hooks/useRotationEnabled';
import { useSceneStore } from '@/stores/sceneStore';

const patterns = { ocean: 0, desert: 1, ice: 2, volcanic: 3, bands: 4, cratered: 5 };

export function CelestialBody({
  body,
  world,
  origin,
  geometry,
  surfaceVisible,
  atlas,
  star,
}: {
  body: CelestialDefinition;
  world: SystemRuntime;
  origin: RenderOrigin;
  geometry: SphereGeometry;
  surfaceVisible: boolean;
  atlas: CubeTexture | null;
  star: CelestialDefinition | undefined;
}) {
  const group = useRef<Group>(null),
    rotatingFrame = useRef<Group>(null);
  const animate = useRotationEnabled();
  const quality = useSceneStore((state) => state.graphics);
  const atmosphereDefines = useMemo(() => ({ AIR_SAMPLES: quality.atmosphereSamples }), [quality]);
  const cloudDefines = useMemo(
    () => ({
      CLOUD_SAMPLES: quality.cloudSamples,
      CLOUD_LAYERS: quality.cloudLayers,
    }),
    [quality],
  );
  const inverse = useMemo(() => ({ rotation: new Quaternion(), matrix: new Matrix4() }), []);
  const isStar = body.kind === 'star';
  const air = useMemo(() => atmosphereUniforms(body), [body]);
  const lighting = useMemo(() => stellarUniforms(star), [star]);
  const art = ENVIRONMENT_ART[environmentArt(body)];
  const cloudTop = air.uAirHeight.value * 0.8;
  const clouds = body.kind !== 'gas-giant' && cloudTop > 0 ? (body.climate?.cloudCover ?? 0) : 0;
  const uniforms = useMemo(
    () => ({
      ...air,
      ...lighting,
      uSurfaceMap: { value: atlas },
      uUseSurfaceMap: { value: atlas ? 1 : 0 },
      uRadius: { value: body.radius },
      uReliefRatio: { value: (body.terrain?.relief ?? 0) / body.radius },
      uA: { value: new Color(body.surface.palette[0]) },
      uB: { value: new Color(body.surface.palette[1]) },
      uC: { value: new Color(body.surface.palette[2]) },
      uWaterDetail: { value: quality.waterDetail },
      uWater: { value: new Color(body.ocean?.color ?? art.water).lerp(new Color(art.water), 0.62) },
      uCloudPaint: { value: new Color(art.cloud) },
      uWaterRadius: { value: 1 + (body.ocean?.level ?? 0) / body.radius },
      uBodyFromWorld: { value: new Matrix3() },
      uColor: { value: new Color(body.atmosphere?.color ?? '#98abc0') },
      uAnimation: { value: new Vector2() },
      uClouds: { value: clouds },
      uCloudTop: { value: cloudTop },
      uCloudWeather: { value: new Vector3() },
      uCloudEye: { value: new Vector3() },
      uLocalSun: { value: new Vector3() },
      uGroundRadius: { value: 1 + (body.ocean?.level ?? 0) / body.radius },
      uCloudStyle: {
        value:
          body.archetype === 'frozen'
            ? 1
            : body.archetype === 'desert' || body.archetype === 'volcanic'
              ? 2
              : 0,
      },
      uDust: { value: body.archetype === 'desert' || body.archetype === 'volcanic' ? 1 : 0 },
      uSeed: { value: (body.surface.seed % 1024) * 0.63 },
      uPattern: { value: patterns[body.surface.pattern] },
      uBrightness: { value: body.surface.brightness },
      uRingColor: { value: new Color(body.rings?.color ?? '#ffffff') },
      uRingRange: { value: new Vector2(body.rings?.inner ?? 0, body.rings?.outer ?? 0) },
      uRingNormal: {
        value: new Vector3(
          0,
          Math.cos(body.rings?.tilt ?? 0),
          Math.sin(body.rings?.tilt ?? 0),
        ).applyAxisAngle(new Vector3(0, 0, 1), body.rotation.tilt),
      },
    }),
    [body, art, atlas, air, lighting, clouds, cloudTop, quality.waterDetail],
  );

  useFrame(({ camera }) => {
    const position = world.positions.get(body.id);
    if (!group.current || !rotatingFrame.current || !position) return;
    origin.toRender(position, group.current.position);
    group.current.visible = group.current.position.length() - body.radius < 18_000_000;
    if (!group.current.visible) {
      group.current.position.set(0, 0, 0);
      return;
    }
    bodyRotation(body, world.time, rotatingFrame.current.quaternion);
    if (star && !isStar) sampleStarlight(world, star, position, body, lighting);
    uniforms.uAnimation.value.x = animate ? world.time : 0;
    air.uAirEye.value.copy(camera.position).sub(group.current.position).divideScalar(body.radius);
    if (clouds > 0 || body.ocean) inverse.rotation.copy(rotatingFrame.current.quaternion).invert();
    if (body.ocean)
      uniforms.uBodyFromWorld.value.setFromMatrix4(
        inverse.matrix.makeRotationFromQuaternion(inverse.rotation),
      );
    if (clouds > 0) {
      uniforms.uCloudEye.value.copy(air.uAirEye.value).applyQuaternion(inverse.rotation);
      uniforms.uLocalSun.value.copy(lighting.uLight.value).applyQuaternion(inverse.rotation);
      const phase =
        world.time / (body.climate?.period ?? 480) +
        (body.terrain?.seed ?? body.surface.seed) * 0.013;
      uniforms.uCloudWeather.value.set((phase % 1) * Math.PI * 2, 1, 0);
    }
  });

  const fragment = isStar
    ? stellarFragment
    : body.kind === 'gas-giant'
      ? gasGiantFragment
      : surfaceFragment;
  return (
    <group ref={group} scale={body.radius}>
      <group ref={rotatingFrame}>
        <mesh visible={surfaceVisible}>
          <primitive object={geometry} attach="geometry" />
          <shaderMaterial
            vertexShader={body.terrain ? solidSurfaceVertex : celestialVertex}
            fragmentShader={fragment}
            uniforms={uniforms}
          />
        </mesh>
        {clouds > 0 && (
          <mesh scale={1 + cloudTop} renderOrder={2}>
            <primitive object={geometry} attach="geometry" />
            <shaderMaterial
              vertexShader={celestialVertex}
              fragmentShader={cloudFragment}
              uniforms={uniforms}
              key={quality.cloudSamples}
              defines={cloudDefines}
              side={BackSide}
              transparent
              depthWrite={false}
            />
          </mesh>
        )}
      </group>
      {body.rings && (
        <group rotation={[0, 0, body.rotation.tilt]}>
          <group rotation={[-Math.PI / 2 + body.rings.tilt, 0, 0]}>
            <mesh renderOrder={1}>
              <ringGeometry args={[body.rings.inner, body.rings.outer, quality.ringSegments]} />
              <shaderMaterial
                vertexShader={celestialVertex}
                fragmentShader={ringFragment}
                uniforms={uniforms}
                side={DoubleSide}
                transparent
                depthWrite={false}
              />
            </mesh>
            {quality.ringDust && (
              <RingDust
                body={body}
                group={group}
                color={uniforms.uRingColor.value}
                count={quality.ringSegments * 2}
              />
            )}
          </group>
        </group>
      )}
      {body.ocean && (
        // Enclose the analytical sphere so curved water stays at the collision datum.
        <mesh scale={uniforms.uWaterRadius.value * 1.003}>
          <primitive object={geometry} attach="geometry" />
          <shaderMaterial
            vertexShader={celestialVertex}
            uniforms={uniforms}
            fragmentShader={oceanFragment}
            side={BackSide}
          />
        </mesh>
      )}
      {air.uAirHeight.value > 0 && !isStar && (
        <mesh scale={1 + air.uAirHeight.value} renderOrder={-4}>
          <primitive object={geometry} attach="geometry" />
          <shaderMaterial
            vertexShader={celestialVertex}
            fragmentShader={atmosphereFragment}
            uniforms={uniforms}
            key={quality.atmosphereSamples}
            defines={atmosphereDefines}
            side={BackSide}
            transparent
            depthWrite={false}
          />
        </mesh>
      )}
      {isStar && (
        <mesh scale={1.54} renderOrder={-4}>
          <primitive object={geometry} attach="geometry" />
          <shaderMaterial
            vertexShader={celestialVertex}
            fragmentShader={coronaFragment}
            uniforms={uniforms}
            side={BackSide}
            blending={AdditiveBlending}
            transparent
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}
