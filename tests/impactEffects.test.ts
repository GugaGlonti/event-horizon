import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import type { CombatEvent, ImpactWeapon, WeaponSlot } from '@/engine/combat/combatTypes';
import { IMPACT_WEAPONS } from '@/engine/combat/combatTypes';
import { AI_CONFIG, PRACTICE_TARGET } from '@/engine/combat/config';
import { deriveShip, factoryFit } from '@/engine/fleet/shipFit';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { snapshotSchema } from '@/engine/network/protocol';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { HullBreakup } from '@/features/combat/hullBreakup';
import { chipLimit, ImpactParticles, impactProfiles } from '@/features/combat/impactParticles';
import { weaponAtImpact } from '@/features/combat/impactState';
import { impactBudget, impactSignature } from '@/features/combat/weaponVisuals';
import { CockpitImpact } from '@/features/flight/cockpit/impact';

const idle = { flight: createFlightInput(), fire: false };
function arena(model: 'peregrine' | 'harrow' | 'bastion' = 'peregrine') {
  const sim = new CombatSimulation(deriveShip(factoryFit(model)), AI_CONFIG);
  sim.player.missiles = 1;
  sim.player.flak = 1;
  const victim = sim.spawn(
    { ...PRACTICE_TARGET, defense: { ...PRACTICE_TARGET.defense, hull: 500 } },
    new Vector3(0, 0, -170),
    new Quaternion(),
    true,
  );
  if (!victim) throw new Error('Failed to spawn');
  return { sim, victim };
}

describe('impact attribution', () => {
  for (const [model, slot, type] of [
    ['peregrine', 1, 'pulse'],
    ['harrow', 1, 'repeater'],
    ['bastion', 1, 'arc'],
    ['peregrine', 2, 'missile'],
    ['harrow', 3, 'rail'],
    ['bastion', 4, 'flak'],
  ] as const) {
    it(`keeps ${type} impacts tied to the launch through a weapon switch`, () => {
      const { sim, victim } = arena(model);
      const weapon: WeaponSlot = slot;
      for (let i = 0; i < (slot === 3 ? 96 : 1); i++)
        sim.step({ ...idle, fire: true, weapon }, 1 / 120);
      if (slot !== 3) {
        sim.player.configure(
          deriveShip(factoryFit(model === 'peregrine' ? 'harrow' : 'peregrine')),
        );
        sim.step({ ...idle, weapon: slot === 1 ? 2 : 1 }, 1 / 120);
      }
      for (let i = 0; i < 100; i++) sim.step(idle, 1 / 120);
      const event = sim.events.find((e) => e.kind === 'impact');
      if (event?.kind !== 'impact') throw new Error('Missing impact');
      expect(event.targetId).toBe(victim.id);
      expect(event.armament).toBe(type);
      if (!event.hullRay) throw new Error('Missing local ray');
      const [x, y, z, dx, dy, dz] = event.hullRay;
      expect(Math.hypot(dx, dy, dz)).toBeCloseTo(1);
      expect(x * dx + y * dy + z * dz).toBeLessThan(0);
      const copy = sim.snapshot().events.find((e) => e.id === event.id);
      if (copy?.kind !== 'impact') throw new Error('Missing snapshot');
      expect(copy.hullRay).toEqual(event.hullRay);
      expect(copy.hullRay).not.toBe(event.hullRay);
      expect(weaponAtImpact(event)).toBe(type);
    });
  }
  it('retains the battery identity without a live source', () => {
    const { sim, victim } = arena();
    sim.turret(sim.player, sim.player.position, victim, 12);
    for (let i = 0; i < 40; i++) sim.step(idle, 1 / 120);
    expect(sim.events.find((e) => e.kind === 'impact')).toMatchObject({
      armament: 'battery',
      targetId: victim.id,
    });
  });
  it('validates weapon identities on snapshots and still accepts earlier events', () => {
    const world = new MultiplayerWorld('solara');
    world.addPlayer('pilot', 'Pilot');
    const snapshot = world.snapshot('pilot', 6000);
    const impact: CombatEvent = {
      id: 1,
      time: 0,
      kind: 'impact',
      sourceId: 'pilot',
      targetId: null,
      shipId: 'pilot',
      position: [0, 0, -6],
    };
    snapshot.events.push(impact);
    for (const armament of IMPACT_WEAPONS)
      snapshot.events.push({
        ...impact,
        id: snapshot.events.length + 1,
        armament,
        hullRay: [1, 0, 2, 0, 0, -1],
      });
    const parsed = snapshotSchema.parse(snapshot);
    expect(parsed.events.at(-1)).toMatchObject({ hullRay: [1, 0, 2, 0, 0, -1] });
    expect(
      snapshotSchema.safeParse({ ...snapshot, events: [{ ...impact, hullRay: [1, 2] }] }).success,
    ).toBe(false);
    expect(parsed.events.slice(-7).map((e) => e.kind === 'impact' && e.armament)).toEqual([
      ...IMPACT_WEAPONS,
    ]);
    expect(
      snapshotSchema.safeParse({ ...snapshot, events: [{ ...impact, armament: 'unknown' }] })
        .success,
    ).toBe(false);
  });
});

