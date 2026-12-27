import type { Concourse } from './concourse';
import type { BankWalk } from './fieldWalk';
import type { ShipBoarding } from './peregrineBoarding';
import type { ResidentContact } from './residentTraffic';
import { type CrewId, freightCrate, type VisitTarget, WorkshopSelection } from './surveyWorkshop';

type Availability = 'ready' | 'loading' | 'failed';
type Door = {
  readonly id: 'pressure-door';
  readonly verb: 'open';
  readonly label: string;
  readonly body: Concourse['door']['leaf'];
  readonly range: number;
  readonly height: number;
};
type Lift = {
  readonly id: 'lift';
  readonly verb: 'board';
  readonly label: string;
  readonly layout: ShipBoarding['layout'];
};

export type InteractionTarget = VisitTarget | Door | Lift;

// A short-lived capability. Even reacquiring the same actor after walking away
// issues a different object, so a delayed click can't act on a later visit.
export interface InteractionOffer {
  readonly target: InteractionTarget;
  readonly frame: ShipBoarding['deck'] | ReturnType<BankWalk['current']>;
  readonly available: Availability | 'crossing';
  readonly prompt: string;
}

export class InteractionSelection {
  private readonly sight = new WorkshopSelection();
  private readonly fixtures: readonly VisitTarget[];
  private readonly door: Door | null;
  private readonly lift: Lift;
  private current: InteractionOffer | null = null;

  private readonly station: Concourse | null;
  private readonly outdoors: BankWalk | null;
  private readonly residents: readonly ResidentContact[];
  private readonly crew: Record<CrewId, Availability>;

  constructor(
    station: Concourse | null,
    outdoors: BankWalk | null,
    residents: readonly ResidentContact[],
    crew: Record<CrewId, Availability>,
    layout: ShipBoarding['layout'],
    shared: boolean,
  ) {
    this.station = station;
    this.outdoors = outdoors;
    this.residents = residents;
    this.crew = crew;
    const fixtures: VisitTarget[] =
      station?.contacts.filter(
        (target) => !shared || (target.id !== 'maintenance' && target.id !== 'power'),
      ) ?? [];
    if (station?.site === 'orbital') fixtures.push(freightCrate);
    this.fixtures = fixtures;
    this.lift = { id: 'lift', verb: 'board', label: `Board ${layout.code}`, layout };
    this.door = station
      ? {
          id: 'pressure-door',
          verb: 'open',
          label: 'Open pressure door',
          body: station.door.leaf,
          range: station.door.range,
          height: 0.8,
        }
      : null;
  }

  get offer() {
    return this.current;
  }

  get panel() {
    const target = this.current?.target;
    return target && target.verb !== 'board' && target.verb !== 'open' ? target : null;
  }

  clear() {
    this.current = null;
  }

  private availability(target: InteractionTarget): Availability {
    if (target.verb === 'talk') return this.crew[target.id];
    const wing = this.station?.wing;
    if (wing && !wing.ready && (target === wing.front || target === wing.side)) return 'loading';
    return 'ready';
  }

  // The ring and door work from either direction. Their simulation volumes
  // take precedence over a conversation or an object behind the threshold.
  private pick(access: ShipBoarding) {
    const walker = access.walker;
    if (access.mode !== 'walking' || !walker?.grounded) return null;
    if (access.inReach && access.layout === this.lift.layout) return this.lift;
    const { pose } = walker;
    const { obstacles } = access.deck;
    if (!this.outdoors?.roaming && this.station && this.door) {
      const door = this.station.door;
      if (
        door.inReach(pose.position) &&
        this.sight.visible(pose, this.door, obstacles, door.blocker)
      )
        return this.door;
      const fixture = this.sight.select(pose, obstacles, this.panel, this.fixtures);
      if (fixture) return fixture;
    }
    return this.sight.select(pose, obstacles, this.panel, this.residents);
  }

  resolve(access: ShipBoarding) {
    const target = this.pick(access);
    if (!target) {
      this.clear();
      return null;
    }
    const frame = this.outdoors?.roaming ? this.outdoors.current() : access.deck;
    const available =
      target.verb === 'open' && this.station?.door.fraction === 1
        ? 'crossing'
        : this.availability(target);
    const last = this.current;
    if (last?.target === target && last.frame === frame && last.available === available)
      return last;
    const prompt =
      available === 'crossing'
        ? 'Door open · Cross'
        : available === 'failed'
          ? 'Crew model unavailable'
          : available === 'loading'
            ? target.verb === 'talk'
              ? 'Preparing crew…'
              : 'Preparing terminal…'
            : `E · ${target.label}`;
    this.current = { target, frame, available, prompt };
    return this.current;
  }

  // Keep the reservation through camera changes, but never through loss of
  // support, contact, visibility or room residency.
  reachable(access: ShipBoarding, target: VisitTarget) {
    const walker = access.walker;
    return (
      access.mode === 'walking' &&
      !!walker?.grounded &&
      !access.inReach &&
      this.availability(target) === 'ready' &&
      (target.verb === 'chat'
        ? this.residents.includes(target) &&
          (this.outdoors?.roaming || !this.station?.door.inReach(walker.pose.position))
        : !this.outdoors?.roaming && this.fixtures.includes(target)) &&
      this.sight.visible(walker.pose, target, access.deck.obstacles)
    );
  }
}
