import { Box3, Color, Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { ElevatorSchedule, elevatorDoorClear } from '@/engine/stations/elevator';
import { exits, kitLifts, optionsFor, plan, variants } from '@/engine/stations/kits/elevators';
import { stationElevators } from '@/engine/stations/kits/stationElevators';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';
import { paintShop } from '@/features/structures/fabrication';
import { kit as cargo } from '@/features/structures/kits/cargo';
import { kit } from '@/features/structures/kits/elevators';
import { kit as vertical } from '@/features/structures/kits/vertical';
import { variantParts } from '@/features/structures/portVariants';

function advance(run: StructureRun, seconds: number, forward = 0, right = 0) {
  const cmd = { ...neutralWalk, forward, right };
  for (let i = 0; i < Math.round(120 * seconds); i++) run.step(cmd, 1 / 120);
}
function command(run: StructureRun, floor?: number) {
  run.step(neutralWalk, 1 / 120, floor === undefined, floor);
}

describe('Elevators', () => {
  it('samples exact stops, interlocked doors and offsets across clock resets', () => {
    const schedule = new ElevatorSchedule(-3, 21, 7, 5);
    for (const t of [-2400, -24, 0, 24000]) {
      expect(schedule.height(t + 2)).toBe(-3);
      expect(schedule.door(t + 0.5, false)).toBe(0.5);
      expect(schedule.door(t + 2, true)).toBe(0);
      expect(schedule.height(t + 9.5)).toBe(9);
      expect(schedule.door(t + 9.5, false)).toBe(0);
      expect(schedule.door(t + 9.5, true)).toBe(0);
      expect(schedule.height(t + 14)).toBe(21);
      expect(schedule.door(t + 14, true)).toBe(1);
      expect(schedule.height(t + 21.5)).toBe(9);
    }
  });

  it.each(variants.map((name, i) => ({ name, i })))('rides and exits $name', ({ i }) => {
    const options = optionsFor(i);
    const p = validateKit(JSON.parse(JSON.stringify(plan(i))));
    const run = structureWalk(joinKits([p]));
    const position = run.pilot.pose.position;
    const z = position.z;
    expect(run.pilot.canStand()).toBe(true);
    if (!options.automatic) command(run);
    const platform = p.drives[0]?.platform;
    advance(run, (platform?.dwell ?? 0) + options.seconds + 2 * (platform?.doorSeconds ?? 0) + 0.1);
    expect(position.y).toBeCloseTo(options.spacing);
    if (platform?.doorSeconds) {
      expect(run.drives[0]?.elevator?.opening(1)).toBe(1);
      expect(run.drives[0]?.elevator?.opening(0)).toBe(0);
    } else {
      expect(run.drives[0]?.gates).toBeUndefined();
      expect(run.drives[0]?.progress).toBe(1);
    }
    const side = options.exit === 'Adjacent';
    const direction = options.exit === 'Same side' && !p.spawnYaw ? -1 : 1;
    advance(run, 4.6, side ? 0 : direction, side ? 1 : 0);
    expect(Math.hypot(position.x, position.z - z)).toBeGreaterThan(options.size / 2 + 0.3);
    expect(position.y).toBeCloseTo(options.spacing);
  });

  it.each(variants.map((name, i) => ({ name, i })))(
    'rejects calls through the side and rear walls of $name',
    ({ i }) => {
      const p = plan(i, { ...optionsFor(i), automatic: false });
      const drive = p.drives[0];
      if (!drive?.platform) throw Error('Missing platform');
      const { width, depth } = drive.platform;
      for (const [x, y, z] of [
        [-width / 2 - 0.8, p.rise, drive.at[2]],
        [0, 0, drive.at[2] - depth / 2 - 0.8],
      ] as const) {
        p.spawn = [x, y, z];
        const run = structureWalk(joinKits([p]));
        expect(run.pilot.canStand()).toBe(true);
        expect(run.nearby()).toBeUndefined();
        expect(run.elevatorPrompt()).toBe('');
        command(run);
        advance(run, 1.5);
        expect(run.drives[0]?.progress).toBe(0);
      }
    },
  );

  it.each(
    variants
      .map((name, i) => ({ name, i }))
      .filter(({ name }) => !kitLifts.some((l) => l.name === name)),
  )('blocks sprinting through partial $name doors and releases the open sill', ({ i }) => {
    const options = optionsFor(i);
    const p = plan(i, { ...options, topStart: true, automatic: false });
    const run = structureWalk(joinKits([p]));
    const drive = run.drives[0];
    const lift = drive?.elevator;
    const gate = drive?.gates?.find((g) => g.index === lift?.last);
    if (!lift || !gate) throw Error('Missing gate');
    const pos = run.pilot.pose.position;
    const side = options.exit === 'Adjacent';
    const direction = options.exit === 'Opposite' ? -1 : 1;
    const distance = () => (side ? pos.x - gate.start[0] : direction * (pos.z - gate.start[2]));
    command(run);
    const sprint = { ...neutralWalk, forward: 1, run: true };
    let crossed = false;
    for (let tick = 0; tick < (options.seconds * lift.last + 4) * 120; tick++) {
      run.step(sprint, 1 / 120);
      if (distance() >= 0) continue;
      expect(lift.opening(lift.last)).toBeGreaterThan(0.94);
      crossed = true;
      break;
    }
    expect(crossed).toBe(true);
  });

  it.each(variants.map((name, i) => ({ name, i })))(
    'dims the $name car lights while retaining guidance on reserve power',
    ({ i }) => {
      const shop = paintShop('Signature', 'Blackout', false);
      const models = kit.models(shop, plan(i));
      try {
        const car = models.Cabin ?? models.Lift;
        if (!car) throw Error('Missing car');
        let peak = 0;
        let hasLitSurfaces = false;
        car.traverse((node) => {
          if (!(node instanceof Mesh)) return;
          const material = node.material;
          if (material instanceof MeshStandardMaterial) hasLitSurfaces = true;
          if (material instanceof ShaderMaterial) {
            // Rime packs the lamps and metal into one shared shader.
            expect(material.uniforms.power?.value).toBe(0);
            const tint = material.uniforms.tint?.value;
            if (!(tint instanceof Color)) throw Error('Missing reserve lighting');
            peak = Math.max(peak, tint.r, tint.g, tint.b);
            hasLitSurfaces = true;
          }
          if (!(material instanceof MeshBasicMaterial) || !material.vertexColors) return;
          const colors = node.geometry.getAttribute('color');
          const { r, g, b } = material.color;
          for (let j = 0; j < colors.count; j++)
            peak = Math.max(peak, r * colors.getX(j), g * colors.getY(j), b * colors.getZ(j));
        });
        expect(hasLitSurfaces).toBe(true);
        expect(peak).toBeGreaterThan(0);
        expect(peak).toBeLessThan(0.35);
      } finally {
        for (const model of Object.values(models)) {
          if (!shop.external.has(model))
            model.traverse((node) => {
              if (node instanceof Mesh) node.geometry.dispose();
            });
        }
        shop.dispose();
      }
    },
  );

  it.each(kitLifts)(
    'calls and reverses the $name lift from the upper landing',
    ({ name, drive }) => {
      const index = variants.indexOf(name);
      const p = plan(index, { ...optionsFor(5), topStart: true, automatic: true });
      const run = structureWalk(joinKits([p]));
      expect(run.nearby()?.source.label).toBe(drive.label);
      expect(run.drives[0]?.source.platform).toEqual(drive.platform);
      command(run);
      advance(run, drive.seconds);
      expect(run.drives[0]?.progress).toBe(1);
      advance(run, 1.6, 1);
      advance(run, 0.3);
      command(run);
      advance(run, drive.seconds / 2);
      expect(run.pilot.pose.position.y).toBeCloseTo(p.rise / 2, 1);
      command(run);
      advance(run, drive.seconds);
      expect(run.pilot.pose.position.y).toBeCloseTo(p.rise);
      command(run);
      advance(run, drive.seconds);
      expect(run.pilot.pose.position.y).toBeCloseTo(0);
    },
  );

  it.each([
    { name: 'Vertical Access', source: vertical, variant: 2 },
    { name: 'Cargo', source: cargo, variant: 0 },
    { name: 'Cargo', source: cargo, variant: 1 },
  ] as const)(
    'uses the original $name lift and shaft for layout $variant',
    ({ name, source, variant }) => {
      const index = variants.indexOf(name);
      const sample = plan(index, { ...optionsFor(index), coldStorage: variant === 1 });
      const original = source.plan(variant);
      const drive = original.drives.find((d) => d.kind === 'lift');
      expect(sample.drives).toEqual([{ ...drive, at: sample.spawn }]);
      expect(sample.anchors).toHaveLength(0);
      expect(sample.belts).toHaveLength(0);
      expect([...variantParts(kit, sample)].sort()).toEqual([
        'Balustrade',
        'Landing',
        'Lift',
        'Shaft',
      ]);
      const shop = paintShop('Signature', 'Daylight', false);
      const models = kit.models(shop, sample);
      const originals = source.models(shop, original);
      try {
        for (const part of ['Lift', 'Shaft']) {
          const samplePart = models[part],
            sourcePart = originals[part];
          if (!samplePart || !sourcePart) throw Error(`Missing ${part}`);
          expect(samplePart.children).toHaveLength(sourcePart.children.length);
          for (const [i, child] of sourcePart.children.entries()) {
            const copy = samplePart.children[i];
            if (!(child instanceof Mesh && copy instanceof Mesh)) throw Error('Missing mesh');
            expect(copy.material).toBe(child.material);
            for (const key of ['position', 'color']) {
              expect(copy.geometry.getAttribute(key)?.array).toEqual(
                child.geometry.getAttribute(key)?.array,
              );
            }
          }
        }
      } finally {
        for (const group of [...Object.values(models), ...Object.values(originals)])
          group.traverse((node) => {
            if (node instanceof Mesh) node.geometry.dispose();
          });
        shop.dispose();
      }
    },
  );

  it.each(stationElevators)('isolates the $name parts in the local cabin frame', (site) => {
    const p = kit.plan(kit.variants.indexOf(site.name));
    const shop = paintShop('Signature', 'Daylight', false);
    const models = kit.models(shop, p);
    try {
      const parts = variantParts(kit, p);
      expect(parts).toContain('Cabin');
      expect(parts).toContain('Shaft');
      expect(new Set(parts)).toEqual(new Set(p.pieces.map((piece) => piece.model)));
      for (const name of parts) {
        const model = models[name];
        if (!model) throw Error(`Missing ${site.name} ${name}`);
        const bounds = new Box3().setFromObject(model, true);
        expect(bounds.isEmpty()).toBe(false);
        expect(bounds.min.y).toBeGreaterThan(-1);
        expect(bounds.max.y).toBeLessThanOrEqual(p.height + 0.3);
        if (name === 'Shaft') expect(bounds.max.y).toBeGreaterThan(p.rise + 3);
        if (
          name === 'Cabin' ||
          p.pieces.some((piece) => piece.model === name && piece.landing !== undefined)
        ) {
          expect(bounds.min.x + bounds.max.x).toBeCloseTo(0, 3);
          expect(bounds.min.z + bounds.max.z).toBeCloseTo(0, 3);
          expect(bounds.max.y).toBeLessThan(4.5);
        }
      }
    } finally {
      for (const model of Object.values(models)) {
        if (!shop.external.has(model))
          model.traverse((node) => {
            if (node instanceof Mesh) node.geometry.dispose();
          });
      }
      shop.dispose();
    }
  });

  it.each(stationElevators)('matches a full $name cycle from the first open door', (site) => {
    const index = variants.indexOf(site.name);
    const p = plan(index);
    const run = structureWalk(joinKits([p]));
    const drive = run.drives[0];
    const { schedule } = site;
    expect(drive?.platform?.width).toBe(site.width);
    expect(drive?.platform?.depth).toBe(site.depth);
    expect(drive?.gates).toHaveLength(site.name === 'Solara Orbital' ? 4 : 2);
    // Compare the moving tread and every door, including partial strokes.
    for (let tick = 1; tick <= schedule.leg * 8; tick++) {
      advance(run, 0.25);
      const time = schedule.doorSeconds + tick / 4;
      expect(drive?.platform?.height).toBeCloseTo(schedule.height(time) - schedule.bottom, 7);
      for (const gate of drive?.gates ?? []) {
        const open = schedule.door(time, gate.index === 1);
        expect(drive?.elevator?.opening(gate.index)).toBeCloseTo(open, 7);
        const clear = Number(elevatorDoorClear(open));
        expect(gate.center.x).toBeCloseTo(gate.start[0] + gate.delta[0] * clear, 7);
        expect(gate.center.y).toBeCloseTo(gate.start[1] + gate.delta[1] * clear, 7);
      }
    }
  });

  it.each(stationElevators)(
    'can call $name from the top without changing its dimensions',
    (site) => {
      const index = variants.indexOf(site.name);
      const p = plan(index, { ...optionsFor(0), automatic: false, topStart: true });
      const run = structureWalk(joinKits([p]));
      expect(run.elevatorPrompt()).toContain('Call elevator');
      expect(p.rise).toBe(site.schedule.top - site.schedule.bottom);
      command(run);
      advance(run, site.schedule.travel + 2 * site.schedule.doorSeconds);
      expect(run.elevatorPrompt()).toContain('Step inside');
      advance(run, 2, 1);
      command(run);
      advance(run, site.schedule.travel + 2 * site.schedule.doorSeconds);
      expect(run.pilot.pose.position.y).toBeCloseTo(0);
    },
  );

  it('skips intermediate stops, rejects mid-flight commands and returns to a chosen floor', () => {
    const run = structureWalk(joinKits([plan(5)]));
    command(run, 3);
    advance(run, 3);
    command(run, 0);
    expect(run.pilot.pose.position.y).toBeGreaterThan(0);
    expect(run.drives[0]?.gates?.every((g) => g.center.y === g.start[1])).toBe(true);
    advance(run, 5);
    expect(run.pilot.pose.position.y).toBeCloseTo(30);
    command(run, 1);
    advance(run, 6);
    expect(run.pilot.pose.position.y).toBeCloseTo(10);
    expect(run.drives[0]?.elevator?.opening(1)).toBe(1);
  });

  it.each(exits)('calls from the upper landing and boards through the %s exit', (exit) => {
    const p = plan(0, { ...optionsFor(0), exit, topStart: true });
    const assembly = joinKits([p]);
    for (const section of assembly.sections) section.turn = Math.PI / 2;
    for (const seam of assembly.seams) {
      seam.turn = Math.PI / 2;
      seam.x = seam.z;
      seam.z = 0;
    }
    const run = structureWalk(assembly);
    command(run);
    advance(run, 2);
    expect(run.pilot.pose.position.y).toBe(p.rise);
    expect(run.drives[0]?.elevator?.opening(1)).toBe(0);
    advance(run, 3);
    advance(run, 3.4, 1);
    advance(run, 0.3);
    command(run);
    advance(run, 5);
    expect(run.pilot.pose.position.y).toBeCloseTo(0);
  });

  it('holds a shutter for a straddling pilot and resumes automatically after entry', () => {
    const p = plan(2);
    p.spawn = [0, 0, p.spawn[2] + 2];
    const run = structureWalk(joinKits([p]));
    advance(run, 7);
    expect(run.drives[0]?.elevator?.opening(0)).toBe(1);
    expect(run.elevatorPrompt()).toMatch(/Clear the doorway/);
    advance(run, 1, 1);
    advance(run, 6);
    expect(run.pilot.pose.position.y).toBeCloseTo(8);
  });
  it('rejects invalid floors, gate indices and motion rates', () => {
    expect(() => plan(0, { ...optionsFor(0), floors: 5 })).toThrow();
    const p = plan();
    const gate = p.pieces.find((item) => item.landing === 0);
    if (!gate) throw Error('Missing gate');
    gate.landing = 2;
    expect(() => validateKit(p)).toThrow(/landing/);
    expect(() => plan(0, { ...optionsFor(0), seconds: 0 })).toThrow();
  });
});
