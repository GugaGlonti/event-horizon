import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { CharacterController, dogs } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { stationRounds } from '@/engine/characters/residentRoutine';
import { WorkshopSelection } from '@/engine/characters/surveyWorkshop';
import { route } from '@/engine/stations/destination';
import { radioFrame, rime, rimeSite } from '@/engine/stations/rime';
import { portPose, traceStation } from '@/engine/stations/stationGeometry';
import { place } from '@/engine/stations/structureFrame';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { WalkingCamera } from '@/features/characters/walkingCamera';
import { RimeBuilder } from '@/features/stations/rimeBuilder';

describe('The listening post', () => {
  it('stops the follow camera outside the staff side while approaching the stairs', () => {
    const deck = new Concourse('rime', 'standard', 'pad-1');
    const camera = new WalkingCamera(deck);
    for (const z of [-79.6, -80.2, -80.9]) {
      const pilot = new CharacterController(deck, dogs['crew-pilot'], 3, z, 0);
      expect(pilot.canStand()).toBe(true);
      pilot.pose.orbit = Math.PI / 2;
      camera.track(pilot.pose, false, 1 / 60);
      expect(camera.eye.x).toBeLessThan(4);
    }
  });
  it('keeps both approaches clear at different rotational phases', () => {
    const system = SYSTEMS.find((s) => s.id === 'vesper');
    const facility = system?.stations?.find((s) => s.id === rime.id);
    if (!system || !facility) throw Error('Missing port');
    expect(facility.boxes.length).toBeLessThanOrEqual(512);
    expect(facility.services).toEqual(['repair', 'shields']);
    expect(facility.ports.map((p) => p.id)).toEqual(['pad-1', 'pad-2']);
    const world = new SystemRuntime(system);
    for (const t of [0, 51800, 985650]) {
      world.update(t);
      for (const [i, p] of facility.ports.entries()) {
        expect(p.position.slice(0, 2)).toEqual([rime.padX[i], 8]);
        expect(p.approach).toEqual([p.position[0], 180, p.position[2] + 380]);
        const { approach, overhead, position } = portPose(world, facility, p);
        expect(traceStation(world, approach, overhead, 5)).toBeNull();
        expect(traceStation(world, overhead, position, 5)).toBeNull();
      }
    }
  });
  it.each(['west', 'east'])('links the %s berth through the raised crossing', (gate) => {
    expect(route(rimeSite.graph, gate, 'relay')).toEqual([gate, 'hall', 'bridge', 'relay']);
  });
  for (const pad of ['pad-1', 'pad-2'] as const) {
    const site = new Concourse('rime', 'standard', pad);
    const offset = pad === 'pad-1' ? -50 : 50;
    it(`keeps the indoor routines clear from ${pad}`, () => {
      const lanes = stationRounds(site, true);
      expect(lanes).toHaveLength(2);
      for (const { start, end } of lanes)
        for (let i = 0; i <= 80; i++)
          for (const dz of [-1.36, 0, 1.36]) {
            const walker = new CharacterController(
              site,
              dogs['crew-pilot'],
              start.x + ((end.x - start.x) * i) / 80,
              start.z + dz,
            );
            expect(walker.canStand()).toBe(true);
          }
    });
    for (const [id, x, z] of [
      ['receiver', -0.36, -7.11],
      ['juniper', -0.73, -5.9],
      ['log', -0.36, -4.58],
      ['night-shift', -40.8, -77.7],
    ] as const) {
      it(`can select ${id} from ${pad}`, () => {
        const cafe = id === 'night-shift';
        const [u, , v] = cafe ? [x, 0, z] : place([x, 0, z], radioFrame);
        const orbit = cafe ? 0 : rime.turn - Math.PI / 2;
        const pilot = new CharacterController(site, dogs['crew-pilot'], u - offset, v, orbit);
        expect(pilot.canStand()).toBe(true);
        pilot.pose.orbit = orbit;
        expect(
          new WorkshopSelection().select(pilot.pose, site.obstacles, null, site.contacts)?.id,
        ).toBe(id);
      });
    }
  }
  it('releases merged solids and glazing when detail retires', () => {
    const b = new RimeBuilder();
    b.box('glass', 0, 1, 1, 4, 2, 0.1);
    b.box('brass', 0, 0, 1, 4, 0.2, 0.3);
    const model = b.build(true, { value: 1 }, { value: 0 });
    let disposed = 0;
    for (const item of model.group.children) {
      if (!(item instanceof Mesh) || Array.isArray(item.material)) throw Error('Unexpected mesh');
      item.geometry.addEventListener('dispose', () => disposed++);
      item.material.addEventListener('dispose', () => disposed++);
    }
    model.dispose();
    expect(disposed).toBe(4);
  });
});
