import { useFrame, useThree } from '@react-three/fiber';
import {
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  type AmbientLight,
  Color,
  type DirectionalLight,
  FogExp2,
  type Group,
  type HemisphereLight,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  type SpotLight,
  Vector3,
} from 'three';
import { ENVIRONMENT_ART, environmentArt } from '@/engine/planetary/environmentArt';
import { updateViewAir } from '@/engine/rendering/airPath';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { oceanSegments } from '@/engine/rendering/planetDepth';
import { renderDiagnostics, traceRendering } from '@/engine/rendering/renderDiagnostics';
import { advanceBlend, smoothLod } from '@/engine/rendering/renderLod';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { syntheticVision } from '@/features/flight/instrumentModes';
import { CelestialBody } from '@/features/planets/components/CelestialBody';
import { CityScene } from '@/features/planets/rendering/CityScene';
import { CityGlow, citySources, citySpill } from '@/features/planets/rendering/cityGlow';
import { CloudNoise, useSystemCloudNoise } from '@/features/planets/rendering/cloudNoise';
import { sampleHemisphere } from '@/features/planets/rendering/indirectLighting';
import { Lightning } from '@/features/planets/rendering/Lightning';
import { LocalAtmosphere, localExtinction } from '@/features/planets/rendering/localAtmosphere';
import { PlanetGeneration } from '@/features/planets/rendering/PlanetGeneration';
import { PlanetTerrain } from '@/features/planets/rendering/PlanetTerrain';
import { aerialWeight } from '@/features/planets/rendering/regionalSurface';
import { SurfaceFacilities } from '@/features/planets/rendering/SurfaceFacilities';
import { SurfaceInfrastructure } from '@/features/planets/rendering/SurfaceInfrastructure';
import { SurfaceScenery } from '@/features/planets/rendering/SurfaceScenery';
import { SurfaceWash } from '@/features/planets/rendering/SurfaceWash';
import { VisionContext, VisionFrame } from '@/features/planets/rendering/SyntheticVision';
import {
  adaptExposure,
  exposureDarkness,
  publishStarlight,
  sampleStarlight,
  stellarUniforms,
} from '@/features/planets/rendering/stellarLighting';
import {
  SurfaceInspectionContext,
  SurfaceReadyContext,
} from '@/features/planets/rendering/surfaceInspection';
import { usePlanetSurface } from '@/features/planets/rendering/usePlanetSurface';
import { WeatherEffects } from '@/features/planets/rendering/WeatherEffects';
import { FlightEnvironment } from '@/features/space/components/FlightEnvironment';
import { SpaceBackdrop } from '@/features/space/components/SpaceBackdrop';
import { StationScene } from '@/features/stations/StationScene';
import { useRotationEnabled } from '@/hooks/useRotationEnabled';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useSceneStore } from '@/stores/sceneStore';
import { ArrivalVisualGate } from './arrivalVisualGate';
import { useSurvey } from './surveyAtlas';

