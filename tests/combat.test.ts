import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { combatTurnSpeed } from '@/engine/combat/combatGuidance';
import type { CombatShip, Obstacle, ShipConfig } from '@/engine/combat/combatTypes';
import { FIGHTER_TACTICS } from '@/engine/combat/config';
import { impactDamage, ShipHealth } from '@/engine/combat/damage';
import { ShipAi } from '@/engine/combat/ShipAi';
import { leadTime } from '@/engine/combat/targeting';
import { collides, SphereSolver, sweepSphere } from '@/engine/physics/spheres';
import { driveRate } from '@/engine/simulation/continuousDrive';
import { FixedStepLoop } from '@/engine/simulation/FixedStepLoop';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { AI_CONFIG, ENEMY_SHIP, PLAYER_SHIP, PRACTICE_TARGET } from '@/features/combat/config';

const dt = 1 / 120;
const idle = { flight: createFlightInput(), fire: false };
function world(config = PLAYER_SHIP) {
  return new CombatSimulation(config, AI_CONFIG);
}
function obstacle(position: Vector3, radius = 20): Obstacle {
  return {
    id: 'rock',
    kind: 'asteroid',
    layer: 2,
    mask: 5,
    inverseMass: 0,
    radius,
    position,
    previous: position.clone(),
    velocity: new Vector3(),
  };
}
function ticks(simulation: CombatSimulation, seconds: number, fire = false) {
  for (let i = 0; i < seconds * 120; i++) simulation.step({ ...idle, fire }, dt);
}
function target(
  simulation: CombatSimulation,
  position = new Vector3(0, 0, -260),
  config = PRACTICE_TARGET,
) {
  const ship = simulation.spawn(config, position, new Quaternion(), true);
  if (!ship) throw new Error('Expected a target');
  return ship;
}

describe('damage and regeneration', () => {
  it('absorbs shield damage, spills to hull, clamps death, and never revives wrecks', () => {
    const health = new ShipHealth(PLAYER_SHIP.defense);
    health.damage(40);
    expect(health.shields).toBe(60);
    expect(health.hull).toBe(100);
    health.damage(80);
    expect(health.shields).toBe(0);
    expect(health.hull).toBe(80);
    health.damage(1000);
    health.step(100);
    expect(health.hull).toBe(0);
    expect(health.shields).toBe(0);
    expect(health.damage(10)).toBe(false);
  });
  it('regenerates only the time after the delay and restarts the delay on a hit', () => {
    const health = new ShipHealth(PLAYER_SHIP.defense);
    health.damage(60);
    health.step(3.9);
    expect(health.shields).toBe(40);
    health.step(0.3);
    expect(health.shields).toBeCloseTo(42);
    health.damage(1);
    health.step(3.9);
    expect(health.shields).toBeCloseTo(41);
    health.step(100);
    expect(health.shields).toBe(100);
    expect(health.hull).toBe(100);
  });
  it('protects fresh respawns and rejects invalid damage', () => {
    const health = new ShipHealth(PLAYER_SHIP.defense);
    health.invulnerability = 3;
    expect(health.damage(100)).toBe(false);
    health.step(3);
    expect(health.damage(100)).toBe(true);
    for (const value of [NaN, Infinity, -1, 0]) expect(health.damage(value)).toBe(false);
  });
});

