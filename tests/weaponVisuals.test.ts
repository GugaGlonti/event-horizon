import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { carrier, destroyer } from '@/engine/combat/capital';
import { AI_CONFIG } from '@/engine/combat/config';
import { SHIP_MODELS, SLOT_IDS } from '@/engine/fleet/definitions';
import { deriveShip, factoryFit } from '@/engine/fleet/shipFit';
import { TransientLighting } from '@/engine/rendering/transientLighting';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { GunSleeves } from '@/features/combat/gunSleeves';
import { HullBreakup } from '@/features/combat/hullBreakup';
import { missileBody } from '@/features/combat/missileBody';
import {
  gunSignature,
  MissileWake,
  ribbonCapacity,
  shotSignature,
  signatures,
  trailSteps,
  WeaponRibbons,
} from '@/features/combat/weaponVisuals';

describe('weapon presentation', () => {
  for (const model of Object.keys(SHIP_MODELS) as (keyof typeof SHIP_MODELS)[]) {
    it(`uses the fitted weapon of the ${model} for both its muzzle and its shots`, () => {
      const fit = factoryFit(model);
      const gun = fit.equipment[SLOT_IDS.indexOf('weapon')];
      const sim = new CombatSimulation(deriveShip(fit), AI_CONFIG);
      sim.step({ flight: createFlightInput(), fire: true }, 1 / 120);
      const shot = sim.projectiles[0];
      if (!shot) throw new Error('Gun did not fire');
      const expected =
        gun === 'heavy-cannon'
          ? signatures.arc
          : gun === 'repeater'
            ? signatures.repeater
            : signatures.pulse;
      expect(gunSignature(sim.player.id, sim.player.team, sim.player.config.fit)).toBe(expected);
      expect(shotSignature(shot, sim.player)).toBe(expected);
    });
  }
  it('distinguishes capital batteries, enemy fire and the three fitted cannons', () => {
    expect(gunSignature(carrier, 'player')).toBe(signatures.battery);
    expect(gunSignature(destroyer, 'hostile')).toBe(signatures.turret);
    expect(gunSignature('raid-1', 'hostile')).toBe(signatures.hostile);
    const colors = Object.values(signatures).map((s) => s.color.getHex());
    expect(new Set(colors).size).toBe(colors.length);
  });
  it('keeps bounded logical missile samples across a rebase and drops discontinuities', () => {
    const track = new MissileWake(),
      p = new Vector3(),
      sample = new Vector3();
    for (let i = 0; i < 32; i++) track.track(9, p.set(1001 + i, 0, 0), i * 0.02);
    expect(track.count).toBe(trailSteps);
    expect(track.read(0, sample)).toBe(true);
    expect(sample.x - 1024).toBe(8);
    expect(track.read(trailSteps - 1, sample)).toBe(true);
    expect(sample.x).toBe(1033 - trailSteps);
    expect(track.read(trailSteps, sample)).toBe(false);
    track.track(9, p, 0);
    expect(track.count).toBe(1);
    track.track(9, p, 0.04);
    track.track(10, p, 0.06);
    expect(track.count).toBe(1);
    track.track(10, p, 0.09);
    track.track(10, p.set(9000, 0, 0), 0.12);
    expect(track.count).toBe(1);
  });
  it('bounds path uploads and builds a single finite missile mesh', () => {
    const paths = new WeaponRibbons(),
      p = new Vector3();
    for (let i = 0; i < ribbonCapacity + 10; i++) paths.write(p, p, 1, signatures.pulse.color, 1);
    expect(paths.count).toBe(ribbonCapacity);
    const geometry = missileBody();
    for (const key of ['position', 'normal', 'color'])
      expect(geometry.getAttribute(key).array.every(Number.isFinite)).toBe(true);
    geometry.dispose();
  });
  it('prioritizes nearby flashes and clears their contribution on the next frame', () => {
    const lights = new TransientLighting(),
      p = new Vector3(),
      tint = new Color('#ff8023');
    lights.begin(p);
    for (let i = 0; i < 42; i++) lights.offer(p.set(25 + i, 0, 0), tint, 8, 1);
    lights.offer(p.set(0, 0, 0), tint, 10, 3);
    lights.offer(p.set(NaN, 0, 0), tint, 10, 50);
    expect(lights.uFlashCount.value).toBe(6);
    expect(lights.uFlashPoint.value.map((v) => v.x).sort((a, b) => a - b)).toEqual([
      0, 25, 26, 27, 28, 29,
    ]);
    lights.begin(p.set(0, 0, 0));
    expect(lights.uFlashCount.value).toBe(0);
  });
  it('recoils the fired side only and respects reduced motion and hidden hulls', () => {
    const sim = new CombatSimulation(deriveShip(factoryFit('nomad')), AI_CONFIG);
    const gun = new GunSleeves(),
      root = new Group(),
      eye = new Vector3();
    const hulls = new Map([[sim.player.id, root]]);
    const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 2);
    const matrix = new Matrix4();
    const depth = (index: number) => {
      mesh.getMatrixAt(index, matrix);
      return new Vector3().setFromMatrixPosition(matrix).z;
    };
    gun.update(mesh, hulls, sim.ships, eye, 0, false);
    const left = depth(0),
      right = depth(1);
    gun.fire(sim.player, -1, 1);
    gun.update(mesh, hulls, sim.ships, eye, 1, false);
    expect(depth(0)).toBeGreaterThan(left);
    expect(depth(1)).toBe(right);
    gun.update(mesh, hulls, sim.ships, eye, 1, true);
    expect(depth(0)).toBe(left);
    root.visible = false;
    gun.update(mesh, hulls, sim.ships, eye, 1, false);
    expect(mesh.count).toBe(0);
    mesh.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
  it('detaches ship-local fragments from an indexed mesh before slot reuse', () => {
    const root = new Group(),
      mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    root.add(mesh);
    root.position.x = 4000;
    root.rotation.z = 1.5;
    mesh.position.x = 2;
    const wreck = new HullBreakup();
    wreck.capture(root, [9000, 0, 0], 1, 12, false);
    mesh.position.x = 120;
    mesh.geometry.dispose();
    mesh.material.dispose();
    expect(wreck.count).toBe(36);
    expect(wreck.anchor.x).toBe(9000);
    for (let i = 0; i < wreck.count; i++) expect([1.5, 2.5]).toContain(wreck.positions[3 * i]);
    expect(wreck.centres.slice(0, 3)).toEqual(wreck.centres.slice(3, 6));
  });
});