export function SystemScene({ session }: { session: FlightSession }) {
  const effects = useSceneStore((state) => state.graphics.effects);
  const world = session.renderWorld;
  const inspection = useContext(SurfaceInspectionContext);
  const field = useContext(FlightLightingContext);
  const scenery = useRef<Group>(null);
  const beam = useRef<SpotLight>(null);
  const moonTint = useMemo(() => new Color('#749ee1'), []);
  const pavement = useMemo(() => new Color('#ff923b'), []);
  const lights = useMemo(() => citySources(world.definition), [world]);
  const [generation] = useState(() => new PlanetGeneration());
  const [arrivalGate] = useState(() => new ArrivalVisualGate());
  // Worker requests belong to the catalogue, even if a lab session replaces its runtime.
  const terrainBodies = useMemo(
    () => world.definition.bodies.filter((body) => body.terrain),
    [world.definition.bodies],
  );
  const preview = useSurvey((request) =>
    request?.body.terrain && !terrainBodies.includes(request.body) ? request.body : null,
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
          (world.positions
            .get(body.id)
            ?.distanceTo(inspection?.position ?? session.viewerPosition) ?? Infinity) / body.radius;
        const retained = body.id === current && distance < 2.68;
        const score = retained ? distance * 0.9 : distance;
        if (score < ratio) {
          id = body.id;
          ratio = score;
        }
      }
      return id;
    },
    [world, terrainBodies, session, inspection],
  );
  const [detailedBodyId, setDetailedBodyId] = useState(() => nearestTerrain());
  const [readyBodyId, setReadyBodyId] = useState<string | null>(null);
  // The Asset Library inspection starts at street level. Let the terrain roots claim
  // space before city detail can fill the shared planetary graphics budget.
  const loadingSite = !!useContext(SurfaceReadyContext) && detailedBodyId !== readyBodyId;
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
  const oceanGeometry = useMemo(
    () => new SphereGeometry(1, oceanSegments.width, oceanSegments.height),
    [],
  );
  useEffect(() => () => oceanGeometry.dispose(), [oceanGeometry]);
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
  const renderer = useThree((state) => state.gl);
  useEffect(() => {
    const original = renderer.toneMappingExposure;
    return () => {
      renderer.toneMappingExposure = original;
    };
  }, [renderer]);
  const sunset = useMemo(() => new Color('#ff9958'), []);
  const animate = useRotationEnabled();
  const air = useMemo(() => new LocalAtmosphere(), []);
  const atmosphereBlend = useRef(0);
  // Owned by this system scene, independent of the renderer shared by the
  // outgoing scene, the tunnel, the walking camera and the inspection pass.
  const exposure = useRef(1);
  const lastShot = useRef('');
  const globes = useRef<{ bodies: Mesh[]; first: number; tunnel: boolean } | null>(null);
  useFrame(({ gl, scene, camera }, dt) => {
    generation.publishMetrics();
    const worldLight = 1 - session.exploration.jump.coverage;
    if (ambient.current)
      ambient.current.intensity =
        world.definition.environment.ambient * worldLight * (star ? 0.57 : 1);
    const readout = session.planetaryReadout;
    const sky = inspection?.sky ?? session.viewerSky;
    const bodyId = inspection?.bodyId ?? readout.bodyId;
    const localBody = bodyId ? localBodies.get(bodyId) : undefined;
    if (star)
      sampleStarlight(
        world,
        star,
        inspection?.position ?? session.viewerPosition,
        null,
        lighting,
        localBody ?? null,
      );
    const shade =
      import.meta.env.DEV && session.realm.metadata.id === 'structure-lab'
        ? (session.scenario?.orbitalShade ?? 0)
        : 0;
    if (field) publishStarlight(field, lighting, 2.1 * worldLight, shade);
    if (field && import.meta.env.DEV) {
      renderDiagnostics.starVisibility = field.uStarVisibility.value;
      renderDiagnostics.reflector = field.uReflector.value.w;
    }

    const jump = session.exploration.jump;
    // Keep lights, simulation, workers and the destination readiness render alive.
    // Only the source geometry is redundant while the tunnel is completely opaque.
    if (scenery.current) scenery.current.visible = jump.phase !== 'HYPERSPACE' || worldLight > 0;
    // An origin jump can bring a whole system into view at once. Offer
    // one representative of each mounted globe shader under the real
    // travel lights, allowing a frame for the lamp group to become active.
    // A boarding camera can also face a previously offscreen planet.
    if (!jump.busy && !(session.stationReadout.distance < 16000)) globes.current = null;
    else if (field && scenery.current && session.renderWorld === world) {
      if (globes.current?.tunnel !== jump.busy) {
        const bodies: Mesh[] = [];
        const seen = new Set<string>();
        scenery.current.traverse((node) => {
          if (
            !(node instanceof Mesh) ||
            (node.geometry !== geometry &&
              node.geometry !== oceanGeometry &&
              !(
                jump.busy &&
                (node.userData.celestialRing ||
                  node.parent?.userData.celestialSurface ||
                  node.parent?.parent?.userData.celestialSurface)
              )) ||
            !(node.material instanceof ShaderMaterial)
          )
            return;
          const material = node.material;
          // A lake and the surrounding ocean share fragment code. Their
          // vertex inputs and Three's FLIP_SIDED variants can still differ.
          const key =
            material.side +
            JSON.stringify(material.defines) +
            material.vertexShader +
            material.fragmentShader;
          if (seen.has(key)) return;
          seen.add(key);
          bodies.push(node);
        });
        globes.current = { bodies, first: field.pacing.mainFrames, tunnel: jump.busy };
      }
      const { bodies, first } = globes.current;
      const mesh = bodies.at(-1);
      if (
        mesh &&
        field.pacing.mainFrames > first &&
        (!mesh.parent || field.pacing.prepare(gl, scene, camera, mesh))
      )
        bodies.pop();
    }
    // The masked main draw compiles exactly its visible variants with the
    // real lights and target. Compiling the whole graph also touched every
    // hidden object and let an unrelated offscreen pass advance the gate.
    if (
      jump.phase !== 'EXITING' ||
      session.renderWorld !== world ||
      (detailedBodyId && readyBodyId !== detailedBodyId)
    ) {
      arrivalGate.reset();
    } else if (
      !jump.arrivalReady &&
      arrivalGate.update(field?.pacing.mainFrames ?? gl.info.render.frame)
    ) {
      session.exploration.markArrivalReady(world.definition.id);
      traceRendering('destination-ready', world.definition.id);
    }
    const bodyCenter = bodyId ? world.positions.get(bodyId) : null;
    if (field)
      updateViewAir(field, localBody, bodyCenter, session.origin.position, camera.position);
    const localAir = localBody?.atmosphere;
    const density = localAir ? (inspection?.density ?? readout.density) : 0;
    const shot = session.direction?.view.shot ?? '';
    const cut = shot !== lastShot.current && !session.direction?.view.blending;
    lastShot.current = shot;
    const step =
      session.direction?.paused || useFlightStore.getState().phase === 'paused'
        ? 0
        : Math.min(0.1, dt);
    atmosphereBlend.current =
      density > 0 ? advanceBlend(atmosphereBlend.current, Math.sqrt(density), step, 0.65) : 0;
    const elevation = sky.solarElevation ?? 90;
    const proximity = 1 - smoothLod(28000, 95000, inspection?.altitude ?? readout.altitude);
    const nightWeight = (1 - smoothLod(-13, 10, elevation)) * proximity;
    // Match the ship, vegetation and buildings to the same sky. During an eclipse
    // use actual disc coverage at the ship, including above the night horizon.
    if (bodyCenter)
      up.copy(inspection?.position ?? session.viewerPosition)
        .sub(bodyCenter)
        .normalize();
    else up.set(0, 1, 0);
    const altitude =
      bodyCenter && localBody
        ? bodyCenter.distanceTo(inspection?.position ?? session.viewerPosition) - localBody.radius
        : 0;
    // Terrain projects cloud banks along the body-centred sunlight ray.
    if (star && bodyCenter)
      direction
        .copy(world.positions.get(star.id) ?? bodyCenter)
        .sub(bodyCenter)
        .normalize();
    air.sample(localBody, world.time, up, direction, altitude, animate);
    if (field) field.uStarIntensity.value *= 1 - air.shade;
    if (light.current) light.current.intensity = field?.uStarIntensity.value ?? 2.1 * worldLight;
    const shadow = field ? 1 - field.uStarVisibility.value : lighting.uLightData.value.z;
    const dark = Math.max(shadow, nightWeight * 0.65) * worldLight;
    const bounce = lighting.uBounce.value;
    const moon = Math.min(
      1,
      10 * bounce.w * Math.max(0, up.x * bounce.x + up.y * bounce.y + up.z * bounce.z),
    );
    let cityLight = 0;
    if (localBody?.settlements && nightWeight > 0) {
      for (const city of localBody.settlements) {
        const position = world.positions.get(city.id);
        const source = lights.get(city);
        if (position && source)
          cityLight = Math.max(
            cityLight,
            citySpill(
              city.radius,
              source.w,
              position.distanceTo(inspection?.position ?? session.viewerPosition),
            ),
          );
      }
    }
    const padLight =
      dark > 0
        ? 1 -
          smoothLod(20, 240, Math.min(session.stationReadout.captureDistance, readout.zoneDistance))
        : 0;
    if (field) {
      if (star) {
        sampleHemisphere(
          field,
          localBody,
          up,
          inspection?.altitude ?? readout.altitude,
          inspection?.density ?? readout.density,
          air.storm,
          cityLight,
        );
        field.uFillUp.value.w = worldLight;
      } else field.uFillUp.value.w = 0;
      if (import.meta.env.DEV) {
        const sky = field.uSkyFill.value,
          ground = field.uGroundFill.value;
        renderDiagnostics.skyFill = star ? Math.max(sky.r, sky.g, sky.b) : 0;
        renderDiagnostics.groundFill = star ? Math.max(ground.r, ground.g, ground.b) : 0;
      }
      field.uFlightLight.value.set(dark, padLight);
      field.uFlightUp.value.copy(up);
    }
    if (ambient.current) ambient.current.intensity *= 1 - 0.56 * dark;
    // Keep a single unshadowed source for standard materials (apron, rocks,
    // canopy, nearby hulls). The terrain evaluates the matching cone analytically.
    if (beam.current) {
      const lamp = beam.current;
      const axis = lamp.target.position
        .set(0, 0, -1)
        .applyQuaternion(session.orientation)
        .addScaledVector(up, -0.31)
        .normalize();
      lamp.position.copy(session.renderPosition).addScaledVector(axis, 3);
      lamp.target.position.add(lamp.position);
      lamp.target.updateMatrixWorld();
      const player = session.combat.simulation.player;
      const approach = session.automaticGear && !inspection && !session.exploration.jump.busy;
      const landing = approach ? (player.controller.surface.phase === 'landed' ? 100 : 260) : 0;
      // The paired landing lamps overlap on the deck. Reuse the night beam so
      // an approach never adds a light or changes the scene's shader count.
      lamp.intensity = player.health.destroyed
        ? 0
        : Math.max(landing, 950 * dark * (1 - smoothLod(115, 270, readout.altitude)));
    }
    // The last main draw sampled these values after the door and camera
    // matrices settled. Never depend on which fixtures won a shader slot.
    const shelter = field?.fixtures.shelter ?? 0;
    const lamps = field?.fixtures.illumination ?? 0;
    const fill = field?.uSkyFill.value;
    const darkness =
      star && field && fill
        ? exposureDarkness(
            field.uStarIntensity.value,
            nightWeight,
            Math.max(fill.r, fill.g, fill.b),
            field.uReflector.value.w,
            shelter,
            lamps,
            cityLight,
          )
        : 0;
    // The tunnel has its own pulse. Fade out the source gain under the mask
    // and begin at neutral on the first covered destination frame.
    if (cut || worldLight <= 0) exposure.current = 1;
    else if (worldLight === 1) exposure.current = adaptExposure(exposure.current, darkness, step);
    const locked = import.meta.env.DEV && (field?.fixedExposure.value || field?.uLightView.value);
    gl.toneMappingExposure = locked ? 1 : 1 + (exposure.current - 1) * worldLight;
    if (light.current)
      light.current.color
        .copy(lighting.uStarlight.value)
        .lerp(sunset, (1 - smoothLod(0, 23, Math.abs(elevation))) * atmosphereBlend.current * 0.78);
    if (field && light.current) field.uStarColor.value.copy(light.current.color);
    const targetFog = localExtinction(density, air.storm, air.shade, shelter) * worldLight;
    fog.density = cut
      ? targetFog
      : targetFog > 0
        ? fog.density + (targetFog - fog.density) * -Math.expm1(-step * 5)
        : 0;
    if (!density || !worldLight) fog.color.setScalar(0);
    if (import.meta.env.DEV) {
      renderDiagnostics.starIntensity = field?.uStarIntensity.value ?? 0;
      renderDiagnostics.exposure = gl.toneMappingExposure;
      renderDiagnostics.exposureTarget = locked ? 1 : 1 + 0.32 * darkness * worldLight;
      renderDiagnostics.shelter = shelter;
      renderDiagnostics.lampLevel = lamps;
      renderDiagnostics.cloudShade = air.shade;
      renderDiagnostics.fogDensity = fog.density;
    }
    if (skyFill.current) {
      if (bodyCenter && star) {
        skyFill.current.position.copy(up);
        const sunlight = Math.max(0, up.dot(direction));
        if (localAir && localBody) {
          const palette = ENVIRONMENT_ART[environmentArt(localBody)];
          skyFill.current.color
            .set(palette.shade)
            .lerp(sunFill, sunlight * 0.33)
            .lerp(moonTint, dark * (0.34 + 0.5 * moon));
          skyFill.current.groundColor
            .set(palette.construction)
            .multiplyScalar(0.44)
            .lerp(pavement, cityLight * 0.63);
          if (density > 0 && worldLight > 0) {
            const daylight = smoothLod(-0.14, 0.42, up.dot(direction));
            const flux = Math.min(1, lighting.uLightData.value.x) * (1 - air.shade);
            fog.color
              .set(localAir.color)
              .lerp(sunset, (1 - smoothLod(0, 17, Math.abs(elevation))) * 0.55)
              .lerp(night, 1 - daylight * (0.15 + 0.66 * flux));
          }
        }
        skyFill.current.intensity =
          atmosphereBlend.current *
          (0.095 +
            sunlight * (1 - air.shade) * 0.76 +
            nightWeight * (0.13 + 0.44 * moon + 0.22 * cityLight)) *
          worldLight;
      } else skyFill.current.intensity = 0;
    }
    if (!light.current) return;
    if (star) direction.copy(lighting.uLight.value);
    else {
      direction.set(0.7, 0.9, 0.5).normalize();
      field?.uStarDirection.value.copy(direction);
    }
    light.current.position.copy(session.renderViewer).addScaledVector(direction, 1000);
    light.current.target.position.copy(session.renderViewer);
    light.current.target.updateMatrixWorld();
  });
  return (
    <>
      <primitive object={fog} attach="fog" />
      <ambientLight
        ref={ambient}
        color="#a9bbde"
        intensity={world.definition.environment.ambient}
      />
      <directionalLight ref={light} color={lighting.uStarlight.value} intensity={2.3} />
      <spotLight
        ref={beam}
        color="#d4edff"
        distance={260}
        angle={0.49}
        penumbra={0.74}
        decay={1.5}
        intensity={0}
      />
      <hemisphereLight ref={skyFill} color="#c7dbea" groundColor="#737660" intensity={0} />

      {preview && terrainBodies.length > 0 && (
        <RemoteSurvey key={preview.id} body={preview} generation={generation} />
      )}
      <group ref={scenery} userData-systemScenery={true}>
        <SpaceBackdrop environment={world.definition.environment} />
        <CityGlow.Provider value={lights}>
          <CloudNoise.Provider value={cloudNoise}>
            {world.definition.bodies.map((body) => (
              <SystemBody
                key={body.id}
                body={body}
                session={session}
                geometry={geometry}
                oceanGeometry={oceanGeometry}
                generation={generation}
                star={star}
                detailed={body.id === detailedBodyId}
                terrainReady={body.id === detailedBodyId && readyBodyId === body.id}
                requestedBodyId={requestedBodyId}
                onHandoff={completeHandoff}
                onReady={setReadyBodyId}
              />
            ))}
            <Lightning session={session} />
            <WeatherEffects session={session} particles={effects} />
          </CloudNoise.Provider>
          {world.definition.bodies
            .filter((body) => body.landingZones?.length)
            .map((body) => (
              <SurfaceFacilities key={body.id} body={body} session={session} />
            ))}
          {world.definition.bodies
            .filter(
              (body) => !loadingSite && body.id === detailedBodyId && body.settlements?.length,
            )
            .map((body) => (
              <SurfaceInfrastructure
                key={body.id}
                body={body}
                session={session}
                generation={generation}
              />
            ))}
          {!loadingSite && <CityScene session={session} generation={generation} />}
        </CityGlow.Provider>
        <StationScene session={session} />
        {effects && <SurfaceWash session={session} />}
        <FlightEnvironment world={world} origin={session.origin} />
      </group>
    </>
  );
}

