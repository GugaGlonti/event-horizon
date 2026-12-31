import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { DeckCamera } from '@/engine/characters/deck';
import { Vector3 } from '@/engine/math/linear';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { MAIN_REALM } from '@/engine/realms/realmWorlds';
import { destination, instance, radial, route, snap } from '@/engine/stations/destination';
import {
  constructedStation,
  destinationAccess,
  lineOfSight,
  residentPassage,
} from '@/engine/stations/destinationAccess';
import { crossroads } from '@/engine/stations/interchange';
import { plan as doors } from '@/engine/stations/kits/doors';
import { plan as tram } from '@/engine/stations/kits/transit';
import { plan as vertical } from '@/engine/stations/kits/vertical';
import { portPose, traceStation } from '@/engine/stations/stationGeometry';
import { rotate } from '@/engine/stations/structureFrame';
import { kitPlan, tread } from '@/engine/stations/structureKit';
import { structureWalk } from '@/engine/stations/structureWalk';

describe('construction compiler', () => {
  it('closes a rotated loop with four directional rooms and detects ambiguous joins', () => {
    const a = instance('a', crossroads('A'), [12, 1, 7], 0.52);
    const b = snap(a, 'east', 'b', crossroads('B'), 'west');
    const c = snap(b, 'exit', 'c', crossroads('C'));
    const d = snap(c, 'west', 'd', crossroads('D'), 'east');
    const site = destination('loop', [a, b, c, d]);
    expect(site.graph.links).toHaveLength(4);
    expect(route(site.graph, 'a', 'd')).toEqual(['a', 'd']);
    expect(site.seams).toHaveLength(12);
    expect(() => destination('bad', [a, a])).toThrow();
    expect(() => destination('bad', [a, b, { ...b, key: 'other' }])).toThrow();
    const r = structureWalk(JSON.parse(JSON.stringify(site)));
    expect(r.pilot.canStand()).toBe(true);
    for (let i = 0; i < 360; i++) r.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
    const [dx, , dz] = rotate([0, 0, -12], a.turn);
    expect(r.pilot.pose.position.x).toBeCloseTo(a.x + dx + Math.sin(a.turn) * -4, 0);
    expect(r.pilot.pose.position.z).toBeCloseTo(a.z + dz + Math.cos(a.turn) * -4, 0);
  });
  it('places the entire landing route in the station frame and preserves hull limits', () => {
    const room = instance('pier', crossroads('Pier'), [10, 4, 8], Math.PI / 2);
    const spot = {
      id: 'one',
      name: 'Quay',
      clearance: [17, 7, 23],
      position: [1, 0, 0],
      orientation: [0, 0, 0, 1],
      approach: [0, 10, 20],
      departure: [0, 12, -30],
    } as const;
    room.plan.site = { masses: [], ports: [spot] };
    const [placed] = destination('quay', [room]).graph.ports;
    expect(placed?.clearance).toEqual(spot.clearance);
    expect(placed?.position).toEqual([10, 4, 7]);
    expect(placed?.approach).toEqual([30, 14, expect.closeTo(8)]);
    expect(placed?.departure).toEqual([-20, 16, expect.closeTo(8)]);
    room.plan.site.ports = [{ ...spot, clearance: [17, 0, 23] }];
    expect(() => destination('quay', [room])).toThrow('Invalid pad');
  });
  it('rejects ambiguous berth ids across independently named terminals', () => {
    const a = instance('west-hall', crossroads('A'));
    const b = snap(a, 'exit', 'west', crossroads('B'));
    const berth = {
      id: 'p1',
      clearance: [18, 12, 28],
      name: 'Pad',
      position: [0, 1.397, 0],
      approach: [0, 10, 20],
      orientation: [0, 0, 0, 1],
    } as const;
    a.plan.site = { masses: [], ports: [berth] };
    b.plan.site = { masses: [], ports: [{ ...berth, id: 'hall-p1' }] };
    expect(() => destination('apron', [a, b])).toThrow('duplicate key west-hall-p1');
  });
  it('closes eight pressurized sectors with oblique socket normals', () => {
    const arc = kitPlan('arc', 'Test arc', 8, 4, 16);
    arc.floor.push(tread(0, 0, -6, 8, 18));
    arc.site = {
      masses: [],
      openings: [
        { id: 'entry', at: [0, 0, 2], turn: -Math.PI / 8, span: 8, height: 4 },
        { id: 'exit', at: [0, 0, -14], turn: Math.PI + Math.PI / 8, span: 8, height: 4 },
      ],
    };
    const ring = radial('wheel', arc, 8);
    expect(ring.graph.links).toHaveLength(8);
    expect(route(ring.graph, 'arc-1', 'arc-8')).toHaveLength(2);
    expect(() => radial('wrong', arc, 7)).toThrow();
  });
  it('keeps repeated airlocks, contacts, reservations and pressure independent', () => {
    const a = instance('one', doors(), [0, 0, 0], 0.68);
    a.plan.anchors.push({ id: 'crew', kind: 'staff', at: [0, 0, 0], range: 1, label: 'Crew' });
    const b = snap(a, 'exit', 'two', structuredClone(a.plan));
    const site = destination('locks', [a, b]);
    const r = structureWalk(JSON.parse(JSON.stringify(site)));
    expect(r.services.reserve('one/crew', 'npc')).toBe(true);
    expect(r.services.reserve('two/crew', 'other')).toBe(true);
    const opened = new Set<string>();
    for (let i = 0; i < 2100; i++) {
      const d = r.nearby();
      const use = !!d?.mutex && !opened.has(d.key);
      if (use && d) opened.add(d.key);
      r.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120, use);
      if (opened.size === 4) break;
    }
    expect(opened.size).toBe(4);
  });
  it('supports a rotated ramp with an upper floor', () => {
    const a = instance('ramp', vertical(1), [3, 0, -8], Math.PI * 0.35);
    const b = snap(a, 'exit', 'lookout', crossroads('Sky'));
    const r = structureWalk(destination('tower', [a, b]));
    for (let i = 0; i < 670; i++) r.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
    expect(r.pilot.pose.position.y).toBeCloseTo(3.2);
    const camera = new DeckCamera(r.cameraDeck);
    expect(
      Number.isFinite(camera.follow(r.pilot.pose.position, new Vector3(1, 2, 2), 1 / 60).x),
    ).toBe(true);
  });
  it('carries a pilot on a rotated tram', () => {
    const site = destination('train', [instance('line', tram(1), [12, 2, -3], Math.PI / 2)]);
    const r = structureWalk(site);
    const before = r.pilot.pose.position.x;
    for (let i = 0; i < 390; i++) r.step(neutralWalk, 1 / 120, i === 0);
    expect(r.pilot.pose.position.x).toBeCloseTo(before - 14);
  });
  it('keeps resident clearance, sightlines and authored targets in the same frame', () => {
    const a = instance('pier', crossroads('Pier'));
    const r = structureWalk(destination('city', [a]));
    const eye = new Vector3(0, 1, -4);
    expect(residentPassage(r, new Vector3(0, 0, -4), new Vector3(2, 0, -4))).toBe(true);
    expect(lineOfSight(r.deck.obstacles, eye, new Vector3(0, 1, -12))).toBe(false);
    expect(lineOfSight(r.deck.obstacles, eye, new Vector3(2, 1, -4))).toBe(true);
  });
  it('binds a full scale three-pad station to actual flight sweeps, leases and boarding', () => {
    const p = kitPlan('test', 'Apron', 280, 30, 120);
    p.floor.push(tread(0, 0, -58, 280, 120));
    p.anchors.push({
      id: 'manifest',
      kind: 'use',
      label: 'Manifest',
      at: [3.35, 0, -29.4],
      range: 1.75,
      needs: ['power'],
    });
    p.site = {
      masses: [{ id: 'hangar', at: [0, 15, -97], size: [280, 30, 30] }],
      marks: [
        { id: 'job', kind: 'mission', at: [4, 0, -29] },
        { id: 'agent', kind: 'conversation', at: [4, 0, -29] },
        { id: 'view', kind: 'camera', at: [5, 1.8, -28] },
        { id: 'far', kind: 'mission', at: [25, 0, -29] },
      ],
      ports: [-100, 0, 100].map((x, i) => ({
        id: `p${i}`,
        clearance: [18, 12, 28],
        name: `Pad ${i}`,
        position: [x, 1.397, -28],
        approach: [x, 10, 220],
        orientation: [0, 0, 0, 1],
      })),
    };
    const site = destination('pilot-test', [instance('terminal', p, [0, 0, 0], 0.39)]);
    const station = constructedStation(site, {
      name: 'Pilot test',
      type: 'orbital',
      position: [500000, 740000, -400000],
      orientation: [0, 0, 0, 1],
      services: ['repair'],
    });
    const system = MAIN_REALM.systems.find((s) => s.id === 'solara');
    if (!system) throw Error('Missing system');
    const world = new MultiplayerWorld(system.id, 'construction', 30, {
      ...MAIN_REALM,
      systems: [
        {
          ...system,
          stations: [...(system.stations ?? []).filter((s) => s.id !== 'solara-orbital'), station],
        },
      ],
    });
    const pilot = world.addPlayer('pilot', 'Pilot'),
      other = world.addPlayer('guest', 'Guest');
    const sim = world.simulation.stations;
    if (!sim) throw Error('Missing stations');
    for (const port of station.ports) {
      const pose = portPose(world.system, station, port);
      expect(traceStation(world.system, pose.approach, pose.overhead, 5)).toBeNull();
      expect(traceStation(world.system, pose.overhead, pose.position, 5)).toBeNull();
    }
    const access = destinationAccess(site, sim);
    expect(access.request(pilot.id)).toBe(false);
    expect(sim.restorePadLanding(pilot.id, station.id, 'terminal-p1')).toBe(true);
    expect(sim.restorePadLanding(other.id, station.id, 'terminal-p1')).toBe(false);
    expect(access.request(pilot.id)).toBe(true);
    const v = access.visit(pilot.id);
    if (!v) throw Error('Missing visit');
    for (let i = 0; i < 960; i++) access.tick(pilot.id, 1 / 120, neutralWalk);
    expect(v.access.mode).toBe('walking');
    const walker = v.access.walker;
    if (!walker) throw Error('Missing walker');
    const height = walker.pose.position.y;
    access.tick(pilot.id, 1 / 120, { ...neutralWalk, jump: true });
    for (let i = 0; i < 30; i++) access.tick(pilot.id, 1 / 120, neutralWalk);
    expect(walker.pose.position.y).toBeGreaterThan(height + 0.35);
    expect(v.run.deck.sample?.(walker.pose.position.x, walker.pose.position.z)).toBeDefined();
    for (let i = 0; i < 150; i++) access.tick(pilot.id, 1 / 120, neutralWalk);
    expect(walker.grounded).toBe(true);
    expect(access.claim(other.id, 'terminal/manifest')).toBe(false);
    expect(access.claim(pilot.id, 'terminal/manifest')).toBe(true);
    expect(access.services.reserve('terminal/manifest', 'npc')).toBe(false);
    expect(access.focus(pilot.id, 'terminal/job')?.mark.kind).toBe('mission');
    expect(access.focus(pilot.id, 'terminal/agent')?.camera?.id).toBe('terminal/view');
    expect(access.focus(pilot.id, 'terminal/far')).toBeUndefined();
    expect(access.request(pilot.id)).toBe(true);
    for (let i = 0; i < 960; i++) access.tick(pilot.id, 1 / 120, neutralWalk);
    expect(v.access.mode).toBe('seated');
    expect(access.services.reserve('terminal/manifest', 'npc')).toBe(true);
    sim.remove(pilot.id);
    expect(access.visit(pilot.id)).toBeUndefined();
  });
});
