import { z } from 'zod';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { Concourse, type Population } from '@/engine/characters/concourse';
import { BankWalk, portWalk } from '@/engine/characters/fieldWalk';
import { type MaintenanceQuote, maintenanceQuote } from '@/engine/characters/maintenance';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { directoryEntries, type WalkingDestination } from '@/engine/characters/portDirectory';
import { fullHealth, recommendedSuit, type SuitId } from '@/engine/characters/surfacePilot';
import {
  type CrewId,
  WorkshopSelection,
  type WorkshopTarget,
} from '@/engine/characters/surveyWorkshop';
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

interface InteractionResult {
  actor: 'crew-pilot';
  berth: string;
  shipId: string;
  sequence: number;
  target: WorkshopTarget['id'] | 'pressure-door' | 'lift';
  verb: WorkshopTarget['verb'] | 'lighting' | 'repair' | 'fuel' | 'open' | 'board';
  destination?: WalkingDestination | undefined;
  outcome: 'closed' | 'cancelled' | 'accepted' | 'rejected';
}
export interface WorkshopFocus {
  readonly target: WorkshopTarget;
  quote: MaintenanceQuote | null;
  feedback: string;
  reply: boolean;
}

const populations: Partial<Record<string, Population>> = {
  'empty-hangar': 'empty',
  'workshop-pair': 'pair',
  'crowded-room': 'crowded',
};

export class HangarVisit {
  readonly shared: WalkSite | undefined;
  private lastWalk: WalkState | undefined;
  blend = 1;

  readonly crew: Record<CrewId, 'loading' | 'ready' | 'failed'> = {
    pip: 'loading',
    socket: 'loading',
  };
  private readonly selection = new WorkshopSelection();
  target: WorkshopTarget | null = null;
  focus: WorkshopFocus | null = null;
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
  readonly offline: boolean;
  private restored = false;
  private readonly legacySuit: boolean;

  readonly field: BankWalk | null;
  readonly outdoors: BankWalk | null;
  readonly exitBlocked: boolean;
  readonly station: Concourse | null;
  readonly deck: Concourse | BankWalk;
  destination: WalkingDestination | undefined;
  get guide() {
    return this.destination === 'ship';
  }

  get entries() {
    return this.station ? directoryEntries(this.station) : ['ship' as const];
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
  ) {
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
            scenario?.id === 'helios-emergency',
            'shared' in profile
              ? profile.shared.deck.layout
              : boardingLayouts[activeShip(profile).model],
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

    this.access = new ShipBoarding(profile.activeId, this.obstacles, this.deck);
    this.saved = main?.saved ?? saved;
    this.walkingFrame = main?.saved?.walkingFrame;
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
    outdoors?.checkConditions(p, dt);
    station?.step(time, dt, outdoors?.roaming ? undefined : p, false);
    station?.door.setFraction(state.door);
    if (!this.focus) this.select();
  }

  select() {
    const walker = this.access.walker;
    this.target =
      walker?.grounded &&
      !this.access.inReach &&
      !this.outdoors?.roaming &&
      this.station &&
      this.access.mode === 'walking'
        ? this.selection.select(
            walker.pose,
            this.deck.obstacles,
            this.target,
            this.station.contacts,
          )
        : null;
    if (this.shared && (this.target?.id === 'maintenance' || this.target?.id === 'power'))
      this.target = null;
    return this.target;
  }

  reachable(target: WorkshopTarget) {
    const walker = this.access.walker;
    return (
      this.access.mode === 'walking' &&
      !!walker?.grounded &&
      !this.outdoors?.roaming &&
      !!this.station?.contacts.includes(target) &&
      (!this.station.wing ||
        this.station.wing.ready ||
        (target !== this.station.wing.front && target !== this.station.wing.side)) &&
      (target.verb !== 'talk' || this.crew[target.id] === 'ready') &&
      this.selection.visible(walker.pose, target, this.deck.obstacles)
    );
  }

  open(target: WorkshopTarget, profile: FleetProfile | null, dock: FleetContext['dock']) {
    if (
      this.focus ||
      this.select() !== target ||
      !this.reachable(target) ||
      !dock ||
      (target.id === 'maintenance' && !profile)
    )
      return false;
    this.focus = {
      target,
      quote: target.id === 'maintenance' && profile ? maintenanceQuote(profile, dock) : null,
      feedback: '',
      reply: false,
    };
    this.message = this.access.blocked = '';
    this.listen(false);
    return true;
  }

