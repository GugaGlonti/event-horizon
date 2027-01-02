import { useFrame, useThree } from '@react-three/fiber';
import { useContext, useEffect, useMemo, useRef } from 'react';
import { Color, type Group, type Material, type Object3D, Vector4 } from 'three';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { FlightLightingContext, shadeFlightHull } from '@/engine/rendering/flightLighting';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { type AssetSurfaceEffect, ProductionAsset } from '@/features/assets/ProductionAsset';
import {
  type LoadedProductionAsset,
  useProductionAsset,
} from '@/features/assets/useProductionAsset';
import { standard } from '@/features/characters/pilotAppearance';
import { pilotControls } from '@/features/characters/pilotControls';
import { sampleSignals } from '@/features/spacecraft/navigationLights';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { warningSeverity } from '../collisionCue';
import { GAME_CONFIG } from '../config';
import type { FlightSession } from '../FlightSession';
import { throttleFraction } from '../flightInstruments';
import { type Deck, decks, stickLimits } from './deck';
import { CockpitImpact } from './impact';
import { createInstrumentAtlas, navFits } from './instrumentAtlas';
import { instrumentMaterial } from './instrumentMaterial';

// The grain follows the modeled surface through control movement and origin changes.
// Favor bevels facing the actual key light. Preserve local lamps and the tunnel pass.
const machinedFinish = /* glsl */ `
  vec3 ray = normalize(vViewPosition);
  float grazing = 1.-clamp(abs(dot(normal,ray)),0.,1.);
  vec3 key = mat3(viewMatrix)*uStarDirection;
  float day = min(1.,uStarIntensity*.47)*starMask.x*(1.-uTunnelKey.w);
  float incidenceKey = max(0.,dot(normal,key))*day;
  vec3 grain = fract(floor(vFinish*950.)*vec3(.1031,.1030,.0973));
  grain += dot(grain,grain.yzx+33.33);
  float fleck = fract((grain.x+grain.y)*grain.z)-.5;
  float wear = grazing*grazing*(1.-roughnessFactor)*(.56+.44*fleck);
  vec3 highlights = uStarColor*(.19*incidenceKey+.34*wear*day)
                  + vec3(.11,.18,.22)*wear;
  vec3 fill = vec3(.013,.018,.027)+.19*instruments+.8*beacon+.52*strobe;
  outgoingLight = (.54*outgoingLight + coat*(highlights+fill))*(1.+.32*fleck);
`;

/** Reflected light in the cabin only. No extra scene lights or shadow passes. */
function cabinLighting(deck: Deck) {
  const lamps = new Vector4();
  const warning = { value: 0 };
  const ink = new Color(decks[deck].ink);
  const indicator = ink.clone();
  const surfaceEffect: AssetSurfaceEffect = {
    key: 'machined-flight-deck',
    apply(shader) {
      shader.uniforms.uCabinLamp = { value: lamps };
      shader.uniforms.uCabinTint = { value: ink };
      shader.uniforms.uCabinAlert = warning;
      shader.uniforms.uIndicator = { value: indicator };
      shader.vertexShader =
        'varying vec3 vFinish;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvFinish = position;',
        );
      shader.fragmentShader = `varying vec3 vFinish;\n${shader.fragmentShader}`;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec4 uCabinLamp;
          uniform vec3 uCabinTint;
          uniform float uCabinAlert;
          uniform vec3 uIndicator;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
          {
          // Faceted seals and switches catch the sweeping reflector before the flat panels.
          vec3 point = -vViewPosition;
          vec3 beam = vec3(-.72,.47,-.39) - point;
          float incidence = max(0.,dot(normal,normalize(beam)));
          float sweep = uCabinLamp.w < 0. ? 0. : max(0.,cos(uCabinLamp.w-1.25-point.x*.73));
          float pool = (.22+.78*incidence)/(1.+2.7*dot(beam,beam));
          vec3 coat = vec3(.13)+diffuseColor.rgb;
          vec3 beacon = vec3(1.,.026,.009)*(uCabinLamp.x*(.42+.58*sweep)*pool+.26*uCabinAlert);
          vec3 strobe = vec3(.58,.78,1.)*uCabinLamp.y*.09*smoothstep(.55,1.35,abs(point.x));
          vec3 instruments = uCabinTint*.52/(1.+12.*abs(point.y+.44)+1.2*abs(point.x));
          outgoingLight += coat*(beacon+strobe+instruments+vec3(.064,.079,.114));
          ${machinedFinish}
          // Only the center roof lamp changes state. Keep panel and side keys lit.
          if (length(totalEmissiveRadiance) > .01)
            outgoingLight = 1.65 * (point.y > abs(point.x) ? uIndicator : uCabinTint);
          }
          #include <opaque_fragment>`,
        );
    },
  };
  return { lamps, ink, warning, indicator, surfaceEffect };
}

