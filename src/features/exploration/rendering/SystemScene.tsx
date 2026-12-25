import { useFrame } from '@react-three/fiber';
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type AmbientLight,
  Color,
  type DirectionalLight,
  FogExp2,
  type HemisphereLight,
  SphereGeometry,
  Vector3,
} from 'three';
import { ENVIRONMENT_ART, environmentArt } from '@/engine/planetary/environmentArt';
import { traceRendering } from '@/engine/rendering/renderDiagnostics';
import { advanceBlend, smoothLod } from '@/engine/rendering/renderLod';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { CelestialBody } from '@/features/planets/components/CelestialBody';
import { CityScene } from '@/features/planets/rendering/CityScene';
import { CloudNoise, useSystemCloudNoise } from '@/features/planets/rendering/cloudNoise';
import { PlanetGeneration } from '@/features/planets/rendering/PlanetGeneration';
import { PlanetTerrain } from '@/features/planets/rendering/PlanetTerrain';
import { aerialWeight } from '@/features/planets/rendering/regionalSurface';
import { SurfaceFacilities } from '@/features/planets/rendering/SurfaceFacilities';
import { SurfaceInfrastructure } from '@/features/planets/rendering/SurfaceInfrastructure';
import { SurfaceScenery } from '@/features/planets/rendering/SurfaceScenery';
import { SurfaceWash } from '@/features/planets/rendering/SurfaceWash';
import { sampleStarlight, stellarUniforms } from '@/features/planets/rendering/stellarLighting';
import { usePlanetSurface } from '@/features/planets/rendering/usePlanetSurface';
import { WeatherEffects } from '@/features/planets/rendering/WeatherEffects';
import { FlightEnvironment } from '@/features/space/components/FlightEnvironment';
import { SpaceBackdrop } from '@/features/space/components/SpaceBackdrop';
import { StationScene } from '@/features/stations/StationScene';

import { useSceneStore } from '@/stores/sceneStore';
import { ArrivalVisualGate } from './arrivalVisualGate';
import { useSurvey } from './surveyAtlas';

