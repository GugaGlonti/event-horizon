import { afterEach, expect, it, vi } from 'vitest';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import { SHIP_MODELS, type ShipModelId } from '@/engine/fleet/definitions';
import {
  blankStation,
  type LandingRun,
  landingRun,
  landingSites,
  placeSpot,
} from '@/engine/realms/landingLab';
import { MAIN_REALM, resolveRealm, validateRealm } from '@/engine/realms/realmWorlds';
import { siteLights } from '@/engine/realms/structureSites';
import { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

const lab = resolveRealm('structure-lab', true);
if (!lab) throw Error('Missing lab');
const production = landingSites.filter((s) => s.station !== blankStation);
const studio = landingSites[0];
if (!studio) throw Error('Missing studio');
function spot(id: string, index: number) {
  const site = landingSites.find((s) => s.id === id);
  const port = site?.station.ports[index];
  if (!site || !port) throw Error('No spot');
  return { site, port };
}
it('exposes every real landing spot once and keeps each system and its approaches intact', () => {
  const hosts = MAIN_REALM.systems.flatMap((s) => s.stations ?? []);
  expect(new Set(production.map((s) => s.station))).toEqual(new Set(hosts));
  expect(new Set(landingSites.map((s) => s.id)).size).toBe(landingSites.length);
  expect(production.length).toBe(hosts.length);
  for (const site of production) {
    const before = JSON.stringify(site.station);
    for (const port of site.station.ports) {
      for (const light of siteLights) {
        const run = landingRun(lab, site, port, 'peregrine', 'Inspect', light);
        const system = run.realm.systems.find((s) => s.id === site.system.id);
        expect(system?.stations).toContain(run.station);
        expect(run.station.walkways).toBe(site.station.walkways);
        expect(run.station.boxes).toBe(site.station.boxes);
        expect(run.scenario.location).toMatchObject({ station: site.station.id, port: port.id });
        expect(walkingBerth(site.station.id, port.id, system)).toEqual(
          walkingBerth(site.station.id, port.id, site.system),
        );
      }
    }
    expect(JSON.stringify(site.station)).toBe(before);
  }
}, 15000);
it('validates disposable fleet choices and rejects invalid placement or Main', () => {
  const { site, port } = spot(studio.id, 0);
  const run = landingRun(lab, site, port, 'osprey', 'Approach', 'Day');
  validateRealm({ ...run.realm, scenarios: [run.scenario] });
  expect(() => landingRun(MAIN_REALM, site, port, 'osprey', 'Approach', 'Day')).toThrow();
  expect(() => placeSpot(port, [NaN, 0, 0], 90, port.approach)).toThrow();
  expect(() => placeSpot(port, port.position, 90, port.position)).toThrow();
  expect(() =>
    landingRun(lab, site, { ...port, clearance: [1, 1, 1] }, 'osprey', 'Inspect', 'Day'),
  ).toThrow(/clearance/);
  const bay = spot('orbital', 1);
  const moved = placeSpot(bay.port, [17, 0, 0], 90, bay.port.approach);
  const draft = landingRun(lab, bay.site, moved, 'osprey', 'Inspect', 'Day');
  expect(
    walkingBerth(
      draft.station.id,
      moved.id,
      draft.realm.systems.find((s) => s.id === bay.site.system.id),
    )?.key,
  ).toBe('bare');
  expect(draft.station.walkways).toBe(bay.site.station.walkways);
  expect(bay.site.station.ports[1]).toBe(bay.port);
});

let detach = () => {};
afterEach(() => {
  detach();
  vi.unstubAllGlobals();
});
function launch({ realm, scenario }: LandingRun) {
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal(
    'document',
    Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true }),
  );
  useFlightStore.setState(useFlightStore.getInitialState(), true);
  useCombatStore.setState(useCombatStore.getInitialState(), true);
  useExplorationStore.setState(useExplorationStore.getInitialState(), true);
  const session = new FlightSession(realm, scenario, scenario.systemId, scenario.time, true);
  detach = session.attach({ focus: vi.fn() } as unknown as HTMLElement);
  session.markReady();
  return session;
}
it.each(Object.keys(SHIP_MODELS) as ShipModelId[])(
  'parks %s at the empty spot with no kit or personnel',
  (model) => {
    const { site, port } = spot(studio.id, 0);
    const session = launch(landingRun(lab, site, port, model, 'Boarding', 'Day'));
    expect(session.combat.simulation.player.config.fit?.model).toBe(model);
    expect(session.visit?.station?.design).toBe('bare');
    expect(session.visit?.station?.contacts).toEqual([]);
    expect(session.controller.surface.phase).toBe('landed');
  },
);
it.each([
  ['orbital', 4],
  ['helios', 2],
  ['foundry', 1],
  ['eclipse', 2],
  [studio.id, 0],
] as const)(
  'lands at the selected %s spot, exits and reboards',
  (id, index) => {
    const { site, port } = spot(id, index);
    const run = landingRun(lab, site, port, 'osprey', 'Approach', 'Day');
    const session = launch(run);
    const { player, stations } = session.combat.simulation;
    expect(session.controller.surface.phase).toBe('flying');
    expect(stations?.request(player.id, site.station.id, port.id)).toBeNull();
    const landed = () => session.controller.surface.phase === 'landed';
    for (let i = 0; i < 1000 && !landed(); i++) session.advance(0.1);
    expect(landed()).toBe(true);
    const visit = session.visit;
    if (!visit) throw Error('Missing pilot');
    visit.rig = 'ready';
    for (const target of ['walking', 'seated']) {
      expect(session.requestAccess(), session.boardingBlocker).toBe(true);
      for (let i = 0; i < 100 && visit.access.mode !== target; i++) session.advance(0.1);
      expect(visit.access.mode).toBe(target);
      expect(stations?.leases.get(player.id)?.portId).toBe(port.id);
    }
  },
  30000,
);
