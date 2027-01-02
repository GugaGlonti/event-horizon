/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { BufferAttribute, BufferGeometry, ShaderLib, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { capitalTypes } from '@/engine/combat/capital';
import { PLAYER_SHIP } from '@/engine/combat/config';
import { SHIP_MODELS } from '@/engine/fleet/definitions';
import { Vector3 as FlightVector, Quaternion } from '@/engine/math/linear';
import {
  FLIGHT_STEP_CONFIG,
  MAX_SUBLIGHT_THROTTLE,
  SUBLIGHT_CONFIG,
  sublightBoostFraction,
} from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { productionAssets } from '@/features/assets/assetCatalogue';
import manifest from '@/features/spacecraft/assets/manifest.json';
import { EngineLighting } from '@/features/spacecraft/engineLighting';
import {
  aircraftMarkers,
  LampLighting,
  type LampShader,
  lampColors,
  lampNames,
  sampleSignals,
} from '@/features/spacecraft/navigationLights';
import {
  createShipEffectAttributes,
  EngineBoostAnimation,
  engineEffectPower,
  exhaustPlumeLength,
  exhaustSpeedFactor,
  SPARKS_PER_ENGINE,
  sampleContinuousExhaust,
  visualEnginePower,
} from '@/features/spacecraft/shipEffects';
import { createHullLighting } from '@/features/spacecraft/spacecraftLighting';

function geometryFromAsset(name: string) {
  const bytes = readFileSync(
    new URL(`../src/features/spacecraft/assets/${name}.glb`, import.meta.url),
  );
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength)) as {
    accessors: { bufferView: number; count: number }[];
    bufferViews: { byteOffset: number }[];
    meshes: { primitives: { attributes: Record<string, number> }[] }[];
  };
  const binaryOffset = 28 + jsonLength;
  const geometry = new BufferGeometry();
  for (const name of ['POSITION', 'NORMAL']) {
    const index = gltf.meshes[0]?.primitives[0]?.attributes[name];
    const accessor = index === undefined ? undefined : gltf.accessors[index];
    const view = accessor && gltf.bufferViews[accessor.bufferView];
    if (!accessor || !view) throw new Error('Missing hull surface');
    const data = new Float32Array(accessor.count * 3);
    for (let i = 0; i < data.length; i++)
      data[i] = bytes.readFloatLE(binaryOffset + view.byteOffset + i * 4);
    geometry.setAttribute(name.toLowerCase(), new BufferAttribute(data, 3));
  }
  return geometry;
}

