// Repeatable tuning comparison. Keep the sight fixed to isolate model spread
// from corrections made by the player. The controller and arsenal own every tick.
import { neutralWalk, type WalkingInput } from '@/engine/characters/CharacterController';
import {
  type Firearm,
  firearms,
  models,
  type WeaponAction,
} from '@/engine/characters/groundWeapons';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { SurfacePilot } from '@/engine/characters/surfacePilot';

function measure(id: Firearm, moving: boolean, boost: boolean) {
  const visit = new ShipBoarding('bench', [], {
    id: 'bench',
    pilot: new SurfacePilot(),
    floor: [{ x: 0, z: 0, height: 0, width: 500, depth: 500, grade: 0 }],
    obstacles: [],
  });
  if (
    !visit.restore({
      x: visit.layout.entryX,
      z: visit.layout.entryZ,
      yaw: 0,
      orbit: 0,
      pitch: -0.105,
    })
  )
    throw Error('Missing deck');
  const gun = visit.arsenal;
  const step = (weapon?: WeaponAction, change: Partial<WalkingInput> = {}) =>
    visit.tick(1 / 120, { ...neutralWalk, weapon, ...change });
  if (boost) {
    step('adrenaline');
    for (let i = 0; i < 72; i++) step();
  }
  step(`carry-${id}`);
  if (gun.model !== id) throw Error('Equipment not issued');
  let draw = 0;
  while (gun.drawn && gun.remaining && draw < 200) {
    step();
    draw++;
  }
  const walk = visit.walker;
  if (!walk) throw Error('Missing walker');
  for (let i = 0; i < 120; i++) step(undefined, { forward: Number(moving), run: true });
  const sprint = walk.pose.speed;
  const start = walk.pose.position.x;
  let recoil = 0,
    maxDeviation = 0;
  for (let i = 0; i < 600; i++) {
    const before = gun.shots;
    const charge = gun.spec.charge;
    const ready = gun.cooldown <= 1e-8 && gun.loaded > 0 && !gun.burst;
    const release = charge > 0 && gun.charge >= charge;
    const action = release ? 'release' : ready && !gun.charge ? 'fire' : undefined;
    walk.pose.pitch = -0.105;
    step(action, {
      triggerHeld: !release,
      autoReload: false,
      steady: true,
      aim: true,
      right: Number(moving),
    });
    if (gun.shots !== before) {
      maxDeviation = Math.max(maxDeviation, Math.abs(gun.direction.x) * 1000);
      recoil = Math.max(recoil, gun.recoil);
    }
  }
  const strafe = walk.pose.position.x - start;
  const spent = firearms[id].capacity - gun.loaded;
  if (!spent || spent !== gun.shots) throw Error('Cell accounting failed');
  step('reload');
  let reload = 0;
  while (gun.remaining && reload < 600) {
    step();
    reload++;
  }
  return {
    model: gun.spec.name,
    moving,
    boost,
    drawTicks: draw,
    reloadTicks: reload,
    sprint: +sprint.toFixed(3),
    strafeMetres: +strafe.toFixed(3),
    shots: spent,
    peakKick: +recoil.toFixed(3),
    maxHorizontalMrad: +maxDeviation.toFixed(3),
  };
}
console.log(
  JSON.stringify(
    models.flatMap((id) => [
      measure(id, false, false),
      measure(id, true, false),
      measure(id, true, true),
    ]),
    null,
    2,
  ),
);
