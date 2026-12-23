import { useFrame } from '@react-three/fiber';
import { useState } from 'react';
import {
  AdditiveBlending,
  DynamicDrawUsage,
  type InstancedBufferAttribute,
  type InstancedBufferGeometry,
  NormalBlending,
  Vector3,
} from 'three';
import type { CombatEffect } from '@/engine/combat/combatTypes';
import { COMBAT_ENTITY_LIMITS } from '@/engine/combat/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import { blastFragment, blastVertex, sparkFragment, sparkVertex } from '../blastShaders';

const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
const instanceAttributes = ['aCentre', 'aShape'] as const;
const capacity = COMBAT_ENTITY_LIMITS.effects + 1; // The local wreck can outlive a snapshot.
const cloudCount = 6;
const sparkCount = 24;
const style = { cloud: 0, hot: 1, shock: 2, shield: 3, ion: 4, gun: 5 } as const;

function createBatch(instances: number) {
  return {
    count: 0,
    centers: new Float32Array(instances * 4),
    shapes: new Float32Array(instances * 4),
    geometry: null as InstancedBufferGeometry | null,
    range: { start: 0, count: 0 },
  };
}
type Batch = ReturnType<typeof createBatch>;

function append(
  batch: Batch,
  point: Readonly<Vector3>,
  size: number,
  x: number,
  y: number,
  z: number,
  opacity: number,
) {
  const index = batch.count++ * 4;
  batch.centers[index] = point.x;
  batch.centers[index + 1] = point.y;
  batch.centers[index + 2] = point.z;
  batch.centers[index + 3] = size;
  batch.shapes[index] = x;
  batch.shapes[index + 1] = y;
  batch.shapes[index + 2] = z;
  batch.shapes[index + 3] = opacity;
}

function upload(batch: Batch) {
  if (!batch.geometry) return;
  batch.geometry.instanceCount = batch.count;
  if (!batch.count) return;
  batch.range.count = batch.count * 4;
  for (const name of instanceAttributes) {
    const attribute = batch.geometry.getAttribute(name) as InstancedBufferAttribute;
    attribute.updateRanges[0] = batch.range;
    attribute.needsUpdate = true;
  }
}

function seed(id: number, index: number) {
  const value = Math.imul(id + 19, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca6b);
  return (Math.imul(value ^ (value >>> 16), 0x7feb352d) >>> 0) / 0x100000000;
}

function radial(direction: Vector3, index: number, count: number, phase: number) {
  const height = 1 - (2 * (index + 0.5)) / count;
  const ring = Math.sqrt(1 - height * height);
  const angle = index * 2.399963 + phase;
  direction.set(Math.cos(angle) * ring, height, Math.sin(angle) * ring);
}