describe('continuous sphere collision', () => {
  it('finds a high-speed entry even if both segment endpoints are outside', () => {
    expect(sweepSphere(-100, 0, 0, 200, 0, 0, 5)).toBeCloseTo(0.475);
    expect(sweepSphere(-100, 6, 0, 200, 0, 0, 5)).toBeNull();
    expect(sweepSphere(5, 0, 0, 10, 0, 0, 5)).toBeNull();
    expect(sweepSphere(5, 0, 0, -10, 0, 0, 5)).toBe(0);
  });
  it('exchanges mass-weighted impulses, separates overlap, and dissipates energy', () => {
    const a = {
      id: 'a',
      position: new Vector3(-10, 0, 0),
      velocity: new Vector3(2000, 0, 0),
      radius: 2,
      inverseMass: 0.1,
      layer: 1,
      mask: 7,
    };
    const b = {
      id: 'b',
      position: new Vector3(10, 0, 0),
      velocity: new Vector3(-1000, 0, 0),
      radius: 2,
      inverseMass: 0.05,
      layer: 1,
      mask: 7,
    };
    const momentum = a.velocity.x * 10 + b.velocity.x * 20;
    const energy = a.velocity.lengthSq() * 10 + b.velocity.lengthSq() * 20;
    let contacts = 0;
    new SphereSolver().solve([a, b], dt, () => contacts++);
    expect(contacts).toBe(1);
    expect(a.position.distanceTo(b.position)).toBeGreaterThanOrEqual(4);
    expect(a.velocity.x * 10 + b.velocity.x * 20).toBeCloseTo(momentum);
    expect(a.velocity.lengthSq() * 10 + b.velocity.lengthSq() * 20).toBeLessThan(energy);
    a.position.copy(b.position);
    new SphereSolver().solve([a, b], dt, () => {});
    expect(a.position.distanceTo(b.position)).toBeGreaterThanOrEqual(4);
  });
  it('blocks a ship crossing an asteroid at 12 km/s and applies impact damage', () => {
    const config: ShipConfig = {
      ...PLAYER_SHIP,
      flight: { ...PLAYER_SHIP.flight, maxSpeed: 12000, boostMaxSpeed: 12000 },
    };
    const simulation = world(config);
    simulation.player.controller.relocate(new Vector3(0, 0, 100), new Quaternion(), 12000);
    simulation.obstacles.push(obstacle(new Vector3()));
    simulation.step(idle, dt);
    expect(simulation.player.position.z).toBeGreaterThanOrEqual(25);
    expect(simulation.player.velocity.z).toBeGreaterThanOrEqual(0);
    expect(simulation.player.health.destroyed).toBe(true);
    expect(impactDamage(10, 12)).toBe(0);
    expect(impactDamage(100, 12)).toBeGreaterThan(0);
  });
  it('handles moving moon boundaries and large logical coordinates without render-origin input', () => {
    const center = new Vector3(1e10, 1e10, 1e10);
    const ship = {
      id: 'ship',
      position: center.clone().add(new Vector3(10005, 0, 0)),
      velocity: new Vector3(),
      radius: 5,
      inverseMass: 1 / 12,
      layer: 1,
      mask: 7,
    };
    const moon = {
      id: 'moon',
      position: center.clone(),
      velocity: new Vector3(100, 0, 0),
      radius: 10000,
      inverseMass: 0,
      layer: 2,
      mask: 5,
    };
    new SphereSolver().solve([ship, moon], dt, () => {});
    expect(ship.position.distanceTo(moon.position)).toBeGreaterThanOrEqual(10005 - 1e-4);
    expect(ship.velocity.x).toBeGreaterThan(0);
  });
  it('separates collision masks', () => {
    expect(collides(4, 2, 1, 4)).toBe(false);
    expect(collides(4, 3, 1, 4)).toBe(true);
  });
});

