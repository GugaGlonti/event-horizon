import type { Face } from '../src/engine/fleet/career';

// Art direction for the tracker. Proposed movements are planning targets, not game requirements.
const shared = [
  'Idle',
  'Walk',
  'Run',
  'Jump',
  'Turn',
  'Sit',
  'Stand',
  'Listen',
  'Talk',
  'Happy',
  'Angry',
  'Serious',
  'Stressed',
  'Laugh',
];
const canine = [...shared, 'Blink', 'Stop', 'Climb', 'Controls'];
export function movementPlan(faction: string, id: string) {
  switch (faction) {
    case 'dogs':
      return canine;
    case 'bears':
      return [...shared, 'Study'];
    case 'birds':
      return id === 'spur' ? shared : [...shared, 'Takeoff', 'Fly', 'Land', 'Perch'];
    case 'primates':
      return [...shared, 'Climb', 'Grasp'];
    case 'felines':
      return [...shared, 'Crouch', 'Pounce'];
    case 'reptiles': {
      const base = shared.filter((clip) => !['Jump', 'Run', 'Sit', 'Stand'].includes(clip));
      return [...base, id === 'glint' ? 'Climb' : id === 'bastion' ? 'Retract' : 'Swim'];
    }
    default:
      return shared;
  }
}

// Authored visual notes from the Blender recipes. A baked uniform is not an equippable item.
export const gear: Partial<Record<Face, string>> = {
  pip: 'Headset, plum saddlebags',
  socket: 'Goggles, orange tool pouches',
  voss: 'Peaked cap, rank bars, shoulder boards',
  latch: 'Rank bars, shoulder boards',
  kite: 'Officer collar, rank bars',
  needle: 'Officer collar, rank bars',
  patch: 'High collar, rank bars',
  vector: 'High collar, rank bars',
  fetch: 'Headset, high collar',
  whiteout: 'High collar',
  morrow: 'High collar',
  shortstack: 'Uniform collar',
  snooze: 'Uniform collar',
  corkscrew: 'Rounded jacket, cuffs',
  ballast: 'Uniform collar',
  bulkhead: 'Uniform collar',
  hearth: 'Rescue radio',
  north: 'Striped ice collar',
  gravel: 'Tow harness',
  guile: 'High burgundy collar',
};
