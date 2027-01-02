import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  type Mesh,
  Quaternion,
  type ShaderMaterial,
  Vector3,
} from 'three';
import { Quaternion as Spin } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { FLASH_DURATION } from '@/engine/planetary/lightning';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useFlightStore } from '@/stores/flightStore';
import { useMouseStore } from '@/stores/mouseStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { ThunderAudio } from '../audio/ThunderAudio';
import { LightningPlayback } from '../lightningPlayback';
import { boltFragment, boltVertex, LightningBolt } from './lightningBolt';
import { SurfaceInspectionContext } from './surfaceInspection';

const tint = new Color(0.54, 0.7, 1);

export function Lightning({ session }: { session: FlightSession }) {
  const mesh = useRef<Mesh<LightningBolt, ShaderMaterial>>(null);
  const field = useContext(FlightLightingContext);
  const inspection = useContext(SurfaceInspectionContext);
  const reducedMotion = useReducedMotion();
  const world = session.renderWorld;
  const bodies = useMemo(
    () =>
      new Map(
        world.definition.bodies
          .filter((b) => b.atmosphere?.height && b.climate?.weather.includes('rain'))
          .map((b) => [b.id, b]),
      ),
    [world],
  );
  const frame = useMemo(() => {
    const playback = new LightningPlayback();
    const audio = new ThunderAudio();
    return {
      playback,
      audio,
      spin: new Spin(),
      inverse: new Quaternion(),
      listener: new Vector3(),
      point: new Vector3(),
      bolt: new LightningBolt(),
      uniforms: { uPulse: { value: 0 } },
      reset() {
        playback.reset();
        audio.stop();
      },
    };
  }, []);
  useEffect(() => {
    const { reset } = frame;
    const flight = useFlightStore.subscribe((state, last) => {
      if (
        state.pauseMenuOpen !== last.pauseMenuOpen ||
        state.phase !== last.phase ||
        state.engineSound !== last.engineSound
      )
        reset();
    });
    const connection = useMultiplayerStore.subscribe((state, last) => {
      if (state.status !== last.status || state.roomId !== last.roomId) reset();
    });
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      flight();
      connection();
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', reset);
      frame.playback.reset();
      frame.audio.dispose();
      frame.bolt.dispose();
      if (field) field.lightning.pulse.w = 0;
    };
  }, [field, frame]);

  // Publish before terrain and both cloud passes, after the transient light list is cleared.
  useFrame(() => {
    const bolt = mesh.current;
    if (!bolt || !field) return;
    bolt.visible = false;
    field.lightning.pulse.w = 0;
    const readout = session.planetaryReadout;
    const body = bodies.get(readout.bodyId ?? '');
    const center = body && world.positions.get(body.id);
    const state = useFlightStore.getState();
    const network = useMultiplayerStore.getState().status;
    const visit = session.visit;
    const walker = visit?.access.walker;
    const exposure =
      (walker && visit.deck.sheltered(walker.pose.position)) || field.snowShelter
        ? 0
        : 1 - field.fixtures.shelter;
    if (
      !body ||
      !center ||
      readout.density <= 0 ||
      inspection ||
      exposure <= 0 ||
      state.phase !== 'flying' ||
      state.pauseMenuOpen ||
      session.exploration.isSuspended ||
      session.exploration.jump.busy ||
      (network !== 'offline' && network !== 'online') ||
      document.hidden
    ) {
      frame.reset();
      return;
    }
    const { listener, playback, point, audio } = frame;
    const spin = bodyRotation(body, world.time, frame.spin);
    const rotation = bolt.quaternion.set(spin.x, spin.y, spin.z, spin.w);
    listener
      .copy(session.viewerPosition)
      .sub(center)
      .applyQuaternion(frame.inverse.copy(rotation).invert());
    const mix = session.audioMix;
    const context = state.engineSound && document.hasFocus() && mix.context;
    const audible = !!context && context.state === 'running';
    if (audible) audio.prepare(context);
    else audio.stop();
    const cue = playback.update(body, world.time, listener, audible);
    if (cue) audio.play(mix, cue, exposure * (state.cameraMode === 'cockpit' ? 0.55 : 1));
    const event = playback.visible;
    if (
      !event ||
      playback.distance > 32000 ||
      reducedMotion ||
      useMouseStore.getState().settings.reducedFlash
    )
      return;
    const age = (world.time - event.time) / FLASH_DURATION;
    const pulse = exposure * Math.min(1, age * 10) * (1 - age) ** 2;
    bolt.geometry.update(event);
    bolt.position
      .copy(event.start)
      .sub(listener)
      .applyQuaternion(rotation)
      .add(session.renderViewer);
    const strength = bolt.material.uniforms.uPulse;
    if (strength) strength.value = pulse * Math.min(1, (32000 - playback.distance) / 18000);
    bolt.visible = true;
    point.copy(event.start).lerp(event.end, 0.45);
    field.lightning.bodyId = body.id;
    field.lightning.pulse.set(point.x, point.y, point.z, pulse);
    point.sub(listener).applyQuaternion(rotation).add(session.renderViewer);
    field.flashes.offer(point, tint, 7600, pulse * 1.1);
  }, -0.05);

  return (
    <mesh ref={mesh} geometry={frame.bolt} visible={false} frustumCulled={false} renderOrder={2.2}>
      <shaderMaterial
        uniforms={frame.uniforms}
        vertexShader={boltVertex}
        fragmentShader={boltFragment}
        transparent
        blending={AdditiveBlending}
        side={DoubleSide}
        forceSinglePass
        depthWrite={false}
      />
    </mesh>
  );
}