describe('lasers and entity lifetime', () => {
  it('enforces cooldowns and expires every missed shot after releasing fire', () => {
    const simulation = world();
    ticks(simulation, 1, true);
    expect(simulation.projectiles).toHaveLength(15);
    ticks(simulation, 2.1);
    expect(simulation.projectiles).toHaveLength(0);
    expect(simulation.effects).toHaveLength(0);
  });
  it('sweeps fast lasers through targets, reports kills and removes destroyed NPCs and target locks', () => {
    const simulation = world({ ...PLAYER_SHIP, laser: { ...PLAYER_SHIP.laser, speed: 100000 } });
    const ship = target(simulation);
    simulation.targetId = ship.id;
    ticks(simulation, 1.2, true);
    expect(ship.health.destroyed).toBe(true);
    expect(simulation.kills).toBe(1);
    expect(simulation.ships.size).toBe(1);
    expect(simulation.targetId).toBeNull();
    expect(simulation.effects.some((effect) => effect.kind === 'explosion')).toBe(true);
    ticks(simulation, 4);
    expect(simulation.projectiles).toHaveLength(0);
    expect(simulation.effects).toHaveLength(0);
  });
  it('hits the nearest obstruction and blocks projectiles before a target', () => {
    const simulation = world();
    const ship = target(simulation);
    simulation.obstacles.push(obstacle(new Vector3(0, 0, -100)));
    ticks(simulation, 2, true);
    expect(ship.health.shields).toBe(PRACTICE_TARGET.defense.shields);
    expect(ship.health.hull).toBe(PRACTICE_TARGET.defense.hull);
    expect(simulation.effects.some((effect) => effect.kind === 'impact')).toBe(true);
  });
  it('uses relative motion to hit a ship crossing a projectile between ticks', () => {
    const simulation = world();
    const config: ShipConfig = {
      ...PRACTICE_TARGET,
      flight: { ...PRACTICE_TARGET.flight, maxSpeed: 9000, boostMaxSpeed: 9000 },
    };
    const ship = target(simulation, new Vector3(-30, 0, -100), config);
    ship.controller.relocate(
      ship.position,
      new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2),
      7200,
    );
    simulation.projectiles.push({
      id: 1,
      kind: 'gun',
      owner: 'player',
      team: 'player',
      position: new Vector3(0, 0, -130),
      previous: new Vector3(0, 0, -130),
      velocity: new Vector3(0, 0, 7200),
      damage: 40,
      radius: 0.6,
      speed: 7200,
      range: 7200,
      life: 1,
    });
    simulation.step(idle, dt);
    expect(ship.health.shields).toBe(0);
    expect(ship.health.hull).toBe(40);
    expect(simulation.projectiles).toHaveLength(0);
  });
  it('helps only a selected target within the small forward aim cone', () => {
    for (const [offset, expectedKill] of [
      [10, true],
      [80, false],
    ] as const) {
      const simulation = world();
      const ship = target(simulation, new Vector3(offset, 0, -260));
      simulation.targetId = ship.id;
      ticks(simulation, 2.2, true);
      expect(ship.health.destroyed).toBe(expectedKill);
    }
  });

  it('cycles only nearby live hostiles and clears all encounter state on respawn', () => {
    const simulation = world();
    const first = target(simulation),
      second = target(simulation, new Vector3(100, 0, -260));
    target(simulation, new Vector3(5000, 0, 0));
    simulation.cycleTarget();
    expect(simulation.targetId).toBe(first.id);
    simulation.cycleTarget();
    expect(simulation.targetId).toBe(second.id);
    simulation.cycleTarget();
    expect(simulation.targetId).toBe(first.id);
    ticks(simulation, 0.2, true);
    simulation.damage(simulation.player, 250);
    simulation.respawn();
    expect(simulation.ships.size).toBe(1);
    expect(simulation.projectiles).toHaveLength(0);
    expect(simulation.effects).toHaveLength(0);
    expect(simulation.targetId).toBeNull();
    expect(simulation.player.health.hull).toBe(100);
    expect(simulation.player.health.invulnerability).toBe(3);
  });
  it('calculates an intercept from relative velocity', () => {
    const position = new Vector3(0, 0, -1000),
      velocity = new Vector3(100, 0, 0);
    const time = leadTime(position, velocity, 1000, 2);
    expect(position.clone().addScaledVector(velocity, time).length()).toBeCloseTo(time * 1000);
    expect(leadTime(position, new Vector3(0, 0, -2000), 1000, 2)).toBe(0);
  });
});