export function SystemScene({ session }: { session: FlightSession }) {
  const effects = useSceneStore((state) => state.graphics.effects);
  const world = session.exploration.world;
  const [generation] = useState(() => new PlanetGeneration());
  const [arrivalGate] = useState(() => new ArrivalVisualGate());
  const terrainBodies = useMemo(
    () => world.definition.bodies.filter((body) => body.terrain),
    [world],
  );
  useEffect(() => {
    if (terrainBodies.length > 0) generation.start();
    return () => {
      generation.dispose();
      arrivalGate.reset();
    };
  }, [generation, arrivalGate, terrainBodies]);
  const nearestTerrain = useCallback(
    (current: string | null = null) => {
      let ratio = 2.5;
      let id: string | null = null;
      for (const body of terrainBodies) {
        const distance =
          (world.positions.get(body.id)?.distanceTo(session.position) ?? Infinity) / body.radius;
        const retained = body.id === current && distance < 2.68;
        const score = retained ? distance * 0.9 : distance;
        if (score < ratio) {
          id = body.id;
          ratio = score;
        }
      }
      return id;
    },
    [world, terrainBodies, session],
  );
  const [detailedBodyId, setDetailedBodyId] = useState(() => nearestTerrain());
  const [readyBodyId, setReadyBodyId] = useState<string | null>(null);
  const requestedBodyId = useRef(detailedBodyId);
  const completeHandoff = useCallback((outgoingId: string | null) => {
    const incomingId = requestedBodyId.current;
    if (outgoingId === incomingId) return;
    if (outgoingId) traceRendering('terrain-handoff', outgoingId);
    setReadyBodyId(null);
    setDetailedBodyId(incomingId);
  }, []);
  useEffect(() => {
    const interval = setInterval(() => {
      requestedBodyId.current = nearestTerrain(detailedBodyId);
      if (!detailedBodyId) completeHandoff(null);
    }, 200);
    return () => clearInterval(interval);
  }, [nearestTerrain, detailedBodyId, completeHandoff]);
  const cloudNoise = useSystemCloudNoise(
    world.definition.bodies.some(
      (body) => body.terrain || body.kind === 'gas-giant' || (body.climate?.cloudCover ?? 0) > 0,
    ),
  );
  const geometry = useMemo(() => new SphereGeometry(1, 64, 40), []);
  const light = useRef<DirectionalLight>(null);
  const ambient = useRef<AmbientLight>(null);
  const skyFill = useRef<HemisphereLight>(null);
  const fog = useMemo(() => new FogExp2('#000000', 0), []);
  const night = useMemo(() => new Color('#101d2f'), []);
  const up = useMemo(() => new Vector3(), []);
  const direction = useMemo(() => new Vector3(), []);
  const localBodies = useMemo(
    () => new Map(world.definition.bodies.map((body) => [body.id, body])),
    [world],
  );
  const sunFill = useMemo(() => new Color('#fff0d6'), []);
  const star = world.definition.bodies.find((body) => body.kind === 'star');
  const lighting = useMemo(() => stellarUniforms(star), [star]);
  // Primitive geometry attachments are shared external resources. This component owns disposal.
  useEffect(() => () => geometry.dispose(), [geometry]);
  const atmosphereBlend = useRef(0);
  useFrame(({ gl, scene, camera }, dt) => {
    generation.publishMetrics();
    const worldLight = 1 - session.exploration.jump.coverage;
    if (ambient.current)
      ambient.current.intensity =
        world.definition.environment.ambient * worldLight * (star ? 0.57 : 1);
    if (star) sampleStarlight(world, star, session.position, null, lighting);
    if (light.current)
      light.current.intensity = 2.1 * (star ? lighting.uLightData.value.x : 1) * worldLight;
    const jump = session.exploration.jump;
    if (jump.phase !== 'EXITING') arrivalGate.reset();
    else if (
      !jump.arrivalReady &&
      session.exploration.world === world &&
      (!detailedBodyId || readyBodyId === detailedBodyId) &&
      arrivalGate.update(gl.info.render.frame, performance.now(), () => {
        // r182's compileAsync polls material programs after disposal. Submit compilation
        // beneath the mask only on drivers with parallel shader compilation.
        if (gl.extensions.has('KHR_parallel_shader_compile')) gl.compile(scene, camera);
        return Promise.resolve();
      })
    ) {
      session.exploration.markArrivalReady(world.definition.id);
      traceRendering('destination-ready', world.definition.id);
    }
    const readout = session.planetaryReadout,
      bodyCenter = readout.bodyId ? world.positions.get(readout.bodyId) : null;
    const localBody = readout.bodyId ? localBodies.get(readout.bodyId) : undefined;
    const localAir = localBody?.atmosphere;
    const density = localAir ? Math.sqrt(readout.density) : 0;
    atmosphereBlend.current = advanceBlend(atmosphereBlend.current, density, dt, 0.65);
    const targetFog =
      atmosphereBlend.current * (1.7e-5 + (readout.weather?.intensity ?? 0) * 2.2e-5);
    fog.density += (targetFog - fog.density) * (1 - Math.exp(-dt * 4));
    if (skyFill.current) {
      if (bodyCenter && star) {
        up.copy(session.position).sub(bodyCenter).normalize();
        direction
          .copy(world.positions.get(star.id) ?? bodyCenter)
          .sub(bodyCenter)
          .normalize();
        skyFill.current.position.copy(up);
        const sunlight = Math.max(0, up.dot(direction));
        if (localAir && localBody) {
          const palette = ENVIRONMENT_ART[environmentArt(localBody)];
          skyFill.current.color.set(palette.shade).lerp(sunFill, sunlight * 0.33);
          skyFill.current.groundColor.set(palette.construction).multiplyScalar(0.44);
          fog.color.set(localAir.color).lerp(night, 1 - Math.max(0.13, sunlight * 0.77));
        }
        skyFill.current.intensity =
          atmosphereBlend.current * (0.095 + sunlight * 0.76) * worldLight;
      } else skyFill.current.intensity *= Math.exp(-dt * 4);
    }
    if (!light.current) return;
    if (star) direction.copy(lighting.uLight.value);
    else direction.set(0.7, 0.9, 0.5).normalize();
    light.current.position.copy(session.renderPosition).addScaledVector(direction, 1000);
    light.current.target.position.copy(session.renderPosition);
    light.current.target.updateMatrixWorld();
  });
  return (
    <>
      <primitive object={fog} attach="fog" />
      <SpaceBackdrop environment={world.definition.environment} />
      <ambientLight
        ref={ambient}
        color="#a9bbde"
        intensity={world.definition.environment.ambient}
      />
      <directionalLight ref={light} color={lighting.uStarlight.value} intensity={2.3} />
      <hemisphereLight ref={skyFill} color="#c7dbea" groundColor="#737660" intensity={0} />
      <CloudNoise.Provider value={cloudNoise}>
        {world.definition.bodies.map((body) => (
          <SystemBody
            key={body.id}
            body={body}
            session={session}
            geometry={geometry}
            generation={generation}
            star={star}
            detailed={body.id === detailedBodyId}
            terrainReady={body.id === detailedBodyId && readyBodyId === body.id}
            requestedBodyId={requestedBodyId}
            onHandoff={completeHandoff}
            onReady={setReadyBodyId}
          />
        ))}
      </CloudNoise.Provider>
      {world.definition.bodies
        .filter((body) => body.landingZones?.length)
        .map((body) => (
          <SurfaceFacilities key={body.id} body={body} session={session} />
        ))}
      {world.definition.bodies
        .filter((body) => body.id === detailedBodyId && body.settlements?.length)
        .map((body) => (
          <SurfaceInfrastructure
            key={body.id}
            body={body}
            session={session}
            generation={generation}
          />
        ))}
      <CityScene session={session} generation={generation} />
      <StationScene session={session} />
      {effects && <WeatherEffects session={session} />}
      {effects && <SurfaceWash session={session} />}
      <FlightEnvironment world={world} origin={session.origin} />
    </>
  );
}

