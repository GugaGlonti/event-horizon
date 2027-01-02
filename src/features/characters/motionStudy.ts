import { ravenTiming } from '@/engine/characters/birdFlight';
import {
  dogs,
  runSpeed,
  runStride,
  walkSpeed,
  walkStride,
} from '@/engine/characters/CharacterController';
import roster from '@/engine/fleet/roster.json';
import { productionAsset } from '@/features/assets/assetCatalogue';

// Quick access to the original review cast. Every finished rig is selectable.
export const strideActors = [
  'crew-pilot',
  'crew-needle',
  'crew-shortstack',
  'crew-gravel',
  'crew-guile',
] as const;
export const extendedActors = ['crew-miso', 'crew-bramble', 'crew-juniper', 'crew-cowl'] as const;
export type ExtendedActor = (typeof extendedActors)[number];
export const studyActors = [...strideActors, ...extendedActors] as const;
export type StudyActor = `crew-${keyof typeof roster | 'pilot'}`;
const families = new Map<string, string>(
  Object.entries(roster).map(([id, row]) => [`crew-${id}`, row.folder.split('/')[0] ?? '']),
);
families.set('crew-pilot', 'dogs');
export function isActor(id: string): id is StudyActor {
  return families.has(id);
}
export const motionActors = Array.from(families.keys()).filter(isActor);
export function familyOf(id: StudyActor) {
  return families.get(id);
}

export const coreMotions = ['Run', 'Walk', 'Idle', 'Jump'] as const;
const extraGaits = ['Trot', 'Canter', 'Sprint'] as const;
export const dogMotions = [...coreMotions, ...extraGaits] as const;
const reactions = [
  'Idle',
  'Turn',
  'Listen',
  'Talk',
  'Happy',
  'Angry',
  'Serious',
  'Stressed',
  'Laugh',
] as const;
const grounded = ['Walk', 'Run', 'Jump', 'Sit', 'Stand', ...reactions] as const;
const repertoire = {
  'crew-miso': ['Pounce', 'Crouch', ...grounded],
  'crew-bramble': ['Grasp', 'Climb', ...grounded],
  'crew-juniper': ['Fly', 'Takeoff', 'Land', 'Perch', ...grounded],
  'crew-cowl': ['Slither', 'Coil', 'Hood', ...reactions],
} as const;
const actions = [
  ...dogMotions,
  ...grounded,
  'Pounce',
  'Crouch',
  'Climb',
  'Grasp',
  'Fly',
  'Takeoff',
  'Land',
  'Perch',
  'Slither',
  'Coil',
  'Hood',
  'Swim',
  'Dive',
  'Retract',
  'Blink',
  'Controls',
  'Stop',
  'Study',
] as const;
export type StudyMotion = (typeof actions)[number];
export function isMotion(name: string): name is StudyMotion {
  return actions.some((action) => action === name);
}
export function extended(actor: StudyActor): actor is ExtendedActor {
  return actor in repertoire;
}
export function stageMotions(actor: { id: string; animations: readonly { name: string }[] }) {
  const clips = actor.animations.map((a) => a.name);
  return isActor(actor.id) && familyOf(actor.id) === 'dogs' ? [...clips, ...extraGaits] : clips;
}
export function studyMotions(actor: StudyActor): readonly StudyMotion[] {
  const names = productionAsset(actor)
    .animations.map((a) => a.name)
    .filter(isMotion);
  const preferred: readonly StudyMotion[] = extended(actor)
    ? repertoire[actor]
    : familyOf(actor) === 'dogs'
      ? dogMotions
      : isBear(actor)
        ? coreMotions
        : [];
  return [...new Set([...preferred, ...names])];
}
export function transition(motion: StudyMotion) {
  return (
    motion === 'Sit' ||
    motion === 'Stand' ||
    motion === 'Takeoff' ||
    motion === 'Land' ||
    motion === 'Stop'
  );
}
export function isBear(actor: StudyActor) {
  return familyOf(actor) === 'bears';
}
export function usesStride(actor: StudyActor, motion: StudyMotion) {
  const family = familyOf(actor);
  if (family === 'felines') return motion === 'Walk' || motion === 'Run';
  return (family === 'dogs' || family === 'bears') && dogMotions.some((name) => name === motion);
}

export function originalMotion(motion: string) {
  return motion === 'Trot' ? 'Walk' : motion === 'Canter' || motion === 'Sprint' ? 'Run' : motion;
}

