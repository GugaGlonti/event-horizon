import { Quaternion, Vector3 } from 'three';
import { alignmentSeconds } from '@/engine/navigation/alignmentPath';
import { type NavigationContact, navigationContacts } from '@/engine/navigation/contacts';
import {
  HYPERSPACE_TIMING,
  HyperspaceController,
  hyperspaceDuration,
} from '@/engine/navigation/HyperspaceController';
import { departureBearing, departureWaypoint } from '@/engine/navigation/hyperspaceDeparture';
import {
  departureObstruction,
  departureWindow,
  planDepartureDirection,
  routeArrival,
  travelDirection,
  travelDistance,
} from '@/engine/navigation/hyperspaceRoute';
import { NavigationComputer } from '@/engine/navigation/NavigationComputer';
import type { RealmDefinition } from '@/engine/realms/realmTypes';
import { MAIN_REALM } from '@/engine/realms/realmWorlds';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import { HyperdriveAudio } from '@/features/exploration/HyperdriveAudio';
import { JUMP_MOTION } from '@/features/flight/HyperspaceFlight';
import {
  type DepartureGuidance,
  type MapView,
  useExplorationStore,
} from '@/stores/explorationStore';

interface Callbacks {
  steeringRate?: () => number;
  brakingScale?: () => number;
  travelMaxSpeed?: () => number;
  isCockpit?: () => boolean;
  onPause: () => void;
  onMapChange: (open: boolean) => void;
  onDepart: (
    direction: Readonly<Vector3>,
    launchDirection: Readonly<Vector3>,
    start: Readonly<Vector3>,
    horizon: number,
  ) => void;
  onCommit: (system: SystemRuntime, pose: ReturnType<typeof routeArrival>) => void;
  onRestore: (contactId?: string) => void;
  onError: (message: string) => void;
  onGuide?: () => void;
  onTargetChange?: () => void;
  isDepartureAutopiloted?: (destinationId: string) => boolean;
  onWaypointAvailabilityChange?: () => void;
}
type SystemLoader = (id: string, signal: AbortSignal) => Promise<StarSystemDefinition>;

/** One cancellable journey. Preparation is asynchronous; activation is an atomic, masked commit. */
export class ExplorationSession {
  world: SystemRuntime;
  readonly navigation = new NavigationComputer();
  readonly jump = new HyperspaceController();
  readonly audio = new HyperdriveAudio();
  private readonly callbacks: Callbacks;
  private readonly loader: SystemLoader;
  private readonly lastPosition = new Vector3();
  private readonly lastOrientation = new Quaternion();
  private readonly direction = new Vector3();
  private readonly launchDirection = new Vector3();
  private prepared: SystemRuntime | null = null;
  private preparation: AbortController | null = null;
  private generation = 0;
  private clock = 0;
  private publicationElapsed = 0;
  private arrivalElapsed = 0;
  private suspended = false;
  private disposed = false;
  private sourceId: string | null = null;
  private departureContact: NavigationContact | undefined;
  private arrivalContact: { id: string; automatic: boolean } | undefined;
  private departureDestination: string | null = null;
  private departureWaypoint: { id: string; point: Vector3; locked: boolean } | null = null;
  private confirmedTargetId: string | null = null;

  get navigationLock() {
    return this.confirmedTargetId === this.navigation.targetId ? this.confirmedTargetId : null;
  }

  get departureLock() {
    return this.departureWaypoint?.locked ? this.departureWaypoint : null;
  }

  lockDepartureWaypoint = () => {
    if (!this.departureWaypoint) return false;
    this.departureWaypoint.locked = true;
    this.callbacks.onTargetChange?.();
    this.publish();
    return !!this.departureLock;
  };
  private departurePlanTime = -Infinity;
  private readonly departurePlanPosition = new Vector3();
  private failPreparation = false;

  readonly realm: RealmDefinition;

