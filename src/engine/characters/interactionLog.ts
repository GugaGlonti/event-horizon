import type { DialogueId, RadioContact } from './crewDialogue';
import type { InteractionTarget } from './interactions';
import type { WalkingDestination } from './portDirectory';

export interface InteractionLocation {
  readonly systemId: string;
  readonly berth: string | null;
  readonly shipId: string;
  readonly multiplayer: boolean;
}

interface Interaction extends InteractionLocation {
  readonly channel: 'on-foot' | 'radio';
  readonly target: InteractionTarget['id'] | 'lift' | RadioContact['speaker'];
  readonly verb: InteractionTarget['verb'] | 'board' | 'lighting' | 'repair' | 'fuel';
  readonly destination?: WalkingDestination | undefined;
  readonly lineId?: DialogueId | undefined;
  readonly outcome: 'requested' | 'closed' | 'cancelled' | 'accepted' | 'rejected';
}
export interface InteractionResult extends Interaction {
  readonly actor: 'crew-pilot';
  readonly sequence: number;
}

// One stream per FlightSession, including successive visits. Readers keep their
// own cursor. A gap means evidence expired, never that a missing step succeeded.
export class InteractionLog {
  private sequence = 0;
  private readonly recent: InteractionResult[] = [];

  record(event: Interaction) {
    const result = Object.freeze({
      ...event,
      actor: 'crew-pilot' as const,
      sequence: ++this.sequence,
    });
    if (this.recent.length === 32) this.recent.shift();
    this.recent.push(result);
    return result;
  }

  since(sequence: number): readonly InteractionResult[] {
    return this.recent.filter((event) => event.sequence > sequence);
  }

  get latest() {
    return this.recent.at(-1);
  }
}