function useChartedSurface(
  body: CelestialDefinition,
  detailed: boolean,
  generation: PlanetGeneration,
) {
  const publish = useSurvey((s) => (s?.body === body ? s.publish : null));
  const { coarse, fine } = usePlanetSurface(body, detailed, generation, Boolean(publish));
  useEffect(() => {
    if (coarse) publish?.(coarse, fine);
  }, [publish, coarse, fine]);
  return { coarse, fine };
}

// Borrow the scene's bounded worker queue for just the selected atlas, without mounting a body.
function RemoteSurvey({
  body,
  generation,
}: {
  body: CelestialDefinition;
  generation: PlanetGeneration;
}) {
  useChartedSurface(body, false, generation);
  return null;
}

function SystemBody({
  body,
  session,
  geometry,
  oceanGeometry,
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
  oceanGeometry: SphereGeometry;
  generation: PlanetGeneration;
  star: CelestialDefinition | undefined;
  detailed: boolean;
  terrainReady: boolean;
  requestedBodyId: RefObject<string | null>;
  onHandoff: (outgoingId: string) => void;
  onReady: (id: string) => void;
}) {
  const inspection = useContext(SurfaceInspectionContext);
  const onSurfaceReady = useContext(SurfaceReadyContext);
  const { coarse, fine } = useChartedSurface(body, detailed, generation);
  const selected = usePlanetaryStore(
    ({ display, readout }) =>
      detailed &&
      !inspection &&
      display.bodyId === body.id &&
      readout?.phase === 'flying' &&
      syntheticVision(display),
  );
  const frame = useMemo(() => (detailed ? new VisionFrame() : null), [detailed]);
  const vision = selected ? frame : null;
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
      session.renderWorld.positions
        .get(body.id)
        ?.distanceTo(inspection?.position ?? session.viewerPosition) ?? Infinity;
    // Water and ground must see the same clearance, including above high plateaux.
    const clearance =
      inspection?.bodyId === body.id
        ? inspection.altitude
        : session.planetaryReadout.bodyId === body.id
          ? session.planetaryReadout.altitude
          : distance - body.radius;
    aerial.current = advanceBlend(aerial.current, aerialWeight(clearance, body.radius), dt, 0.34);
    if (vision) {
      const world = session.renderWorld;
      const centre = world.positions.get(body.id);
      const { display } = usePlanetaryStore.getState();
      const { phase, cameraMode } = useFlightStore.getState();
      const { overlay, departure } = useExplorationStore.getState();
      vision.visible =
        phase === 'flying' &&
        (cameraMode === 'cockpit' || (cameraMode === 'chase' && !session.travelView)) &&
        !overlay &&
        !departure &&
        !!centre &&
        !retiring &&
        !session.exploration.jump.busy &&
        !session.inspection &&
        !session.visit?.access.away &&
        !session.combat.simulation.player.health.destroyed &&
        display.bodyId === body.id &&
        session.controller.surface.phase === 'flying';
      if (centre && vision.visible)
        vision.update(
          body,
          world.time,
          centre,
          session.origin.position,
          session.position,
          display.approach && !session.collisionForecast?.warning && !session.autopilotPath?.length
            ? display.course
            : null,
        );
    }
    const previousWeight = weight.current;
    weight.current = advanceBlend(
      weight.current,
      terrainReady && !retiring ? 1 - smoothLod(2.23, 2.53, distance / body.radius) : 0,
      dt,
      0.6,
    );
    if (previousWeight < 1 && weight.current === 1) onSurfaceReady?.(body.id);
    // Keep outgoing patches mounted until the globe owns every pixel again.
    if (retiring && weight.current === 0) onHandoff(body.id);
  }, -0.75);
  return (
    <VisionContext.Provider value={vision}>
      <CelestialBody
        body={body}
        world={session.renderWorld}
        origin={session.origin}
        geometry={geometry}
        oceanGeometry={oceanGeometry}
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
    </VisionContext.Provider>
  );
}
