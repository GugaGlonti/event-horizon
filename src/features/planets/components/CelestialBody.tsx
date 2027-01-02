import { useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useContext, useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BackSide,
  Color,
  type CubeTexture,
  DoubleSide,
  type Group,
  Matrix3,
  Matrix4,
  type Mesh,
  Quaternion,
  type ShaderMaterial,
  type SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { weatherPhase } from '@/engine/planetary/environment';
import { ENVIRONMENT_ART, environmentArt } from '@/engine/planetary/environmentArt';
import { inlandLakes } from '@/engine/planetary/inlandWater';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { planetCoverInputs } from '@/engine/rendering/planetCover';
import {
  celestialOrder,
  cloudTopFraction,
  coveredSky,
  coveredWater,
  oceanEnvelope,
  PLANET_SURFACE_ORDER,
  planetSurfaceStencil,
  skyCoverage,
  waterCoverage,
} from '@/engine/rendering/planetDepth';
import {
  advanceBlend,
  focalPixels,
  projectedRadius,
  smoothLod,
} from '@/engine/rendering/renderLod';
import type { RenderOrigin } from '@/engine/world/RenderOrigin';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import {
  atmosphereFragment,
  atmosphereUniforms,
  skyDepthFragment,
} from '@/features/planets/rendering/atmosphereMaterial';
import { celestialPalette } from '@/features/planets/rendering/celestialPalette';
import {
  celestialVertex,
  oceanFragment,
  solidSurfaceVertex,
  surfaceFragment,
} from '@/features/planets/rendering/celestialShaders';
import { CityGlow, cityUniforms } from '@/features/planets/rendering/cityGlow';
import { cloudFragment } from '@/features/planets/rendering/cloudMaterial';
import { CloudNoise } from '@/features/planets/rendering/cloudNoise';
import { cloudInputs, createCloudPass } from '@/features/planets/rendering/cloudPass';
import {
  frontThreshold,
  publishStorms,
  stormUniforms,
  weatherBands,
} from '@/features/planets/rendering/cloudPolicy';
import { gasGiantFragment } from '@/features/planets/rendering/gasGiantMaterial';
import type { PlanetGeneration } from '@/features/planets/rendering/PlanetGeneration';
import { RingDust } from '@/features/planets/rendering/RingDust';
import { surfacePatterns } from '@/features/planets/rendering/regionalSurface';
import { ringFragment } from '@/features/planets/rendering/ringMaterial';
import {
  riverFragment,
  riverRibbons,
  riverVertex,
} from '@/features/planets/rendering/riverMaterial';
import { sampleStarlight, stellarUniforms } from '@/features/planets/rendering/stellarLighting';
import { coronaFragment, stellarFragment } from '@/features/planets/rendering/stellarMaterial';
import { useRegionalMap } from '@/features/planets/rendering/useRegionalMap';
import { valleyMistUniforms } from '@/features/planets/rendering/valleyMist';
import {
  waterfallFragment,
  waterfallRibbon,
  waterfallVertex,
} from '@/features/planets/rendering/waterfallMaterial';
import { useRotationEnabled } from '@/hooks/useRotationEnabled';
import { useSceneStore } from '@/stores/sceneStore';
import { SyntheticSurface } from '../rendering/SyntheticVision';
import { oceanOcclusion } from '../rendering/terrainHorizon';

export function CelestialBody({
  body,
  world,
  origin,
  geometry,
  oceanGeometry,
  terrainWeight,
  aerial,
  atlas,
  fineAtlas,
  preferFineAtlas,
  star,
  generation,
}: {
  body: CelestialDefinition;
  world: SystemRuntime;
  origin: RenderOrigin;
  geometry: SphereGeometry;
  oceanGeometry: SphereGeometry;
  terrainWeight: RefObject<number>;
  aerial: RefObject<number>;
  atlas: CubeTexture | null;
  fineAtlas: CubeTexture | null;
  preferFineAtlas: boolean;
  star: CelestialDefinition | undefined;
  generation: PlanetGeneration;
}) {
  const group = useRef<Group>(null),
    rotatingFrame = useRef<Group>(null);
  const animate = useRotationEnabled();
  const surface = useRef<Mesh>(null);
  const surfaceMaterial = useRef<ShaderMaterial>(null);
  const ocean = useRef<Mesh>(null);
  const seaDepth = useRef<Mesh>(null);
  const skyMask = useRef<Mesh>(null);
  const skyShell = useRef<Mesh>(null);
  const rings = useRef<Mesh>(null);
  const cloudShell = useRef<Mesh>(null);
  const renderer = useThree((state) => state.gl);
  const stencil = useMemo(() => renderer.getContext().getContextAttributes()?.stencil, [renderer]);
  const covered = Boolean(preferFineAtlas && stencil);
  const oceanMaterial = useRef<ShaderMaterial>(null);
  const lakeMaterials = useRef<(ShaderMaterial | null)[]>([]);
  const riverMaterials = useRef<(ShaderMaterial | null)[]>([]);
  const cloudMaterial = useRef<ShaderMaterial>(null);
  const atmosphereMaterial = useRef<ShaderMaterial>(null);
  const atlasWeight = useRef(0);
  const fineWeight = useRef(0);
  const cloudQuality = useRef(0);
  const quality = useSceneStore((state) => state.graphics);

  const inverse = useMemo(
    () => ({ rotation: new Quaternion(), matrix: new Matrix4(), coastEye: new Vector3() }),
    [],
  );
  const isStar = body.kind === 'star';
  const cloudNoise = useContext(CloudNoise);
  const air = useMemo(() => atmosphereUniforms(body), [body]);
  const mist = useMemo(() => valleyMistUniforms(body), [body]);
  const coast = useRegionalMap(body, preferFineAtlas, generation, 'coastal-depth');
  const lighting = useMemo(() => stellarUniforms(star), [star]);
  const art = ENVIRONMENT_ART[environmentArt(body)];
  const lights = useContext(CityGlow);
  const cloudTop = air.uAirHeight.value * cloudTopFraction;
  const clouds = body.kind !== 'gas-giant' && cloudTop > 0 ? (body.climate?.cloudCover ?? 0) : 0;
  const lakes = useMemo(
    () =>
      inlandLakes(body).map((definition) => {
        const { point, direction, waterDot, longAxis, shortAxis, shorePhase } = definition;
        return {
          ...point,
          direction,
          longAxis,
          shortAxis,
          shorePhase,
          rotation: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction),
          angle: Math.acos(waterDot),
          radius: 1 + point.lake.level / body.radius,
          waterfall: waterfallRibbon(definition, body.radius),
        };
      }),
    [body],
  );
  const rivers = useMemo(() => riverRibbons(body), [body]);
  const viewer = useContext(FlightLightingContext);
  useEffect(() => {
    if (!viewer || !body.ocean || !ocean.current) return;
    const test = oceanOcclusion(
      ocean.current,
      body.radius + body.ocean.level,
      covered ? seaDepth.current : null,
    );
    viewer.visibility.horizons.add(test);
    return () => {
      viewer.visibility.horizons.delete(test);
    };
  }, [body, viewer, covered]);
  const uniforms = useMemo(
    () => ({
      ...air,
      ...(viewer?.planetCover.uniforms ?? planetCoverInputs()),
      ...cloudInputs(),
      uWeatherBands: { value: new Vector4() },
      uFrontThreshold: { value: new Vector2() },
      ...stormUniforms(),
      ...mist.uniforms,
      ...lighting,
      ...coast.uniforms,
      uSurfaceMap: { value: atlas },
      uUseSurfaceMap: { value: 0 },
      uFineSurfaceMap: { value: null },
      uFineSurface: { value: 0 },
      uTerrainWeight: { value: 0 },
      uCloudQuality: { value: 0 },
      uAirSamples: { value: 4 },
      uRadius: { value: body.radius },
      uReliefRatio: { value: (body.terrain?.relief ?? 0) / body.radius },
      ...celestialPalette(body),
      uAerial: { value: 0 },
      uWaterDetail: { value: quality.waterDetail },
      uLakeShape: { value: new Vector4() },
      uLakeLong: { value: new Vector3() },
      uLakeCross: { value: new Vector4() },
      uLakeDepth: { value: 0 },
      ...cityUniforms(body, lights),
      uCloudPaint: { value: new Color(art.cloud) },
      uWaterRadius: { value: 1 + (body.ocean?.level ?? 0) / body.radius },
      uOpaqueOcean: { value: body.ocean ? 1 + body.ocean.level / body.radius : 0 },
      uSeaRadius: { value: 1 + (body.ocean?.level ?? 0) / body.radius },
      uBodyFromWorld: { value: new Matrix3() },
      uColor: { value: new Color(body.atmosphere?.color ?? '#98abc0') },
      uAnimation: { value: new Vector2() },
      uCloudNoise: { value: cloudNoise },
      uClouds: { value: clouds },
      uCloudTop: { value: cloudTop },
      uCloudEye: { value: new Vector3() },
      uLocalSun: { value: new Vector3() },
      uLocalBounce: { value: new Vector4() },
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
      uPattern: { value: surfacePatterns[body.surface.pattern] },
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
    [
      body,
      cloudNoise,
      viewer,
      lights,
      art,
      atlas,
      air,
      mist,
      coast.uniforms,
      lighting,
      clouds,
      cloudTop,
      quality.waterDetail,
    ],
  );
  const lakeSurfaces = useMemo(
    () =>
      lakes.map((surface) => {
        const { direction, lake, radius, longAxis, shortAxis, shorePhase } = surface;
        return {
          ...surface,
          uniforms: {
            ...uniforms,
            uWaterRadius: { value: radius },
            uWater: { value: new Color('#195d70').lerp(new Color(art.water), 0.26) },
            uShallows: { value: new Color('#63c9ad').lerp(new Color(art.shallows), 0.32) },
            uLakeShape: { value: new Vector4(direction.x, direction.y, direction.z, lake.radius) },
            uLakeLong: { value: new Vector3(longAxis.x, longAxis.y, longAxis.z) },
            uLakeCross: {
              value: new Vector4(shortAxis.x, shortAxis.y, shortAxis.z, shorePhase),
            },
            uLakeDepth: { value: lake.depth },
          },
        };
      }),
    [art, lakes, uniforms],
  );

  const sky = useRef<ReturnType<typeof createCloudPass> | null>(null);
  useEffect(() => {
    if (!preferFineAtlas || !clouds) return;
    const pass = createCloudPass(body, uniforms);
    sky.current = pass;
    return () => {
      sky.current = null;
      pass.dispose();
      const mounted = cloudMaterial.current?.uniforms;
      if (mounted?.uSkyWeight) mounted.uSkyWeight.value = 0;
      if (mounted?.uSkyColor) mounted.uSkyColor.value = null;
      if (mounted?.uSkyDepth) mounted.uSkyDepth.value = null;
    };
  }, [body, clouds, preferFineAtlas, uniforms]);
  useFrame(({ camera, size, gl }, dt) => {
    const position = world.positions.get(body.id);
    if (!group.current || !rotatingFrame.current || !position) return;
    if (surface.current) surface.current.visible = terrainWeight.current < 1;
    atlasWeight.current = advanceBlend(atlasWeight.current, atlas ? 1 : 0, dt, 0.8);
    fineWeight.current = advanceBlend(
      fineWeight.current,
      fineAtlas && preferFineAtlas ? 1 : 0,
      dt,
      0.7,
    );
    for (const material of [
      surfaceMaterial.current,
      oceanMaterial.current,
      ...lakeMaterials.current,
      ...riverMaterials.current,
    ]) {
      if (!material) continue;
      if (material.uniforms.uSurfaceMap) material.uniforms.uSurfaceMap.value = atlas;
      if (material.uniforms.uFineSurfaceMap) material.uniforms.uFineSurfaceMap.value = fineAtlas;
      if (material.uniforms.uUseSurfaceMap)
        material.uniforms.uUseSurfaceMap.value = atlas ? atlasWeight.current : 0;
      if (material.uniforms.uFineSurface)
        material.uniforms.uFineSurface.value = fineAtlas ? fineWeight.current : 0;
      if (material.uniforms.uAerial) material.uniforms.uAerial.value = aerial.current;
      if (material.uniforms.uTerrainWeight)
        material.uniforms.uTerrainWeight.value = terrainWeight.current;
    }
    origin.toRender(position, group.current.position);
    group.current.visible = group.current.position.length() - body.radius < 18_000_000;
    if (!group.current.visible) {
      group.current.position.set(0, 0, 0);
      return;
    }
    bodyRotation(body, world.time, rotatingFrame.current.quaternion);
    if (mist.count) mist.rotate(rotatingFrame.current.quaternion);
    if (star && !isStar) sampleStarlight(world, star, position, body, lighting);
    const time = animate ? world.time : 0;
    uniforms.uAnimation.value.set(time, (weatherPhase(body, world.time) % 1) * Math.PI * 2);
    weatherBands(body, world.time, uniforms.uWeatherBands.value);
    frontThreshold(body, world.time, uniforms.uFrontThreshold.value);
    publishStorms(body, world.time, uniforms, viewer?.lightning);
    air.uAirEye.value.copy(camera.position).sub(group.current.position).divideScalar(body.radius);
    if (clouds > 0 || body.kind === 'gas-giant' || body.ocean || lakes.length || air.uAurora.value)
      inverse.rotation.copy(rotatingFrame.current.quaternion).invert();
    if (clouds > 0) {
      const bounce = lighting.uBounce.value;
      const local = uniforms.uCloudEye.value
        .set(bounce.x, bounce.y, bounce.z)
        .applyQuaternion(inverse.rotation);
      uniforms.uLocalBounce.value.set(local.x, local.y, local.z, bounce.w);
    }
    if (body.ocean || lakes.length || air.uAurora.value)
      uniforms.uBodyFromWorld.value.setFromMatrix4(
        inverse.matrix.makeRotationFromQuaternion(inverse.rotation),
      );
    if (body.ocean) {
      inverse.coastEye
        .copy(air.uAirEye.value)
        .multiplyScalar(body.radius)
        .applyQuaternion(inverse.rotation);
      coast.update.current(inverse.coastEye, dt, oceanMaterial.current);
      // Fiber copies uniform wrappers. All inland surfaces sample the published
      // coastal textures and their blend before a superseded map is released.
      const ocean = oceanMaterial.current?.uniforms;
      if (ocean) {
        for (const surface of [...lakeMaterials.current, ...riverMaterials.current]) {
          if (!surface) continue;
          for (const key of ['uRegionTexture', 'uRegionPrevious', 'uRegionBlend']) {
            const target = surface.uniforms[key];
            if (target && ocean[key]) target.value = ocean[key].value;
          }
        }
      }
    }
    const distance = air.uAirEye.value.length() * body.radius;
    if (skyMask.current)
      skyMask.current.renderOrder = celestialOrder(distance, camera.far, 'coverage');
    if (skyShell.current)
      skyShell.current.renderOrder = celestialOrder(distance, camera.far, 'sky');
    if (rings.current) rings.current.renderOrder = celestialOrder(distance, camera.far, 'rings');
    // The active weather pass still composites over nearby surface effects.
    if (cloudShell.current)
      cloudShell.current.renderOrder = preferFineAtlas
        ? 2
        : celestialOrder(distance, camera.far, 'clouds');
    const apparent = projectedRadius(
      body.radius,
      distance,
      focalPixels(size.height, camera.projectionMatrix.elements[5]),
    );
    const samples = atmosphereMaterial.current?.uniforms.uAirSamples;
    if (samples) {
      const target = 4 + (quality.atmosphereSamples - 4) * smoothLod(62, 275, apparent);
      samples.value += (target - samples.value) * (1 - Math.exp(-dt * 4));
    }
    if (body.kind === 'gas-giant' || clouds > 0)
      uniforms.uLocalSun.value.copy(lighting.uLight.value).applyQuaternion(inverse.rotation);
    if (clouds > 0) {
      const refinement =
        quality.cloudSamples === 7
          ? 1
          : quality.cloudSamples === 4
            ? 0.66
            : quality.cloudSamples === 3
              ? 0.35
              : 0;
      cloudQuality.current = advanceBlend(
        cloudQuality.current,
        refinement * smoothLod(72, 300, apparent),
        dt,
        1,
      );
      const uniform = cloudMaterial.current?.uniforms.uCloudQuality;
      if (uniform) uniform.value = cloudQuality.current;
      uniforms.uCloudEye.value.copy(air.uAirEye.value).applyQuaternion(inverse.rotation);
      if (cloudMaterial.current)
        sky.current?.render(
          gl,
          camera,
          inverse.rotation,
          uniforms.uCloudEye.value,
          world.time,
          dt,
          quality.cloudLevel,
          cloudMaterial.current,
        );
    }
  });

  const fragment = isStar
    ? stellarFragment
    : body.kind === 'gas-giant'
      ? gasGiantFragment
      : surfaceFragment;
  return (
    <group
      userData-profileGroup={import.meta.env.DEV && 'skyWater'}
      ref={group}
      userData-celestialSurface={true}
      scale={body.radius}
    >
      <group ref={rotatingFrame}>
        <mesh renderOrder={PLANET_SURFACE_ORDER} ref={surface}>
          <primitive object={geometry} attach="geometry" />
          <shaderMaterial
            {...planetSurfaceStencil}
            ref={surfaceMaterial}
            vertexShader={body.terrain ? solidSurfaceVertex : celestialVertex}
            fragmentShader={fragment}
            uniforms={uniforms}
          />
        </mesh>
        {clouds > 0 && (
          <mesh ref={cloudShell} scale={1 + cloudTop}>
            <primitive object={geometry} attach="geometry" />
            <shaderMaterial
              vertexShader={celestialVertex}
              fragmentShader={cloudFragment}
              uniforms={uniforms}
              ref={cloudMaterial}
              side={BackSide}
              transparent
              depthWrite={false}
            />
          </mesh>
        )}
        {lakeSurfaces.map(({ id, radius, rotation, angle, uniforms }, index) => (
          <mesh renderOrder={PLANET_SURFACE_ORDER} key={id} quaternion={rotation} scale={radius}>
            <sphereGeometry args={[1, 32, 6, 0, Math.PI * 2, 0, angle]} />
            <shaderMaterial
              {...planetSurfaceStencil}
              ref={(material) => {
                lakeMaterials.current[index] = material;
              }}
              vertexShader={celestialVertex}
              fragmentShader={oceanFragment}
              uniforms={uniforms}
            />
            <SyntheticSurface />
          </mesh>
        ))}
        {rivers.map(({ id, position, bank, uv, index, length }, i) => (
          <mesh renderOrder={PLANET_SURFACE_ORDER} key={id}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[position, 3]} />
              <bufferAttribute attach="attributes-bank" args={[bank, 3]} />
              <bufferAttribute attach="attributes-uv" args={[uv, 2]} />
              <bufferAttribute attach="index" args={[index, 1]} />
            </bufferGeometry>
            <shaderMaterial
              {...planetSurfaceStencil}
              ref={(material) => {
                riverMaterials.current[i] = material;
              }}
              side={DoubleSide}
              vertexShader={riverVertex}
              fragmentShader={riverFragment}
              uniforms={{ ...uniforms, uRiverLength: { value: length } }}
            />
            <SyntheticSurface />
          </mesh>
        ))}
        {lakes.map(
          ({ id, waterfall }, index) =>
            waterfall && (
              <mesh key={`${id}-outlet`} renderOrder={1}>
                <bufferGeometry>
                  <bufferAttribute attach="attributes-position" args={[waterfall.position, 3]} />
                  <bufferAttribute attach="attributes-uv" args={[waterfall.uv, 2]} />
                  <bufferAttribute attach="index" args={[waterfall.index, 1]} />
                </bufferGeometry>
                <shaderMaterial
                  ref={(material) => {
                    lakeMaterials.current[index + lakes.length] = material;
                  }}
                  side={DoubleSide}
                  transparent
                  depthWrite={false}
                  vertexShader={waterfallVertex}
                  fragmentShader={waterfallFragment}
                  uniforms={uniforms}
                />
              </mesh>
            ),
        )}
      </group>
      {body.rings && (
        <group rotation={[0, 0, body.rotation.tilt]}>
          <group rotation={[-Math.PI / 2 + body.rings.tilt, 0, 0]}>
            <mesh ref={rings} userData-celestialRing={true}>
              <ringGeometry args={[body.rings.inner, body.rings.outer, 192]} />
              <shaderMaterial
                vertexShader={celestialVertex}
                fragmentShader={ringFragment}
                uniforms={uniforms}
                side={DoubleSide}
                transparent
                depthWrite={false}
              />
            </mesh>
            <RingDust
              body={body}
              group={group}
              color={uniforms.uRingColor.value}
              density={quality.ringDust ? 1 : quality.effects ? 0.44 : 0}
            />
          </group>
        </group>
      )}
      {/* Identical geometry and analytic log depth. The mask rejects samples
          behind land and buildings before evaluating waves and reflections. */}
      {covered && body.ocean && (
        <mesh
          ref={seaDepth}
          onAfterRender={() => {
            if (viewer) viewer.visibility.coverageDraws++;
          }}
          renderOrder={PLANET_SURFACE_ORDER + 1}
          scale={uniforms.uWaterRadius.value * oceanEnvelope}
        >
          <primitive object={oceanGeometry} attach="geometry" />
          <shaderMaterial
            {...waterCoverage}
            vertexShader={celestialVertex}
            uniforms={uniforms}
            defines={{ WATER_DEPTH: 1 }}
            fragmentShader={oceanFragment}
            side={BackSide}
          />
        </mesh>
      )}
      {body.ocean && (
        // Enclose the analytical sphere so curved water stays at the collision datum.
        <mesh
          ref={ocean}
          renderOrder={covered ? PLANET_SURFACE_ORDER + 2 : PLANET_SURFACE_ORDER}
          scale={uniforms.uWaterRadius.value * oceanEnvelope}
        >
          <primitive object={oceanGeometry} attach="geometry" />
          <shaderMaterial
            vertexShader={celestialVertex}
            uniforms={uniforms}
            key={covered ? 'covered' : 'direct'}
            {...(covered ? coveredWater : planetSurfaceStencil)}
            defines={covered ? { WATER_SHADE: 1 } : {}}
            ref={oceanMaterial}
            fragmentShader={oceanFragment}
            side={BackSide}
          />
          <SyntheticSurface key={covered ? 'sea-covered' : 'sea'} />
        </mesh>
      )}
      {covered && air.uAirHeight.value > 0 && !isStar && (
        <mesh
          scale={1 + air.uAirHeight.value}
          ref={skyMask}
          onAfterRender={() => {
            if (viewer) viewer.visibility.coverageDraws++;
          }}
        >
          <primitive object={geometry} attach="geometry" />
          <shaderMaterial
            {...skyCoverage}
            vertexShader={celestialVertex}
            fragmentShader={skyDepthFragment}
            side={BackSide}
            transparent
          />
        </mesh>
      )}
      {air.uAirHeight.value > 0 && !isStar && (
        <mesh ref={skyShell} scale={1 + air.uAirHeight.value}>
          <primitive object={geometry} attach="geometry" />
          <shaderMaterial
            vertexShader={celestialVertex}
            key={covered ? 'covered' : 'direct'}
            {...(covered ? coveredSky : {})}
            defines={covered ? { SKY_COVERAGE: 1 } : {}}
            fragmentShader={atmosphereFragment}
            uniforms={uniforms}
            ref={atmosphereMaterial}
            side={BackSide}
            transparent
            depthWrite={false}
          />
        </mesh>
      )}
      {isStar && (
        <mesh ref={skyShell} scale={1.54}>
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
