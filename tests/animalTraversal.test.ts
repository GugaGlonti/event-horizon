import { readFileSync } from 'node:fs';
import { AnimationMixer, Box3, Group } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { stances } from '@/engine/characters/animalTraversal';
import { box } from '@/engine/characters/boardingLayout';
import {
  CharacterController,
  dogs,
  neutralWalk,
  WalkingPose,
} from '@/engine/characters/CharacterController';
import { supportAt, treadHeight } from '@/engine/characters/deck';
import { GroundArsenal } from '@/engine/characters/groundArsenal';
import { GroundEncounter } from '@/engine/characters/groundEncounter';
import { type Family, families, opponents } from '@/engine/characters/groundEnemy';
import { type Firearm, isSidearm, issueLoadout, models } from '@/engine/characters/groundWeapons';
import { SurfacePilot } from '@/engine/characters/surfacePilot';
import { Vector3 } from '@/engine/math/linear';
import { trainingSite } from '@/engine/stations/trainingFacility';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { animalFooting } from '@/features/characters/animalFooting';
import { combatMotion } from '@/features/characters/combatMotion';
import { bindWeaponRig } from '@/features/characters/weaponRig';

function course(family: Family, weapon: Firearm, headroom: number) {
  const deck = {
    id: 'east',
    pilot: new SurfacePilot(),
    floor: trainingSite.surfaces.filter((s) => s.x >= 51),
    obstacles: trainingSite.solids
      .filter((s) => s.x >= 51)
      .map((s) => box(s.x, s.z === -28 && s.w > 3 ? headroom + s.h / 2 : s.y, s.z, s.w, s.h, s.d)),
  };
  const encounter = new GroundEncounter(deck);
  const x = 55,
    z = -20.5;
  const actor = encounter.spawn({
    family,
    weapon,
    seed: 1,
    difficulty: 1,
    x,
    z,
    yaw: 0,
    patrol: [
      { x, z },
      { x, z: -46 },
    ],
  });
  const player = new WalkingPose();
  const g = new GroundArsenal(deck, 'pilot', undefined, encounter.contacts);
  function step() {
    g.step(1 / 120, player, neutralWalk);
    encounter.step(1 / 120, player, g);
  }
  return { actor, deck, step };
}

it.each(models)('walks the player dog through the east course carrying %s', (weapon) => {
  const { deck } = course('dog', weapon, 1.75);
  const walker = new CharacterController(deck, dogs['crew-pilot'], 55, -20.5, 0);
  const kit = issueLoadout();
  kit.selected = isSidearm(weapon) ? 'pistol' : 'rifle';
  if (isSidearm(weapon)) kit.inventory.carried.pistol = weapon;
  else kit.inventory.carried.rifle = weapon;
  const gun = new GroundArsenal(deck, 'pilot', kit);
  gun.step(1 / 120, walker.pose, { ...neutralWalk, weapon: kit.selected });
  const input = { ...neutralWalk, forward: 1 };
  const muzzle = new Vector3();
  let clearance = Infinity;
  for (let i = 0; i < 6000 && walker.pose.position.z > -45; i++) {
    walker.step(input, 1 / 120, 1, gun.mobility);
    gun.step(1 / 120, walker.pose, input);
    if (!gun.drawn) continue;
    gun.socketAt(muzzle, walker.pose, 1);
    const angle = Math.max(-0.21, walker.pose.barrelFloor);
    muzzle.z -= Math.cos(angle) * gun.barrel;
    muzzle.y += Math.sin(angle) * gun.barrel;
    const floor = supportAt(deck, muzzle.x, muzzle.z);
    if (floor) clearance = Math.min(clearance, muzzle.y - treadHeight(floor, muzzle.z, muzzle.x));
  }
  expect(walker.pose.position.z).toBeLessThanOrEqual(-45);
  expect(clearance).toBeGreaterThan(0.035);
  expect(gun.drawn && gun.model).toBe(weapon);
  expect(walker.grounded && walker.canStand()).toBe(true);
});

