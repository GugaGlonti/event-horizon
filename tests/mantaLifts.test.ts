import { expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { DeckCamera } from '@/engine/characters/deck';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { Vector3 } from '@/engine/math/linear';
import { mantaPads } from '@/engine/stations/mantaHangar';
import {
  apronGate,
  carY,
  doorOpen,
  liftLeg,
  mantaLifts,
  wingGate,
} from '@/engine/stations/mantaPromenade';

it('interlocks the two landings for the entire cycle', () => {
  expect(mantaLifts).toHaveLength(12);
  for (let i = 0; i < liftLeg * 240; i++) {
    const t = i / 120;
    for (const upper of [false, true])
      if (doorOpen(t, upper) > 0) expect(carY(t)).toBe(upper ? -2 : -48);
    expect(carY(t) + carY((t + liftLeg) % (2 * liftLeg))).toBeCloseTo(-50);
  }
});

it.each(mantaLifts)('boards lift $id from both sides with the same pilot', (lift) => {
  const pad = mantaPads.find((candidate) => candidate.number === lift.id);
  if (!pad) throw Error('Missing boarding pad');
  const [x, , z] = pad.position;
  const deck = new Concourse('orbital', 'empty', pad.id);
  const boarding = new ShipBoarding('ship', [], deck);
  const yaw = (-lift.side * Math.PI) / 2;
  let time = 1 - lift.offset;
  deck.mantaLifts?.sync(time);
  expect(
    boarding.restore({ x: lift.side * 71 - x, z: lift.z - z, orbit: yaw, yaw, pitch: 0 }),
  ).toBe(true);
  const p = boarding.walker?.pose.position;
  if (!p) throw Error('Missing pilot');
  function advance(seconds: number, forward = 0) {
    for (let i = 0; i < Math.round(120 * seconds); i++) {
      time += 1 / 120;
      deck.mantaLifts?.sync(time);
      boarding.tick(1 / 120, { ...neutralWalk, forward, run: true });
    }
  }
  advance(1.4, 1);
  expect(deck.room(p)).toBe(`Lift ${lift.id}`);
  advance(9.6);
  expect(p.y).toBeCloseTo(17);
  advance(5);
  expect(p.y).toBeCloseTo(40);
  advance(2.2, 1);
  expect(deck.room(p)).toContain('gallery');
  advance(2.4, -1);
  expect(deck.room(p)).toBe(`Lift ${lift.id}`);
  advance(11.4);
  expect(p.y).toBeCloseTo(-6);
  advance(2, -1);
  expect(deck.room(p)).not.toMatch(/Lift|gallery/);
  expect(boarding.walker?.canStand()).toBe(true);
});

it.each([false, true])('clears both sides of closing doors at the upper stop = %s', (upper) => {
  const lift = mantaLifts[0];
  if (!lift) throw Error('Missing lift');
  for (const inside of [false, true]) {
    const deck = new Concourse('orbital', 'empty', 'hangar-1');
    const time = (upper ? liftLeg : 0) - lift.offset;
    if (!deck.mantaLifts) throw Error('Missing lift bank');
    deck.mantaLifts.sync(time + 6);
    const boarding = new ShipBoarding('ship', [], deck);
    const gate = upper ? wingGate : apronGate;
    const x = gate + (upper === inside ? -0.08 : 0.08);
    expect(
      boarding.restore({
        x: 41 - x,
        z: lift.z - deck.mantaLifts.originZ,
        orbit: 0,
        yaw: 0,
        pitch: 0,
      }),
    ).toBe(true);
    for (let i = 1; i <= 360; i++) {
      deck.mantaLifts?.sync(time + 6 + i / 120);
      boarding.tick(1 / 120, { ...neutralWalk, jump: i === 130 });
    }
    const pilot = boarding.walker;
    if (!pilot) throw Error('Missing passenger');
    expect(pilot.canStand()).toBe(true);
    expect(pilot.pose.position.y).toBeCloseTo(
      inside ? carY((upper ? liftLeg : 0) + 9) + 42 : upper ? 40 : -6,
    );
    expect(Math.abs(pilot.pose.position.x - 41 + gate)).toBeGreaterThan(0.64);
  }
});

it('keeps the orbit camera inside the handrails when turning in the car', () => {
  const deck = new Concourse('orbital', 'empty', 'hangar-1');
  const lift = mantaLifts[0];
  if (!lift || !deck.mantaLifts) throw Error('Missing cabin');
  deck.mantaLifts.sync(12 - lift.offset);
  const target = new Vector3(
    41 - (apronGate + wingGate) / 2,
    17.43,
    lift.z - deck.mantaLifts.originZ,
  );
  const camera = new DeckCamera(deck);
  for (let i = 0; i < 120; i++) {
    const turn = (Math.PI * i) / 60;
    const eye = camera.follow(
      target,
      new Vector3(2.45 * Math.sin(turn), 0.38, 2.45 * Math.cos(turn)),
      1 / 60,
      deck.mantaLifts.aboard(target),
    );
    expect(Math.abs(eye.z - target.z)).toBeLessThan(2.145);
    expect(eye.distanceTo(target)).toBeGreaterThan(1.9);
  }
});