function SystemBody({
  body,
  session,
  geometry,
  generation,
  star,
  detailed,
  terrainReady,
  requestedBodyId,
  onHandoff,
  onReady,
}: {
  body: CelestialDefinition;
  session: FlightSession;
  geometry: SphereGeometry;
  generation: PlanetGeneration;
  star: CelestialDefinition | undefined;
  detailed: boolean;
  terrainReady: boolean;
  requestedBodyId: RefObject<string | null>;
  onHandoff: (outgoingId: string) => void;
  onReady: (id: string) => void;
}) {
  const publish = useSurvey((s) => (s?.body === body ? s.publish : null));
  const { coarse, fine } = usePlanetSurface(body, detailed, generation, Boolean(publish));
  useEffect(() => {
    if (coarse) publish?.(coarse, fine);
  }, [publish, coarse, fine]);
  const weight = useRef(0);
  const aerial = useRef(0);
  useFrame((_, dt) => {
    if (!detailed) {
      weight.current = 0;
      aerial.current = 0;
      return;
    }
    const retiring = requestedBodyId.current !== body.id;
    const distance =
      session.exploration.world.positions.get(body.id)?.distanceTo(session.position) ?? Infinity;
    // Water and ground must see the same clearance, including above high plateaux.
    const clearance =
      session.planetaryReadout.bodyId === body.id
        ? session.planetaryReadout.altitude
        : distance - body.radius;
    aerial.current = advanceBlend(aerial.current, aerialWeight(clearance, body.radius), dt, 0.34);
    weight.current = advanceBlend(
      weight.current,
      terrainReady && !retiring ? 1 - smoothLod(2.23, 2.53, distance / body.radius) : 0,
      dt,
      0.6,
    );
    // Keep outgoing patches mounted until the globe owns every pixel again.
    if (retiring && weight.current === 0) onHandoff(body.id);
  }, -0.75);
  return (
    <>
      <CelestialBody
        body={body}
        world={session.exploration.world}
        origin={session.origin}
        geometry={geometry}
        atlas={coarse}
        fineAtlas={fine}
        preferFineAtlas={detailed}
        star={star}
        terrainWeight={weight}
        aerial={aerial}
        generation={generation}
      />
      {detailed && (
        <>
          <PlanetTerrain
            body={body}
            session={session}
            atlas={coarse}
            weight={weight}
            aerial={aerial}
            generation={generation}
            star={star}
            onReady={() => onReady(body.id)}
          />
          <SurfaceScenery
            body={body}
            session={session}
            generation={generation}
            terrainWeight={weight}
            star={star}
          />
        </>
      )}
    </>
  );
}