// Seconds, metres and fractions of a cycle. Separate lead timings give the trailing
// foreleg time to take the load before the leading paw reaches the ground.
// Bind-pose hip height in metres. Only quadrupeds with the shared paw
// solver need stride calibration. Long limbs increase reach, mass slows cadence.
const hips: Partial<Record<StudyActor, number>> = {
  'crew-pilot': 0.409,
  'crew-voss': 0.542,
  'crew-corkscrew': 0.447,
  'crew-kulula': 0.447,
  'crew-fetch': 0.409,
  'crew-latch': 0.448,
  'crew-shortstack': 0.197,
  'crew-snooze': 0.258,
  'crew-patch': 0.456,
  'crew-kite': 0.311,
  'crew-socket': 0.335,
  'crew-needle': 0.608,
  'crew-ballast': 0.481,
  'crew-whiteout': 0.413,
  'crew-pip': 0.254,
  'crew-vector': 0.39,
  'crew-bulkhead': 0.271,
  'crew-morrow': 0.351,
  'crew-miso': 0.266,
  'crew-sable': 0.466,
  'crew-rake': 0.577,
  'crew-regent': 0.56,
  'crew-saffron': 0.241,
  'crew-ripple': 0.36,
  'crew-spool': 0.303,
  'crew-meridian': 0.372,
  'crew-lodestar': 0.389,
  'crew-inkwell': 0.503,
  'crew-fizz': 0.425,
  'crew-ruckus': 0.352,
  'crew-ricochet': 0.335,
  'crew-velvet': 0.442,
  'crew-lien': 0.368,
  'crew-vespers': 0.384,
  'crew-hearth': 0.598,
  'crew-north': 0.785,
  'crew-gravel': 0.72,
  'crew-guile': 0.5,
  'crew-kettle': 0.569,
  'crew-fennel': 0.612,
  'crew-trestle': 0.806,
  'crew-truffle': 0.58,
  'crew-ember': 0.641,
  'crew-dory': 0.655,
  'crew-sorrel': 0.691,
  'crew-button': 0.554,
  'crew-marzipan': 0.533,
  'crew-brine': 0.753,
  'crew-pike': 0.673,
  'crew-pewter': 0.737,
  'crew-guga': 0.72,
};
function runFor(actor: StudyActor) {
  const hip = hips[actor];
  if (!hip) throw Error(`No paw gait for ${actor}`);
  const deck = actor in dogs;
  if (deck) {
    const scale = dogs[actor as keyof typeof dogs].scale;
    return {
      deck,
      seconds: runStride / runSpeed,
      stride: runStride * scale,
      stance: 0.266,
      lead: 1 / 12,
      catch: 0.5,
      arch: 0.16,
    };
  }
  if (isBear(actor)) {
    const size = hip / 0.72;
    const heavy = hip >= 0.67;
    const panda = actor === 'crew-kettle' || actor === 'crew-marzipan';
    return {
      deck,
      seconds: 0.72 * size + (panda ? 0.094 : 0),
      stride: (heavy ? 2.08 : 2.23) * size,
      stance: heavy ? 0.36 : panda ? 0.37 : 0.29,
      lead: heavy ? 0.165 : 0.13,
      catch: heavy ? 0.39 : 0.43,
      arch: 0,
    };
  }
  if (familyOf(actor) === 'felines') {
    const size = hip / 0.266;
    const sprinter = actor === 'crew-fizz';
    const stocky = actor === 'crew-spool' || actor === 'crew-regent' || actor === 'crew-rake';
    return {
      deck,
      seconds: 0.38 * Math.sqrt(size) * (sprinter ? 0.81 : stocky ? 1.12 : 1),
      stride: (sprinter ? 1.21 : stocky ? 0.94 : 1.04) * size,
      stance: stocky ? 0.26 : 0.21,
      lead: 0.093,
      catch: 0.45,
      arch: sprinter ? 0.27 : stocky ? 0.16 : 0.21,
    };
  }
  const compact = isCompact(actor);
  const swift = actor === 'crew-needle';
  const heavy = actor === 'crew-ballast' || actor === 'crew-bulkhead';
  return {
    deck,
    seconds: swift ? 0.44 : compact ? 0.3 : 0.4 * Math.sqrt(hip / 0.409) * (heavy ? 1.18 : 1),
    stride: swift ? 2.92 : compact ? hip * 3.6 : hip * 3.93,
    stance: swift ? 0.2 : compact || heavy ? 0.26 : 0.24,
    lead: swift ? 0.085 : compact ? 0.115 : 0.105,
    catch: compact ? 0.44 : 0.46,
    arch: swift ? 0.27 : compact ? 0.045 : heavy ? 0.11 : 0.18,
  };
}
export function isCompact(actor: StudyActor) {
  return actor === 'crew-shortstack' || actor === 'crew-snooze' || actor === 'crew-bulkhead';
}