  record(verb: InteractionResult['verb'], outcome: InteractionResult['outcome']) {
    const target =
      verb === 'open' ? 'pressure-door' : verb === 'board' ? 'lift' : this.focus?.target.id;
    if (!target) return;
    this.result = {
      actor: 'crew-pilot',
      berth: this.deck.id,
      shipId: this.access.shipId,
      sequence: (this.result?.sequence ?? 0) + 1,
      target,
      verb,
      outcome,
      destination: verb === 'browse' && outcome === 'accepted' ? this.destination : undefined,
    };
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
    this.target = null;
    return true;
  }

  dismiss(cancelled = false) {
    if (!this.focus) return;
    this.record(this.focus.target.verb, cancelled ? 'cancelled' : 'closed');
    this.focus = null;
    this.target = null;
  }

  get atDoor() {
    const walker = this.access.walker;
    return !!(
      !this.outdoors?.roaming &&
      walker?.grounded &&
      this.station?.door.inReach(walker.pose.position)
    );
  }

  get room() {
    if (this.outdoors?.roaming) return this.outdoors.current().city?.name ?? 'On foot';
    const p = this.access.walker?.pose.position;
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
    );
    const active = this.focus;
    const walker = this.access.walker;
    if (this.access.mode === 'walking' && this.outdoors?.conditions && !this.sheltered) {
      const { pilot, conditions } = this.outdoors;
      pilot.expose(conditions, dt);
      if (!pilot.health) return;
    }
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
    this.access.tick(dt, this.keys.sample());
    if (!this.access.away) {
      this.destination = undefined;
      if (this.outdoors) this.outdoors.pilot.health = fullHealth;
    }
    this.select();
  }

  get obstructed() {
    return this.obstacles.length > 0;
  }
  toggleGate() {
    if (this.offline || this.shared) return;
    // The test gate is above the lift bridge, never drop it across the pilot.
    const t = this.access.progress;
    if (t > 2.12 && t < 3.64) return;
    if (this.obstructed) this.obstacles.pop();
    else this.obstacles.push(gate);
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
        : 'Access requires Survey Hangar 1.';
    return '';
  }

  recover(profile: FleetProfile, reason: string) {
    this.dismiss(true);
    this.destination = undefined;
    this.target = null;
    this.listen(false);
    this.obstacles.length = 0;
    this.outdoors?.resetGround();
    if (this.outdoors) this.outdoors.pilot.health = fullHealth;
    this.access = new ShipBoarding(profile.activeId, this.obstacles, this.deck);
    this.message = reason;
  }

  restore(sim: CombatSimulation, profile: FleetProfile) {
    if (this.restored || !this.saved) return;
    this.restored = true;
    if (activeShip(profile).status === 'destroyed') return;
    const reason = this.unavailable(sim, profile);
    if (reason) {
      this.checkpointId = undefined;
      this.message = 'Berth unavailable. Returned to a safe flight start.';
    } else if (
      this.saved.anchor &&
      (this.exitBlocked ||
        (this.walkingFrame &&
          !this.outdoors?.restoreGround(
            this.walkingFrame,
            this.saved.anchor.x,
            this.saved.anchor.z,
          )) ||
        !this.access.restore(this.saved.anchor))
    ) {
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
        walkingFrame: this.field.roaming
          ? this.field.current().frame.rotation.toArray()
          : undefined,
        orientation: [...this.field.orientation],
        destination: this.destination,
        anchor: this.access.stableAnchor(),
      };
    if (!this.station) return null;
    return {
      version: 1,
      pilotHealth: this.outdoors?.pilot.health,
      shipId: profile.activeId,
      model: this.access.layout.model,
      station: this.station.port.station,
      port: this.station.pad,
      walkingFrame: this.outdoors?.roaming
        ? this.outdoors.current().frame.rotation.toArray()
        : undefined,
      destination: this.destination,
      anchor: this.access.stableAnchor(),
    };
  }

  checkpoint(sim: CombatSimulation, profile: FleetProfile) {
    if (this.offline || this.shared) return;
    if (this.field || this.station?.surface) return;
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
