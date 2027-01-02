import { useFrame, useThree } from '@react-three/fiber';
import {
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { type Group, PerspectiveCamera, Vector3 } from 'three';
import { tailMount } from '@/engine/combat/tailGun';
import { STARTER_MODEL, shipModel } from '@/engine/fleet/definitions';
import { FrameCapture } from '@/engine/rendering/FrameCapture';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import {
  emptyRenderContext,
  renderDiagnostics,
  traceRendering,
  trackPlayerShadow,
} from '@/engine/rendering/renderDiagnostics';
import { RenderProfile } from '@/engine/rendering/renderProfile';
import { createShadowDepthMaterial } from '@/engine/rendering/shadowDepth';
import { StarShadowPass } from '@/engine/rendering/starShadow';
import { stationPose as rimePose } from '@/engine/stations/stationGeometry';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { ProductionAsset } from '@/features/assets/ProductionAsset';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import { BoardingScene } from '@/features/characters/BoardingScene';
import { RemoteWalkers } from '@/features/characters/RemoteWalkers';
import { CombatScene } from '@/features/combat/components/CombatScene';
import { HyperspaceTunnel } from '@/features/exploration/rendering/HyperspaceTunnel';
import { SystemScene } from '@/features/exploration/rendering/SystemScene';
import { shipColors } from '@/features/fleet/shipColors';
import { FlightCamera } from '@/features/flight/camera/FlightCamera';
import { useMouseLook } from '@/features/flight/camera/useMouseLook';
import { flightDeck } from '@/features/flight/cockpit/deck';
import { FlightDeck } from '@/features/flight/cockpit/FlightDeck';
import { CockpitFrame } from '@/features/flight/components/CockpitFrame';
import type { FlightPathView } from '@/features/flight/components/FlightPath';
import { GAME_CONFIG } from '@/features/flight/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import {
  createJumpExhaustAppearance,
  sampleJumpExhaust,
} from '@/features/flight/hyperspaceExhaust';
import { ManeuverEffects } from '@/features/flight/maneuverEffects';
import { useBackgroundFlight } from '@/features/flight/useBackgroundFlight';
import { useCombatLighting } from '@/features/flight/useCombatLighting';
import { adaptiveGraphicsStep } from '@/features/planets/rendering/celestialQuality';
import { terrainMetrics } from '@/features/planets/rendering/PlanetTerrain';
import { reserveVisualBytes, visualMetrics } from '@/features/planets/rendering/visualBudget';
import { ReferenceCourse } from '@/features/realms/ReferenceCourse';
import { Starfield } from '@/features/space/components/Starfield';
import { authoredSpacecraft } from '@/features/spacecraft/authoredSpacecraft';
import { EngineTrailBatch } from '@/features/spacecraft/components/EngineTrailBatch';
import { Starfighter } from '@/features/spacecraft/components/Starfighter';
import { EngineTrail, EngineTrailEmitter } from '@/features/spacecraft/engineTrail';
import { sampleContinuousExhaust } from '@/features/spacecraft/shipEffects';
import { useSpacecraftModels } from '@/features/spacecraft/useSpacecraftModels';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { useRenderStatsStore } from '@/stores/renderStatsStore';
import { useSceneStore } from '@/stores/sceneStore';
import { visibilityOverlay } from '../visibilityOverlay';

// Map and pointer state should only rebind input, never rebuild the system scene.
function MouseInput({ session, controller }: { session: FlightSession; controller: FlightCamera }) {
  useMouseLook(session, controller.orbit);
  return null;
}

// A system commit replaces scenery, workers and local lights. The player
// model, combat pool and tracking camera persist through the crossing.
function ActiveSystem({ session }: { session: FlightSession }) {
  const systemId = useExplorationStore((state) => state.systemId);
  return <SystemScene key={systemId} session={session} />;
}