export function studyGait(actor: StudyActor, motion: StudyMotion) {
  const run = runFor(actor);
  switch (motion) {
    case 'Walk':
      return {
        ...run,
        seconds: run.deck
          ? walkStride / walkSpeed
          : familyOf(actor) === 'felines'
            ? run.seconds * 2.29
            : run.seconds * 1.82,
        stride: run.deck
          ? (walkStride * run.stride) / runStride
          : familyOf(actor) === 'felines'
            ? run.stride * 0.308
            : isBear(actor)
              ? run.stride * 0.34
              : actor === 'crew-needle'
                ? 0.74
                : run.stride * 0.35,
        stance: 0.61,
        lead: 0.5,
        catch: 0.24,
        arch: 0,
      };
    case 'Trot':
      return {
        ...run,
        seconds: run.seconds * 1.28,
        stride: actor === 'crew-needle' ? 1.24 : run.stride * 0.51,
        stance: 0.395,
        lead: 0.5,
        catch: 0.5,
        arch: 0,
      };
    case 'Canter':
      return {
        ...run,
        seconds: run.seconds * 1.16,
        stride: run.stride * 0.68,
        stance: 0.29,
        lead: 0.245,
        catch: 0.26,
        arch: run.arch * 0.62,
      };
    case 'Sprint':
      return {
        ...run,
        seconds: run.seconds * 0.9,
        stride: run.stride * 1.16,
        stance: run.stance * 0.82,
        lead: 0.075,
        arch: run.arch * 1.15,
      };
    case 'Idle':
    case 'Jump':
      return { ...run, stride: 0, seconds: motion === 'Idle' ? 5.2 : 1.28 };
    default:
      return run;
  }
}
export type StudyGait = ReturnType<typeof studyGait>;

export function footfall(gait: StudyGait, fore: boolean, left: boolean) {
  // The deck probes use the controller's original ordering and distance phase.
  if (gait.deck && (gait.stance === 0.61 || (gait.catch === 0.5 && gait.arch > 0))) {
    const walk = gait.stance === 0.61;
    return {
      contact: walk
        ? (fore ? 0 : 0.75) + (left ? 0 : 0.5) - (!fore && !left ? 1 : 0)
        : (fore ? 0.5 : 0) + (left ? 0 : gait.lead),
      stance: gait.stance,
    };
  }
  // Reverse the lead between the two pairs in the rotary gallop.
  const rotary = gait.arch > 0 && gait.catch > 0.4;
  const late = fore && rotary ? left : !left;
  return {
    contact: (fore ? gait.catch : 0) + (late ? gait.lead : 0),
    stance: gait.stance + (late ? 0.012 : -0.012),
  };
}

export function studyTiming(actor: StudyActor, motion: StudyMotion, seconds: number) {
  if (usesStride(actor, motion)) return studyGait(actor, motion);
  const size = productionAsset(actor).dimensions[1];
  const family = familyOf(actor);
  const duration: Partial<Record<StudyMotion, number>> = {
    Idle: 4.6,
    Jump: family === 'felines' ? 1.1 * Math.sqrt(size / 0.589) : seconds,
    Pounce: family === 'felines' ? 1.45 * Math.sqrt(size / 0.589) : seconds,
    Crouch: 2.26,
    Fly: wingbeat[actor] ?? 0.45,
    Takeoff: ravenTiming.Takeoff,
    Land: ravenTiming.Land,
    Perch: 3.45,
    Grasp: 2.15,
    Climb: family === 'primates' ? seconds * 1.11 : seconds,
    Hood: 2.3,
    Coil: 2.82,
    Slither: 1.86,
    Listen: 2.3,
    Serious: 2.48,
    Happy: 2.04,
    Stressed: 1.94,
  };
  if (family === 'birds' && (motion === 'Walk' || motion === 'Run'))
    return { seconds: seconds * Math.sqrt(size / 0.694), stride: 0 };
  if (family === 'reptiles' && motion === 'Walk')
    return {
      seconds:
        actor === 'crew-bastion'
          ? 2.86
          : actor === 'crew-plumbline'
            ? 2.35
            : actor === 'crew-glint' || actor === 'crew-damson'
              ? 0.68
              : seconds,
      stride: 0,
    };
  if (actor === 'crew-blende' && (motion === 'Climb' || motion === 'Grasp' || motion === 'Walk'))
    return { seconds: seconds * 1.65, stride: 0 };
  return { seconds: duration[motion] ?? seconds, stride: 0 };
}

// Authored art direction for one complete wingbeat, in seconds.
const wingbeat: Partial<Record<StudyActor, number>> = {
  'crew-juniper': 0.45,
  'crew-sprig': 0.16,
  'crew-cinder': 0.19,
  'crew-plummet': 0.18,
  'crew-crosswind': 0.28,
  'crew-crowbar': ravenTiming.Fly,
  'crew-keening': 0.47,
  'crew-sundial': 0.65,
  'crew-finial': 0.49,
  'crew-tiller': 0.34,
  'crew-clinker': 0.4,
  'crew-riptide': 0.48,
  'crew-pyre': 0.73,
  'crew-vellum': 0.6,
};
