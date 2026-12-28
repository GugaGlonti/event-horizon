import { z } from 'zod';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { Concourse } from '@/engine/characters/concourse';
import { type DialogueId, localDialogue } from '@/engine/characters/crewDialogue';
import { BankWalk, portWalk } from '@/engine/characters/fieldWalk';
import { InteractionLog, type InteractionResult } from '@/engine/characters/interactionLog';
import { type InteractionOffer, InteractionSelection } from '@/engine/characters/interactions';
import { type MaintenanceQuote, maintenanceQuote } from '@/engine/characters/maintenance';
import { type DeckAnchor, ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { directoryEntries, type WalkingDestination } from '@/engine/characters/portDirectory';
import { roamingResidentsEnabled } from '@/engine/characters/residentConfig';
import { ResidentPopulation } from '@/engine/characters/residentPopulation';
import { fullHealth, recommendedSuit, type SuitId } from '@/engine/characters/surfacePilot';
import type { CrewId, VisitTarget } from '@/engine/characters/surveyWorkshop';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import type { FleetContext } from '@/engine/fleet/fleetOperations';
import { type FleetProfile, fleetProfileSchema } from '@/engine/fleet/fleetTypes';
import { activeShip } from '@/engine/fleet/shipFit';
import { WalkingKeyboard } from '@/engine/input/WalkingKeyboard';
import { Vector3 } from '@/engine/math/linear';
import type { WalkSite } from '@/engine/network/SharedWalk';
import { readPose, type WalkState } from '@/engine/network/walking';
import type { Box } from '@/engine/physics/capsule';
import type { RealmScenario } from '@/engine/realms/realmTypes';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { ParkedPilot } from '@/features/fleet/PilotFleet';
import { populations } from './crewBindings';

// One disposable, tab-local visit. Never mix the lab's fleet with Main's private profile.
const key = 'event-horizon:character-lab:survey-visit:v1';
const savedVisit = z.strictObject({
  version: z.literal(1),
  system: z.literal('solara'),
  station: z.literal('solara-orbital'),
  port: z.literal('hangar-1'),
  shipId: z.string(),
  profile: fleetProfileSchema,
  destination: z.string().max(32).optional().catch(undefined),
  anchor: z
    .strictObject({
      x: z.number(),
      z: z.number(),
      yaw: z.number(),
      orbit: z.number(),
      pitch: z.number(),
    })
    .nullable(),
});

export function readVisit() {
  try {
    const parsed = savedVisit.safeParse(JSON.parse(sessionStorage.getItem(key) ?? 'null'));
    if (!parsed.success) return null;
    const save = parsed.data;
    const hull = activeShip(save.profile);
    if (
      hull.id !== save.shipId ||
      hull.model !== 'peregrine' ||
      (hull.status === 'destroyed' && (save.anchor || hull.site)) ||
      (hull.status !== 'destroyed' &&
        (hull.site?.systemId !== save.system || hull.site.stationId !== save.station))
    )
      return null;
    return save;
  } catch {
    return null;
  }
}

export const gate: Box = {
  center: new Vector3(1.13, 1.1, -1.434),
  half: new Vector3(0.06, 0.42, 0.63),
};

export interface WorkshopFocus {
  readonly target: VisitTarget;
  quote: MaintenanceQuote | null;
  feedback: string;
  reply: boolean;
  question?: 'shift' | 'work' | 'local';
  answered?: Set<DialogueId>;
}

export class HangarVisit {
  readonly residents: ResidentPopulation;
  readonly shared: WalkSite | undefined;
  private lastWalk: WalkState | undefined;
  blend = 1;

  readonly crew: Record<CrewId | 'juniper', 'loading' | 'ready' | 'failed'> = {
    juniper: 'ready',
    pip: 'loading',
    socket: 'loading',
  };
  private readonly selection: InteractionSelection;
  presented: InteractionOffer | null = null;
  get offer() {
    return this.selection.offer;
  }
  get target() {
    return this.selection.panel;
  }
  focus: WorkshopFocus | null = null;
  private readonly log: InteractionLog;
  result: InteractionResult | null = null;

  readonly keys = new WalkingKeyboard();
  readonly sampleKeys = () => this.keys.sample();
  private readonly obstacles: Box[] = [];
  access: ShipBoarding;
  rig: 'loading' | 'ready' | 'failed' = 'loading';
  message = '';
  saving = true;
  retry: (() => void) | undefined;
  private checkpointId: string | undefined;
  private stopKeys: (() => void) | undefined;
  private readonly saved: Pick<ParkedPilot, 'anchor' | 'destination' | 'pilotHealth'> | null;
  private readonly walkingFrame: readonly number[] | undefined;
  private readonly walkingY: number | undefined;
  readonly offline: boolean;
  private restored = false;
  private readonly streetStart: boolean;
  private readonly legacySuit: boolean;

  readonly field: BankWalk | null;
  readonly outdoors: BankWalk | null;
  readonly exitBlocked: boolean;
  readonly station: Concourse | null;
  readonly deck: Concourse | BankWalk;
  destination: WalkingDestination | undefined;

  get entries() {
    return this.station ? directoryEntries(this.station) : [];
  }

  constructor(
    profile: FleetProfile | { activeId: string; shared: WalkSite },
    saved: ReturnType<typeof readVisit>,
    scenario: RealmScenario | undefined,
    body: CelestialDefinition | undefined,
    main?: { saved: ParkedPilot | null; suit?: SuitId | undefined } & (
      | {
          location: NonNullable<ReturnType<typeof walkingBerth>>;
          field?: never;
          world: SystemRuntime;
        }
      | { field: BankWalk; location?: never }
    ),
    log = new InteractionLog(),
  ) {
    this.log = log;
    this.shared = 'shared' in profile ? profile.shared : undefined;
    this.offline = !!main;
    this.field =
      this.shared?.field ??
      main?.field ??
      (scenario?.id === 'pelagos-field' && body ? new BankWalk(body) : null);
    this.exitBlocked = !!this.field && !this.field.exitClear();
    const loc = scenario?.location;
    const berth =
      main?.location ??
      (loc?.kind === 'berth' && loc.port ? walkingBerth(loc.station, loc.port) : null);
    this.station =
      this.shared?.station ??
      (berth
        ? new Concourse(
            berth.key,
            scenario ? populations[scenario.id] : 'standard',
            berth.pad,
            (import.meta.env.DEV && scenario?.reserveLights === true) ||
              scenario?.id === 'helios-emergency' ||
              scenario?.id === 'rime-survey-emergency',
            'shared' in profile
              ? profile.shared.deck.layout
              : boardingLayouts[activeShip(profile).model],
            berth.site,
          )
        : null);
    this.outdoors =
      this.shared?.outdoors ??
      this.field ??
      (this.station?.surface && main?.location ? portWalk(main.world, this.station) : null);
    if (main && this.outdoors && main.suit) this.outdoors.pilot.suit = main.suit;
    this.legacySuit = !!main?.saved?.anchor && !main.suit && main.saved.pilotHealth === undefined;
    const deck = this.outdoors ?? this.station;
    if (!deck) throw new Error('Missing lab deck');
    this.deck = deck;
    this.residents = roamingResidentsEnabled
      ? new ResidentPopulation(this.station, this.outdoors)
      : new ResidentPopulation(null, null);

    this.access = new ShipBoarding(profile.activeId, this.obstacles, this.deck);
    this.selection = new InteractionSelection(
      this.station,
      this.outdoors,
      this.residents.contacts,
      this.crew,
      !!this.shared,
    );
    // Lab views use normal lease, support and collision checks in restore().
    const anchor =
      import.meta.env.DEV && !main?.saved && !this.shared && scenario?.parked
        ? scenario.walkingStart
        : undefined;
    // Only the Structure Laboratory supplies both an authored walking
    // viewpoint and a live surface berth. Saved visits keep their own frame.
    this.streetStart = !!(anchor && main?.location && !saved && scenario?.streetStart);
    this.saved = main?.saved ?? saved ?? (anchor ? { anchor } : null);
    this.walkingFrame = main?.saved?.walkingFrame;
    this.walkingY =
      this.walkingFrame ||
      this.station?.site === 'foundry' ||
      this.station?.mantaLifts ||
      this.station?.eclipseLift
        ? (main?.saved?.walkingY ?? (anchor && !saved ? scenario?.walkingStartY : undefined))
        : undefined;
    this.checkpointId = saved?.shipId;
  }

  present(state: WalkState, time: number, dt: number) {
    const previous = this.lastWalk;
    this.blend = Math.min(1, this.blend + dt * 20);
    const { actor } = state;
    const { access, outdoors, station } = this;
    if (previous !== state) {
      this.lastWalk = state;
      const initial = !access.walker;
      const changed =
        previous?.actor?.roaming !== actor?.roaming ||
        !!actor?.rotation.some((n, i) => n !== previous?.actor?.rotation[i]);
      access.mirror(state.mode, state.progress, state.returning, actor?.anchor);
      access.blocked = state.blocked;
      this.blend = changed || previous?.mode !== state.mode ? 1 : Math.min(1, dt * 20);
      if (outdoors) {
        outdoors.pilot.suit = state.suit;
        outdoors.pilot.health = state.health;
        if (!actor?.roaming) outdoors.resetGround();
        else if (changed) outdoors.followFrame(actor.rotation);
      }
      const walker = access.walker;
      if (walker && actor) {
        walker.previous.interpolate(walker.pose, walker.pose, 0);
        readPose(walker.pose, actor.pose);
        walker.grounded = actor.grounded;
        if (initial || changed) walker.previous.interpolate(walker.pose, walker.pose, 0);
      }
      if (!access.away) {
        this.destination = undefined;
        this.dismiss(true);
      }
      this.message = state.recovered ? 'Exposure incapacitated you. Recovered aboard ship.' : '';
    }
    const p = access.walker?.pose.position;
    outdoors?.current().city?.transit?.sync(time);
    outdoors?.checkConditions(p, dt);
    const subject = this.focus?.target;
    station?.step(
      time,
      dt,
      outdoors?.roaming ? undefined : p,
      subject?.id === 'socket',
      subject?.body,
    );
    this.residents.step(
      time,
      dt,
      access.walker?.pose,
      subject?.verb === 'chat' ? subject : undefined,
    );
    station?.door.setFraction(state.door);
    station?.wing?.setFraction(state.shutter ?? 0);
    if (roamingResidentsEnabled && state.attendant) station?.wing?.attendant.apply(state.attendant);
    if (subject && !this.reachable(subject)) this.dismiss(true);
    if (!this.focus) this.resolve();
  }

  resolve() {
    return this.focus ? null : this.selection.resolve(this.access);
  }

  select() {
    this.resolve();
    return this.target;
  }

  reachable(target: VisitTarget) {
    return this.selection.reachable(this.access, target);
  }

  consume(offer: InteractionOffer) {
    if (this.resolve() !== offer || offer.available !== 'ready') return false;
    this.selection.clear();
    return true;
  }

  open(
    target: VisitTarget,
    profile: FleetProfile | null,
    dock: FleetContext['dock'],
    offer = this.resolve(),
  ) {
    if (
      this.focus ||
      offer?.target !== target ||
      (target.verb !== 'chat' && target.verb !== 'examine' && !dock) ||
      (target.id === 'maintenance' && !profile) ||
      !this.consume(offer)
    )
      return false;
    this.focus = {
      target,
      quote:
        target.id === 'maintenance' && profile && dock ? maintenanceQuote(profile, dock) : null,
      feedback: '',
      reply: false,
    };
    this.message = this.access.blocked = '';
    this.listen(false);
    return true;
  }

  answer(focus: WorkshopFocus, question?: NonNullable<WorkshopFocus['question']>) {
    if (this.focus !== focus) return false;
    const { target } = focus;
    let lineId: DialogueId;
    if (target.verb === 'talk' && !focus.reply && !question) {
      lineId = localDialogue(target.id, this.station?.site).replies[0].id;
      focus.reply = true;
    } else if (
      target.verb === 'chat' &&
      question &&
      ['shift', 'work', 'local'].includes(question)
    ) {
      lineId = `resident.${question}`;
      focus.question = question;
    } else return false;
    focus.answered ??= new Set();
    if (!focus.answered.has(lineId)) {
      focus.answered.add(lineId);
      this.record(target.verb, 'accepted', lineId);
    }
    return true;
  }

  record(
    verb: InteractionResult['verb'],
    outcome: InteractionResult['outcome'],
    lineId?: DialogueId,
  ) {
    const target =
      verb === 'open' ? 'pressure-door' : verb === 'board' ? 'lift' : this.focus?.target.id;
    if (!target) return;
    this.result = this.log.record({
      channel: 'on-foot',
      systemId: this.station?.port.system ?? this.outdoors?.world?.definition.id ?? 'solara',
      multiplayer: !!this.shared,
      lineId,
      berth: this.deck.id,
      shipId: this.access.shipId,
      target,
      verb,
      outcome,
      destination: verb === 'browse' && outcome === 'accepted' ? this.destination : undefined,
    });
  }

  choose(focus: WorkshopFocus, destination: WalkingDestination) {
    if (
      this.focus !== focus ||
      focus.target.id !== 'directory' ||
      !this.entries.includes(destination) ||
      !this.reachable(focus.target)
    )
      return false;
    this.destination = destination;
    this.record('browse', 'accepted');
    this.focus = null;
    return true;
  }

  dismiss(cancelled = false) {
    this.selection.clear();
    if (!this.focus) return;
    this.record(this.focus.target.verb, cancelled ? 'cancelled' : 'closed');
    this.focus = null;
  }

  get room() {
    const p = this.access.walker?.pose.position;
    if (this.outdoors?.roaming) {
      const city = this.outdoors.current().city;
      return (p && (city?.venueAt(p) ?? city?.transit?.status(p))) ?? city?.name ?? 'On foot';
    }
    if (this.outdoors?.port && p && p.x >= 24.5 && p.z >= 24) return 'Street exit';
    return this.station?.room(p) ?? (this.offline || this.shared ? 'Landing site' : 'Silver Run');
  }

  get sheltered() {
    const walker = this.access.walker;
    return !!walker && !!this.outdoors?.sheltered(walker.pose.position);
  }

  step(dt: number, time: number) {
    this.station?.step(
      time,
      dt,
      this.outdoors?.roaming ? undefined : this.access.walker?.pose.position,
      this.focus?.target.id === 'socket',
      this.focus?.target.body,
    );
    const active = this.focus;
    const walker = this.access.walker;
    if (this.access.mode === 'walking' && this.outdoors?.conditions && !this.sheltered) {
      const { pilot, conditions } = this.outdoors;
      pilot.expose(conditions, dt);
      if (!pilot.health) return;
    }
    if (!active) this.access.tick(dt, this.keys.sample());
    else if (walker && this.outdoors) {
      // A conversation suspends ordinary input, but not the station clock.
      const transit = this.outdoors.current().city?.transit;
      if (transit) {
        transit.carry(walker, time);
        this.outdoors.followWalker(walker);
      }
    }
    this.residents.step(
      time,
      dt,
      this.access.walker?.pose,
      active?.target.verb === 'chat' ? active.target : undefined,
    );
    if (active) {
      if (!walker || !this.reachable(active.target)) {
        this.dismiss(true);
        this.message = 'Out of reach.';
        return;
      }
      const { x, z } = active.target.body.center;
      walker.face(x, z, dt);
      return;
    }
    if (!this.access.away) {
      this.destination = undefined;
      if (this.outdoors) this.outdoors.pilot.health = fullHealth;
    }
    this.resolve();
  }

  get obstructed() {
    return this.obstacles.length > 0;
  }
  toggleGate() {
    if (this.offline || this.shared) return;
    // Approaches have different timings. Never lower the gate into the pilot.
    if (this.obstructed) this.obstacles.pop();
    else if (!this.access.overlapsGate([gate])) this.obstacles.push(gate);
    this.access.blocked = '';
  }

  listen(enabled: boolean) {
    if (enabled && !this.stopKeys) this.stopKeys = this.keys.listen();
    if (!enabled && this.stopKeys) {
      this.stopKeys();
      this.stopKeys = undefined;
    }
  }

  unavailable(sim: CombatSimulation, profile: FleetProfile | null) {
    const { player, stations } = sim;
    if (
      !profile ||
      activeShip(profile).model !== this.access.layout.model ||
      player.config.fit?.model !== this.access.layout.model
    )
      return 'The fitted hull has changed.';
    if (
      profile.activeId !== this.access.shipId ||
      activeShip(profile).status !== 'deployed' ||
      player.health.destroyed ||
      player.transferring
    )
      return 'The deployed ship is unavailable.';
    const { surface, flightLocked } = player.controller;
    if (surface.phase !== 'landed') return 'Land and settle before leaving the seat.';
    if (this.field) {
      if (
        flightLocked ||
        stations?.leases.has(player.id) ||
        !stations?.world.definition.bodies.includes(this.field.body) ||
        !this.field.matches(surface)
      )
        return 'The ship has left the landing site.';
      return '';
    }
    const lease = stations?.leases.get(player.id);
    if (
      !flightLocked ||
      !this.station ||
      stations?.world.definition.id !== this.station.port.system ||
      !lease ||
      lease.approach ||
      `${lease.stationId}/${lease.portId}` !== this.deck.id ||
      stations.occupancy.get(this.deck.id) !== player.id
    )
      return this.station?.surface
        ? `Access requires the occupied ${this.station.port.name} pad.`
        : `Access requires your occupied berth at ${this.station?.berthName ?? 'the station'}.`;
    return '';
  }

  recover(profile: FleetProfile, reason: string) {
    this.dismiss(true);
    this.destination = undefined;
    this.listen(false);
    this.obstacles.length = 0;
    this.outdoors?.resetGround();
    if (this.outdoors) this.outdoors.pilot.health = fullHealth;
    this.access = new ShipBoarding(profile.activeId, this.obstacles, this.deck);
    this.message = reason;
  }

  private restoreAnchor(anchor: DeckAnchor) {
    if (this.exitBlocked) return false;
    if (this.streetStart) {
      const local = this.outdoors?.restoreStreet(anchor);
      return !!local && this.access.restore(local);
    }
    if (
      this.walkingFrame &&
      !this.outdoors?.restoreGround(this.walkingFrame, anchor.x, anchor.z, this.walkingY)
    )
      return false;
    // A cabin save follows the live car when the station clock has advanced.
    const lift = this.station?.eclipseLift;
    return this.access.restore(anchor, lift?.aboard(anchor) ? lift.floor.height : this.walkingY);
  }

  restore(sim: CombatSimulation, profile: FleetProfile) {
    if (this.restored || !this.saved) return;
    this.restored = true;
    if (sim.stations) this.station?.eclipseLift?.sync(sim.stations.world.time);
    if (activeShip(profile).status === 'destroyed') return;
    const reason = this.unavailable(sim, profile);
    if (reason) {
      this.checkpointId = undefined;
      this.message = 'Berth unavailable. Returned to a safe flight start.';
    } else if (this.saved.anchor && !this.restoreAnchor(this.saved.anchor)) {
      this.outdoors?.resetGround();
      this.message = 'Walking position unavailable. Returned to the parked seat.';
    } else {
      if (this.access.walker && this.outdoors?.conditions) {
        const { pilot, conditions } = this.outdoors;
        pilot.health = this.saved.pilotHealth ?? fullHealth;
        // Pre-selection saves were made with automatic protection. Preserve
        // their safety once, using the restored pilot's location.
        if (this.legacySuit) pilot.suit = recommendedSuit(conditions);
      }
      if (this.access.walker)
        this.destination = this.entries.find((id) => id === this.saved?.destination);
      this.message = 'Parked visit restored.';
    }
  }

  endpoint(sim: CombatSimulation, profile: FleetProfile): ParkedPilot | null {
    if (!this.offline || this.unavailable(sim, profile)) return null;
    const anchor = this.access.stableAnchor();
    const patch = this.outdoors?.current();
    const walker = this.access.walker;
    const platform = walker && patch?.city?.transit?.safeFrame(walker.pose.position, patch.frame);
    if (platform && anchor) anchor.x = anchor.z = 0;
    const walkingFrame =
      platform || (this.outdoors?.roaming ? patch?.frame.rotation.toArray() : undefined);
    // Platform recovery chooses a new tangent frame. Only retain a level
    // hint in a stationary street frame or a multilevel station.
    const walkingY =
      walker &&
      ((walkingFrame && !platform && patch?.city) ||
        this.station?.site === 'foundry' ||
        this.station?.mantaLifts ||
        this.station?.eclipseLift)
        ? walker.pose.position.y - walker.pose.airborneHeight
        : undefined;
    if (this.field && sim.stations)
      return {
        version: 2,
        pilotHealth: this.field.pilot.health,
        shipId: profile.activeId,
        model: this.access.layout.model,
        station: null,
        port: null,
        system: sim.stations.world.definition.id,
        body: this.field.body.id,
        direction: [...this.field.direction],
        walkingFrame,
        walkingY,
        orientation: [...this.field.orientation],
        destination: this.destination,
        anchor,
      };
    if (!this.station) return null;
    return {
      version: 1,
      pilotHealth: this.outdoors?.pilot.health,
      shipId: profile.activeId,
      model: this.access.layout.model,
      station: this.station.port.station,
      port: this.station.pad,
      walkingFrame,
      walkingY,
      destination: this.destination,
      anchor,
    };
  }

  checkpoint(sim: CombatSimulation, profile: FleetProfile) {
    if (this.offline || this.shared) return;
    if (this.station?.site !== 'orbital') return;
    const ship = activeShip(profile);
    const parked = !this.unavailable(sim, profile);
    if (!parked && !this.checkpointId) return;
    try {
      if (!parked && ship.status !== 'destroyed') {
        if (readVisit()?.shipId === this.checkpointId) sessionStorage.removeItem(key);
        this.checkpointId = undefined;
        return;
      }
      if (parked && !ship.site) return;
      const snapshot: z.infer<typeof savedVisit> = {
        version: 1,
        system: 'solara',
        station: 'solara-orbital',
        port: 'hangar-1',
        shipId: ship.id,
        profile,
        destination: parked ? this.destination : undefined,
        anchor: parked ? this.access.stableAnchor() : null,
      };
      sessionStorage.setItem(key, JSON.stringify(snapshot));
      this.checkpointId = ship.id;
      this.saving = true;
    } catch {
      this.saving = false;
    }
  }
}