for (const family of families) {
  it.each(models)(
    `${family} carries %s through the gate, low cover, ramps and broken ground`,
    (weapon) => {
      const f = opponents[family],
        fit = stances[f.rig];
      const headroom = fit.low + 0.045;
      const { actor, deck, step } = course(family, weapon, headroom);
      const { pose, gun } = actor;
      const muzzle = new Vector3();
      let up = 0,
        down = 0,
        gate = false,
        duck = false,
        restored = false,
        rough = false,
        peak = 0,
        previous = 0,
        worst = 0,
        clearance = Infinity;
      for (let i = 0; i < 8000 && actor.z > -45; i++) {
        step();
        const p = pose.position;
        worst = Math.max(worst, Math.abs(p.y - previous));
        previous = p.y;
        if (Math.abs(p.z + 24) < 0.1) gate = gun.drawn && Math.abs(p.x - 55) < 0.25;
        if (Math.abs(p.z + 28) < 0.1)
          duck = pose.crouch > 0.99 && actor.body.center.y + actor.body.half.y <= headroom;
        if (p.z < -31 && pose.crouch === 0) restored = true;
        up = Math.max(up, pose.incline);
        down = Math.min(down, pose.incline);
        peak = Math.max(peak, p.y);
        if (p.z < -41 && p.y > 0.055) rough = true;
        if (!gun.drawn) continue;
        gun.socketAt(muzzle, pose, f.scale);
        const pitch = Math.min(-pose.barrelFloor, pose.aiming ? pose.pitch + 0.105 : 0.13);
        const length = gun.barrel * gun.weaponScale(f.scale);
        muzzle.z -= Math.cos(pitch) * length;
        muzzle.y -= Math.sin(pitch) * length;
        const floor = supportAt(deck, muzzle.x, muzzle.z);
        if (floor)
          clearance = Math.min(clearance, muzzle.y - treadHeight(floor, muzzle.z, muzzle.x));
      }
      expect({ gate, duck, restored, rough, z: actor.z }).toMatchObject({
        gate: true,
        duck: true,
        restored: true,
        rough: true,
      });
      expect(actor.z).toBeLessThanOrEqual(-45);
      expect(peak).toBeCloseTo(0.96);
      expect(up).toBeGreaterThan(0.21);
      expect(down).toBeLessThan(-0.21);
      expect(worst).toBeLessThan(0.09);
      expect(clearance).toBeGreaterThan(0.035);
      expect(gun.model).toBe(weapon);
      expect(gun.loaded).toBe(gun.spec.capacity);
      expect(actor.walker.canStand()).toBe(true);
    },
  );
}
for (const model of models)
  it.each(families)(
    `keeps the %s skin below the beam while stepping under cover with ${model}`,
    async (family) => {
      const rig = opponents[family].rig;
      const bytes = readFileSync(`public/assets/${productionAsset(`crew-${rig}`).file}`);
      const { scene, animations } = await new GLTFLoader()
        .setMeshoptDecoder(MeshoptDecoder)
        .parseAsync(Uint8Array.from(bytes).buffer, '');
      const mixer = new AnimationMixer(scene);
      const animate = combatMotion(mixer, animations, rig);
      const bind = bindWeaponRig(scene, rig),
        feet = animalFooting(scene, rig);
      const weapon = new Group();
      const frame = new Group(),
        harness = new Group(),
        root = new Group();
      root.add(scene);
      frame.add(weapon);
      const cap = stances[rig].low + 0.045;
      const { actor, deck, step } = course(family, model, cap);
      const { pose, gun } = actor;
      let top = 0,
        base = 0,
        float = 0,
        muzzle = 10;
      for (let i = 0; i < 9100 && actor.z > -45; i++) {
        step();
        if (i % 12) continue;
        bind.restore();
        feet.restore();
        root.position.copy(pose.position);
        root.rotation.set(pose.incline, pose.yaw, pose.bank, 'YXZ');
        frame.position.copy(pose.position);
        frame.rotation.y = pose.yaw;
        animate(pose, gun, actor.state, 2, false);
        feet.update(pose, deck);
        const pitch = Math.max(-0.16 - Math.min(1, pose.speed / 3) * 0.14, pose.barrelFloor);
        const m = bind.update(frame, harness, gun, pitch, 0, gun.gripWeight, false).clone();
        if (rig === 'gravel' || rig === 'bramble')
          m.copy(gun.socketAt(new Vector3(), pose, 1)).sub(pose.position);
        weapon.position.copy(m);
        weapon.rotation.x = pitch;
        weapon.scale.setScalar(gun.weaponScale(actor.profile.scale));
        bind.grasp(weapon, gun.gripWeight, !isSidearm(model));
        if (actor.z < -25) {
          const length = gun.barrel * gun.weaponScale(actor.profile.scale);
          const z = actor.z + m.z - length * Math.cos(pitch);
          const floor = supportAt(deck, actor.x, z);
          if (floor)
            muzzle = Math.min(
              muzzle,
              pose.position.y + m.y + length * Math.sin(pitch) - treadHeight(floor, z, actor.x),
            );
        }
        if (Math.abs(actor.z + 28) < 1.6) {
          root.updateMatrixWorld(true);
          const bounds = new Box3().setFromObject(root, true);
          top = Math.max(top, bounds.max.y);
          base = Math.min(base, bounds.min.y);
          float = Math.max(float, bounds.min.y);
        }
      }

      expect(top).toBeGreaterThan(0);
      expect(top).toBeLessThan(cap);
      expect(base).toBeGreaterThan(-0.025);
      expect(float).toBeLessThan(0.05);
      expect(muzzle).toBeGreaterThan(0.04);
      mixer.stopAllAction();
    },
  );

