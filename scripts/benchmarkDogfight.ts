import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { CombatEvent } from '@/engine/combat/combatTypes';
import { WeaponSight } from '@/engine/combat/targeting';
import type { ShipModelId } from '@/engine/fleet/definitions';
import { createFleet } from '@/engine/fleet/fleetOperations';
import { activeShip, deriveShip, fitStats } from '@/engine/fleet/shipFit';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { Prediction } from '@/engine/network/Prediction';
import { type NetworkInput, snapshotSchema, type WorldSnapshot } from '@/engine/network/protocol';
import { factoryPayload } from '@/engine/realms/realmWorlds';
import { FlightController } from '@/engine/simulation/FlightController';

const drills = ['pursuit', 'strafe', 'crossing', 'escape', 'break', 'exposure'] as const;
type Drill = (typeof drills)[number];

// Identical open-loop inputs let us distinguish changes to weapons and handling
// from changes in pilot judgement. No hits or damage are predicted.
function command(drill: Drill, seq: number, time: number, subject: boolean) {
  const input = {
    ...neutralInput(seq),
    targetId: subject ? 'reference' : 'subject',
    paused: false,
  };
  input.flight.throttleAdjust = 0;
  if (subject) {
    if ((drill === 'pursuit' && time < 1.25) || drill === 'escape') input.flight.throttleAdjust = 1;
    if (drill === 'strafe') input.flight.strafe = time < 0.6 ? 1 : time < 1.2 ? -1 : 0;
    if (drill === 'escape' && time > 0.3) input.flight.strafe = 1;
    if (drill === 'break' && time >= 2.5 && time < 4) {
      input.flight.yaw = 1;
      input.flight.strafe = 1;
    }
    input.fire =
      drill === 'crossing'
        ? time >= 0.7 && time < 1.8
        : (drill === 'pursuit' || drill === 'strafe') && time < 0.7;
  } else input.fire = drill === 'escape' || drill === 'break' || drill === 'exposure';
  return input;
}

