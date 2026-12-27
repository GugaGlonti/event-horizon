import { type RadioContact, type RadioLine, radioContacts } from './crewDialogue';
import type { InteractionLocation, InteractionLog } from './interactionLog';

export interface RadioCall {
  readonly playback: number;
  readonly revealed?: boolean;
  readonly contact: RadioContact;
  readonly line: RadioLine;
  readonly heard: readonly RadioLine['id'][];
}
export interface RadioView {
  readonly location: InteractionLocation;
  readonly call: RadioCall | null;
}

// A call is private to the pilot. Only the current set of numbered options
// can be submitted. Replaying a caption cannot produce new mission evidence.
export class CrewRadio {
  private view: RadioView | null = null;
  private readonly log: InteractionLog;
  constructor(log: InteractionLog) {
    this.log = log;
  }

  get current() {
    return this.view;
  }

  open(location: InteractionLocation) {
    if (this.view) return false;
    this.view = { location, call: null };
    return true;
  }

  private finish(outcome: 'closed' | 'cancelled') {
    const call = this.view?.call;
    if (this.view && call) {
      this.log.record({
        ...this.view.location,
        channel: 'radio',
        target: call.contact.speaker,
        verb: 'talk',
        lineId: call.line.id,
        outcome,
      });
    }
  }

  close(cancelled = false) {
    this.finish(cancelled ? 'cancelled' : 'closed');
    this.view = null;
  }

  reveal(view: RadioView) {
    if (view !== this.view || !view.call || view.call.revealed) return false;
    this.view = { ...view, call: { ...view.call, revealed: true } };
    return true;
  }

  choose(view: RadioView, slot: number) {
    if (view !== this.view || !Number.isInteger(slot) || slot < 0 || slot > 3) return false;
    const { call, location } = view;
    if (!call) {
      const contact = radioContacts[slot];
      if (!contact) return false;
      this.view = { location, call: { playback: 1, contact, line: contact.greeting, heard: [] } };
    } else if (slot === 3) {
      this.finish('closed');
      this.view = { location, call: null };
    } else if (slot === 2) {
      this.view = { location, call: { ...call, revealed: false, playback: call.playback + 1 } };
    } else {
      const line = call.contact.replies[slot];
      if (!line) return false;
      const repeat = call.heard.includes(line.id);
      if (!repeat) {
        this.log.record({
          ...location,
          channel: 'radio',
          target: call.contact.speaker,
          verb: 'talk',
          lineId: line.id,
          outcome: 'accepted',
        });
      }
      this.view = {
        location,
        call: {
          playback: call.playback + 1,
          contact: call.contact,
          line,
          heard: repeat ? call.heard : [...call.heard, line.id],
        },
      };
    }
    return true;
  }
}