it('takes the bypass when a low roof cannot admit the folded grizzly', () => {
  const { actor, step } = course('bear', 'rifle', 0.65);
  let lateral = 0;
  for (let i = 0; i < 3800 && actor.z > -32; i++) {
    step();
    if (Math.abs(actor.z + 28) < 1.9) lateral = Math.max(lateral, Math.abs(actor.x - 55));
  }
  expect(lateral).toBeGreaterThan(2.1);
  expect(actor.z).toBeLessThan(-31);
  expect(actor.walker.canStand()).toBe(true);
});

for (const x of [-83, -155]) {
  it.each(families)(
    `takes a %s up to the raised deck at x=${x} and back down the approach`,
    (family) => {
      // Firefight and Compound have the same grade but different top surfaces.
      // The second is a walkable roof with an accessible room underneath.
      const deck = {
        id: 'raised',
        pilot: new SurfacePilot(),
        floor: trainingSite.surfaces.filter((s) => Math.abs(s.x - x) < 18),
        obstacles: trainingSite.solids
          .filter((s) => Math.abs(s.x - x) < 18)
          .map((s) => box(s.x, s.y, s.z, s.w, s.h, s.d)),
      };
      const encounter = new GroundEncounter(deck);
      const actor = encounter.spawn({
        family,
        weapon: 'rifle',
        x,
        z: -15.5,
        yaw: Math.PI,
        seed: 1,
        difficulty: 1,
        patrol: [
          { x, z: -5 },
          { x, z: -15.5 },
        ],
      });
      const p = new WalkingPose(),
        g = new GroundArsenal(deck, 'pilot');
      let crest = false;
      for (let i = 0; i < 6100; i++) {
        g.step(1 / 120, p, neutralWalk);
        encounter.step(1 / 120, p, g);
        if (actor.z > -5.6 && actor.pose.position.y > 2.49) crest = true;
        if (crest && actor.z < -15) break;
      }
      expect(crest).toBe(true);
      expect(actor.z).toBeLessThan(-15);
      expect(actor.walker.canStand()).toBe(true);
    },
  );
}