describe('ship-local responses', () => {
  it('reflects port and starboard blows, bounds repeated hits and restores instrument brightness', () => {
    const seat = new CockpitImpact();
    const contact = (x: number): CombatEvent[] => [
      {
        id: 1,
        kind: 'impact',
        position: [x, 0, 0],
        time: 1,
        sourceId: 'other',
        shipId: 'other',
        targetId: 'mine',
      },
      {
        id: 2,
        kind: 'damage',
        position: [0, 0, 0],
        time: 1,
        shipId: 'mine',
        sourceId: 'other',
        hull: 15,
        shields: 30,
        shieldCollapsed: true,
      },
    ];
    seat.sample(contact(4), 1.04, 'mine', new Quaternion());
    const first = seat.lateral;
    expect(first).toBeLessThan(0);
    expect(seat.dim).toBeGreaterThan(0);
    seat.sample(contact(-4), 1.04, 'mine', new Quaternion());
    expect(seat.lateral).toBeCloseTo(-first);
    seat.sample([...contact(4), ...contact(4)], 1.04, 'mine', new Quaternion());
    expect(Math.abs(seat.lateral)).toBeLessThan(1);
    seat.sample(contact(4), 1.82, 'mine', new Quaternion());
    expect([seat.lateral, seat.vertical, seat.dim]).toEqual([0, 0, 0]);
  });
  it('partitions the whole mesh, including the last material on an oversized hull', () => {
    const root = new Group(),
      material = new MeshStandardMaterial();
    const left = new Mesh(new BoxGeometry(3, 1, 1, 48, 48, 48), material),
      right = new Mesh(new BoxGeometry(2, 1, 1), material);
    left.position.x = -6;
    right.position.x = 6;
    const hull = new Group();
    hull.name = 'LOD2';
    hull.add(left, right);
    root.add(hull);
    const wreck = new HullBreakup();
    wreck.capture(root, [0, 0, 0], 18, 3, false);
    expect(wreck.bounds.max.x).toBeGreaterThan(4);
    expect(wreck.bounds.min.x).toBeLessThan(-5);
    expect(wreck.count).toBeLessThanOrEqual(wreck.positions.length / 3);
    expect(wreck.count % 3).toBe(0);
    left.geometry.dispose();
    right.geometry.dispose();
    material.dispose();
  });
  it('propagates rupture from the struck side even when a rotated hull reuses a wreck slot', () => {
    const root = new Group(),
      hull = new Group();
    root.rotation.y = Math.PI / 2;
    root.add(hull);
    const geometry = new BoxGeometry(3, 1, 2),
      material = new MeshStandardMaterial();
    for (const x of [-4, 4]) {
      const wing = new Mesh(geometry, material);
      wing.position.x = x;
      hull.add(wing);
    }
    const wreck = new HullBreakup();
    for (const side of [-1, 1]) {
      wreck.capture(root, [0, 0, 90], side < 0 ? 1 : 18, 3, false, [0, 0, 90 - side * 8]);
      expect(wreck.rupture.x * side).toBeGreaterThan(0);
      const distances = wreck.blasts.map((point) => point.distanceTo(wreck.rupture));
      expect(distances[0]).toBe(0);
      expect(distances).toEqual([...distances].sort((a, b) => a - b));
      expect(distances[5]).toBeGreaterThan(4);
    }
    geometry.dispose();
    material.dispose();
  });
  it('keeps seven distinct effects finite and within the shared render budget under sustained fire', () => {
    const effects = new ImpactParticles(),
      mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), chipLimit);
    const p = new Vector3(),
      normal = new Vector3(0, 1, 0);
    const shapes = new Set<number>();
    const spray = (weapon: ImpactWeapon, i: number) =>
      effects.spray(
        mesh,
        p,
        normal,
        0.12,
        i,
        weapon,
        impactSignature(weapon, 'player').color,
        1,
        false,
      );
    for (const weapon of IMPACT_WEAPONS) {
      mesh.count = 0;
      effects.begin();
      spray(weapon, 7);
      shapes.add(effects.paths.count);
      expect(effects.paths.count).toBeGreaterThan(0);
      expect(mesh.count).toBe(impactProfiles[weapon].chips);
    }
    expect(shapes.size).toBe(7);
    for (let i = 0; i < 100; i++) spray('battery', i);
    expect(mesh.count).toBeLessThanOrEqual(chipLimit);
    expect(effects.paths.count).toBeLessThanOrEqual(impactBudget);
    expect(effects.paths.head.every(Number.isFinite)).toBe(true);
    effects.begin();
    expect(effects.paths.count + effects.plumeCount).toBe(0);
    mesh.geometry.dispose();
    mesh.material.dispose();
    mesh.dispose();
  });
});