function fillBlast(
  effect: Readonly<CombatEffect>,
  origin: Readonly<Vector3>,
  reducedMotion: boolean,
  batches: ReturnType<typeof createEffects>,
  wreck: boolean,
) {
  const age = effect.age;
  if (age >= effect.lifetime) return;
  const { clouds, glows, sparks, center, point, direction } = batches;
  center.copy(effect.position).sub(origin);
  const range = center.lengthSq();
  if (range > 12_000 ** 2) return;
  const progress = age / effect.lifetime;
  const phase = seed(effect.id, 0);
  const { kind } = effect;
  const destroyed = kind === 'explosion';
  const missile = kind === 'detonation';
  const impact = kind === 'impact';
  const scale = wreck ? 1.25 : destroyed ? 1 : missile ? 0.55 : 0.18;

  if (destroyed || missile || impact) {
    const flashTime = destroyed ? 0.27 : missile ? 0.2 : 0.13;
    if (age < flashTime) {
      const fade = age / flashTime;
      append(glows, center, 18 * scale, fade, phase, style.hot, reducedMotion ? 0.48 : 0.88);
    }
    const shockTime = destroyed ? 0.52 : 0.34;
    if (!impact && !reducedMotion && age < shockTime) {
      const wave = age / shockTime;
      append(glows, center, (8 + 30 * wave) * scale, wave, phase, style.shock, 0.64);
    }
    const count = impact || reducedMotion ? 1 : missile || range > 3_500 ** 2 ? 3 : cloudCount;
    for (let index = 0; index < count; index++) {
      const delay = index * 0.042;
      if (age < delay) continue;
      const life = (age - delay) / (effect.lifetime - delay);
      const variation = seed(effect.id, index + 1);
      const expansion = 1 - Math.exp(-life * 4);
      radial(direction, index, count, phase * 6.28);
      point.copy(center);
      if (index > 0)
        point.addScaledVector(direction, (4 + 18 * expansion) * (0.5 + 0.5 * variation) * scale);
      const size = index === 0 ? 1 : 0.6 + 0.3 * variation;
      const radius = reducedMotion ? 15 : (4 + 18 * expansion) * size;
      append(clouds, point, radius * scale, life, variation, style.cloud, index ? 0.64 : 0.9);
    }
    if (reducedMotion || range > 2_500 ** 2) return;
    const fragments = destroyed ? sparkCount : missile ? 14 : 6;
    const drag = Math.exp(-age * 2.7);
    for (let index = 0; index < fragments; index++) {
      const variation = seed(effect.id, index + 7);
      const life = progress / (0.36 + variation * 0.64);
      if (life >= 1) continue;
      radial(direction, index, fragments, phase * 6.28);
      const speed = (18 + 76 * variation) * scale;
      point.copy(center).addScaledVector(direction, scale * 2 + (speed * (1 - drag)) / 2.7);
      const length = Math.max(0.35, speed * drag * (index % 4 === 0 ? 0.023 : 0.087));
      const width = (index % 4 === 0 ? 0.48 : 0.24) * Math.max(0.55, scale);
      append(
        sparks,
        point,
        width,
        direction.x * length,
        direction.y * length,
        direction.z * length,
        (1 - life) * (0.52 + variation * 0.48),
      );
    }
  } else if (kind === 'shield') {
    const radius = reducedMotion ? 8 : 5 + Math.sqrt(progress) * 7;
    append(glows, center, radius, progress, phase, style.shield, 1);
    if (progress < 0.4) append(glows, center, 4, progress / 0.4, phase, style.ion, 0.43);
  } else {
    const color =
      kind === 'railgun-shot'
        ? style.ion
        : kind === 'shot' && effect.team === 'player'
          ? style.gun
          : style.hot;
    const radius = kind === 'missile-launch' ? 5 : kind === 'shot' ? 2.8 : 4;
    append(glows, center, radius, progress, phase, color, 0.92);
  }
}

function createEffects() {
  return {
    clouds: createBatch(capacity * cloudCount),
    glows: createBatch(capacity * 2),
    sparks: createBatch(capacity * sparkCount),
    center: new Vector3(),
    point: new Vector3(),
    direction: new Vector3(),
  };
}

function BlastBatch({ batch, layer }: { batch: Batch; layer: 'cloud' | 'glow' | 'spark' }) {
  return (
    <mesh frustumCulled={false} renderOrder={layer === 'cloud' ? 11 : layer === 'glow' ? 12 : 13}>
      <instancedBufferGeometry
        ref={(geometry) => {
          batch.geometry = geometry;
        }}
        instanceCount={0}
      >
        <bufferAttribute attach="attributes-position" args={[quad, 3]} />
        <bufferAttribute attach="index" args={[indices, 1]} />
        <instancedBufferAttribute
          attach="attributes-aCentre"
          args={[batch.centers, 4]}
          usage={DynamicDrawUsage}
        />
        <instancedBufferAttribute
          attach="attributes-aShape"
          args={[batch.shapes, 4]}
          usage={DynamicDrawUsage}
        />
      </instancedBufferGeometry>
      <shaderMaterial
        vertexShader={layer === 'spark' ? sparkVertex : blastVertex}
        fragmentShader={layer === 'spark' ? sparkFragment : blastFragment}
        blending={layer === 'cloud' ? NormalBlending : AdditiveBlending}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

export function ExplosionEffects({
  session,
  reducedMotion,
}: {
  session: FlightSession;
  reducedMotion: boolean;
}) {
  const [batches] = useState(createEffects);
  useFrame(() => {
    const { clouds, glows, sparks } = batches;
    clouds.count = glows.count = sparks.count = 0;
    if (!session.exploration.jump.busy) {
      const wreck = session.destruction;
      const origin = session.origin.position;
      for (const effect of session.combat.simulation.effects)
        if (effect.id !== wreck?.id) fillBlast(effect, origin, reducedMotion, batches, false);
      if (wreck) fillBlast(wreck, origin, reducedMotion, batches, true);
    }
    upload(clouds);
    upload(glows);
    upload(sparks);
  });
  return (
    <>
      <BlastBatch batch={batches.clouds} layer="cloud" />
      <BlastBatch batch={batches.glows} layer="glow" />
      <BlastBatch batch={batches.sparks} layer="spark" />
    </>
  );
}