export function FlightWorld({
  session,
  onReady,
  pathRef,
}: {
  pathRef: RefObject<FlightPathView | null> | undefined;
  session: FlightSession;
  onReady: () => void;
}) {
  const firstFrame = useRef(false);
  const inspectionOffset = useRef(new Vector3());
  const adaptiveStreak = useRef(0);
  const tunnelDraws = useRef({ calls: 0, triangles: 0 });
  const statsClock = useRef({ elapsed: 0, frames: 0 });
  const [capture] = useState(() => new FrameCapture());
  const captureRequest = useRef(0);
  const capturePublished = useRef(false);
  const capturePeaks = useRef({
    calls: 0,
    triangles: 0,
    visualBytes: 0,
    scenery: 0,
    crowns: 0,
    cells: 0,
    blocks: 0,
    worstMs: 0,
    missingScenery: 0,
    workerFailures: 0,
  });
  const ship = useRef<Group>(null);
  const guestHulls = useMemo(() => new Map<string, Group>(), []);
  const [maneuver] = useState(() => new ManeuverEffects());
  const engineAppearance = useRef({
    power: 0.25,
    tint: 0,
    speed: 0,
    continuous: true,
  });
  const departure = useRef({ power: 0, tint: 0, speed: 0, time: 0 });
  const effectTime = useRef(0);
  const jumpExhaust = useRef(createJumpExhaustAppearance());
  const [trail] = useState(
    () => new EngineTrail(session.controller.throttleSpeed, session.controller.travelMaxSpeed),
  );
  const [playerTrail] = useState(() => new EngineTrailEmitter());
  const spacecraft = useSpacecraftModels();
  const [fit, setFit] = useState(session.combat.simulation.player.config.fit);
  const fitPublished = useRef(fit);
  const model = shipModel(fit?.model ?? STARTER_MODEL);
  const entry = productionAsset(model.asset);
  // Fleet checkpoints replace the whole profile every two seconds. Only
  // a changed preview needs a new asset here. The live fit and visit are
  // published independently from the frame callback.
  const previewModel = useSyncExternalStore(
    session.fleet.subscribe,
    () => session.fleet.getSnapshot().previewModel,
  );
  const preview = useProductionAsset(
    previewModel ? productionAsset(shipModel(previewModel).asset) : undefined,
  );
  const [attempt, retry] = useState(0);
  const [visit, setVisit] = useState(session.visit);
  useEffect(() => {
    if (!visit) return;
    visit.retry = () => {
      visit.rig = 'loading';
      retry((n) => n + 1);
    };
    return () => {
      visit.retry = undefined;
    };
  }, [visit]);
  const exterior = useProductionAsset(entry, false, attempt);
  const production =
    exterior.status === 'ready'
      ? exterior.asset
      : preview.status === 'ready' && preview.asset.entry.id === entry.id
        ? preview.asset
        : undefined;
  useEffect(() => {
    if (!previewModel) return;
    if (import.meta.env.DEV) renderDiagnostics.profile?.event(`ship:${preview.status}`);
    if (preview.status === 'ready') session.fleet.assetReady(previewModel);
    if (preview.status === 'error') session.fleet.assetUnavailable(previewModel);
  }, [session, previewModel, preview]);
  const playerModel = useMemo(
    () =>
      production ? authoredSpacecraft(spacecraft.player, production.entry) : spacecraft.player,
    [production, spacecraft],
  );
  const colors = useMemo(() => (fit ? shipColors(fit.model, fit.appearance) : undefined), [fit]);
  const deck = production && flightDeck(session.currentModel);
  const cockpitOffset = session.currentModel?.camera ?? GAME_CONFIG.camera.cockpitOffset;
  const interiorOffset = [-cockpitOffset[0], -cockpitOffset[1], -cockpitOffset[2]] as const;
  const gear = useCallback(() => Number(session.automaticGear), [session]);
  const cockpit = useRef<Group>(null);
  const sky = useRef<Group>(null);
  const camera = useThree((state) => state.camera);
  const [cameraController] = useState(() => new FlightCamera());
  const [shadowDepth] = useState(createShadowDepthMaterial);
  const scene = useThree((state) => state.scene);
  const field = useContext(FlightLightingContext);
  const renderer = useThree((state) => state.gl);
  const playerShadow = useRef({ calls: 0, triangles: 0 });
  useLayoutEffect(() => {
    if (import.meta.env.DEV && session.developerTools)
      return trackPlayerShadow(renderer, scene, playerShadow.current);
  }, [renderer, scene, session]);
  const context = useRef(emptyRenderContext());
  useLayoutEffect(() => {
    if (!import.meta.env.DEV || !session.developerTools) return;
    const mode = new URLSearchParams(location.search).get('renderProfile');
    if (mode !== 'cpu' && mode !== 'frame' && mode !== 'passes') return;
    const profile = new RenderProfile(renderer, scene, mode);
    renderDiagnostics.profile = profile;
    return () => {
      if (renderDiagnostics.profile === profile) renderDiagnostics.profile = null;
      profile.dispose();
    };
  }, [renderer, scene, session]);
  const frameTime = useRef(0);
  const samples = useSceneStore((state) => state.graphics.shadowSamples);
  const localShadows = useMemo(() => (field ? new StarShadowPass(field) : null), [field]);
  useLayoutEffect(() => {
    if (!field || !localShadows) return;
    const pass = localShadows;
    pass.configure(samples === 4 ? 3 : samples, reserveVisualBytes);
    const previous = scene.onBeforeRender;
    const after = scene.onAfterRender;
    const view = field.visibility;
    const choice =
      import.meta.env.DEV && session.developerTools
        ? new URLSearchParams(location.search).get('viewCulling')
        : null;
    const overlay = import.meta.env.DEV && choice === 'explain' ? visibilityOverlay(view) : null;
    let applied = false;
    scene.onAfterRender = function (...args) {
      if (args[2] === camera && !args[0].getRenderTarget()) field.pacing.finish(performance.now());
      view.restoreTerrain();
      if (applied && args[2] === camera && !args[0].getRenderTarget()) {
        view.restore();
        field.planetCover.update();
        applied = false;
      }
      after.apply(this, args);
    };
    // Three has propagated the current frame's matrices here, including moving doors
    // and inspection cameras. The dedicated depth scene never runs this hook.
    field.yieldToTerrain = (root) => pass.yieldToTerrain(reserveVisualBytes, root);
    scene.onBeforeRender = function (...args) {
      previous.apply(this, args);
      const [gl, , eye] = args;
      view.prepareTerrain(eye);
      if (
        (gl.getRenderTarget() && gl.getRenderTarget() !== session.direction?.view.targetBuffer) ||
        eye !== camera
      )
        return view.invalidate();
      const skip =
        session.exploration.jump.coverage >= 1
          ? 'tunnel'
          : field.uStarVisibility.value <= 0
            ? 'eclipse'
            : import.meta.env.DEV && field.bypassShadows.value
              ? 'disabled'
              : '';
      field.fixtures.update(
        eye.position,
        useSceneStore.getState().graphics.fixtureLevel,
        frameTime.current,
        session.renderWorld,
        skip === 'tunnel' || (import.meta.env.DEV && field.bypassFixtures.value),
        eye.layers.mask,
      );
      if (import.meta.env.DEV) {
        Object.assign(renderDiagnostics.fixtures, field.fixtures.stats);
        renderDiagnostics.fixtures.programs = gl.info.programs?.length ?? 0;
      }
      pass.render(
        gl,
        scene,
        eye.position,
        session.origin.position,
        field.uStarDirection.value,
        skip,
        session.renderWorld,
      );
      if (import.meta.env.DEV) {
        Object.assign(renderDiagnostics.starShadow, pass.stats);
        renderDiagnostics.profile?.afterShadows();
      }
      // Run only for the main camera, after all independent star casters.
      if (
        gl.getRenderTarget() ||
        scene.overrideMaterial ||
        choice === 'reference' ||
        skip === 'tunnel' ||
        !(eye instanceof PerspectiveCamera) ||
        (overlay && !overlay.active())
      ) {
        field.planetCover.update();
        return view.invalidate();
      }
      const profile = import.meta.env.DEV ? renderDiagnostics.profile : null;
      const start = profile ? performance.now() : 0;
      applied = true;
      field.planetCover.update(eye);
      view.begin(eye, field, gl.domElement.height);
      profile?.culling(view.stats, performance.now() - start);
      overlay?.publish();
    };
    return () => {
      field.yieldToTerrain = null;
      view.restoreTerrain();
      view.restore();
      view.invalidate();
      overlay?.dispose();
      scene.onAfterRender = after;
      scene.onBeforeRender = previous;
      field.fixtures.clear();
      pass.dispose();
    };
  }, [scene, field, localShadows, samples, session, camera]);
  useEffect(() => () => shadowDepth.dispose(), [shadowDepth]);
  const cameraMode = useFlightStore((state) => state.cameraMode);
  const reducedMotion = useReducedMotion();
  useBackgroundFlight(session, cameraController, reducedMotion);
  const combatLighting = useCombatLighting();
  const inspecting = useSceneStore((state) => state.labInspection);

  useFrame((state, delta) => {
    field?.pacing.begin(
      performance.now(),
      // A jump releases manual controls but continues presenting frames.
      firstFrame.current &&
        (useFlightStore.getState().phase === 'flying' ||
          (session.exploration.jump.busy && !session.exploration.isSuspended)),
    );
    frameTime.current = delta;
    if (session.visit !== visit) setVisit(session.visit);
    if (!firstFrame.current && state.gl.info.render.frame > 0 && exterior.status !== 'loading') {
      firstFrame.current = true;
      onReady();
    }
    // WebGLRenderer resets info on the main render after the weather and tunnel passes.
    const cloudDraw = Number(visualMetrics.cloudPixels > 0);
    const sceneDraws = state.gl.info.render.calls + cloudDraw + tunnelDraws.current.calls;
    // Keep caster tiers independent of batching and coverage passes.
    // The counters below still include every submitted draw.
    localShadows?.setSceneDraws(field?.visibility.shadowSceneDraws(sceneDraws) ?? sceneDraws);
    const frameCalls = sceneDraws + (localShadows?.stats.draws ?? 0) + playerShadow.current.calls;
    const frameTriangles =
      state.gl.info.render.triangles +
      cloudDraw * 2 +
      tunnelDraws.current.triangles +
      playerShadow.current.triangles +
      (localShadows?.stats.triangles ?? 0);
    // Publish the last completed frame without waiting for the HUD sample.
    if (import.meta.env.DEV) {
      // These counters describe the preceding render, before advance changes
      // the camera, origin, berth or system for the next submission.
      Object.assign(renderDiagnostics.context, context.current);
      const frame = renderDiagnostics.frame;
      frame.main = state.gl.info.render.calls;
      frame.other = cloudDraw + tunnelDraws.current.calls + playerShadow.current.calls;
      frame.shadow = localShadows?.stats.draws ?? 0;
      frame.calls = frameCalls;
      frame.mainTriangles = state.gl.info.render.triangles;
      frame.otherTriangles =
        cloudDraw * 2 + tunnelDraws.current.triangles + playerShadow.current.triangles;
      frame.shadowTriangles = localShadows?.stats.triangles ?? 0;
      frame.triangles = frameTriangles;
      frame.visualBytes = visualMetrics.bytes;
      frame.missing = visualMetrics.scenery.missing;
      frame.failures = visualMetrics.workerFailures;
      renderDiagnostics.profile?.complete({
        calls: frame.calls,
        triangles: frame.triangles,
        visualBytes: frame.visualBytes,
        missing: frame.missing,
        failures: frame.failures,
        blocks: visualMetrics.cityBlocks,
        lights: renderDiagnostics.fixtures.active,
        shadowSize: renderDiagnostics.starShadow.size,
        shadowUpdates: renderDiagnostics.starShadow.updates,
        exposure: renderDiagnostics.exposure,
      });
    }
    const request = useRenderStatsStore.getState().captureRequest;
    if (request !== captureRequest.current) {
      captureRequest.current = request;
      capturePublished.current = false;
      capture.start();
      capturePeaks.current = {
        calls: 0,
        triangles: 0,
        visualBytes: 0,
        scenery: 0,
        crowns: 0,
        cells: 0,
        blocks: 0,
        worstMs: 0,
        missingScenery: 0,
        workerFailures: 0,
      };
    }
    if (capture.active) {
      const peaks = capturePeaks.current;
      peaks.worstMs = Math.max(peaks.worstMs, delta * 1000);
      peaks.missingScenery = Math.max(peaks.missingScenery, visualMetrics.scenery.missing);
      peaks.workerFailures = Math.max(peaks.workerFailures, visualMetrics.workerFailures);
      peaks.calls = Math.max(peaks.calls, frameCalls);
      peaks.triangles = Math.max(peaks.triangles, frameTriangles);
      peaks.visualBytes = Math.max(peaks.visualBytes, visualMetrics.bytes);
      peaks.scenery = Math.max(peaks.scenery, visualMetrics.sceneryInstances);
      peaks.crowns = Math.max(peaks.crowns, visualMetrics.scenery.crowns);
      peaks.cells = Math.max(peaks.cells, visualMetrics.sceneryCells);
      peaks.blocks = Math.max(peaks.blocks, visualMetrics.cityBlocks);
    }
    capture.push(delta * 1000, document.visibilityState === 'visible');
    if (!capturePublished.current && capture.complete) {
      capturePublished.current = true;
      useRenderStatsStore.setState({
        captureComplete: true,
        captureResult: JSON.stringify({
          ...capture.report(),
          peaks: capturePeaks.current,
          calls: frameCalls,
          triangles: frameTriangles,
          geometries: state.gl.info.memory.geometries,
          textures: state.gl.info.memory.textures,
          patches: terrainMetrics.patches,
          cache: terrainMetrics.cache,
          workerMs: terrainMetrics.generationMs,
          workersQueued: renderDiagnostics.workersQueued,
          workersRunning: renderDiagnostics.workersRunning,
          width: state.gl.domElement.width,
          height: state.gl.domElement.height,
          pixelRatio: state.gl.getPixelRatio(),
        }),
      });
    }
    const stats = statsClock.current;
    stats.elapsed += delta;
    stats.frames++;
    if (stats.elapsed >= 0.5) {
      const frameMs = (stats.elapsed * 1000) / stats.frames;
      const graphics = useSceneStore.getState();
      if (
        graphics.celestialQuality === 'adaptive' &&
        document.visibilityState === 'visible' &&
        delta < 0.25 &&
        useFlightStore.getState().phase === 'flying'
      ) {
        const step = adaptiveGraphicsStep(graphics.adaptiveLevel, adaptiveStreak.current, frameMs);
        adaptiveStreak.current = step.streak;
        if (step.level !== graphics.adaptiveLevel) graphics.setAdaptiveLevel(step.level);
      } else adaptiveStreak.current = 0;
      useRenderStatsStore.setState({
        fps: stats.frames / stats.elapsed,
        frameMs,
        drawCalls: frameCalls,
        triangles: frameTriangles,
        geometries: state.gl.info.memory.geometries,
        textures: state.gl.info.memory.textures,
        patches: terrainMetrics.patches,
        cache: terrainMetrics.cache,
        generationMs: terrainMetrics.generationMs,
        visualMiB: visualMetrics.bytes / 1048576,
        scenery: visualMetrics.scenery,
        sceneryCells: visualMetrics.sceneryCells,
        sceneryInstances: visualMetrics.sceneryInstances,
        cityBlocks: visualMetrics.cityBlocks,
        workerFailures: visualMetrics.workerFailures,
      });
      stats.elapsed = stats.frames = 0;
    }
    const profile = import.meta.env.DEV ? renderDiagnostics.profile : null;
    if (import.meta.env.DEV) {
      context.current.id++;
      profile?.begin(context.current);
    }
    const start = profile ? performance.now() : 0;
    if (!document.hidden) session.advance(delta, reducedMotion);
    const advanced = profile ? performance.now() : 0;
    profile?.time('advance', advanced - start);
    if (import.meta.env.DEV) {
      const origin = session.origin.position;
      const stamp = context.current;
      stamp.x = origin.x;
      stamp.y = origin.y;
      stamp.z = origin.z;
      stamp.camera = cameraMode;
      // Read the live lease. The HUD snapshot may lag a short transition.
      const stations = session.combat.simulation.stations;
      stamp.pad = stations?.leases.has('player') ? stations.state('player').phase : 'none';
      const pilot = session.visit?.access.mode ?? 'flight';
      if (profile && stamp.pilot !== pilot) profile.event(`pilot:${pilot}`);
      stamp.pilot = pilot;
      stamp.system = session.renderWorld.definition.id;
      const previous = renderDiagnostics.origin;
      if (origin.x !== previous[0] || origin.y !== previous[1] || origin.z !== previous[2]) {
        renderDiagnostics.origin = [origin.x, origin.y, origin.z];
        traceRendering('origin-rebase', renderDiagnostics.origin.join('/'));
      }
    }
    effectTime.current = session.renderWorld.time;
    const jump = session.exploration.jump;
    if (ship.current) {
      ship.current.visible =
        (cameraMode !== 'cockpit' ||
          session.cabinActive ||
          !!session.inspection ||
          !!session.visit?.access.away) &&
        !session.combat.simulation.player.health.destroyed &&
        session.renderPosition.distanceToSquared(session.renderViewer) < 3000 ** 2;
      ship.current.position.copy(session.renderPosition);
      ship.current.quaternion.copy(session.orientation);
      if (jump.busy) {
        ship.current.position.add(session.journey.shipOffset);
        ship.current.quaternion.multiply(session.journey.shipRotation);
      }
    }
    const controller = session.controller;
    const appearance = engineAppearance.current;
    const exhaust = jumpExhaust.current;
    if (jump.busy && exhaust.time === null) {
      // Preserve the visible exhaust color and power through the jump handoff.
      Object.assign(departure.current, appearance);
      departure.current.time = effectTime.current + exhaust.timeOffset - jump.journeyElapsed;
    }
    sampleJumpExhaust(
      jump,
      exhaust,
      reducedMotion,
      departure.current,
      session.journey.departureSpeed,
      departure.current.time,
      session.journey,
      controller.travelMaxSpeed,
      controller.fuelFraction > 0 ? 1 : 0,
    );
    // Carry any destination loading hold into the plume clock, including subsequent jumps.
    if (exhaust.time !== null) exhaust.timeOffset = exhaust.time - effectTime.current;
    if (!jump.busy) {
      sampleContinuousExhaust(
        appearance,
        controller.enginePower,
        controller.speed,
        controller.throttleSpeed,
        controller.travelMaxSpeed,
      );
    } else {
      appearance.power = exhaust.power;
      appearance.tint = exhaust.tint;
      appearance.speed = exhaust.speed;
    }
    trail.normalSpeed = controller.throttleSpeed;
    trail.maxSpeed = controller.travelMaxSpeed;
    trail.beginFrame(
      effectTime.current,
      session.origin.position,
      session.renderWorld,
      session.resetVersion,
      !reducedMotion,
      session.planetaryReadout,
    );
    const player = session.combat.simulation.player;
    maneuver.sample(
      controller,
      session.orientation,
      effectTime.current,
      session.resetVersion,
      player.health.destroyed || player.controller.surface.phase === 'landed',
      jump,
      session.maneuverInput,
    );
    if (player.config.fit !== fitPublished.current) {
      fitPublished.current = player.config.fit;
      setFit(player.config.fit);
    }
    playerTrail.sample(
      trail,
      player.health.destroyed ? null : player,
      playerModel.engines,
      session.position,
      session.orientation,
      engineAppearance.current,
      jump.busy ? undefined : player.velocity,
      exhaust.trailStrength,
    );
    if (sky.current) {
      sky.current.position.copy(session.renderViewer);
      sky.current.visible = jump.coverage < 1;
    }
    if (camera instanceof PerspectiveCamera) {
      const paused =
        cameraMode === 'cinematic' && !jump.busy && useFlightStore.getState().phase !== 'flying';
      const dt = paused ? 0 : Math.min(delta, GAME_CONFIG.maxFrameTime);
      const inspection = session.inspection;
      if (!session.canOrbitCamera) cameraController.orbit.reset();
      const walking = !!session.visit?.access.away;
      const cabin = session.cabinActive ? session.shuttle : null;
      const near = walking || cabin ? 0.03 : GAME_CONFIG.camera.near;
      if (camera.near !== near) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
      if (cabin) {
        const pose = cabin.walking?.pose;
        const { x, y } = cabin.gun;
        const yaw = pose ? pose.orbit : Math.PI - Math.atan(x);
        const pitch = pose ? pose.pitch : Math.atan2(y, Math.hypot(1, x));
        if (pose) camera.position.set(pose.position.x, pose.position.y + 0.83, pose.position.z);
        else {
          const lens = tailMount.length + 0.11;
          camera.position.set(-x * lens, tailMount.height + y * lens, tailMount.z + lens);
        }
        camera.position.applyQuaternion(session.orientation).add(session.renderPosition);
        camera.rotation.set(pitch, yaw, 0, 'YXZ');
        camera.quaternion.premultiply(session.orientation);
        const fov = pose ? 79 : 55;
        if (camera.fov !== fov) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
        }
        if (!pose && ship.current) {
          const pivot = ship.current.getObjectByName('TailAzimuth');
          const barrel = pivot?.getObjectByName('TailElevation');
          if (pivot) pivot.rotation.y = yaw - Math.PI;
          if (barrel) barrel.rotation.x = -pitch;
        }
      } else if (walking) {
        const lens = session.direction?.directing
          ? session.direction.view.fov
          : session.visit?.access.mode === 'walking' && !session.visit.focus
            ? session.visit.walkingFov
            : 51;
        if (camera.fov !== lens) {
          camera.fov = lens;
          camera.updateProjectionMatrix();
        }
        if (session.direction) session.direction.renderedFov = camera.fov;
      } else if (
        import.meta.env.DEV &&
        session.developerTools &&
        session.holdingApproach &&
        !jump.busy
      ) {
        const station = session.renderWorld.definition.stations?.find(
          (s) => s.id === 'rime-regional-0-spaceport',
        );
        if (station?.ports[0]) {
          const pose = rimePose(session.renderWorld, station);
          const base = pose.position.sub(session.origin.position);
          const q = pose.orientation;
          camera.quaternion.set(q.x, q.y, q.z, q.w);
          const z = station.ports[0].position[2];
          const offset = inspectionOffset.current;
          camera.position
            .copy(offset.set(0, 40, z + 217).applyQuaternion(camera.quaternion))
            .add(base);
          camera.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
          camera.lookAt(
            offset
              .set(0, 22, z - 55)
              .applyQuaternion(camera.quaternion)
              .add(base),
          );
          if (camera.fov !== 36) {
            camera.fov = 36;
            camera.updateProjectionMatrix();
          }
        }
      } else if (inspection && !jump.busy) {
        inspectionOffset.current.set(
          Math.sin(inspection.angle) * inspection.distance,
          inspection.distance * 0.22,
          Math.cos(inspection.angle) * inspection.distance,
        );
        camera.position.copy(session.renderPosition).add(inspectionOffset.current);
        camera.lookAt(session.renderPosition);
        if (camera.fov !== inspection.fov) {
          camera.fov = inspection.fov;
          camera.updateProjectionMatrix();
        }
      } else {
        const mode = cameraMode === 'chase' ? (session.travelView ?? cameraMode) : cameraMode;
        cameraController.update(camera, session, mode, dt, reducedMotion);
      }
      pathRef?.current?.project(camera);
      if (cockpit.current) {
        cockpit.current.visible =
          cameraMode === 'cockpit' &&
          !walking &&
          !cabin &&
          !session.inspection &&
          !player.health.destroyed;
        cockpit.current.quaternion.copy(session.orientation);
        if (jump.busy) cockpit.current.quaternion.multiply(session.journey.cockpitRotation);
        cockpit.current.position
          .fromArray(session.flightEye ?? GAME_CONFIG.camera.cockpitOffset)
          .applyQuaternion(cockpit.current.quaternion)
          .add(session.renderPosition);
        if (jump.busy) cockpit.current.position.add(session.journey.shipOffset);
      }
    }
    if (profile) {
      profile.scene(
        context.current,
        renderDiagnostics.workersQueued + renderDiagnostics.workersRunning,
      );
      profile.time('presentation', performance.now() - advanced);
    }
  }, -2);

  return (
    <>
      <MouseInput session={session} controller={cameraController} />
      <ActiveSystem session={session} />
      <ReferenceCourse session={session} />
      {session.renderWorld.definition.kind !== 'range' && (
        <group userData-profileGroup={import.meta.env.DEV && 'skyWater'} ref={sky}>
          <Starfield
            session={session}
            radius={GAME_CONFIG.environment.starRadius}
            cameraMode={cameraMode}
          />
        </group>
      )}
      <RemoteWalkers hulls={guestHulls} session={session} reduced={reducedMotion} />
      <Starfighter
        key={visit?.access.shipId ?? 'flight'}
        shadowDepth={shadowDepth}
        distanceLod={inspecting}
        modelRef={ship}
        maneuver={maneuver}
        valveAudio={session.engineAudio}
        engineAppearance={engineAppearance}
        jumpExhaust={jumpExhaust}
        effectTimeRef={effectTime}
        model={playerModel}
        production={production}
        fit={fit}
        colors={colors}
        gear={gear}
        visible={cameraMode !== 'cockpit'}
        reducedMotion={reducedMotion}
        landed={() => session.combat.simulation.player.controller.surface.phase === 'landed'}
      />
      {visit && (fit?.model ?? STARTER_MODEL) === visit.access.layout.model && (
        <BoardingScene
          attempt={attempt}
          session={session}
          ship={ship}
          visit={visit}
          failed={exterior.status === 'error'}
          reduced={reducedMotion}
        />
      )}
      <CockpitFrame
        fitted={!!deck}
        frameRef={cockpit}
        visible={cameraMode === 'cockpit'}
        session={session}
        shadowDepth={shadowDepth}
        combatLighting={combatLighting}
      >
        {production &&
          cameraMode === 'cockpit' &&
          (deck ? (
            <FlightDeck
              key={deck}
              deck={deck}
              asset={production}
              session={session}
              shadowDepth={shadowDepth}
            />
          ) : (
            <group position={interiorOffset}>
              <ProductionAsset asset={production} interior />
            </group>
          ))}
      </CockpitFrame>
      <CombatScene
        playerHull={ship}
        guestHulls={guestHulls}
        session={session}
        spacecraft={spacecraft}
        effectTimeRef={effectTime}
        reducedMotion={reducedMotion}
        trail={trail}
      />
      <EngineTrailBatch trail={trail} session={session} />
      <HyperspaceTunnel
        sky={sky}
        session={session}
        foreground={cameraMode === 'cockpit' ? cockpit : ship}
        draws={tunnelDraws.current}
        cinematic={cameraMode === 'cinematic'}
      />
    </>
  );
}