  constructor(
    callbacks: Callbacks,
    loader?: SystemLoader,
    realm: RealmDefinition = MAIN_REALM,
    startId = realm.startSystemId,
    time = 0,
  ) {
    this.realm = realm;
    const start = this.systems.find((system) => system.id === startId);
    if (!start) throw new Error('Starting system is missing.');
    this.clock = time;
    this.world = new SystemRuntime(start, time);
    this.navigation.select(start.defaultTargetId, this.world);
    this.callbacks = callbacks;
    this.loader =
      loader ??
      (async (id, signal) => {
        await Promise.resolve();
        signal.throwIfAborted();
        if (this.failPreparation) {
          this.failPreparation = false;
          throw new Error('Simulated destination preparation failure.');
        }
        const definition = this.systems.find((system) => system.id === id);
        if (!definition) throw new Error('That star system is not charted in this realm.');
        return definition;
      });
  }

  get systems() {
    return this.realm.systems;
  }

  failNextLabPreparation() {
    if (!import.meta.env.DEV || this.realm.metadata.category !== 'TEST' || this.jump.busy)
      return false;
    this.failPreparation = true;
    return true;
  }

  clearLabPreparationFailure() {
    this.failPreparation = false;
  }

  canOpenMap(view: MapView = 'local') {
    switch (view) {
      case 'galaxy':
        return this.realm.metadata.hyperspace;
      case 'local':
        return this.world.positions.size > 0;
    }
  }

  get isSuspended() {
    return this.suspended;
  }

  get awaitingJumpClearance() {
    return this.authorizing !== null;
  }

  mount(
    position: Readonly<Vector3> = this.lastPosition,
    orientation: Readonly<Quaternion> = this.lastOrientation,
  ) {
    this.disposed = false;
    if (this.realm.metadata.hyperspace) this.audio.prepare();
    this.lastPosition.copy(position);
    this.lastOrientation.copy(orientation);
    this.publish();
  }

  syncPose(position: Readonly<Vector3>, orientation: Readonly<Quaternion>) {
    this.lastPosition.copy(position);
    this.lastOrientation.copy(orientation);
    this.publish();
  }

  openMap = (view: MapView = 'local') => {
    if (!this.canOpenMap(view) || this.jump.busy || this.authorizing) return false;
    const { overlay } = useExplorationStore.getState();
    if (overlay === view) return true;
    useExplorationStore.setState({ overlay: view, error: null });
    if (!overlay) this.callbacks.onMapChange(true);
    this.publish();
    return true;
  };
  closeMap = () => {
    if (this.authorizing === 'manual')
      this.cancelJump('Travel request cancelled. Holding in the current system.');
    if (!useExplorationStore.getState().overlay) return;
    useExplorationStore.setState({ overlay: null });
    this.callbacks.onMapChange(false);
  };
  selectDestination = (id: string) => {
    if (
      this.realm.metadata.hyperspace &&
      !this.jump.busy &&
      !this.authorizing &&
      this.systems.some((system) => system.id === id)
    ) {
      if (id !== this.departureDestination) this.cancelDeparture();
      useExplorationStore.setState({ destinationId: id, error: null });
    }
  };
  selectTarget = (id: string | null, confirmed = true) => {
    if (!this.navigation.select(id, this.world)) return;
    if (this.departureDestination) this.cancelDeparture();
    if (id !== this.confirmedTargetId) this.callbacks.onTargetChange?.();
    this.confirmedTargetId = confirmed ? id : null;
    if (this.departureWaypoint) this.departureWaypoint.locked = false;
    this.publish();
  };
  refreshDepartureWaypoint() {
    this.departureWaypoint = null;
    this.publish();
  }

  toggleSound = () => {
    const enabled = !useExplorationStore.getState().soundEnabled;
    useExplorationStore.setState({ soundEnabled: enabled });
    if (!enabled) this.audio.stop();
  };

