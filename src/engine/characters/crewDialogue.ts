import type { Face } from '@/engine/fleet/career';
import type { CrewId } from './surveyWorkshop';
import type { PortSite } from './walkingPorts';

export type SpeechMood = 'neutral' | 'serious' | 'happy' | 'angry' | 'stressed';

interface Line {
  id: string;
  text: string;
  mood: SpeechMood;
}
interface Exchange {
  speaker: Face;
  greeting: Line;
  replies: readonly (Line & { question: string })[];
}

// Line IDs are stable across edits to the captions and the order of the questions.
// Audio and animation are presentation only. Neither can advance an interaction.
const clocks = {
  id: 'pip.clocks',
  question: 'What’s inside?',
  text: 'A box of station clocks. Socket says it’s only a problem if they all stop at once.',
  mood: 'happy',
} as const;
const service = {
  id: 'socket.service',
  question: 'How do I use it?',
  text: 'Check the price, then confirm hull repairs or fuel. Repairs cover worn fittings too. Press E near the ship to get back aboard.',
  mood: 'serious',
} as const;

export const radioContacts = [
  {
    speaker: 'pip',
    greeting: {
      id: 'pip.radio',
      text: 'Pip here. If you hear ticking, that’s my cargo. I’ve been listening to it all the way from Pelagos.',
      mood: 'stressed',
    },
    replies: [
      clocks,
      {
        id: 'pip.delivery',
        question: 'Running late?',
        text: 'Depends which clock you ask. I’m going with the one that says I have five minutes.',
        mood: 'happy',
      },
    ],
  },
  {
    speaker: 'socket',
    greeting: {
      id: 'socket.radio',
      text: 'Socket on the line. Need a tune-up? There’s a green service terminal in Survey Hangar 1.',
      mood: 'neutral',
    },
    replies: [
      service,
      {
        id: 'socket.field',
        question: 'Can I repair in the field?',
        text: 'You can land and walk out there. For repairs, bring the ship to a service berth. I need that connection.',
        mood: 'serious',
      },
    ],
  },
  {
    speaker: 'miso',
    greeting: {
      id: 'miso.radio',
      text: 'Miso here. I’ve got a shuttle full of sleeping passengers. Mind if I keep my voice down?',
      mood: 'happy',
    },
    replies: [
      {
        id: 'miso.route',
        question: 'Where are you headed?',
        text: 'Pelagos Haven. The clinic gets the first box off the shuttle. The night shift gets the second.',
        mood: 'neutral',
      },
      {
        id: 'miso.night',
        question: 'What do you bring the crew?',
        text: 'Tea. Six kinds. I once brought the wrong one and they still remind me every time I land.',
        mood: 'happy',
      },
    ],
  },
  {
    speaker: 'juniper',
    greeting: {
      id: 'juniper.radio',
      text: 'Juniper at the night relay. I hear you clearly. How’s the silence out there?',
      mood: 'neutral',
    },
    replies: [
      {
        id: 'juniper.watch',
        question: 'Who else is awake?',
        text: 'A survey crew on Rime, two couriers and a pilot who whistles every time the channel goes quiet.',
        mood: 'happy',
      },
      {
        id: 'juniper.check',
        question: 'Why keep watch?',
        text: 'When a ship misses a check-in, I want somebody to know where to start looking.',
        mood: 'serious',
      },
    ],
  },
] as const satisfies readonly Exchange[];

const local = {
  pip: {
    speaker: 'pip',
    greeting: {
      id: 'pip.hangar',
      text: 'Can you hear that ticking? This crate was quiet all the way from Pelagos.',
      mood: 'happy',
    },
    replies: [clocks],
  },
  socket: {
    speaker: 'socket',
    greeting: {
      id: 'socket.hangar',
      text: 'See the green screen beside my bench? It reads your ship through the berth connection.',
      mood: 'neutral',
    },
    replies: [service],
  },
  helios: {
    speaker: 'pip',
    greeting: {
      id: 'pip.helios',
      text: 'You made it down to Helios! Watch for the amber lines. It gets dark out on that apron.',
      mood: 'happy',
    },
    replies: [
      {
        id: 'pip.return',
        question: 'How do I get back?',
        text: 'Take the ramp up here, then open the pressure door and follow the lights to your ship. Press B if you lose the trail.',
        mood: 'serious',
      },
    ],
  },
  rime: {
    speaker: 'socket',
    greeting: {
      id: 'socket.rime',
      text: 'That blue coil catches the signal from the dishes up on the ridge. The ice keeps pulling it out of tune.',
      mood: 'neutral',
    },
    replies: [
      {
        id: 'socket.receiver',
        question: 'Where is the receiver?',
        text: 'Look for the amber scope on the back wall. The relay desk faces the apron doors.',
        mood: 'serious',
      },
    ],
  },
} as const satisfies Record<string, Exchange>;

export function localDialogue(actor: CrewId, site: PortSite | undefined) {
  if (actor === 'pip' && site === 'helios') return local.helios;
  if (actor === 'socket' && site === 'rime') return local.rime;
  return local[actor];
}

export type RadioContact = (typeof radioContacts)[number];
export type RadioLine = RadioContact['greeting'] | RadioContact['replies'][number];
export type DialogueId =
  | RadioLine['id']
  | (typeof local)[keyof typeof local]['greeting']['id']
  | (typeof local)[keyof typeof local]['replies'][number]['id']
  | 'resident.work'
  | 'resident.local'
  | 'resident.shift';
