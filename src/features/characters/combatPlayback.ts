import { neutralWalk, WalkingPose } from '@/engine/characters/CharacterController';
import type { Deck } from '@/engine/characters/deck';
import { GroundArsenal } from '@/engine/characters/groundArsenal';
import { opponents } from '@/engine/characters/groundEnemy';
import type { Grip } from '@/engine/characters/groundGrip';
import {
  attacks,
  issueLoadout,
  type WeaponAction,
  weapons,
} from '@/engine/characters/groundWeapons';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import { stageMotions } from './motionStudy';

const handling = {
  'Draw & holster pistol': { kind: 'draw', slot: 'pistol', still: 0.24 },
  'Aim pistol': { kind: 'aim', slot: 'pistol', still: 0.25 },
  'Fire pistol · recoil': { kind: 'fire', slot: 'pistol', still: 0.45 },
  'Reload pistol': { kind: 'reload', slot: 'pistol', still: 0.5 },
  'Draw & holster rifle': { kind: 'draw', slot: 'rifle', still: 0.24 },
  'Aim rifle': { kind: 'aim', slot: 'rifle', still: 0.25 },
  'Fire rifle · recoil': { kind: 'fire', slot: 'rifle', still: 0.45 },
  'Reload rifle': { kind: 'reload', slot: 'rifle', still: 0.5 },
  'Throw grenade': { kind: 'throw', slot: 'pistol', still: 0.35 },
} as const;
const pilot = {
  'Bite & scratch': { kind: 'combo', slot: 'melee', still: 0.68 },
  'Charged bite': { kind: 'charge', slot: 'melee', still: 0.72 },
} as const;
const opponent = {
  'Melee strike': { kind: 'strike', slot: 'melee', still: 0.28 },
  'Hit reaction': { kind: 'hit', slot: 'pistol', still: 0.42 },
} as const;
const actions = { ...handling, ...pilot, ...opponent };
export type CombatAction = keyof typeof actions;
const names = Object.keys(actions) as CombatAction[];
const pilotActions = names.filter((name) => !(name in opponent));
const opponentActions = names.filter((name) => !(name in pilot));

const profiles = [{ rig: 'pilot', scale: 1 } as const, ...Object.values(opponents)];
export function combatProfile(id: string) {
  return profiles.find(({ rig }) => id === `crew-${rig}`);
}
export function combatActions(id: string): readonly CombatAction[] {
  const profile = combatProfile(id);
  return !profile ? [] : profile.rig === 'pilot' ? pilotActions : opponentActions;
}
export function combatAction(id: string, clip: string | undefined) {
  return combatActions(id).find((name) => name === clip);
}
export function stageOptions(actor: Parameters<typeof stageMotions>[0]) {
  const clips = stageMotions(actor);
  clips.splice(1, 0, ...combatActions(actor.id));
  return clips;
}

const deck: Deck = {
  id: 'character-stage',
  floor: [{ x: 0, z: 0, width: 45, depth: 45, grade: 0, height: 0 }],
  obstacles: [],
};
const { fixedStep } = FLIGHT_STEP_CONFIG;
const tick = (seconds: number) => Math.round(seconds / fixedStep);

// Scrub a short command recording on an isolated loadout. The gameplay arsenal
// owns handling, recoil, attacks and ordnance, including when seeking backwards.
export function combatPreview(rig: Grip, scale: number, action: CombatAction) {
  const pose = new WalkingPose();
  const gun = new GroundArsenal(deck, 'stage', issueLoadout(), [], rig);
  const input = { ...neutralWalk };
  const cues = new Map<number, WeaponAction>();
  const { kind, slot, still } = actions[action];
  let seconds = 1.4;
  if (kind === 'draw') {
    const duration = weapons[slot].draw;
    cues.set(tick(0.2), slot);
    cues.set(tick(0.65 + duration), 'toggle');
    seconds = 0.9 + 2 * duration;
  } else if (kind === 'reload') {
    cues.set(tick(0.25), 'reload');
    seconds = weapons[slot].reload + 0.5;
  } else if (kind === 'throw') {
    cues.set(1, 'ready-he');
    cues.set(tick(0.65), 'fire');
  } else if (slot === 'melee') {
    cues.set(tick(0.25), 'fire');
    if (kind === 'charge') cues.set(tick(0.85), 'release');
    if (kind === 'combo') cues.set(tick(0.35 + attacks.bite.cooldown), 'fire');
  } else if (kind === 'fire') {
    cues.set(tick(0.6), 'fire');
  } else if (kind === 'aim') seconds = 2.4;

  let frame = 0;
  function reset() {
    gun.clearOrdnance();
    gun.stow();
    gun.loadout = issueLoadout();
    gun.active = gun.loadout.selected = slot;
    gun.state = kind === 'draw' || kind === 'throw' ? 'holstered' : 'ready';
    if (kind === 'reload') gun.loaded--;
    gun.shots = gun.swings = gun.time = pose.time = frame = 0;
    gun.attack = 'bite';
    gun.lastAttack = -10;
    gun.throws.strength = 0;
    pose.aiming = kind === 'aim' || kind === 'throw' || kind === 'fire';
    pose.pitch = -0.105;
    input.aim = pose.aiming;
  }
  reset();
  return {
    pose,
    gun,
    deck,
    seconds,
    still,
    seek(phase: number) {
      const end = tick(seconds * Math.max(0, Math.min(1, phase)));
      if (end < frame) reset();
      while (frame < end) {
        frame++;
        input.weapon = cues.get(frame);
        input.triggerHeld = kind === 'charge' && frame < tick(0.85);
        if (kind === 'aim')
          pose.pitch = -0.105 - 0.28 * Math.sin((2 * Math.PI * frame) / tick(seconds));
        gun.step(fixedStep, pose, input, scale);
      }
      pose.time = gun.time;
      return kind === 'hit' ? gun.time - 0.55 : -1;
    },
  };
}