  canDepart: (() => string | null) | null = null;
  authorizeJump: ((contactId?: string) => Promise<boolean>) | null = null;
  prepareNetworkDestination: ((id: string, signal: AbortSignal) => Promise<void>) | null = null;
  private authorizing: 'manual' | 'autopilot' | null = null;
  cancelDeparture = () => {
    if (
      this.departureLock ||
      (this.departureDestination &&
        this.callbacks.isDepartureAutopiloted?.(this.departureDestination))
    )
      this.callbacks.onTargetChange?.();
    this.departureDestination = null;
    this.departureContact = undefined;
    this.departureWaypoint = null;
    useExplorationStore.setState({ departure: null });
  };

  prepareDeparture(id: string, contact?: NavigationContact) {
    this.departureContact = contact;
    this.departureDestination = id;
    this.departureWaypoint = null;
    this.closeMap();
    this.publish();
    this.callbacks.onGuide?.();
  }

  estimatedJumpSeconds(target: StarSystemDefinition) {
    const distance = travelDistance(this.world.definition, target);
    if (!distance) return 0;
    return (
      this.estimatedTurnSeconds(target) -
      HYPERSPACE_TIMING.overlapSeconds +
      HYPERSPACE_TIMING.ACCELERATING +
      hyperspaceDuration(distance) +
      HYPERSPACE_TIMING.EXITING
    );
  }

  estimatedTurnSeconds(target: StarSystemDefinition) {
    const direction = travelDirection(this.world.definition, target);
    const launch = planDepartureDirection(
      this.world,
      this.lastPosition,
      direction,
      JUMP_MOTION.entryDistanceM,
      departureWindow(this.world.definition, target),
    );
    return alignmentSeconds(
      this.lastOrientation,
      launch ?? direction,
      this.callbacks.steeringRate?.(),
    );
  }

  private checkDeparture() {
    if (!this.realm.metadata.hyperspace) return false;
    const destination = useExplorationStore.getState().destinationId;
    const target = this.systems.find((system) => system.id === destination);
    if (this.jump.phase !== 'IDLE' || !target || target.id === this.world.definition.id) {
      this.jump.request(
        this.world.definition.id,
        destination,
        this.systems.map((system) => system.id),
      );
      useExplorationStore.setState({ error: this.jump.error ?? 'Hyperdrive is cooling down.' });
      return false;
    }
    const reason = this.canDepart?.();
    if (reason) {
      useExplorationStore.setState({ error: reason });
      return false;
    }
    travelDirection(this.world.definition, target, this.direction);
    const launch = planDepartureDirection(
      this.world,
      this.lastPosition,
      this.direction,
      JUMP_MOTION.entryDistanceM,
      departureWindow(this.world.definition, target),
    );
    if (!launch) {
      this.departureDestination = target.id;
      this.departureWaypoint = null;
      this.closeMap();
      useExplorationStore.setState({ error: null });
      this.publish();
      this.callbacks.onGuide?.();
      return false;
    }
    this.launchDirection.copy(launch);
    return true;
  }

