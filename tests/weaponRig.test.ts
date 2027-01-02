import { readFileSync } from 'node:fs';
import { AnimationMixer, Euler, Group, type Object3D, Quaternion, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { neutralWalk, WalkingPose } from '@/engine/characters/CharacterController';
import { GroundArsenal } from '@/engine/characters/groundArsenal';
import { GroundEnemy, opponents, PilotContact } from '@/engine/characters/groundEnemy';
import { type Grip, grips } from '@/engine/characters/groundGrip';
import {
  type Firearm,
  firearms,
  isSidearm,
  issueLoadout,
  models,
} from '@/engine/characters/groundWeapons';
import { SurfacePilot } from '@/engine/characters/surfacePilot';
import { Vector3 as Point } from '@/engine/math/linear';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { combatClips, combatMotion } from '@/features/characters/combatMotion';
import { bindWeaponRig, fittings, turnSidearm } from '@/features/characters/weaponRig';

const actors = [{ rig: 'pilot' as const, scale: 1 }, ...Object.values(opponents)];
it('turns the sidearm outboard through a moving half-turn on draw and stow', () => {
  const guide = new Quaternion();
  const aim = new Quaternion().setFromEuler(new Euler(0.13, 0, 0.05));
  const previous = new Quaternion();
  for (let frame = 0; frame <= 240; frame++) {
    const t = 1 - Math.abs(1 - frame / 120);
    const pose = new Quaternion().setFromEuler(
      new Euler(-0.36, Math.PI + 0.18 * Math.sin(frame * 0.12), 0.03, 'YXZ'),
    );
    const start = pose.clone();
    turnSidearm(pose, aim, t, guide);
    if (frame) expect(previous.angleTo(pose)).toBeLessThan(0.07);
    if (!t) expect(pose.angleTo(start)).toBeLessThan(1e-6);
    if (t === 1) expect(pose.angleTo(aim)).toBeLessThan(1e-6);
    if (t === 0.5) expect(new Vector3(0, 0, -1).applyQuaternion(pose).x).toBeGreaterThan(0.94);
    previous.copy(pose);
  }
});

it.each(models)('reverses an interrupted %s transfer without returning to the holster', (id) => {
  const pose = new WalkingPose();
  const gun = equip('pilot', id);
  const slot = gun.loadout.selected;
  gun.active = slot;
  gun.state = 'ready';
  gun.step(1 / 120, pose, { ...neutralWalk, weapon: slot === 'pistol' ? 'rifle' : 'pistol' });
  for (let i = 0; i < 12; i++) gun.step(1 / 120, pose, neutralWalk);
  const before = gun.gripWeight;
  expect(before).toBeLessThan(1);
  gun.step(1 / 120, pose, { ...neutralWalk, weapon: slot });
  expect(gun.state).toBe('drawing');
  expect(gun.gripWeight).toBeCloseTo(before - 1 / (120 * gun.spec.draw));
  expect(gun.pending).toBeUndefined();
  for (let i = 0; i < 14; i++) gun.step(1 / 120, pose, neutralWalk);
  expect(gun.state).toBe('ready');
  expect(gun.model).toBe(id);
});

it.each(models)('starts a cancelled %s reload at full grip and returns to the other slot', (id) => {
  const pose = new WalkingPose();
  const other = isSidearm(id) ? 'rifle' : 'pistol';
  const gun = equip('pilot', id);
  gun.active = gun.loadout.selected;
  gun.state = 'ready';
  gun.loaded--;
  gun.step(1 / 120, pose, { ...neutralWalk, weapon: 'reload' });
  for (let i = 0; i < gun.spec.reload * 60; i++) gun.step(1 / 120, pose, neutralWalk);
  expect(gun.state).toBe('reloading');
  gun.step(1 / 120, pose, { ...neutralWalk, weapon: other });
  expect(gun.gripWeight).toBeCloseTo(1);
  expect(gun.loaded).toBe(gun.spec.capacity - 1);
  for (let i = 0; i < 250; i++) {
    const before = gun.gripWeight;
    gun.step(1 / 120, pose, neutralWalk);
    expect(Math.abs(gun.gripWeight - before)).toBeLessThan(0.06);
  }
  expect(gun.active).toBe(other);
  expect(gun.state).toBe('ready');
});
function equip(rig: Grip, id: Firearm) {
  const kit = issueLoadout();
  kit.selected = isSidearm(id) ? 'pistol' : 'rifle';
  if (isSidearm(id)) kit.inventory.carried.pistol = id;
  else kit.inventory.carried.rifle = id;
  return new GroundArsenal(
    {
      id: 'deck',
      floor: [{ x: 0, z: 0, height: 0, depth: 50, width: 50, grade: 0 }],
      obstacles: [],
    },
    'test',
    kit,
    [],
    rig,
  );
}
function part(scene: Object3D, name: string) {
  const node = scene.getObjectByName(name);
  if (!node) throw Error(name);
  return node;
}
describe.each(actors)('weapon fit on $rig', ({ rig, scale }) => {
  it.each(models)('draws, fires and reloads %s from the shared socket', (id) => {
    const gun = equip(rig, id);
    const pose = new WalkingPose();
    pose.aiming = true;
    pose.pitch = -0.105;
    pose.yaw = pose.orbit = 1.3;
    const step = (
      weapon?: 'toggle' | 'fire' | 'release' | 'reload' | 'pistol' | 'rifle',
      triggerHeld = false,
    ) => gun.step(1 / 120, pose, { ...neutralWalk, aim: true, weapon, triggerHeld }, scale);
    step(isSidearm(id) ? 'pistol' : 'rifle');
    for (let i = 0; i < Math.ceil(gun.spec.draw * 120) + 1; i++) step();
    expect(gun.gripWeight).toBe(1);
    const contact = gun.socketAt(new Point(), pose, scale);
    step('fire', true);
    if (gun.spec.charge) {
      for (let i = 0; i < 60; i++) step(undefined, true);
      step('release');
    }
    expect(gun.shots).toBe(1);
    expect(gun.lastModel).toBe(id);
    expect(contact.y).toBeCloseTo(grips[rig].height);
    expect(gun.muzzle.distanceTo(contact)).toBeCloseTo(firearms[id].barrel * grips[rig].size);
    for (let i = 0; i < 72; i++) step();
    step('reload');
    for (let i = 0; i < 60; i++) step();
    expect(gun.state).toBe('reloading');
    expect(gun.gripWeight).toBe(1);
    for (let i = 0; i < Math.ceil(gun.spec.reload * 120); i++) step();
    expect(gun.loaded).toBe(gun.spec.capacity);
    const next = isSidearm(id) ? 'rifle' : 'pistol';
    step(next);
    for (let i = 0; i < 270; i++) step();
    expect(gun.active).toBe(next);
    step('toggle');
    for (let i = 0; i < 145; i++) step();
    expect(gun.gripWeight).toBe(0);
    expect(gun.state).toBe('holstered');
  });
  it('keeps animated contacts attached, reversible and finite across the arsenal', async () => {
    const entry = productionAsset(`crew-${rig}`);
    const bytes = readFileSync(`public/assets/${entry.file}`);
    const { scene, animations } = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(Uint8Array.from(bytes).buffer, '');
    for (const clip of combatClips(rig)) expect(animations.some((c) => c.name === clip)).toBe(true);
    const frame = new Group(),
      harness = new Group(),
      mesh = new Group(),
      parent = new Group();
    parent.position.set(6, 7, -4);
    parent.rotation.y = 1.38;
    parent.add(scene, frame);
    frame.add(harness, mesh);
    const binding = bindWeaponRig(scene, rig);
    const mixer = new AnimationMixer(scene);
    const animate = combatMotion(mixer, animations, rig);
    const pose = new WalkingPose();
    const fit = fittings[rig];
    const head = part(scene, 'Head');
    const wrist = fit.bite ? null : part(scene, rig === 'gravel' ? 'ForePawR' : 'HandR');
    const coil = rig === 'cowl' ? part(scene, 'Coil8') : null;
    const rest = coil?.position.clone();
    let time = 0;
    for (const id of models) {
      const gun = equip(rig, id);
      gun.state = 'ready';
      for (const speed of [0, 1.3, 3.8, 0]) {
        time += 0.23;
        pose.time = gun.time = time;
        pose.travel += speed * 0.18;
        pose.speed = speed;
        animate(pose, gun, 'Engage', 12, false);
        const initial = (wrist ?? head).quaternion.clone();
        const contact = binding.update(frame, harness, gun, 0, 0, 1, false);
        if (wrist) {
          const fit = grips[rig];
          mesh.position.set(fit.side, fit.height, -fit.reach);
          mesh.scale.setScalar(fit.size);
          binding.grasp(mesh, 1, !isSidearm(id));
          const palm = wrist.localToWorld(new Vector3(0, rig === 'gravel' ? 0.15 : 0.083, 0));
          const handle = mesh.localToWorld(
            new Vector3(0.049, rig === 'gravel' ? -0.143 : -0.084, 0),
          );
          expect(palm.distanceTo(handle)).toBeLessThan(0.065);
        } else {
          const lip = head.localToWorld(new Vector3(0, fit.bite, fit.lip));
          expect(frame.localToWorld(contact.clone()).distanceTo(lip)).toBeLessThan(1e-5);
        }
        expect(harness.quaternion.length()).toBeCloseTo(1);
        if (coil && rest && speed > 0)
          expect(coil.position.distanceTo(rest)).toBeGreaterThan(0.012);
        binding.restore();
        expect((wrist ?? head).quaternion.equals(initial)).toBe(true);
      }
    }
    mixer.stopAllAction();
  });
});

it('keeps the beak on all eleven receivers throughout a complete animated pass', async () => {
  const entry = productionAsset('crew-crowbar');
  const bytes = readFileSync(`public/assets/${entry.file}`);
  const { scene, animations } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(Uint8Array.from(bytes).buffer, '');
  const head = part(scene, 'Head');
  const foot = part(scene, 'FootR');
  const wrist = part(scene, 'WristR');
  const { bite, lip } = fittings.crowbar;
  const frame = new Group(),
    harness = new Group();
  const deck = {
    id: 'flight',
    pilot: new SurfacePilot(),
    floor: [{ x: 0, z: 0, height: 0, width: 64, depth: 64, grade: 0 }],
    obstacles: [],
  };
  for (const weapon of models) {
    const mixer = new AnimationMixer(scene);
    const animate = combatMotion(mixer, animations, 'crowbar');
    const binding = bindWeaponRig(scene, 'crowbar');
    const player = new WalkingPose();
    const target = new PilotContact(deck.pilot);
    target.hp = 100;
    target.follow(player, 1);
    const pilotGun = new GroundArsenal(deck, 'pilot');
    const enemy = new GroundEnemy(
      deck,
      'raven',
      {
        family: 'bird',
        weapon,
        x: 0,
        z: -21,
        yaw: Math.PI,
        seed: 1,
        difficulty: 1,
      },
      target,
    );
    const { gun, pose, flight } = enemy;
    if (!flight) throw Error('Missing flight controller');
    let spread = 0,
      tuck = 0;
    for (let i = 0; i < 900; i++) {
      pilotGun.step(1 / 120, player, neutralWalk);
      enemy.step(1 / 120, player, pilotGun);
      if (i % 4) continue;
      frame.position.copy(pose.position);
      frame.rotation.y = pose.yaw;
      scene.position.copy(pose.position);
      scene.rotation.set(pose.incline, pose.yaw, pose.bank, 'YXZ');
      animate(pose, gun, enemy.state, 1, false, flight);
      const contact = binding.update(
        frame,
        harness,
        gun,
        -pose.pitch - 0.105,
        pose.orbit - pose.yaw,
        gun.gripWeight,
        false,
      );
      if (flight.active) {
        const point = head.localToWorld(new Vector3(0, bite, lip));
        expect(frame.localToWorld(contact.clone()).distanceTo(point)).toBeLessThan(1e-5);
        if (flight.phase === 'Fly') {
          const socket = gun.socketAt(new Point(), pose, enemy.profile.scale);
          expect(point.distanceTo(new Vector3().copy(socket))).toBeLessThan(0.19);
          spread = Math.max(
            spread,
            Math.abs(scene.worldToLocal(wrist.getWorldPosition(new Vector3())).x),
          );
          tuck = Math.max(tuck, scene.worldToLocal(foot.getWorldPosition(new Vector3())).y);
        }
      }
      binding.restore();
      if (!flight.active && flight.airShots) break;
    }
    expect(flight.airShots).toBeGreaterThan(0);
    expect(spread).toBeGreaterThan(0.35);
    expect(tuck).toBeGreaterThan(0.35);
    expect(foot.getWorldPosition(new Vector3()).y).toBeLessThan(0.055);
    mixer.stopAllAction();
  }
});
