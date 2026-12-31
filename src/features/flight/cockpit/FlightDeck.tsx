import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useMemo, useRef } from 'react';
import { Color, type Group, type Material, type Object3D, Vector4 } from 'three';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { type AssetSurfaceEffect, ProductionAsset } from '@/features/assets/ProductionAsset';
import type { LoadedProductionAsset } from '@/features/assets/useProductionAsset';
import { harnessColors } from '@/features/characters/pilotAppearance';
import { sampleSignals } from '@/features/spacecraft/navigationLights';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { GAME_CONFIG } from '../config';
import type { FlightSession } from '../FlightSession';
import { BRAKE_NOW_SECONDS, PREPARE_BRAKE_SECONDS } from '../flightInstruments';
import { type Deck, decks } from './deck';
import { fittings } from './flightReference';
import { CockpitImpact } from './impact';
import { createInstrumentAtlas } from './instrumentAtlas';
import { instrumentGlass } from './instrumentGlass';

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
  const equipped = !!fittings[deck];
  const lamps = new Vector4();
  const warning = { value: 0 };
  const ink = new Color(decks[deck].ink);
  const indicator = ink.clone();
  const surfaceEffect: AssetSurfaceEffect = {
    key: equipped ? 'machined-flight-deck' : 'illuminated-flight-deck',
    apply(shader) {
      shader.uniforms.uCabinLamp = { value: lamps };
      shader.uniforms.uCabinTint = { value: ink };
      shader.uniforms.uCabinAlert = warning;
      shader.uniforms.uIndicator = { value: indicator };
      if (equipped) {
        shader.vertexShader =
          'varying vec3 vFinish;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nvFinish = position;',
          );
        shader.fragmentShader = 'varying vec3 vFinish;\n' + shader.fragmentShader;
      }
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
          ${equipped ? machinedFinish : ''}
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
  const equipped = !!fittings[deck];
  const suit = session.fleet.surfaceSuit;
  const harness = session.fleet.offlineLook?.harness ?? 'Lagoon';
  const colors = useMemo(
    () =>
      equipped
        ? {
            FlightSuit:
              suit === 'pressure'
                ? '#629fc0'
                : suit === 'thermal' || suit === 'expedition'
                  ? '#dee8e7'
                  : harnessColors[harness],
          }
        : undefined,
    [equipped, suit, harness],
  );
  const lighting = useMemo(() => cabinLighting(deck), [deck]);
  const displays = useMemo(() => {
    const interior = asset.gltf.scene.getObjectByName('Interior');
    if (!interior) throw new Error(`Missing flight deck for ${deck}`);
    return createInstrumentAtlas(interior, deck);
  }, [asset, deck]);
  const throttleHome = asset.gltf.scene.getObjectByName('Control_throttle')?.position.z ?? 0;
  const field = useContext(FlightLightingContext);
  const glass = useMemo(() => {
    if (!field) throw new Error('Flight deck requires flight lighting');
    return instrumentGlass(displays.texture, field, lighting);
  }, [displays, field, lighting]);
  useEffect(() => () => glass.dispose(), [glass]);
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
    }),
    [],
  );
  useEffect(() => {
    useFlightStore.setState({ fittedDeck: deck });
    return () => {
      useFlightStore.setState({ fittedDeck: null });
      displays.dispose();
    };
  }, [deck, displays]);
  const eye = session.currentModel?.camera ?? GAME_CONFIG.camera.cockpitOffset;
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
    glass.material.emissiveIntensity = reduced ? 1 : 1 - motion.impact.dim;
    lighting.warning.value = emergency
      ? reduced
        ? 1
        : 1.15 + 0.42 * Math.sin(sim.time * 6)
      : Number(!!flight.collisionWarning || useCombatStore.getState().readout.damage > 0);
    const brakeIn = flight.planetBraking?.brakeIn ?? Infinity;
    if (lighting.warning.value || brakeIn <= BRAKE_NOW_SECONDS) lighting.indicator.setHex(0xff2914);
    else if (brakeIn <= PREPARE_BRAKE_SECONDS) lighting.indicator.setHex(0xffb52b);
    else if (session.automaticGear) lighting.indicator.setHex(0x54ff79);
    else lighting.indicator.copy(lighting.ink);
    // Paint on the HUD publication itself. Travel owns the clock in hyperspace.
    const sample = session.exploration.jump.busy
      ? useExplorationStore.getState().jump
      : flight.telemetry;
    if (sample !== motion.sample) {
      displays.paint(session);
      motion.sample = sample;
    }
    motion.stick ??= cabin.getObjectByName('Control_stick');
    motion.throttle ??= cabin.getObjectByName('Control_throttle');
    if (!motion.stick || !motion.throttle) return;
    session.controller.copyManeuver(motion.rate, motion.acceleration, motion.rotation);
    motion.stick.rotation.x = reduced ? 0 : Math.tanh(motion.rate.x) * 0.24;
    motion.stick.rotation.z = reduced ? 0 : Math.tanh(motion.rate.z + motion.rate.y * 0.45) * 0.26;
    motion.throttle.rotation.x = reduced ? 0 : -flight.telemetry.throttle * 0.34;
    if (!equipped) return;
    motion.auto ??= cabin.getObjectByName('Control_auto');
    motion.gear ??= cabin.getObjectByName('Control_gear');
    if (motion.auto) motion.auto.rotation.x = session.autopilotActive ? -0.62 : 0.62;
    if (motion.gear) motion.gear.rotation.x = session.automaticGear ? 0.62 : -0.62;
    // The throttle follows the selected setting, including the fine approach range.
    const setting = flight.telemetry.selectedThrottle;
    const travel =
      Math.sign(setting) * Math.min(1, Math.log1p(Math.abs(setting) * 50) / Math.log1p(1000));
    motion.throttle.rotation.x = reduced ? 0 : -0.36 * travel;
    motion.throttle.position.z = throttleHome + (reduced ? 0 : -0.042 * travel);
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
          colors={colors}
          interior
          shadow={shadowDepth}
          surfaceEffect={lighting.surfaceEffect}
        />
        <mesh geometry={displays.geometry} material={glass.material} receiveShadow />
      </group>
    </group>
  );
}