  private departureReadout(): DepartureGuidance | null {
    if (!this.departureDestination) return null;
    const target = this.systems.find((system) => system.id === this.departureDestination);
    if (!target) return null;
    travelDirection(this.world.definition, target, this.direction);
    const horizon = departureWindow(this.world.definition, target);
    const launch = planDepartureDirection(
      this.world,
      this.lastPosition,
      this.direction,
      JUMP_MOTION.entryDistanceM,
      horizon,
    );
    const obstruction =
      !launch &&
      departureObstruction(
        this.world,
        this.lastPosition,
        this.direction,
        JUMP_MOTION.entryDistanceM,
        horizon,
      );
    // Only active guidance pins a point. A manual lock follows the nearest safe exit.
    const autopiloted = this.callbacks.isDepartureAutopiloted?.(target.id);
    if (launch && !autopiloted) this.departureWaypoint = null;
    if (
      obstruction &&
      !autopiloted &&
      (!this.departureWaypoint ||
        this.clock - this.departurePlanTime > 0.5 ||
        this.lastPosition.distanceToSquared(this.departurePlanPosition) > 500 ** 2 ||
        !planDepartureDirection(
          this.world,
          this.departureWaypoint.point,
          this.direction,
          JUMP_MOTION.entryDistanceM,
          horizon,
        ))
    ) {
      const waypoint = departureWaypoint(this.world, this.lastPosition, target);
      this.departureWaypoint = waypoint
        ? {
            id: target.id,
            point: new Vector3().copy(waypoint),
            locked: this.departureWaypoint?.locked ?? false,
          }
        : null;
      this.departurePlanPosition.copy(this.lastPosition);
      this.departurePlanTime = this.clock;
    }
    const waypoint = this.departureWaypoint?.point;
    const reason = this.canDepart?.();
    return {
      destinationId: target.id,
      contactName: this.departureContact?.name ?? null,
      blockedBy: reason ?? (obstruction ? obstruction.name : null),
      waypoint: waypoint ? [waypoint.x, waypoint.y, waypoint.z] : null,
      distance: waypoint ? this.lastPosition.distanceTo(waypoint) : 0,
      ...(waypoint
        ? departureBearing(this.lastPosition, this.lastOrientation, waypoint)
        : { bearingX: 0, bearingY: 0, behind: false }),
      ready: !obstruction && !reason,
    };
  }

  cancelAutomaticJump() {
    if (this.authorizing !== 'autopilot') return false;
    this.authorizing = null;
    this.generation++;
    this.publish();
    return true;
  }

  beginJump = (source: 'manual' | 'autopilot' = 'manual') => {
    if (this.disposed || this.authorizing || this.jump.busy || !this.checkDeparture()) return false;
    // A manually confirmed jump after disengaging guidance must not restart autopilot.
    const contact = this.departureContact && {
      id: this.departureContact.id,
      automatic: source === 'autopilot',
    };
    if (this.authorizeJump) {
      this.authorizing = source;
      const generation = this.generation;
      void this.authorizeJump(contact?.id)
        .then((allowed) => {
          if (this.disposed || generation !== this.generation) return;
          const suspended = this.suspended;
          this.authorizing = null;
          if (allowed) {
            this.startJump(contact);
            this.suspended = suspended;
            if (suspended) this.audio.update(this.jump, true);
            this.publish();
          }
        })
        .catch((error: unknown) => {
          if (this.disposed || generation !== this.generation) return;
          this.authorizing = null;
          this.fail(error instanceof Error ? error.message : 'Travel denied.');
        });
      return true;
    }
    return this.startJump(contact);
  };
  private startJump = (contact?: { id: string; automatic: boolean }) => {
    if (this.disposed || !this.checkDeparture()) return false;
    const state = useExplorationStore.getState();
    const destinationDefinition = this.systems.find((system) => system.id === state.destinationId);
    if (
      !this.jump.request(
        this.world.definition.id,
        state.destinationId,
        this.systems.map((system) => system.id),
        destinationDefinition ? travelDistance(this.world.definition, destinationDefinition) : 0,
        alignmentSeconds(
          this.lastOrientation,
          this.launchDirection,
          this.callbacks.steeringRate?.(),
        ),
      )
    ) {
      useExplorationStore.setState({ error: this.jump.error ?? 'Hyperdrive is cooling down.' });
      return false;
    }
    this.callbacks.onPause();
    const target = this.systems.find((system) => system.id === this.jump.destinationId);
    if (!target) return false;
    travelDirection(this.world.definition, target, this.direction);
    this.cancelDeparture();
    this.arrivalContact = contact;
    this.sourceId = this.world.definition.id;
    this.callbacks.onDepart(
      this.direction,
      this.launchDirection,
      this.lastPosition,
      departureWindow(this.world.definition, target),
    );
    this.closeMap();
    this.suspended = false;
    useExplorationStore.setState({ error: null, arrival: null });
    if (state.soundEnabled) this.audio.start();
    const destination = this.jump.destinationId;
    const generation = ++this.generation;
    this.preparation?.abort();
    const preparation = new AbortController();
    this.preparation = preparation;
    if (destination)
      void Promise.resolve()
        .then(async () => {
          preparation.signal.throwIfAborted();
          await this.prepareNetworkDestination?.(destination, preparation.signal);
          preparation.signal.throwIfAborted();
          return this.loader(destination, preparation.signal);
        })
        .then((definition) => {
          if (this.disposed || preparation.signal.aborted || generation !== this.generation) return;
          if (definition.id !== destination)
            throw new Error('Destination identity does not match the flight plan.');
          this.prepared = new SystemRuntime(definition, this.clock);
          this.prepared.arrival();
          routeArrival(
            this.prepared,
            this.direction,
            JUMP_MOTION.exitDistanceM,
            undefined,
            contact?.id,
            this.callbacks.brakingScale?.(),
            this.callbacks.travelMaxSpeed?.(),
          );
          this.jump.prepared = true;
        })
        .catch((error: unknown) => {
          if (this.disposed || preparation.signal.aborted || generation !== this.generation) return;
          this.fail(error instanceof Error ? error.message : 'Destination preparation failed.');
        });
    this.publish();
    return true;
  };

