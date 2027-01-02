import { Vector4 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { weatherAt } from '@/engine/planetary/environment';
import {
  FLASH_DURATION,
  lightningStrike,
  SOUND_SPEED,
  STRIKE_INTERVAL,
  THUNDER_RANGE,
} from '@/engine/planetary/lightning';
import { surfaceHeight } from '@/engine/planetary/terrain';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { SYSTEMS } from '@/engine/world/systems';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { ThunderAudio } from '@/features/planets/audio/ThunderAudio';
import { weatherLabel } from '@/features/planets/descentTape';
import { LightningPlayback } from '@/features/planets/lightningPlayback';
import { publishStorms, stormUniforms } from '@/features/planets/rendering/cloudPolicy';
import { LightningBolt } from '@/features/planets/rendering/lightningBolt';

function body(id: string) {
  const match = SYSTEMS.flatMap((s) => s.bodies).find((b) => b.id === id);
  if (!match) throw Error(id);
  return match;
}
function strike(planet: CelestialDefinition, slot: number) {
  const event = lightningStrike(planet, slot);
  if (!event) throw Error('Missing strike');
  return event;
}
const pelagos = body('pelagos');
const thalassa = body('thalassa');
const ground = strike(pelagos, 312335);
const cloud = strike(thalassa, 6173);

describe('thunderstorms', () => {
  it('resolves cloud and surface endpoints in strong rain only, across Main and lab', () => {
    for (const [planet, event, slot] of [
      [pelagos, ground, 312335],
      [thalassa, cloud, 6173],
    ] as const) {
      const lab = resolveRealm('planetary-lab', true)
        ?.systems.find((s) => s.id === `${planet.id}-lab`)
        ?.bodies.find((b) => b.id === planet.id);
      if (!lab) throw Error('Missing lab');
      expect(strike(lab, slot)).toEqual(event);
      const direction = event.end.clone().normalize();
      const weather = weatherAt(planet, event.time, direction);
      expect(weather).toMatchObject({ kind: 'rain', electrical: true, stormId: event.stormId });
      expect(weatherLabel(weather)).toBe('Thunderstorm');
      const agl = event.end.length() - planet.radius - surfaceHeight(planet, direction);
      if (planet === pelagos) {
        expect(event.kind).toBe('ground');
        expect(agl).toBeCloseTo(0, 6);
      } else {
        expect(event.kind).toBe('cloud');
        expect(agl).toBeGreaterThan(500);
      }
      expect(event.time + FLASH_DURATION).toBeLessThan((slot + 1) * STRIKE_INTERVAL);
    }
    const frozen = body('boreal');
    for (let i = 1900; i < 2000; i++) expect(lightningStrike(frozen, i)).toBeNull();
    const { atmosphere: _air, ...airless } = pelagos;
    expect(lightningStrike(airless, 312335)).toBeNull();
  });

  it('gives two observers identical flashes and a single roll each in distance order', () => {
    const observers = [1, 3].map((seconds) => {
      const playback = new LightningPlayback();
      const point = ground.end.clone();
      point.x += seconds * SOUND_SPEED;
      playback.update(pelagos, ground.time - 0.1, point, true);
      return { playback, point };
    });
    const arrivals = [];
    for (let i = 0; i < 40; i++)
      for (const { playback, point } of observers) {
        const cue = playback.update(pelagos, ground.time + i / 10, point, true);
        if (i === 1) expect(playback.visible).toEqual(ground);
        if (i === 5) expect(playback.visible).toBeNull();
        if (cue) arrivals.push([i, cue.distance, cue.strike.id]);
      }
    expect(arrivals).toEqual([
      [10, 343, ground.id],
      [30, 1029, ground.id],
    ]);
  });

  it.each(['mute', 'pause', 'reconnect', 'late join', 'different body', 'gap', 'rewind', 'range'])(
    'drops stale sound on %s',
    (mode) => {
      const point = ground.end.clone();
      point.x += mode === 'range' ? THUNDER_RANGE : SOUND_SPEED;
      const player = new LightningPlayback();
      const update = (dt: number) => player.update(pelagos, ground.time + dt, point, true);
      if (mode !== 'late join') update(-0.1);
      update(0.01);
      if (mode === 'mute') player.update(pelagos, ground.time + 0.02, point, false);
      if (mode === 'pause' || mode === 'reconnect') player.reset();
      if (mode === 'different body') player.update(thalassa, ground.time + 0.02, point, true);
      if (mode === 'gap') update(0.6);
      if (mode === 'rewind') update(0);
      for (let i = mode === 'gap' ? 7 : 1; i <= 360; i++) {
        expect(update(i / 10)?.strike.id).not.toBe(ground.id);
        if (i === 5) expect(player.visible).toBeNull();
      }
    },
  );

  it('reuses one bounded bolt, retains the endpoints and lights only its own body', () => {
    const bolt = new LightningBolt();
    const points = bolt.getAttribute('position');
    bolt.update(ground);
    const original = points.array.slice();
    expect(points.count).toBe(432);
    expect([...original].every(Number.isFinite)).toBe(true);
    expect(original.slice(0, 3)).toEqual(new Float32Array(3));
    expect(original.slice(573, 576)).toEqual(
      new Float32Array(ground.end.clone().sub(ground.start).toArray()),
    );
    bolt.update(cloud);
    expect(points.array).not.toEqual(original);
    bolt.update(ground);
    expect(points.array).toEqual(original);
    const uniforms = stormUniforms();
    const light = { bodyId: pelagos.id, pulse: new Vector4(1, 2, 3, 0.8) };
    publishStorms(pelagos, ground.time, uniforms, light);
    expect(uniforms.uLightning.value).toEqual(light.pulse);
    publishStorms(thalassa, ground.time, uniforms, light);
    expect(uniforms.uLightning.value.w).toBe(0);
    bolt.dispose();
  });

  it('caps the mix at two voices, rejects shelter and stops active rolls immediately', async () => {
    const node = () => ({ connect: (other: unknown) => other, disconnect: vi.fn() });
    const source = () => ({ ...node(), playbackRate: { value: 1 }, start: vi.fn(), stop: vi.fn() });
    const sources: ReturnType<typeof source>[] = [];
    const context = {
      state: 'running',
      decodeAudioData: async () => ({}),
      createBufferSource: () => {
        const s = source();
        sources.push(s);
        return s;
      },
      createGain: () => ({ ...node(), gain: { value: 1 } }),
      createBiquadFilter: () => ({ ...node(), frequency: { value: 1 } }),
    };
    const mix = { context, traffic: node() } as unknown as FlightAudioMix;
    vi.stubGlobal('fetch', async () => new Response(new ArrayBuffer(16)));
    const audio = new ThunderAudio();
    const cue = { strike: ground, distance: 343, arrival: ground.time + 1 };
    try {
      audio.prepare(context as unknown as AudioContext);
      await new Promise((resolve) => setTimeout(resolve, 0));
      audio.play(mix, cue, 0);
      for (let i = 0; i < 4; i++) audio.play(mix, cue, 1);
      expect(sources.map((s) => s.stop.mock.calls.length)).toEqual([1, 1, 0, 0]);
      audio.stop();
      for (const s of sources) expect(s.disconnect).toHaveBeenCalledOnce();
    } finally {
      audio.dispose();
      vi.unstubAllGlobals();
    }
  });
});
