import { expect, it } from 'vitest';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { stationRounds } from '@/engine/characters/residentRoutine';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import { walkingDestinations } from '@/engine/characters/walkingRoutes';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { snapshotSchema } from '@/engine/network/protocol';
import { MAIN_REALM } from '@/engine/realms/realmWorlds';
import { SOLARA_STATION } from '@/engine/stations/stations';
import type { StationDefinition } from '@/engine/stations/stationTypes';
import { concoursePanels } from '@/features/characters/ConcourseScene';
import { RemoteFrame } from '@/features/multiplayer/remoteFrame';
import { boardingPanels } from '@/features/stations/BerthAccess';
import { berthMarkings } from '@/features/stations/berthMarkings';

const station: StationDefinition = {
  id: 'test-pier',
  name: 'Test pier',
  type: 'trading',
  position: [-124800, 0, 164000],
  orientation: [0, 0, 0, 1],
  boxes: [{ center: [0, -12, 0], size: [120, 6, 120], role: 'arm' }],
  services: [],
  ports: [
    {
      id: 'quay-north',
      name: 'North quay',
      kind: 'external',
      position: [0, 0, 0],
      orientation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      approach: [330, 0, 0],
    },
  ],
};
const original = MAIN_REALM.systems.find((s) => s.id === 'solara');
if (!original) throw Error('Missing Solara');
const system = {
  ...original,
  stations: [station, ...(original.stations ?? []).filter((s) => s.id !== SOLARA_STATION.id)],
};

it('requires no station model, guide, workshop or population to board any hull', () => {
  expect(berthMarkings(station)).toBeNull();
  expect(boardingPanels(station)).toEqual({ pieces: [], signs: [] });
  expect(walkingBerth(station.id, 'hangar-1', system)).toBeNull();
  const spot = walkingBerth(station.id, 'quay-north', system);
  if (!spot) throw Error('Missing landing spot');
  for (const hull of Object.values(boardingLayouts)) {
    const deck = new Concourse(spot.key, 'standard', spot.pad, false, hull, spot.site);
    expect(deck.berthName).toBe('North quay');
    expect(concoursePanels(deck)).toEqual([]);
    expect(deck.obstacles).toEqual(hull.hull);
    expect(deck.contacts).toEqual([]);
    expect(deck.residents).toEqual([]);
    expect(stationRounds(deck)).toEqual([]);
    expect(stationRounds(deck, true)).toEqual([]);
    expect(walkingDestinations(deck)).toEqual([]);
    const access = new ShipBoarding('ship', [], deck);
    for (const mode of ['walking', 'seated']) {
      expect(access.request(), hull.model).toBe(true);
      for (let i = 0; i < 960 && access.traversing; i++) access.tick(1 / 120, neutralWalk);
      expect(access.mode).toBe(mode);
    }
  }
});

it('renders only the chosen guide components and leaves the station layout unchanged', () => {
  const marked = { ...station, guidance: [{ portId: 'quay-north', marks: true }] };
  const paint = berthMarkings(marked);
  if (!paint) throw Error('Missing markings');
  try {
    const color = paint.geometry.getAttribute('color');
    const before = color.array.slice();
    paint.update(new Map([['test-pier/quay-north', 'pilot']]), 'pilot');
    expect(color.array).toEqual(before);
    paint.geometry.computeBoundingBox();
    expect(paint.geometry.boundingBox?.max.y).toEqual(paint.geometry.boundingBox?.min.y);
    expect(boardingPanels(marked)).toEqual(boardingPanels(station));
    expect(walkingBerth(station.id, 'quay-north', { ...system, stations: [marked] })).toEqual(
      walkingBerth(station.id, 'quay-north', system),
    );
  } finally {
    paint.geometry.dispose();
  }
});

it('keeps station architecture fixed when spots change and never attaches it by ID alone', () => {
  const [first] = SOLARA_STATION.ports;
  if (!first) throw Error('Missing hangar');
  const moved = { ...SOLARA_STATION, ports: [{ ...first, position: [0, 0, 0] as const }] };
  expect(boardingPanels(moved)).toEqual(boardingPanels(SOLARA_STATION));
  const spot = walkingBerth(moved.id, first.id, { ...system, stations: [moved] });
  expect(spot?.key).toBe('bare');
  const renamed = { ...SOLARA_STATION, ports: [{ ...first, id: 'new-name' }] };
  const same = walkingBerth(renamed.id, 'new-name', { ...system, stations: [renamed] });
  if (!same) throw Error('Missing renamed berth');
  const deck = new Concourse(same.key, 'standard', same.pad, false, undefined, same.site);
  expect(deck.mantaLifts).toBeDefined();
  expect(deck.id).toBe('solara-orbital/new-name');
});

it('keeps bare-spot movement, remote visibility, occupancy and return authoritative', () => {
  const world = new MultiplayerWorld(system.id, 'landing-test', 30, {
    ...MAIN_REALM,
    systems: [system],
  });
  const pilot = world.addPlayer('pilot', 'Pilot');
  const other = world.addPlayer('other', 'Observer');
  const stations = world.simulation.stations;
  if (!stations) throw Error('Missing authority');
  expect(stations.restorePadLanding(pilot.id, station.id, 'quay-north')).toBe(true);
  expect(world.pilotAction(pilot.id, { kind: 'pilot', op: 'exit' })).toBe(true);
  for (let i = 0; i < 240; i++) world.step();
  if (!pilot.walk) throw Error('Missing walk');
  const start = pilot.walk.location.clone();
  for (let seq = 1; seq <= 9; seq++) {
    expect(
      pilot.inputs.accept({
        ...neutralInput(seq),
        paused: false,
        walk: { ...neutralWalk, right: -1 },
      }),
    ).toBe(true);
    world.step();
  }
  expect(start.distanceTo(pilot.walk.location)).toBeGreaterThan(0.03);
  pilot.connected = false;
  for (let i = 0; i < 30; i++) world.step();
  expect(stations.restorePadLanding(other.id, station.id, 'quay-north')).toBe(false);
  pilot.connected = true;
  const snapshot = snapshotSchema.parse(world.snapshot(other.id, 1e10));
  const actor = snapshot.ships.find((s) => s.id === pilot.id)?.walk?.actor;
  if (!actor) throw Error('Missing remote actor');
  expect(actor.grounded).toBe(true);
  const remote = new RemoteFrame();
  expect(remote.set(world.system, actor)).toBe(true);
  expect(remote.worldPoint.distanceTo(pilot.walk.location)).toBeLessThan(1e-6);
  expect(world.pilotAction(pilot.id, { kind: 'pilot', op: 'board' })).toBe(true);
  for (let i = 0; i < 240; i++) world.step();
  expect(pilot.walk.access.mode).toBe('seated');
  expect(stations.occupancy.get('test-pier/quay-north')).toBe(pilot.id);
});