  private fail(message: string) {
    this.cancelDeparture();
    this.preparation?.abort();
    this.generation += 1;
    this.prepared = null;
    this.arrivalContact = undefined;
    this.jump.fail(message);
    this.audio.stop();
    this.callbacks.onPause();
    this.callbacks.onError(message);
    useExplorationStore.setState({ error: message });
    this.publish();
  }

  cancelJump = (message = 'Jump cancelled. Holding position in the current system.') => {
    this.cancelDeparture();
    const wasBusy = this.jump.busy || this.awaitingJumpClearance;
    this.authorizing = null;
    this.preparation?.abort();
    this.generation += 1;
    this.prepared = null;
    this.arrivalContact = undefined;
    this.jump.cancel();
    this.audio.stop();
    this.suspended = false;
    this.arrivalElapsed = 0;
    useExplorationStore.setState({ arrival: null });
    if (wasBusy) {
      this.callbacks.onPause();
      this.callbacks.onError(message);
    }
    this.publish();
  };
  suspend = () => {
    if (this.suspended || (!this.jump.busy && !this.authorizing)) return;
    this.suspended = true;
    this.audio.update(this.jump, true);
    this.publish();
  };
  resumeJourney = () => {
    if (!this.suspended) return;
    this.suspended = false;
    this.publish();
  };
  markArrivalReady = (systemId: string) => {
    if (this.jump.phase === 'EXITING' && this.world.definition.id === systemId)
      this.jump.arrivalReady = true;
  };

  adoptWorld(system: SystemRuntime, time: number) {
    this.cancelDeparture();
    this.world = system;
    this.clock = time;
    this.world.update(time);
    this.confirmedTargetId = null;
    this.navigation.select(system.definition.defaultTargetId, system);
    this.publish();
  }
  synchronizeTime(time: number) {
    this.clock = time;
    this.world.update(time);
  }

  advanceWorld(dt: number) {
    this.clock += dt;
    this.world.update(this.clock);
  }