describe('AI commands and fixed-step replay', () => {
  it('holds decisions until reaction time, retreats on critical hull damage and stops destroyed ships', () => {
    const simulation = world(),
      ai = new ShipAi();
    const ship = simulation.spawn(ENEMY_SHIP, new Vector3(0, 0, 500), new Quaternion());
    if (!ship) throw new Error('Expected hostile');
    ai.step(ship, simulation.player, [], AI_CONFIG, dt);
    expect(ship.aiState).toBe('attack');
    simulation.player.position.set(0, 0, -1800);
    ai.step(ship, simulation.player, [], AI_CONFIG, dt);
    expect(ship.aiState).toBe('attack');
    for (let tick = 0; tick < 18; tick++) ai.step(ship, simulation.player, [], AI_CONFIG, dt);
    expect(ship.aiState).toBe('patrol');
    ship.health.shields = 0;
    simulation.damage(ship, 45);
    ship.aiReaction = 0;
    ai.step(ship, simulation.player, [], AI_CONFIG, dt);
    expect(ship.aiState).toBe('retreat');
    expect(ship.command.fire).toBe(false);
    expect(ship.command.flight.guidedVelocity).toBe(ship.guidanceVelocity);
    expect(
      ship.guidanceVelocity.dot(simulation.player.position.clone().sub(ship.position)),
    ).toBeLessThan(0);
    simulation.damage(ship, 100);
    ai.step(ship, simulation.player, [], AI_CONFIG, dt);
    expect(ship.aiState).toBe('destroyed');
    expect(ship.command.fire).toBe(false);
    expect(ship.command.flight.guidedVelocity).toBeUndefined();
  });

  it('uses seeded aim error and bounded acceleration/rotation through the shared flight controller', () => {
    function replay() {
      const simulation = world();
      const ship = simulation.spawn(ENEMY_SHIP, new Vector3(50, 20, -700), new Quaternion());
      if (!ship) throw new Error('Expected hostile');
      const commands: number[][] = [];
      for (let tick = 0; tick < 120; tick++) {
        const orientation = ship.orientation.clone(),
          velocity = ship.velocity.clone();
        simulation.step(idle, dt);
        expect(orientation.angleTo(ship.orientation)).toBeLessThanOrEqual(
          Math.hypot(...ENEMY_SHIP.flight.maxAngularSpeed) * dt + 1e-7,
        );
        const speed = velocity.length();
        const limit = Math.max(
          ship.controller.turnAcceleration(speed),
          driveRate(speed, false) * ship.controller.accelerationScale,
          driveRate(speed, true) * ship.controller.brakingScale,
        );
        expect(ship.velocity.distanceTo(velocity)).toBeLessThanOrEqual(limit * dt + 1e-7);
        expect(ship.velocity.length()).toBeLessThanOrEqual(ship.controller.travelMaxSpeed);
        commands.push([
          ship.command.flight.pitch,
          ship.command.flight.yaw,
          Number(ship.command.fire),
        ]);
      }
      return commands;
    }
    expect(replay()).toEqual(replay());
  });
  it('patrols, detects, pursues, attacks, evades, disengages and returns home without changing poses', () => {
    const simulation = world(),
      ai = new ShipAi();
    const ship = simulation.spawn(
      ENEMY_SHIP,
      new Vector3(0, 0, -4000),
      new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI),
    ) as CombatShip;
    const update = (distance: number) => {
      simulation.player.position.copy(ship.position).add(new Vector3(0, 0, distance));
      ship.aiReaction = 0;
      const pose = ship.position.clone();
      ai.step(ship, simulation.player, [], AI_CONFIG, dt);
      expect(ship.position.equals(pose)).toBe(true);
    };
    update(2000);
    expect(ship.aiState).toBe('patrol');
    update(1200);
    expect(ship.aiState).toBe('pursue');
    update(500);
    expect(ship.aiState).toBe('attack');
    expect(ship.command.fire).toBe(true);
    update(60);
    expect(ship.aiState).toBe('evade');
    expect(ship.command.fire).toBe(false);
    ship.aiElapsed = 3;
    update(500);
    expect(ship.aiState).toBe('attack');
    update(3000);
    expect(ship.aiState).toBe('disengage');
    update(2000);
    expect(ship.aiState).toBe('patrol');
  });
  it('returns fleeing ships and lets a returning patrol intercept a new approach near home', () => {
    const simulation = world();
    const ai = new ShipAi();
    const ship = simulation.spawn(ENEMY_SHIP, new Vector3(), new Quaternion());
    if (!ship) throw new Error('Expected hostile');
    const decide = (x: number) => {
      ship.position.x = x;
      simulation.player.position.set(x, 0, -500);
      ship.aiReaction = 0;
      ai.step(ship, simulation.player, [], AI_CONFIG, dt);
      return ship.aiState;
    };
    ship.health.hull = 1;
    expect(decide(100)).toBe('retreat');
    expect(decide(3000)).toBe('disengage');
    ship.health.hull = 55;
    expect(decide(2000)).toBe('disengage');
    expect(decide(320)).toBe('attack');
  });

  it('enemies fly within configured limits, fire, and can kill the player', () => {
    const simulation = world();
    for (let i = 0; i < 5; i++)
      simulation.spawn(
        ENEMY_SHIP,
        new Vector3((i - 2) * 140, (i % 2) * 100, -600),
        new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI),
      );
    let fired = false;
    for (let tick = 0; tick < 120 * 90 && !simulation.player.health.destroyed; tick++) {
      simulation.step(idle, dt);
      if (simulation.projectiles.length) fired = true;
      for (const ship of simulation.ships.values()) {
        expect(ship.position.toArray().every(Number.isFinite)).toBe(true);
        if (ship.team === 'hostile') {
          expect(ship.controller.transit).toBe(true);
          expect(ship.velocity.length()).toBeLessThanOrEqual(ship.controller.travelMaxSpeed);
          expect(ship.guidanceVelocity.length()).toBeLessThanOrEqual(
            FIGHTER_TACTICS.pursuit * combatTurnSpeed(ship.controller) + 1e-7,
          );
        }
      }
    }
    expect(fired).toBe(true);
    expect(simulation.player.health.destroyed).toBe(true);
  });
  it('replays the same commands at 30/60/144 FPS with identical simulation results', () => {
    function replay(fps: number) {
      const simulation = world();
      target(simulation);
      const clock = new FixedStepLoop(dt, 0.1, 12);
      const command = {
        flight: { ...createFlightInput(), throttle: 1, yaw: 0.3, strafe: 0.4 },
        fire: true,
      };
      for (let frame = 0; frame < fps * 3; frame++)
        clock.advance(1 / fps, (step) => simulation.step(command, step));
      return [
        simulation.player.position.toArray(),
        simulation.player.orientation.toArray(),
        simulation.projectiles.length,
        simulation.kills,
      ];
    }
    expect(replay(30)).toEqual(replay(60));
    expect(replay(144)).toEqual(replay(60));
  });
  it('bounds projectiles, effects and ships through sustained ten-enemy encounters', () => {
    const simulation = world();
    simulation.player.health.invulnerability = 1000;
    for (let i = 0; i < 15; i++)
      simulation.spawn(ENEMY_SHIP, new Vector3((i - 5) * 100, 100, -700), new Quaternion());
    expect(simulation.ships.size).toBe(11);
    for (let i = 0; i < 120 * 30; i++) simulation.step({ ...idle, fire: true }, dt);
    expect(simulation.projectiles.length).toBeLessThanOrEqual(192);
    expect(simulation.effects.length).toBeLessThanOrEqual(96);
    ticks(simulation, 4);
    simulation.clearEncounter();
    expect(simulation.ships.size).toBe(1);
    expect(simulation.projectiles).toHaveLength(0);
    expect(simulation.obstacles).toHaveLength(0);
    expect(simulation.effects).toHaveLength(0);
  });
});

