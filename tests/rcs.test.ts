/// <reference types="node" />
import { readFileSync } from 'node:fs';
import {
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion as RenderQuaternion,
  Vector3 as RenderVector,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { SHIP_MODELS, type ShipModelId } from '@/engine/fleet/definitions';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { HyperspaceController } from '@/engine/navigation/HyperspaceController';
import { FLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { productionAssets } from '@/features/assets/assetCatalogue';
import { ManeuverEffects } from '@/features/flight/maneuverEffects';
import { EngineLighting } from '@/features/spacecraft/engineLighting';
import { hullPorts, MAX_RCS_PORTS, portPower } from '@/features/spacecraft/rcs';
import { createThrusterMeshes } from '@/features/spacecraft/thrusterMeshes';
import { fittedThrusters, thrusterProfiles } from '@/features/spacecraft/thrusterProfiles';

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
    effects.sample(ship, pose, 0.1, 0, false, undefined, input);
    expect(effects.commanded).toBe(true);
    expect(ship.snapshot()).toEqual(before);
    const burn = effects.torque[axis];
    expect(burn).toBeGreaterThan(0.4);
    effects.sample(ship, pose, 0.1, 0, false);
    expect(effects.torque[axis]).toBe(burn);
    input[key] = 0;
    ship.step(input, 1 / 120);
    effects.sample(ship, pose, 0.1 + 1 / 120, 0, false, undefined, input);
    expect(effects.commanded).toBe(false);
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

  const testPort = {
    position: new RenderVector(2, 0, 0),
    rotation: new RenderVector(0, 0, -1),
    exhaust: new RenderVector(0, 1, 0),
    share: 1,
  };
  const models = Object.keys(SHIP_MODELS) as ShipModelId[];

  it('distinguishes all hulls and responds to a fitted J5', () => {
    const profiles = Object.values(thrusterProfiles);
    expect(new Set(profiles.map((p) => p.period)).size).toBe(models.length);
    expect(new Set(profiles.map((p) => p.pitch)).size).toBe(models.length);
    for (const id of models) {
      const base = fittedThrusters(id, false),
        upgrade = fittedThrusters(id, true);
      expect(upgrade.period).toBeLessThan(base.period);
      expect(upgrade.length).toBeGreaterThan(base.length);
      expect(upgrade.pitch).toBeGreaterThan(base.pitch);
    }
  });

  it('shares brightness across simultaneous jets and settles while correction continues', () => {
    const demand = {
      torque: new Vector3(0, 0, -1),
      force: new Vector3(),
      commanded: true,
      revision: 0,
    };
    const pair = new EngineLighting([], [testPort, testPort]);
    const combined = new EngineLighting(
      [],
      Array.from({ length: 6 }, () => testPort),
    );
    for (const light of [pair, combined]) {
      light.updatePorts(demand, 0, false);
      light.updatePorts(demand, 0.1, false);
      expect(light.jets.lengthScale).toBeCloseTo(0.72);
    }
    expect(pair.jets.intensity).toBeCloseTo(0.71);
    expect(combined.jets.intensity).toBeCloseTo(0.71 / Math.sqrt(3));
    expect(combined.rcs.value[3]).toBeLessThan(pair.rcs.value[3] ?? 0);
    demand.commanded = false;
    pair.updatePorts(demand, 0.15, false);
    expect(pair.jets.intensity).toBeCloseTo(0.71);
    pair.updatePorts(demand, 0.255, false);
    expect(pair.jets.intensity).toBeCloseTo(0.26 + 0.45 / Math.E);
    pair.updatePorts(demand, 0.255, false);
    expect(pair.jets.intensity).toBeCloseTo(0.26 + 0.45 / Math.E);
    for (let i = 1; i <= 7; i++) pair.updatePorts(demand, 0.255 + i * 0.1, false);
    expect(pair.jets.valves.every((v) => v.open)).toBe(true);
    expect(pair.jets.intensity).toBeCloseTo(0.26);
    expect(pair.jets.lengthScale).toBeCloseTo(0.38);
    demand.commanded = true;
    pair.updatePorts(demand, 1, false);
    expect(pair.jets.intensity).toBeCloseTo(0.71);
    demand.commanded = false;
    demand.revision++;
    pair.updatePorts(demand, 1, false);
    expect(pair.jets.intensity).toBeCloseTo(0.26);
  });

  it('holds audio pressure across render frames sharing one simulation tick', () => {
    const light = new EngineLighting([], [testPort]);
    const demand = { torque: new Vector3(0, 0, -1), force: new Vector3(), commanded: true };
    const samples: number[] = [];
    const audio = { updateJetPressure: (pressure: number) => samples.push(pressure) };
    for (let i = 0; i < 3; i++) light.updatePorts(demand, 1, false, undefined, audio);
    expect(samples[0]).toBeGreaterThan(0);
    expect(samples).toEqual([samples[0], samples[0], samples[0]]);
  });

  it('softens weak trim even on the first pulse and leaves reduced motion steady', () => {
    const light = new EngineLighting([], [testPort]);
    const demand = { torque: new Vector3(0, 0, -0.1), force: new Vector3(), commanded: true };
    light.updatePorts(demand, 0, false);
    expect(light.jets.valves[0]?.strength).toBeCloseTo(0.37);
    demand.commanded = false;
    light.updatePorts(demand, 0.01, true);
    const brightness = light.rcs.value[3];
    expect(brightness).toBeCloseTo(0.1 * 0.37 * 0.26);
    light.updatePorts(demand, 0.18, true);
    expect(light.rcs.value[3]).toBe(brightness);
  });

  it('pulses trim in phase at different frame rates, holds a burn and steadies reduced motion', () => {
    function transitions(id: ShipModelId, rate: number, power: number, reduced = false) {
      const light = new EngineLighting(
        [],
        [testPort, { ...testPort, share: 0.5 }],
        [],
        fittedThrusters(id, false),
      );
      const demand = { torque: new Vector3(0, 0, -power), force: new Vector3() };
      let last = false,
        count = 0;
      for (let i = 0; i < rate; i++) {
        light.updatePorts(demand, i / rate, reduced);
        const [left, right] = light.jets.valves;
        expect(left?.open).toBe(right?.open);
        if (left?.open && !last) count++;
        last = Boolean(left?.open);
      }
      return count;
    }
    const fast = transitions('swift', 120, 0.22);
    expect(fast).toBeGreaterThan(transitions('nomad', 120, 0.22));
    expect(transitions('swift', 30, 0.22)).toBe(fast);
    expect(transitions('swift', 60, 1)).toBe(1);
    expect(transitions('swift', 60, 0.22, true)).toBe(1);
  });

  it('separates released gas from a turning hull, respects pause and clears history on reset', () => {
    const light = new EngineLighting([], [testPort]);
    const mesh = createThrusterMeshes(light.jets);
    const rotation = new RenderQuaternion();
    const demand = {
      torque: new Vector3(0, 0, -1),
      force: new Vector3(),
      revision: 0,
      inactive: false,
    };
    const valve = light.jets.valves[0];
    light.updatePorts(demand, 10, false, rotation);
    light.updatePorts(demand, 10.1, false, rotation);
    demand.torque.z = 0;
    light.updatePorts(demand, 10.12, false, rotation);
    const gas = valve?.gas;
    expect(gas).toBeGreaterThan(0);
    light.updatePorts(demand, 10.12, false, rotation);
    expect(valve?.gas).toBe(gas);
    rotation.setFromAxisAngle(new RenderVector(0, 0, 1), 0.3);
    light.updatePorts(demand, 10.18, false, rotation);
    mesh.update(rotation, 10);
    const [rim, cloud] = mesh.group.children;
    if (!(cloud instanceof InstancedMesh)) throw new Error('Missing gas');
    const matrix = new Matrix4();
    cloud.getMatrixAt(0, matrix);
    expect(
      new RenderVector()
        .setFromMatrixPosition(matrix)
        .applyQuaternion(rotation)
        .distanceTo(testPort.position),
    ).toBeLessThan(1e-6);
    expect(valve?.heat).toBeGreaterThan(valve?.pressure ?? 1);
    expect(valve?.gas).toBeLessThan(gas ?? 0);
    mesh.update(rotation, 60);
    expect(rim?.visible).toBe(false);
    expect(cloud.visible).toBe(true);
    mesh.update(rotation, 101);
    expect(cloud.visible).toBe(false);
    demand.revision++;
    light.updatePorts(demand, 10.18, false, rotation);
    expect(valve?.heat).toBe(0);
    expect(light.jets.emitting).toBe(false);
    demand.torque.z = -1;
    light.updatePorts(demand, 10.2, false, rotation);
    expect(light.jets.emitting).toBe(true);
    demand.inactive = true;
    light.updatePorts(demand, 0, false, rotation);
    expect(light.jets.emitting).toBe(false);
    expect(light.rcs.value[3]).toBe(0);
    mesh.dispose();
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
    const id = models.find((id) => SHIP_MODELS[id].asset === entry.id);
    if (!id) throw new Error(entry.id);
    const lights = new EngineLighting([], ports, [], fittedThrusters(id, false));
    const assembly = createThrusterMeshes(lights.jets);
    const mounts = assembly.group.children[0];
    if (!(mounts instanceof InstancedMesh)) throw new Error(entry.id);
    expect(mounts.count).toBe(ports.length);
    const matrix = new Matrix4();
    for (const [index, port] of ports.entries()) {
      mounts.getMatrixAt(index, matrix);
      expect(
        new RenderVector().setFromMatrixPosition(matrix).distanceTo(port.position),
      ).toBeLessThan(1e-5);
      expect(new RenderVector(0, 0, 1).transformDirection(matrix).dot(port.exhaust)).toBeCloseTo(1);
    }
    assembly.dispose();
    for (const axis of ['x', 'y', 'z'] as const) {
      for (const sign of [-1, 1]) {
        demand.torque[axis] = sign;
        lights.updatePorts(demand, 1, true);
        const net = new RenderVector();
        const moment = new RenderVector();
        for (const [index, port] of ports.entries()) {
          const power = portPower(port, demand);
          expect(lights.jets.valves[index]?.pressure).toBe(power);
          expect(lights.rcs.value[index * 4 + 3]).toBeCloseTo(power * lights.jets.intensity);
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
    expect(ports.filter((port) => portPower(port, demand) > 0)).toHaveLength(2);
    demand.force.z = -1;
    expect(ports.every((port) => portPower(port, demand) === 0)).toBe(true);
  });
});