describe('spacecraft visibility effects', () => {
  it.each(Object.entries(manifest))(
    '%s keeps lights on its surface and exhaust within a fixed capacity',
    (name, metadata) => {
      const geometry = geometryFromAsset(name);
      const lighting = createHullLighting(geometry, '#ff8c55');
      const positions = geometry.getAttribute('position');
      const point = new Vector3();
      expect(lighting.markers.map((m) => m.name)).toEqual(lampNames);
      expect(new Set(lighting.markers.map((m) => m.position.toArray().join(','))).size).toBe(9);
      expect(lighting.markers.some(({ position }) => position.x < -1)).toBe(true);
      expect(lighting.markers.some(({ position }) => position.x > 1)).toBe(true);
      expect(lighting.markers.some(({ position }) => position.z < -2)).toBe(true);
      for (const marker of lighting.markers) {
        expect(marker.normal.length()).toBeCloseTo(1);
        let nearest = Infinity;
        for (let index = 0; index < positions.count; index++) {
          nearest = Math.min(
            nearest,
            point.fromBufferAttribute(positions, index).distanceTo(marker.position),
          );
        }
        expect(nearest).toBeLessThan(0.036);
      }
      const attributes = createShipEffectAttributes(metadata.engines, lighting);
      expect(attributes.count).toBe(metadata.engines.length * (3 + SPARKS_PER_ENGINE) + 9);
      expect(attributes.count).toBeLessThanOrEqual(891);
      const kinds = Array.from(
        { length: attributes.count },
        (_, i) => attributes.parameters[i * 3 + 1],
      );
      expect(kinds.filter((kind) => kind === 2)).toHaveLength(metadata.engines.length);
      expect(kinds.filter((kind) => kind === 3)).toHaveLength(metadata.engines.length);
      expect(kinds.filter((kind) => kind === 4)).toHaveLength(
        metadata.engines.length * SPARKS_PER_ENGINE,
      );
      const sparkRadii = Array.from(attributes.parameters).filter(
        (_, index) => index % 3 === 0 && attributes.parameters[index + 1] === 4,
      );
      for (let first = 0; first < sparkRadii.length; first += SPARKS_PER_ENGINE) {
        const nozzleRadii = sparkRadii.slice(first, first + SPARKS_PER_ENGINE);
        expect(new Set(nozzleRadii).size).toBeGreaterThan(SPARKS_PER_ENGINE * 0.9);
        expect(Math.max(...nozzleRadii)).toBeGreaterThan(3 * Math.min(...nozzleRadii));
      }
      expect(attributes.origins.length).toBe(attributes.count * 3);
      expect(attributes.parameters.length).toBe(attributes.count * 3);
      expect(
        [...attributes.origins, ...attributes.colors, ...attributes.parameters].every(
          Number.isFinite,
        ),
      ).toBe(true);
      expect(createShipEffectAttributes(metadata.engines, lighting)).toEqual(attributes);
      // Glow and plumes start at their mounts. Sparks start just beyond the nozzle lip.
      for (let index = 0; index < attributes.count; index++) {
        point.fromArray(attributes.origins, index * 3);
        const kind = attributes.parameters[index * 3 + 1];
        const color = attributes.colors.slice(index * 3, index * 3 + 3);
        if (kind === 1) {
          const lamp = lighting.markers.find((m) => m.position.distanceTo(point) < 1e-5);
          if (!lamp) throw new Error('Unattached light');
          expect([...color]).toEqual(lampColors[lamp.name].toArray().map(Math.fround));
          expect(attributes.parameters[index * 3 + 2]).toBe(lampNames.indexOf(lamp.name));
          continue;
        }
        expect(color[2]).toBeGreaterThan((color[1] ?? 0) * 3);
        expect(color[1]).toBeGreaterThan(color[0] ?? 0);
        expect(
          metadata.engines.some((mount) => {
            const aft = point.z - mount.z;
            return (
              Math.abs(point.x - mount.x) < 1e-5 &&
              Math.abs(point.y - mount.y) < 1e-5 &&
              (kind === 4 ? aft > 0.095 && aft < 0.22 : Math.abs(aft) < 0.061)
            );
          }),
        ).toBe(true);
      }
      geometry.dispose();
    },
  );

  it('fits directional lights on every flyable model and capital hull', () => {
    const ships = productionAssets.filter(
      (a) => a.category === 'spacecraft' || a.category === 'capital',
    );
    const fleet = [...Object.values(SHIP_MODELS), ...Object.values(capitalTypes)];
    expect(ships.map((entry) => entry.id).sort()).toEqual(fleet.map((ship) => ship.asset).sort());
    for (const entry of ships) {
      const lamps = aircraftMarkers(entry);
      expect(
        lamps.map((m) => m.name),
        entry.id,
      ).toEqual(lampNames.slice(0, entry.category === 'capital' ? 7 : 9));
      expect(lamps[0]?.position.x).toBeLessThan(0);
      expect(lamps[1]?.position.x).toBeGreaterThan(0);
      expect(lamps[2]?.position.z).toBeGreaterThan(0);
      expect(lamps[3]?.position.y).toBeGreaterThan(0);
      expect(lamps[4]?.position.y).toBeLessThan(0);
      expect(lamps[5]?.position.x).toBeLessThan(0);
      expect(lamps[6]?.position.x).toBeGreaterThan(0);
      for (const m of lamps.slice(7)) expect(m.position.z).toBeLessThan(0);
    }
    expect(lampColors.port.r).toBeGreaterThan(0.95);
    expect(lampColors.starboard.g).toBeGreaterThan(0.95);
    expect(lampColors.tail.b).toBeGreaterThan(0.65);
  });

  it('keeps the light pools centered on their lenses at fighter and capital scale', () => {
    for (const id of [
      'meridian-peregrine',
      'foundry-nomad',
      'foundry-tern',
      'meridian-daybreak',
      'cinder-halberd',
    ]) {
      const entry = productionAssets.find((a) => a.id === id);
      if (!entry) throw Error(id);
      const markers = aircraftMarkers(entry);
      const scale = entry.category === 'capital' ? 14 : 1;
      const lights =
        scale === 1
          ? new EngineLighting(manifest.spitfire.engines, [], markers)
          : new LampLighting(markers, scale);
      const shader: LampShader = { ...ShaderLib.standard, uniforms: {} };
      lights.apply(shader, 'Steel');
      expect(shader.uniforms.uSignals?.value).toBe(lights.signals);
      expect(shader.uniforms.uLampScale?.value).toBe(scale);
      const mounts: unknown = shader.uniforms.uLampPositions?.value;
      if (!Array.isArray(mounts)) throw Error('Missing lamp positions');
      expect(mounts).toHaveLength(markers.length);
      for (const [i, marker] of markers.entries()) {
        const lamp: unknown = mounts[i];
        if (!(lamp instanceof Vector4)) throw Error(marker.name);
        const point = new Vector3(lamp.x, lamp.y, lamp.z).multiplyScalar(scale);
        expect(point.distanceTo(marker.position)).toBeLessThan(1e-5);
        // A beacon reaches beyond the centerline panels to the fins.
        expect(lamp.w).toBeGreaterThan(i === 3 || i === 4 ? 3 : 1.5);
        expect(lamp.w).toBeLessThan(5);
      }
    }
  });

  it('sweeps red, flashes twice in flight and dims for taxi without strobing', () => {
    const sample = (t: number, reduced = false, gear = 0, landed = false) =>
      sampleSignals(new Vector4(), t, reduced, gear, landed);
    expect(sample(0.33).x).toBeGreaterThan(2);
    expect(sample(0.99).x).toBeLessThan(0.1);
    expect(sample(0.99).y).toBeGreaterThan(3);
    expect(sample(1.08).y).toBeLessThan(0.25);
    expect(sample(1.176 + 1.65).y).toBeGreaterThan(3);
    expect(sample(0.99).z).toBe(0);
    const taxi = sample(0.99, false, 1, true);
    expect(taxi.y).toBe(0);
    expect(taxi.z).toBeGreaterThan(0);
    expect(taxi.z).toBeLessThan(sample(0.99, false, 1).z);
    expect(sample(0.33, true)).toEqual(sample(0.99, true));
    expect(sample(0.99, true).y).toBe(0);
    expect(sample(0.99, true).w).toBeLessThan(0);
  });

  it('scales exhaust from zero through full throttle with a distinct boost range', () => {
    expect(engineEffectPower(0, false)).toBe(0);
    let previous = 0;
    for (const throttle of [0.1, 0.25, 0.5, 0.75, 1]) {
      const power = engineEffectPower(throttle, false);
      expect(power).toBeGreaterThan(previous);
      expect(engineEffectPower(throttle, true)).toBeGreaterThan(1);
      previous = power;
    }
    expect(engineEffectPower(1, true)).toBe(2.4);
    expect(engineEffectPower(Infinity, false)).toBe(0);
  });

  it('bounds GPU power through idle, boost and invalid input', () => {
    expect(visualEnginePower(2.4)).toBeGreaterThan(visualEnginePower(0.25));
    expect(visualEnginePower(1000)).toBe(5);
    expect(visualEnginePower(-100)).toBe(0);
    for (const invalid of [NaN, Infinity, -Infinity]) {
      expect(visualEnginePower(invalid)).toBe(0);
    }
  });

  it.each([80_000, 100_000])('blends continuous exhaust across a %i m/s hull range', (limit) => {
    const appearance = { power: 0, speed: 0, tint: 0 };
    const amber = limit / MAX_SUBLIGHT_THROTTLE;
    const sample = (speed: number, load = 1) => {
      sampleContinuousExhaust(appearance, load, speed, amber, limit);
      return appearance.tint;
    };
    expect(sample(0)).toBe(0);
    expect(sample(amber / 2)).toBeCloseTo(0.5);
    expect(sample(amber - 1)).toBeCloseTo(1, 5);
    expect(sample(amber)).toBe(1);
    expect(sample(amber + 1)).toBeCloseTo(1, 5);
    expect(sample((amber + limit) / 2)).toBeCloseTo(1.5);
    expect(sample(limit)).toBe(2);
    expect(appearance.power).toBeCloseTo(2.4);
    expect(sample(limit * 2)).toBe(2);
    expect(sample(limit, 0.5)).toBeCloseTo(1);
    expect(sample(limit, 0)).toBe(0);
    expect(appearance.power).toBe(0);
  });

  it('cools a fast ship as the drive spools down under braking without engaging boost', () => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(new FlightVector(), new Quaternion(), ship.travelMaxSpeed, 'travel');
    const appearance = { power: 0, speed: 0, tint: 0 };
    const sample = () => {
      sampleContinuousExhaust(
        appearance,
        ship.enginePower,
        ship.speed,
        ship.throttleSpeed,
        ship.travelMaxSpeed,
      );
      expect(ship.isBoosting).toBe(false);
      return appearance.tint;
    };
    expect(sample()).toBe(2);
    const brake = { ...createFlightInput(), throttleAdjust: -1 };
    const dt = FLIGHT_STEP_CONFIG.fixedStep;
    ship.step(brake, dt);
    expect(sample()).toBeGreaterThan(1.9);
    for (let tick = 1; tick < 1 / dt; tick++) ship.step(brake, dt);
    expect(sample()).toBeLessThan(0.01);
    expect(appearance.speed).toBeGreaterThan(80_000);
    expect(appearance.power).toBeLessThan(0.05);
  });

  it('uses the Sublight boost setting to move from amber to crimson at the same engine power', () => {
    const animation = new EngineBoostAnimation();
    animation.update(1, false, 0);
    expect(animation.exhaustTint(sublightBoostFraction(1))).toBe(0);

    animation.update(1, true, 0);
    animation.update(1, true, 0.4);
    expect(animation.exhaustTint(sublightBoostFraction(1))).toBe(1);
    expect(
      animation.exhaustTint(sublightBoostFraction((1 + MAX_SUBLIGHT_THROTTLE) / 2)),
    ).toBeCloseTo(1.5);
    expect(animation.exhaustTint(sublightBoostFraction(MAX_SUBLIGHT_THROTTLE))).toBe(2);

    animation.update(1, false, 0.8);
    expect(animation.exhaustTint(sublightBoostFraction(1))).toBeCloseTo(0);
  });

  it('eases Combat boost up to amber and back to blue', () => {
    const animation = new EngineBoostAnimation();
    animation.update(1, false, 0);
    expect(animation.exhaustTint('combat')).toBe(0);

    animation.update(1, true, 0.2);
    expect(animation.exhaustTint('combat')).toBeCloseTo(0.5);
    expect(animation.update(1, true, 0.4)).toBe(2.4);
    expect(animation.exhaustTint('combat')).toBe(1);

    animation.update(1, false, 0.6);
    expect(animation.exhaustTint('combat')).toBeCloseTo(0.5);
    animation.update(1, false, 0.8);
    expect(animation.exhaustTint('combat')).toBeCloseTo(0);
  });

  it('grows a compact nozzle plume with actual speed and keeps a coasting idle dark', () => {
    const lowSpeed = exhaustSpeedFactor(50);
    const combatSpeed = exhaustSpeedFactor(260);
    const fast = exhaustSpeedFactor(SUBLIGHT_CONFIG.boostMaxSpeed);
    expect(lowSpeed).toBeGreaterThan(0);
    expect(combatSpeed).toBeGreaterThan(lowSpeed);
    expect(fast).toBeGreaterThan(combatSpeed);
    expect(exhaustPlumeLength(0, fast)).toBe(0);
    expect(exhaustPlumeLength(1, lowSpeed)).toBeLessThan(exhaustPlumeLength(1, combatSpeed));
    expect(exhaustPlumeLength(1, combatSpeed)).toBeLessThan(exhaustPlumeLength(1, fast));
    expect(exhaustPlumeLength(2.4, fast)).toBeGreaterThan(exhaustPlumeLength(1, fast));
    // Boost extends the jet, but even the white-hot jump surge stays local to the ship.
    expect(exhaustPlumeLength(2.4, fast)).toBeGreaterThan(1.7 * exhaustPlumeLength(1, fast));
    expect(exhaustPlumeLength(5, exhaustSpeedFactor(1_000_000))).toBeLessThan(4.1);
  });

  it('brightens continuous exhaust without a second ignition flash', () => {
    const lighting = new EngineLighting(manifest.spitfire.engines);
    lighting.update(0, 0, 0, 0, false, false, true);
    lighting.update(0.1, 0.3, 0, 0, false, false, true);
    expect(lighting.thermal.z).toBe(1);
    lighting.update(0.9, 1, 0.5, 0, false, false, true);
    lighting.update(1, 1.7, 1, 0, false, false, true);
    expect(lighting.thermal.z).toBeLessThan(0.01);
    expect(lighting.thermal.y).toBe(1);
  });

  it('fires once on ignition and boost, then cools the collar after the jet cuts out', () => {
    const lighting = new EngineLighting(manifest.spitfire.engines);
    const heat = lighting.thermal;
    lighting.update(0, 0, 0, 0, false, false);
    expect(heat.x).toBe(0);
    lighting.update(0.1, 0.3, 0, 0, false, false);
    expect(heat.z).toBe(1);
    lighting.update(0.6, 1, 0, 0, false, false);
    expect(heat.z).toBeLessThan(0.05);
    lighting.update(0.7, 1.4, 1, 0, false, false);
    expect(heat.z).toBe(1);
    lighting.update(1.5, 2.4, 2, 0, false, false);
    const peak = heat.clone();
    expect(peak.x).toBeGreaterThan(0.95);
    expect(peak.z).toBeLessThan(0.01);
    lighting.update(1.7, 0, 0, 0, false, false);
    expect(heat.x).toBeLessThan(peak.x);
    expect(heat.x).toBeGreaterThan(0.6);
    expect(heat.y).toBe(2);
    const paused = heat.clone();
    lighting.update(1.7, 0, 0, 0, false, false);
    expect(heat).toEqual(paused);
    for (let i = 1; i <= 4; i++) lighting.update(1.7 + i, 0, 0, 0, false, false);
    expect(heat.x).toBeLessThan(0.01);
  });

  it('keeps heat independent of frame rate and defers to jump and reduced-motion cues', () => {
    const lighting = new EngineLighting(manifest.spitfire.engines);
    const slow = new EngineLighting(manifest.spitfire.engines);
    for (const drive of [lighting, slow]) drive.update(0, 0, 0, 0, false, false);
    for (let frame = 1; frame <= 60; frame++) {
      lighting.update(frame / 120, 1, 0, 0, false, false);
    }
    slow.update(0.5, 1, 0, 0, false, false);
    expect(lighting.thermal.x).toBeCloseTo(slow.thermal.x, 10);
    lighting.update(0.6, 4, 0, 1, true, false);
    expect(lighting.thermal.z).toBe(0);
    lighting.update(0.7, 1, 0, 0, true, false);
    lighting.update(0.8, 1, 0, 0, false, false);
    expect(lighting.thermal.z).toBe(0);
    lighting.update(0.9, 2.4, 2, 0, false, true);
    expect(lighting.thermal.toArray()).toEqual([1, 2, 0, 1]);
    lighting.update(0, 0, 0, 0, false, false);
    expect(lighting.thermal.toArray()).toEqual([0, 0, 0, 1]);
  });

  it.each([false, true])('eases both ends of the boost transition from %s', (boosting) => {
    const animation = new EngineBoostAnimation();
    const start = engineEffectPower(1, boosting);
    const end = engineEffectPower(1, !boosting);
    expect(animation.update(1, boosting, 0)).toBe(start);
    expect(animation.boostMix).toBe(Number(boosting));
    expect(animation.update(1, !boosting, 0)).toBe(start);
    const samples = [start];
    const boostMixes = [animation.boostMix];
    for (const time of [0.1, 0.2, 0.3, 0.4]) {
      samples.push(animation.update(1, !boosting, time));
      boostMixes.push(animation.boostMix);
    }
    expect(boostMixes[2]).toBeCloseTo(0.5);
    expect(boostMixes[4]).toBeCloseTo(Number(!boosting));
    expect(samples[2]).toBeCloseTo((start + end) / 2);
    expect(samples[4]).toBeCloseTo(end);
    const changes = samples.slice(1).map((power, i) => Math.abs(power - (samples[i] ?? 0)));
    expect(changes[0]).toBeLessThan(changes[1] ?? 0);
    expect(changes[3]).toBeLessThan(changes[2] ?? 0);
    for (const power of samples) {
      expect(power).toBeGreaterThanOrEqual(Math.min(start, end));
      expect(power).toBeLessThanOrEqual(Math.max(start, end));
    }
  });

  it('preserves the blend on pause and reversal while still following throttle', () => {
    const animation = new EngineBoostAnimation();
    animation.update(1, false, 10);
    const partial = animation.update(1, true, 10.1);
    expect(animation.update(1, false, 10.1)).toBe(partial);
    expect(animation.update(0.5, false, 10.1)).toBeCloseTo(partial - 0.5);
    expect(animation.update(1, false, 10.2)).toBeCloseTo(1);
  });

  it('uses elapsed effect time independently of frame rate and snaps on reset/reduced motion', () => {
    const slow = new EngineBoostAnimation();
    const fast = new EngineBoostAnimation();
    slow.update(1, false, 0);
    fast.update(1, false, 0);
    for (let frame = 1; frame < 24; frame++) fast.update(1, true, frame / 120);
    expect(fast.update(1, true, 0.2)).toBeCloseTo(slow.update(1, true, 0.2));
    expect(slow.update(1, false, 0)).toBe(1);
    expect(slow.update(1, true, 0, true)).toBe(2.4);
    expect(slow.update(1, false, 0, true)).toBe(1);
  });
});