describe('targeting and serializable gameplay events', () => {
  it('rejects stale ship objects after a slot ID is reused', () => {
    const simulation = world(),
      old = target(simulation);
    simulation.clearEncounter();
    const replacement = simulation.spawn(
      PRACTICE_TARGET,
      old.position,
      old.orientation,
      true,
      old.id,
    );
    if (!replacement) throw new Error('Expected replacement');
    simulation.damage(old, 1000, 'player');
    expect(simulation.ships.get(old.id)).toBe(replacement);
    expect(replacement.health.shields).toBe(PRACTICE_TARGET.defense.shields);
    expect(simulation.kills).toBe(0);
    expect(simulation.events.filter((event) => event.kind === 'damage')).toHaveLength(0);
  });
  it('selects the nearest hostile ahead, ignores nearer rear/side contacts and clears explicitly', () => {
    const simulation = world();
    target(simulation, new Vector3(0, 0, 30));
    target(simulation, new Vector3(60, 0, 0));
    const ahead = target(simulation, new Vector3(10, 0, -200));
    target(simulation, new Vector3(0, 0, -400));
    target(simulation, new Vector3(0, 0, -4000));
    simulation.targetAhead();
    expect(simulation.targetId).toBe(ahead.id);
    simulation.clearTarget();
    expect(simulation.targetId).toBeNull();
    simulation.player.orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
    simulation.targetAhead();
    expect(simulation.ships.get(simulation.targetId ?? '')?.position.z).toBe(30);
    simulation.clearEncounter();
    simulation.targetAhead();
    expect(simulation.targetId).toBeNull();
  });

  it('hides impossible, expired and degenerate intercepts including a linear intercept beyond range', () => {
    const position = new Vector3(0, 0, -1000);
    expect(leadTime(position, new Vector3(1000, 0, 0), 1000, 1)).toBe(0);
    expect(leadTime(position, new Vector3(0, 0, 1000), 1000, 0.1)).toBe(0);
    expect(leadTime(position, new Vector3(0, 0, 1000), 1000, 1)).toBeCloseTo(0.5);
    expect(leadTime(position, new Vector3(), 0, 2)).toBe(0);
    expect(leadTime(new Vector3(), new Vector3(), 1000, 2)).toBe(0);
  });

  it('filters same-team and self hits for all weapons', () => {
    for (const weapon of [1, 2, 3, 4] as const) {
      const simulation = world();
      const owner = simulation.spawn(ENEMY_SHIP, new Vector3(0, 0, 200), new Quaternion());
      if (!owner) throw new Error('Expected hostile');
      const friend = target(simulation, new Vector3(0, 0, 100));
      owner.weapon = weapon;
      ticks(simulation, 1.3);
      expect(
        simulation.events.some((event) => event.kind === 'fired' && event.shipId === owner.id),
      ).toBe(true);
      expect(friend.health.hull).toBe(PRACTICE_TARGET.defense.hull);
      expect(friend.health.shields).toBe(PRACTICE_TARGET.defense.shields);
      expect(owner.health.hull).toBe(ENEMY_SHIP.defense.hull);
      expect(owner.health.shields).toBe(ENEMY_SHIP.defense.shields);
    }
  });

  it('emits attributed damage/destruction once and provides detached JSON snapshots', () => {
    const simulation = world(),
      ship = target(simulation);
    simulation.step({ ...idle, fire: true }, dt);
    ticks(simulation, 0.3);
    expect(
      simulation.events.some((event) => event.kind === 'fired' && event.shipId === 'player'),
    ).toBe(true);
    expect(
      simulation.events.some((event) => event.kind === 'impact' && event.targetId === ship.id),
    ).toBe(true);
    expect(
      simulation.events.some(
        (event) => event.kind === 'damage' && event.sourceId === 'player' && event.shields === 16,
      ),
    ).toBe(true);
    simulation.damage(ship, 1000, 'player');
    simulation.damage(ship, 1000, 'player');
    expect(
      simulation.events.filter((event) => event.kind === 'destroyed' && event.shipId === ship.id),
    ).toHaveLength(1);
    const snapshot = simulation.snapshot();
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
    const before = snapshot.ships[0]?.flight.position.slice();
    simulation.player.controller.relocate(new Vector3(999, 0, 0), new Quaternion());
    expect(snapshot.ships[0]?.flight.position).toEqual(before);
    snapshot.ships[0]?.config.laser.hardpoints.forEach((point) => {
      expect(Array.isArray(point)).toBe(true);
    });
    expect(snapshot.ships[0]?.config).not.toBe(PLAYER_SHIP);
    for (let index = 0; index < 200; index++) {
      simulation.player.health.shields = 100;
      simulation.damage(simulation.player, 1, ship.id);
    }
    expect(simulation.events.length).toBeLessThanOrEqual(128);
    simulation.clearEncounter();
    expect(simulation.events).toHaveLength(0);
  });
});
