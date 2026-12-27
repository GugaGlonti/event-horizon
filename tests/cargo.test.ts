import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { depot, plan } from '@/engine/stations/kits/cargo';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function advance(run: StructureRun, ticks: number, forward = 0, use = false, right = 0) {
  const cmd = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(cmd, 1 / 120, i === 0 && use);
}

// Back into the receiving apron, round the control plinths and approach the lane.
function enterLane(run: StructureRun, x: number) {
  const p = run.pilot.pose.position;
  for (let i = 0; i < 100 && p.z < 0.11; i++) advance(run, 1, -1);
  advance(run, 40);
  for (let i = 0; i < 220 && Math.abs(p.x) < Math.abs(x) - 0.35; i++)
    advance(run, 1, 0, false, Math.sign(x));
  advance(run, 40);
  expect(Math.abs(p.x - x)).toBeLessThan(0.25);
  for (let i = 0; i < 140 && p.z > -0.68; i++) advance(run, 1, 1);
  advance(run, 40);
  expect(Math.abs(p.z + 1)).toBeLessThan(0.25);
}

describe.each([0, 1])('Cargo terminal %i', (variant) => {
  it('serializes the aisle and traverses it in both directions', () => {
    const p = plan(variant);
    const layout = JSON.stringify(p);
    expect(JSON.stringify(validateKit(plan(variant)))).toBe(layout);
    const run = structureWalk(joinKits([validateKit(JSON.parse(layout))]));
    advance(run, 690, 1);
    expect(run.pilot.pose.position.z).toBeLessThan(-17);
    advance(run, 720, -1);
    expect(run.pilot.pose.position.z).toBeGreaterThan(1);
  });
  it('carries the crew pilot between flat landings and responds to a power cut', () => {
    const run = structureWalk(joinKits([plan(variant)]));
    enterLane(run, depot.beltX);
    advance(run, 53, 1);
    advance(run, 40);
    const z = run.pilot.pose.position.z;
    expect(z).toBeLessThan(-2);
    run.services.online.power = false;
    advance(run, 120);
    expect(run.pilot.pose.position.z).toBeCloseTo(z);
    run.services.online.power = true;
    advance(run, 840);
    const end = variant === 1 ? -10 : -14;
    expect(run.pilot.pose.position.z).toBeCloseTo(end, 1);
    expect(run.pilot.canStand()).toBe(true);
  });
  it('keeps pallet collision with the load and blocks unpowered dispatch', () => {
    const run = structureWalk(joinKits([plan(variant)]));
    const drive = run.drives.find((d) => d.source.id === 'freight');
    const crate = drive?.moving[0];
    if (!drive || !crate) throw Error('Missing dispatch line');
    expect(run.nearby()).toBe(drive);
    run.services.online.power = false;
    advance(run, 120, 0, true);
    expect(drive.progress).toBe(0);
    run.services.online.power = true;
    advance(run, 780, 0, true);
    expect(drive.progress).toBe(1);
    expect(crate.box.center.z).toBeCloseTo(variant === 1 ? -8.7 : -12.7);
    expect(run.cameraDeck.obstacles).toContain(crate.box);
    advance(run, 780, 0, true);
    expect(crate.box.center.z).toBeCloseTo(-3.3);
  });
  it('takes the platform to the upper landing, seals a load, then returns', () => {
    const run = structureWalk(joinKits([plan(variant)]));
    enterLane(run, depot.liftX);
    const pos = run.pilot.pose.position;
    advance(run, 123, 1);
    advance(run, 50);
    expect(run.nearby()?.source.id).toBe('lift');
    advance(run, 300, 0, true);
    expect(pos.y).toBeCloseTo(depot.rise);
    advance(run, 215, 1);
    advance(run, 50);
    expect(run.fixture()?.id).toBe('seal');
    run.services.online.air = false;
    advance(run, 1, 0, true);
    expect(run.services.active).toBeUndefined();
    run.services.online.air = true;
    advance(run, 1, 0, true);
    expect(run.services.active?.id).toBe('seal');
    advance(run, 1, 0, true);
    advance(run, 215, -1);
    advance(run, 50);
    run.services.online.power = false;
    advance(run, 300, 0, true);
    expect(pos.y).toBeCloseTo(0);
  });
  it('leases the manifest terminal exclusively, releasing on power loss', () => {
    const run = structureWalk(joinKits([plan(variant)]));
    advance(run, 37, 0, false, 1);
    advance(run, 40);
    expect(run.fixture()?.id).toBe('manifest');
    advance(run, 1, 0, true);
    expect(run.services.active?.id).toBe('manifest');
    expect(run.services.reserve('13/manifest', 'other')).toBe(false);
    run.services.online.power = false;
    advance(run, 1);
    expect(run.services.active).toBeUndefined();
    run.services.online.power = true;
    expect(run.services.reserve('13/manifest', 'other')).toBe(true);
  });
});