  advance(
    delta: number,
    position: Readonly<Vector3>,
    orientation: Readonly<Quaternion>,
    flying: boolean,
    fixedWorld = false,
  ) {
    if (this.disposed) return;
    this.lastPosition.copy(position);
    this.lastOrientation.copy(orientation);
    const dt = Math.max(0, Math.min(Number.isFinite(delta) ? delta : 0, 0.1));
    if (this.suspended) return;
    if ((flying && !fixedWorld) || this.jump.busy) this.advanceWorld(dt);
    const previous = this.jump.phase;
    this.jump.advance(dt);
    if (previous !== this.jump.phase) {
      if (this.jump.phase === 'EXITING') {
        if (!this.prepared) {
          this.fail('Destination is unavailable. Your previous system is intact.');
          return;
        }
        this.prepared.update(this.clock);
        let arrival: ReturnType<typeof routeArrival>;
        try {
          arrival = routeArrival(
            this.prepared,
            this.direction,
            JUMP_MOTION.exitDistanceM,
            undefined,
            this.arrivalContact?.id,
            this.callbacks.brakingScale?.(),
            this.callbacks.travelMaxSpeed?.(),
          );
        } catch (error) {
          this.fail(error instanceof Error ? error.message : 'Arrival corridor unavailable.');
          return;
        }
        this.world = this.prepared;
        this.prepared = null;
        this.world.update(this.clock);
        this.confirmedTargetId = null;
        this.navigation.select(
          this.arrivalContact?.id ?? this.world.definition.defaultTargetId,
          this.world,
        );
        this.callbacks.onCommit(this.world, arrival);
        this.lastPosition.copy(arrival.position);
        this.lastOrientation.copy(arrival.orientation);
      }
      if (this.jump.phase === 'COOLDOWN') {
        this.audio.stop();
        this.arrivalElapsed = 3;
        useExplorationStore.setState({
          arrival: `Welcome to ${this.world.definition.name}.`,
        });
        const contact = this.arrivalContact;
        this.arrivalContact = undefined;
        this.confirmedTargetId = contact?.id ?? null;
        this.callbacks.onRestore(contact?.automatic ? contact.id : undefined);
      }
      if (this.jump.phase === 'IDLE' && this.jump.error) {
        this.fail(this.jump.error);
        return;
      }
      this.publish();
    }
    if (this.jump.busy) this.audio.update(this.jump, false, this.callbacks.isCockpit?.());
    if (this.arrivalElapsed > 0) {
      this.arrivalElapsed -= dt;
      if (this.arrivalElapsed <= 0) useExplorationStore.setState({ arrival: null });
    }
    if (!flying && this.jump.phase === 'IDLE' && this.arrivalElapsed <= 0) return;
    this.publicationElapsed += dt;
    if (this.publicationElapsed >= 0.1) {
      this.publicationElapsed %= 0.1;
      this.publish();
    }
  }

  private publish() {
    const position = this.lastPosition;
    const hadWaypoint = !!this.departureWaypoint;
    const departure = this.departureReadout();
    useExplorationStore.setState({
      systemId: this.world.definition.id,
      departure,
      jump: {
        phase: this.jump.phase,
        progress: this.jump.progress,
        suspended: this.suspended,
        destinationId: this.jump.destinationId,
        sourceId: this.jump.phase === 'IDLE' ? null : this.sourceId,
        distance: this.jump.distance,
        distanceTraveled: this.jump.distanceTraveled,
        elapsedSeconds: this.jump.flightElapsed,
        remainingSeconds:
          this.jump.phase === 'IDLE'
            ? 0
            : Math.max(0, this.jump.journeyDuration - this.jump.journeyElapsed),
        totalSeconds: this.jump.phase === 'IDLE' ? 0 : this.jump.journeyDuration,
        waiting: this.jump.waiting,
      },
      navigation: this.navigation.sample(this.world, position, this.lastOrientation),
      chart: {
        time: this.world.time,
        ship: [position.x, position.y, position.z],
        bodies: navigationContacts(this.world.definition).map((body) => {
          const location = this.world.positions.get(body.id) ?? position;
          return {
            id: body.id,
            position: [location.x, location.y, location.z],
            distance: Math.max(0, position.distanceTo(location) - body.radius),
          };
        }),
      },
    });
    if (hadWaypoint !== !!departure?.waypoint) this.callbacks.onWaypointAvailabilityChange?.();
  }

  dispose() {
    this.cancelJump();
    this.disposed = true;
    this.audio.dispose();
    useExplorationStore.setState({ overlay: null, arrival: null });
  }
}