function run(model: ShipModelId, cargo: number, drill: Drill, delay: number) {
  const world = new MultiplayerWorld('solara');
  const rate = world.tickRate;
  const ticks = rate * (drill === 'exposure' ? 24 : drill === 'break' ? 10 : 4);
  const sight = new WeaponSight();
  const origin = new Vector3(12_000_000, 10_000_000, 12_000_000);
  const fleeing = drill === 'escape' || drill === 'break' || drill === 'exposure';
  function client(subject: boolean) {
    const id = subject ? 'subject' : 'reference';
    const fleet = createFleet(randomUUID, subject ? model : 'peregrine');
    if (subject) activeShip(fleet).cargo = cargo;
    const pilot = world.addPlayer(id, id, undefined, undefined, fleet);
    const { ship } = pilot;
    const position = origin.clone(),
      rotation = new Quaternion();
    if (!subject) {
      if (drill === 'crossing') {
        position.add(new Vector3(-220, 0, -410));
        rotation.setFromUnitVectors(new Vector3(0, 0, -1), new Vector3(1, 0, 0));
      } else position.z += fleeing ? 450 : -450;
    }
    const speed = subject && drill === 'pursuit' ? 110 : 150;
    ship.controller.relocate(position, rotation, speed, 'travel');
    ship.sync();
    ship.health.invulnerability = 0;
    const initial = world.snapshot(id, 6000).ships.find((s) => s.id === id);
    assert(initial?.fit);
    assert.equal(fitStats(initial.fit).error, null);
    const hull = deriveShip(initial.fit);
    const controller = new FlightController(hull.flight, hull.planetary);
    controller.restore(initial.flight);
    const prediction = new Prediction(controller, rate);
    const inputs: NetworkInput[] = [];
    const snapshots: WorldSnapshot[] = [];
    const events: CombatEvent[] = [];
    let cursor = 0;
    return {
      ship,
      events,
      prediction,
      send(seq: number) {
        if (seq <= ticks) {
          const input = command(drill, seq, (seq - 1) / rate, subject);
          prediction.apply(input);
          inputs.push(input);
        }
        if (seq > delay && seq <= ticks + delay) assert(pilot.inputs.accept(inputs.shift()));
      },
      receive(tick: number) {
        // 20 Hz snapshots at the default 30 Hz tick rate.
        if (tick >= 1 && tick <= ticks && (tick % 3 !== 1 || tick === ticks)) {
          const frame = snapshotSchema.parse(world.snapshot(id, 6000, false, cursor));
          cursor = frame.events.at(-1)?.id ?? cursor;
          snapshots.push(frame);
        }
        while (snapshots[0] && snapshots[0].tick <= tick - delay) {
          const frame = snapshots.shift();
          assert(frame);
          const own = frame.ships.find((s) => s.id === id);
          assert(own);
          events.push(...frame.events);
          if (own.hull <= 0) prediction.reset();
          prediction.reconcile(own.flight, frame.ack);
        }
      },
    };
  }
  const a = client(true),
    b = client(false);
  let onTarget = 0,
    recovery: number | null = null,
    lost = 0;
  const events: CombatEvent[] = [];
  let last = 0;
  // Prime the input delay before the first authority tick and drain both queues at the end.
  for (let seq = 1; seq <= ticks + 2 * delay; seq++) {
    a.send(seq);
    b.send(seq);
    const tick = seq - delay;
    if (tick < 1) continue;
    if (tick <= ticks) {
      world.step();
      for (const event of world.simulation.events)
        if (event.id > last) {
          events.push(event);
          last = event.id;
        }
      if (!a.ship.health.destroyed && sight.aligned(a.ship, b.ship)) {
        if (lost) recovery = (tick - lost) / rate;
        lost = 0;
        onTarget++;
      } else if (onTarget && !lost) lost = tick;
    }
    a.receive(tick);
    b.receive(tick);
  }
  for (const pilot of [a, b]) {
    assert.equal(pilot.prediction.pending, 0);
    assert.deepEqual(pilot.prediction.controller.snapshot(), pilot.ship.controller.snapshot());
    assert.deepEqual(pilot.events, events);
    if (!pilot.ship.health.destroyed) assert.equal(pilot.prediction.corrections, 0);
  }
  const damage = events.filter((e) => e.kind === 'damage');
  const total = (id: string) =>
    damage.filter((e) => e.shipId === id).reduce((sum, e) => sum + e.hull + e.shields, 0);
  const hits = events.filter((e) => e.kind === 'impact' && e.targetId);
  assert.equal(hits.length, damage.length);
  let recharged = 0;
  for (const ship of [a.ship, b.ship]) {
    const { defense } = ship.config;
    const losses = damage.filter((e) => e.shipId === ship.id);
    assert.equal(
      defense.hull - ship.health.hull,
      losses.reduce((sum, e) => sum + e.hull, 0),
    );
    const absorbed = losses.reduce((sum, e) => sum + e.shields, 0);
    const restored = ship.health.shields + absorbed - defense.shields;
    if (drill === 'break' && ship === a.ship) {
      assert(!ship.health.destroyed && restored > 0 && restored <= absorbed);
      recharged = +restored.toFixed(2);
    } else assert.equal(restored, 0);
  }
  const death = events.find((e) => e.kind === 'destroyed' && e.shipId === a.ship.id);
  if (drill === 'exposure') assert(death, 'Uninterrupted fire should eventually destroy the ship');
  return {
    model,
    cargo,
    drill,
    onTarget: +(onTarget / rate).toFixed(2),
    recovery: recovery === null ? null : +recovery.toFixed(2),
    hits: hits.length,
    dealt: total(b.ship.id),
    taken: total(a.ship.id),
    recharged,
    survived: death ? +death.time.toFixed(2) : 'alive',
    speed: Math.round(a.ship.controller.speed),
  };
}

const rows = [];
for (const [model, cargo] of [
  ['swift', 0],
  ['mule', 0],
  ['mule', factoryPayload('mule')],
  ['harrow', 0],
  ['bastion', 0],
] as const) {
  for (const drill of drills) {
    const baseline = run(model, cargo, drill, 0);
    const delayed = run(model, cargo, drill, 2);
    assert.deepEqual(delayed, baseline);
    rows.push(delayed);
  }
}
console.log('Main · 30 Hz · two predicted pilots · 0 vs 133 ms round trip · identical results');
console.table(rows);
