/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { MeshStandardMaterial, Vector3 as RenderVector } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { HyperspaceController } from '@/engine/navigation/HyperspaceController';
import { FLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { productionAssets } from '@/features/assets/assetCatalogue';
import { ManeuverEffects } from '@/features/flight/maneuverEffects';
import { EngineLighting } from '@/features/spacecraft/engineLighting';
import { hullPorts, MAX_RCS_PORTS, portPower } from '@/features/spacecraft/rcs';

const pose = new Quaternion();
const hulls = productionAssets.filter((entry) => entry.category === 'spacecraft');

describe('reaction control', () => {
  it.each([
    ['yaw', 'y', -1],
    ['pitch', 'x', 1],
    ['roll', 'z', -1],
  ] as const)('opposes %s on release and leaves physics untouched', (key, axis, sign) => {
    const ship = new FlightController(FLIGHT_CONFIG);
    const effects = new ManeuverEffects();
    const input = createFlightInput();
    input[key] = sign;
    effects.sample(ship, pose, 0, 0, false);
    for (let i = 1; i <= 12; i++) ship.step(input, 1 / 120);
    const before = ship.snapshot();
    effects.sample(ship, pose, 0.1, 0, false);
    expect(ship.snapshot()).toEqual(before);
    const burn = effects.torque[axis];
    expect(burn).toBeGreaterThan(0.4);
    effects.sample(ship, pose, 0.1, 0, false);
    expect(effects.torque[axis]).toBe(burn);
    input[key] = 0;
    ship.step(input, 1 / 120);
    effects.sample(ship, pose, 0.1 + 1 / 120, 0, false);
    expect(effects.torque[axis]).toBeLessThan(0);
    effects.sample(ship, pose, 0.12, 1, false);
    expect(effects.torque.length()).toBe(0);
  });

  it('resolves translation in the actual ship frame and suppresses locked berths', () => {
    const ship = new FlightController(FLIGHT_CONFIG);
    const effects = new ManeuverEffects();
    const rotation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    ship.relocate(new Vector3(), rotation, 0);
    const input = { ...createFlightInput(), strafe: 1, lift: -1 };
    for (let i = 0; i < 12; i++) ship.step(input, 1 / 120);
    effects.sample(ship, pose, 0.1, 0, false);
    expect(effects.force.x).toBeGreaterThan(0);
    expect(effects.force.y).toBeLessThan(0);
    expect(effects.force.z).toBeCloseTo(0);
    ship.lockPose(new Vector3(), pose);
    effects.sample(ship, pose, 0.2, 0, false);
    ship.lockPose(new Vector3(), pose, new Vector3(0, 2, 0));
    effects.sample(ship, pose, 0.3, 0, false);
    expect(effects.force.y).toBeGreaterThan(0);
    effects.sample(ship, pose, 0.3, 0, true);
    expect(effects.force.length()).toBe(0);
  });

  it('reads jump alignment from the pose, then shuts down before the crossing', () => {
    const ship = new FlightController(FLIGHT_CONFIG);
    const effects = new ManeuverEffects();
    const jump = new HyperspaceController();
    jump.request('solara', 'vesper', ['vesper'], 48.5);
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.005);
    effects.sample(ship, pose, 0, 0, false, jump);
    jump.advance(0.05);
    effects.sample(ship, turn, 0, 0, false, jump);
    expect(effects.torque.y).toBeGreaterThan(0);
    jump.advance(0.05);
    effects.sample(ship, turn, 0, 0, false, jump);
    expect(effects.torque.y).toBeLessThan(0);
    for (let i = 0; i < 390; i++) jump.advance(1 / 120);
    effects.sample(ship, pose, 0, 0, false, jump);
    expect(effects.torque.length()).toBe(0);
    expect(effects.force.length()).toBe(0);
  });

  it.each(hulls)('fits opposed ports and matching light to $id', async (entry) => {
    // Decode the actual compressed hull. No browser texture transcoder needed for rays.
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    loader.register(() => ({
      name: 'geometry-only',
      loadMaterial: async () => new MeshStandardMaterial(),
    }));
    const bytes = readFileSync(new URL(`../public/assets/${entry.file}`, import.meta.url));
    const gltf = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
    const asset = { entry, gltf, networkMs: 0, decodeMs: 0, transferBytes: bytes.length };
    const ports = hullPorts(asset);
    expect(hullPorts(asset)).toBe(ports);
    expect([14, MAX_RCS_PORTS]).toContain(ports.length);
    const demand = { torque: new Vector3(), force: new Vector3() };
    const lights = new EngineLighting([], ports);
    for (const axis of ['x', 'y', 'z'] as const) {
      for (const sign of [-1, 1]) {
        demand.torque[axis] = sign;
        lights.updatePorts(demand, 1, true);
        const net = new RenderVector();
        const moment = new RenderVector();
        for (const [index, port] of ports.entries()) {
          const power = portPower(port, demand, 0);
          expect(lights.rcs.value[index * 4 + 3]).toBe(power);
          if (!power) continue;
          net.addScaledVector(port.exhaust, -power);
          moment.addScaledVector(
            new RenderVector().crossVectors(port.position, port.exhaust),
            -power,
          );
        }
        expect(moment[axis] * sign).toBeGreaterThan(1);
        expect(net.length()).toBeCloseTo(0);
      }
      demand.torque[axis] = 0;
    }
    demand.force.z = 1;
    expect(ports.filter((port) => portPower(port, demand, 0) > 0)).toHaveLength(2);
    demand.force.z = -1;
    expect(ports.every((port) => portPower(port, demand, 0) === 0)).toBe(true);
  });
});
