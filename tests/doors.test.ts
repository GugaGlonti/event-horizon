import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { airlock, doorLayouts, plan } from '@/engine/stations/kits/doors';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { structureWalk } from '@/engine/stations/structureWalk';

const dt = 1 / 120;
function course(variant = 0, offset = 0) {
  const layout = plan(variant);
  layout.spawn[0] = offset;
  const run = structureWalk(joinKits([layout]));
  const position = run.pilot.pose.position;
  function advance(ticks: number, forward = 0, use = false) {
    const command = { ...neutralWalk, forward, run: true };
    for (let i = 0; i < ticks; i++) {
      run.step(command, dt, use && i === 0);
      if (variant === 0 && run.drives.every((d) => d.progress > 0))
        throw Error('Both pressure gates open');
    }
  }
  function traverse(forward: number) {
    const requested = new Set<string>();
    for (let i = 0; i < 1150; i++) {
      const control = run.nearby();
      const use = !!control && !control.target && !requested.has(control.key);
      if (use) requested.add(control.key);
      advance(1, forward, use);
    }
    return [...requested];
  }
  return { run, position, advance, traverse };
}

describe('03 • Doors & Airlocks', () => {
  it.each([-0.83, 0.83])('clears the offset gallery approach at x = %d', (offset) => {
    const { position, traverse } = course(0, offset);
    traverse(1);
    expect(position.z).toBeLessThan(3 - airlock.length);
    traverse(-1);
    expect(position.z).toBeGreaterThan(1);
  });
  it.each(doorLayouts)('round-trips the %s arrangement and traverses both ways', (name) => {
    const v = doorLayouts.indexOf(name);
    const p = plan(v);
    expect(validateKit(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(p).toEqual(plan(v));
    const { position, traverse } = course(v);
    expect(traverse(1)).toEqual([['03/inboard', '03/outboard'], ['03/inboard'], []][v]);
    expect(position.z).toBeLessThan(3 - airlock.length);
    // The last operated leaf stays open until the other side is requested.
    expect(traverse(-1)).toEqual(v === 0 ? ['03/inboard'] : []);
    expect(position.z).toBeGreaterThan(1);
  });

  it('keeps the inboard threshold solid until the access reader is used', () => {
    const { run, advance, position } = course();
    advance(180, 1, true);
    expect(position.z).toBeGreaterThan(-4);
    expect(position.z).toBeLessThan(-3);
    expect(run.nearby()?.key).toBe('03/inboard');
    const left = run.nearby()?.moving[0]?.box;
    expect(left?.center.x).toBeCloseTo(-airlock.leafWidth / 2);
    expect(run.cameraDeck.obstacles).toContain(left);
    advance(42, 0, true);
    expect(left?.center.x).toBeCloseTo(-1.12);
    advance(48);
    expect(left?.center.x).toBeCloseTo(-1.69);
    advance(275, 1);
    expect(position.z).toBeLessThan(-8);
    expect(position.z).toBeGreaterThan(-9);
    advance(46, 0, true);
    expect(run.drives[1]?.progress).toBe(0);
    expect(run.drives[0]?.progress).toBeGreaterThan(0);
    advance(132);
    expect(run.drives[0]?.progress).toBe(0);
    expect(run.drives[1]?.progress).toBe(0);
    expect(run.drives[1]?.chamber?.kPa).toBeGreaterThan(97);
    expect(run.drives[1]?.chamber?.kPa).toBeLessThan(101);
    advance(125);
    expect(run.drives[0]?.chamber?.kPa).toBe(97);
    expect(run.drives[1]?.progress).toBe(1);
  });

  it('holds moving leaves clear of a pilot occupying the aperture', () => {
    const p = plan();
    p.spawn = [0, 0, -2];
    const run = structureWalk(joinKits([p]));
    for (let i = 0; i < 100; i++) run.step(neutralWalk, dt, i === 0);
    for (let i = 0; i < 400 && run.pilot.pose.position.z > -3.95; i++)
      run.step({ ...neutralWalk, forward: 1 }, dt);
    for (let i = 0; i < 150; i++) run.step(neutralWalk, dt, i === 0);
    // Both halves clear the pilot's 0.18 m body radius even at the last closing tick.
    for (const leaf of run.drives[0]?.moving ?? []) {
      expect(Math.abs(leaf.box.center.x) - leaf.box.half.x).toBeGreaterThanOrEqual(0.18);
    }
    expect(run.drives[0]?.progress).toBeLessThan(1);
    expect(run.pilot.canStand()).toBe(true);
    for (let i = 0; i < 300; i++) run.step({ ...neutralWalk, forward: 1 }, dt);
    expect(run.drives[0]?.progress).toBe(0);
    expect(run.pilot.pose.position.z).toBeLessThan(-5);
  });
});
