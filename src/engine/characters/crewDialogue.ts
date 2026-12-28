import type { Face } from '@/engine/fleet/career';
import { pipDialogue, type SpeechMood, voiceFor } from './dialogueContent';
import type { PortSite } from './walkingPorts';
import type { CrewId } from './walkingTargets';

export type { SpeechMood };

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
const service = {
  id: 'socket.service',
  question: 'How do I repair my ship?',
  text: 'Select Repair Ship in the cockpit, then check the price and confirm. That covers the hull and worn fittings.',
  mood: 'serious',
} as const;

function withVoice<const T extends Exchange>(exchange: T) {
  return { ...exchange, voice: voiceFor(exchange.speaker) };
}

const radio = [
  pipDialogue.radio,
  {
    speaker: 'socket',
    greeting: {
      id: 'socket.radio',
      text: 'Socket on the line. Need a tune-up? Land at a service berth and open Repair Ship in the cockpit.',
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
] as const;

export const radioContacts = radio.map((contact) => withVoice(contact));

const local = {
  pip: withVoice(pipDialogue.hangar),
  socket: withVoice({
    speaker: 'socket',
    greeting: {
      id: 'socket.hangar',
      text: 'Your cockpit reads the ship through the berth connection. You can order repairs right from your seat.',
      mood: 'neutral',
    },
    replies: [service],
  }),
  helios: withVoice(pipDialogue.helios),
  heliosSocket: withVoice({
    speaker: 'socket',
    greeting: {
      id: 'socket.helios',
      text: 'Just checking in at Helios. How did your ship handle the descent?',
      mood: 'neutral',
    },
    replies: [radio[1].replies[1]],
  }),
  heliosJuniper: withVoice({
    speaker: 'juniper',
    greeting: {
      id: 'juniper.helios',
      text: 'I take the late check-ins from here. The terminal gets quiet between arrivals.',
      mood: 'neutral',
    },
    replies: [radio[3].replies[1]],
  }),
  rime: withVoice({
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
  }),
};

export function localDialogue(actor: CrewId, site: PortSite | undefined) {
  if (actor === 'juniper') return local.heliosJuniper;
  if (actor === 'pip' && site === 'helios') return local.helios;
  if (actor === 'socket' && site === 'helios') return local.heliosSocket;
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
