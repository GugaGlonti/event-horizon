import { afterEach, describe, expect, it, vi } from 'vitest';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { skyAt } from '@/engine/planetary/telemetry';
import { mantaViews } from '@/engine/realms/mantaViews';
import { MAIN_REALM, resolveRealm, validateRealm } from '@/engine/realms/realmWorlds';
import { areasFor } from '@/engine/realms/structureAreas';
import { siteLights, siteScenario, sites } from '@/engine/realms/structureSites';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { FlightSession } from '@/features/flight/FlightSession';
import { assemblies } from '@/features/structures/assemblies';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

const lab = resolveRealm('structure-lab', true);
if (!lab) throw Error('Missing lab');
it('opens the current station directly, with one selectable entry per site', () => {
  expect(new Set(sites.map((s) => s.id)).size).toBe(sites.length);
  expect(sites.find((s) => s.category === 'Space Stations')?.views[0]).toBe(mantaViews[0]);
  expect(sites.find((s) => s.id === 'orbital')?.views[0]?.name).toBe('Three-quarter');
});
it('lists every Main orbital station exactly once under Space Stations', () => {
  const expected = MAIN_REALM.systems.flatMap((system) =>
    (system.stations ?? []).filter((station) => station.type !== 'surface').map(({ id }) => id),
  );
  const listed = sites.filter((site) => site.category === 'Space Stations');
  expect(listed.map((site) => site.station.id).sort()).toEqual(expected.sort());
  for (const { station, system } of listed) {
    expect(lab.systems).toContain(system);
    expect(system.stations).toContain(station);
  }
});
it('uses the spaceport trunk for the short tour', () => {
  const plans = assemblies.map((a) => a.build().sections.map((s) => s.plan.id));
  expect(plans[0]).toEqual(['08', '07', '03', '01', '02']);
  expect(plans[2]?.slice(0, 5)).toEqual(plans[0]);
  expect(plans[1]).toHaveLength(9);
});
it('keeps inspection disposable and shares authored systems with Main', () => {
  expect(resolveRealm('structure-lab')).toBeUndefined();
  expect(lab.metadata).toMatchObject({ multiplayer: false, persistence: 'DISPOSABLE' });
  for (const s of lab.systems) expect(s).toBe(MAIN_REALM.systems.find((v) => v.id === s.id));
  for (const site of sites)
    for (const light of siteLights)
      validateRealm({
        ...lab,
        scenarios: [
          ...site.views.map((view) => siteScenario(site, view, light)),
          siteScenario(site, 'Flight', light),
        ],
      });
});
describe.each(sites)('$id', (site) => {
  let detach = () => {};
  afterEach(() => {
    detach();
    vi.unstubAllGlobals();
  });
  const { station, system } = site;
  const berth = station.ports[0];
  if (!berth) throw Error(`Missing berth at ${site.name}`);
  it('uses the actual local sun for surface lighting', () => {
    const a = station.surfaceAnchor;
    if (!a) return;
    const body = system.bodies.find((b) => b.id === station.parentId);
    if (!body) throw Error('missing destination');
    const altitude = (time: number) =>
      skyAt(new SystemRuntime(system, time), body, surfaceDirection(a.latitude, a.longitude))
        .solarElevation;
    expect(altitude(site.times.Day)).toBeGreaterThan(15);
    expect(Math.abs(altitude(site.times.Twilight))).toBeLessThan(7);
    expect(altitude(site.times.Night)).toBeLessThan(-10);
  });
  const urbanViews = areasFor(site).flatMap((a) => (a.street && !a.venue ? a.views : []));
  function launch(start: Parameters<typeof siteScenario>[1]) {
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true }),
    );
    vi.stubGlobal('HTMLElement', class {});
    useFlightStore.setState(useFlightStore.getInitialState(), true);
    useExplorationStore.setState(useExplorationStore.getInitialState(), true);
    useCombatStore.setState(useCombatStore.getInitialState(), true);
    const scenario = siteScenario(site, start, 'Emergency');
    const session = new FlightSession(lab, scenario, scenario.systemId, scenario.time, true);
    if (site.category === 'Space Stations') {
      const mainStation = MAIN_REALM.systems
        .find((s) => s.id === system.id)
        ?.stations?.find((s) => s.id === station.id);
      if (!mainStation) throw Error('Missing production station');
      expect(session.renderWorld.definition.stations?.find((s) => s.id === station.id)).toBe(
        mainStation,
      );
    }
    detach = session.attach({ focus: vi.fn() } as unknown as HTMLElement);
    session.markReady();
    return session;
  }
  function press(code: string) {
    window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code }));
    window.dispatchEvent(Object.assign(new Event('keyup'), { code }));
  }
  it('flies the disposable Peregrine out of its leased berth with the ship keyboard', () => {
    const session = launch('Flight');
    const leases = session.combat.simulation.stations?.leases;
    expect(leases?.get('player')?.portId).toBe(berth.id);
    expect(session.visit?.access.mode).toBe('seated');
    expect(session.combat.simulation.player.config.fit?.model).toBe('peregrine');
    press('Tab');
    session.advance(0.1);
    expect(session.controller.surface.phase).toBe('taking-off');
    expect(leases?.has('player')).toBe(true);
    for (let i = 0; i < 50; i++) session.advance(0.1);
    expect(session.controller.surface.phase).toBe('flying');
    expect(leases?.has('player')).toBe(false);
    press('KeyC');
    expect(useFlightStore.getState().cameraMode).toBe('cockpit');
    window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW' }));
    for (let i = 0; i < 10; i++) session.advance(0.1);
    expect(session.controller.getTelemetry().selectedThrottle).toBeGreaterThan(0);
    expect(session.fleet.offlineLook).toBeUndefined();
  });
  it('keeps ship camera controls disabled for inspection bookmarks', () => {
    const view = site.views[0];
    if (!view) throw Error('Missing overview');
    launch(view);
    press('KeyC');
    expect(useFlightStore.getState().cameraMode).toBe('chase');
  });
  it.each([...site.views, ...urbanViews])('leases and restores $name', (bookmark) => {
    const session = launch(bookmark);
    const visit = session.visit;
    if (!visit) throw Error('missing visit');
    visit.rig = 'ready';
    session.advance(0.1);
    expect(session.combat.simulation.stations?.leases.get('player')?.portId).toBe(berth.id);
    expect(session.fleet.offlineLook).toBeUndefined();
    if (visit.station?.surface) {
      expect(visit.station.wing?.emergency()).toBe(true);
      expect(visit.outdoors).toBeTruthy();
    }
    if ('anchor' in bookmark) {
      expect(visit.access.mode, visit.message).toBe('walking');
      expect(visit.access.walker?.grounded).toBe(true);
      if (urbanViews.includes(bookmark)) {
        expect(visit.outdoors?.roaming).toBe(true);
        return;
      }
      expect(visit.access.walker?.pose.position.x).toBeCloseTo(bookmark.anchor.x, 1);
      expect(
        Number((visit.access.walker?.pose.position.y ?? 0) > (site.id === 'foundry' ? 3 : 6)),
      ).toBe(bookmark.level);
    } else expect(visit.access.away).toBe(false);
  });
});