export function FlightDeck({
  session,
  asset,
  deck,
  shadowDepth,
}: {
  session: FlightSession;
  asset: LoadedProductionAsset;
  deck: Deck;
  shadowDepth: Material;
}) {
  const root = useRef<Group>(null);
  const reduced = useReducedMotion();
  const suit = session.fleet.surfaceSuit;
  const lighting = useMemo(() => cabinLighting(deck), [deck]);
  const interior = asset.gltf.scene.getObjectByName('Interior');
  if (!interior) throw new Error(`Missing flight deck for ${deck}`);
  const displays = useMemo(() => createInstrumentAtlas(interior, deck), [interior, deck]);
  const canvas = useThree((state) => state.gl.domElement);
  const pressed = useRef<string | null>(null);
  function highlight(label: string | null) {
    displays.highlight(label);
    canvas.style.cursor = label ? 'pointer' : '';
  }
  useEffect(
    () => () => {
      canvas.style.cursor = '';
    },
    [canvas],
  );
  const limits = useMemo(() => {
    const lever = interior.getObjectByName('PawRestR')?.position.y;
    if (!lever) throw new Error(`Missing control pivot for ${deck}`);
    return stickLimits(lever, deck);
  }, [interior, deck]);
  const field = useContext(FlightLightingContext);
  const pilot = useProductionAsset(productionAsset('crew-pilot'));
  const look = session.fleet.offlineLook ?? standard;
  const paws = useMemo(() => {
    if (pilot.status !== 'ready' || !field) return null;
    const rig = pilotControls(pilot.asset, interior, look, suit);
    rig.mesh.receiveShadow = rig.mesh.castShadow = true;
    rig.mesh.customDepthMaterial = shadowDepth;
    rig.mesh.material.customProgramCacheKey = () => 'pilot-forearms';
    rig.mesh.material.onBeforeCompile = (shader) => {
      shadeFlightHull(shader, field);
      lighting.surfaceEffect.apply(shader, 'Pilot');
    };
    return rig;
  }, [pilot, interior, look, suit, lighting, field, shadowDepth]);
  useEffect(() => () => paws?.dispose(), [paws]);
  const faces = useMemo(() => {
    if (!field) throw new Error('Flight deck requires flight lighting');
    return instrumentMaterial(displays.texture, field, lighting);
  }, [displays, field, lighting]);
  useEffect(() => () => faces.dispose(), [faces]);
  const motion = useMemo(
    () => ({
      impact: new CockpitImpact(),
      rate: new Vector3(),
      acceleration: new Vector3(),
      rotation: new Quaternion(),
      auto: undefined as Object3D | undefined,
      gear: undefined as Object3D | undefined,
      stick: undefined as Object3D | undefined,
      throttle: undefined as Object3D | undefined,
      sample: null as object | null,
      impactRange: null as number | null,
      severity: null as ReturnType<typeof warningSeverity>,
      readable: false,
      sheet: 0,
      page: null as ReturnType<typeof useFlightStore.getState>['instrumentPage'],
    }),
    [],
  );
  useEffect(() => {
    useFlightStore.setState({ fittedDeck: deck });
    return () => {
      useFlightStore.setState({ fittedDeck: null, panelProfile: false, instrumentPage: null });
      displays.dispose();
    };
  }, [deck, displays]);
  const eye = session.currentModel?.camera ?? GAME_CONFIG.camera.cockpitOffset;
  const size = useThree((state) => state.size);
  const readable = navFits(displays.geometry, displays.navFirst, eye, size.width, size.height);
  useFrame(({ camera }, delta) => {
    const cabin = root.current;
    if (!cabin?.parent?.visible || !('fov' in camera)) return;
    // The cockpit is fitted at a 900 mm focal length on a 900 mm gate.
    // Keep the outside world's speed FOV and parallax during jump recoil.
    const scale = 2 * Math.tan((camera.fov * Math.PI) / 360);
    cabin.scale.set(scale * Math.min(1, camera.aspect / (16 / 9)), scale, 1);
    const ship = session.combat.simulation.player;
    const flight = useFlightStore.getState();
    sampleSignals(
      lighting.lamps,
      session.renderWorld.time,
      reduced,
      Number(session.automaticGear),
      ship.controller.surface.phase === 'landed',
    );
    const sim = session.combat.simulation;
    const emergency = ship.health.hull < ship.health.config.hull * 0.25;
    motion.impact.sample(
      sim.events,
      sim.time,
      session.multiplayer.network.latest?.playerId ?? ship.id,
      session.orientation,
    );
    // The screens keep publishing real telemetry through the brief power dip.
    faces.emissiveIntensity = reduced ? 1 : 1 - motion.impact.dim;
    const severity = warningSeverity(flight.collisionWarning, flight.planetBraking);
    const urgent = severity === 'imminent' || severity === 'critical';
    lighting.warning.value = emergency
      ? reduced
        ? 1
        : 1.15 + 0.42 * Math.sin(sim.time * 6)
      : Number(urgent || useCombatStore.getState().readout.damage > 0);
    if (lighting.warning.value) lighting.indicator.setHex(0xff2914);
    else if (severity) lighting.indicator.setHex(0xffb52b);
    else if (session.automaticGear) lighting.indicator.setHex(0x54ff79);
    else lighting.indicator.copy(lighting.ink);
    // Paint on the HUD publication itself. Travel owns the clock in hyperspace.
    const sample = session.exploration.jump.busy
      ? useExplorationStore.getState().jump
      : flight.telemetry;
    // Only the fitted impact mark needs the intervening 20 Hz sweep.
    const impact =
      flight.collisionWarning?.recovery?.distance ?? flight.planetBraking?.contactDistance ?? null;
    if (
      sample !== motion.sample ||
      severity !== motion.severity ||
      (flight.panelProfile && impact !== motion.impactRange) ||
      readable !== motion.readable ||
      flight.instrumentPage !== motion.page ||
      flight.instrumentSheet !== motion.sheet
    ) {
      motion.readable = readable;
      motion.page = flight.instrumentPage;
      motion.sheet = flight.instrumentSheet;
      const panelProfile = displays.paint(session, readable);
      if (panelProfile !== flight.panelProfile) useFlightStore.setState({ panelProfile });
      motion.sample = sample;
      motion.impactRange = impact;
      motion.severity = severity;
    }
    motion.stick ??= cabin.getObjectByName('Control_stick');
    motion.throttle ??= cabin.getObjectByName('Control_throttle');
    if (!motion.stick || !motion.throttle) return;
    session.controller.copyManeuver(motion.rate, motion.acceleration, motion.rotation);
    // Apply each throw in the socket's authored frame, including canted grips.
    motion.stick.rotation.set(
      reduced ? 0 : Math.tanh(motion.rate.x) * limits.pitch,
      motion.stick.rotation.y,
      reduced ? 0 : Math.tanh(motion.rate.z + motion.rate.y * 0.45) * limits.roll,
      'YXZ',
    );
    motion.auto ??= cabin.getObjectByName('Control_auto');
    motion.gear ??= cabin.getObjectByName('Control_gear');
    if (motion.auto) motion.auto.rotation.x = session.autopilotActive ? -0.62 : 0.62;
    if (motion.gear) motion.gear.rotation.x = session.automaticGear ? 0.62 : -0.62;
    // The throttle follows the selected setting, including the fine approach range.
    const setting = flight.telemetry.selectedThrottle;
    const fraction = throttleFraction(
      setting,
      session.controller.travelMaxSpeed,
      ship.config.flight.reverseMaxSpeed,
    );
    const travel = (Math.sign(setting) * Math.log1p(fraction * 1000)) / Math.log1p(1000);
    motion.throttle.rotation.set(
      reduced ? 0 : -limits.pitch * travel,
      motion.throttle.rotation.y,
      0,
      'YXZ',
    );
    paws?.follow(motion.throttle, motion.stick);
    // Relative seat motion only. The flight camera and sight keep their exact aim.
    const wash = motion.acceleration.applyQuaternion(motion.rotation.invert());
    const blend = 1 - Math.exp(-9 * Math.min(delta, 0.1));
    const offset = cabin.position;
    if (reduced || session.exploration.jump.busy) offset.set(0, 0, 0);
    else {
      offset.x += (0.005 * Math.tanh(wash.x / 60) - offset.x) * blend;
      offset.y += (0.006 * Math.tanh(wash.y / 75) - offset.y) * blend;
      offset.z += (0.011 * Math.tanh(wash.z / 180) - offset.z) * blend;
    }
  });
  return (
    <group ref={root}>
      <group position={[-eye[0], -eye[1], -eye[2]]}>
        <ProductionAsset
          asset={asset}
          interior
          shadow={shadowDepth}
          surfaceEffect={lighting.surfaceEffect}
        />
        {/* biome-ignore lint/a11y/noStaticElementInteractions: Three.js raycast target. DeckTerminal supplies the semantic controls. */}
        <mesh
          geometry={displays.geometry}
          material={faces}
          receiveShadow
          onPointerMove={({ uv }) =>
            highlight(
              uv && root.current?.parent?.visible
                ? (displays.hit(session, uv)?.label ?? null)
                : null,
            )
          }
          onPointerOut={() => highlight(null)}
          onPointerDown={({ uv, button }) => {
            pressed.current =
              button === 0 && uv ? (displays.hit(session, uv)?.label ?? null) : null;
          }}
          onClick={({ uv, button }) => {
            const key = uv && displays.hit(session, uv);
            if (
              button === 0 &&
              root.current?.parent?.visible &&
              key &&
              key.label === pressed.current
            ) {
              key.run();
              highlight(null);
            }
            pressed.current = null;
          }}
        />
        {paws && <primitive object={paws.mesh} dispose={null} />}
      </group>
    </group>
  );
}
