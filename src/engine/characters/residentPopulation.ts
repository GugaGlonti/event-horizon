import { daylightAt, weatherAt } from '@/engine/planetary/environment';
import type { WalkingPose } from './CharacterController';
import type { Concourse } from './concourse';
import { toHub } from './eclipseApron';
import type { BankWalk, WalkingPatch } from './fieldWalk';
import { localHour } from './residentDay';
import { ResidentPath } from './residentPath';
import { nearbyRounds, nightShift, type Round, stationRounds } from './residentRoutine';
import { ResidentContact, ResidentWalker } from './residentTraffic';
import { streetObstacles, streetRounds } from './streetResidents';

const visitors = ['Clover', 'Dune', 'Kip', 'Hazel', 'Orion'];

export class ResidentPopulation {
  readonly station: Concourse | null;
  readonly field: BankWalk | null;
  private readonly berth: ResidentWalker[] = [];
  private readonly interior: ResidentWalker[] = [];
  onConcourse = false;
  get deck() {
    return this.onConcourse ? this.interior : this.berth;
  }
  deckShift = () => this.deck;
  readonly staff: ResidentContact[] = [];
  private street: ResidentWalker[] = [];
  private routes: Round[] = [];
  private patch: WalkingPatch | undefined;
  private readonly deckPath = new ResidentPath();
  private readonly streetPath = new ResidentPath();
  private readonly listeners = new Set<() => void>();
  private refresh = -Infinity;
  private day = -Infinity;
  private night = false;
  private squall = false;
  private sunlight = 1;
  hour = 9;
  readonly contacts: ResidentContact[] = [];
  get apronVisible() {
    const field = this.field;
    return (
      !!field?.port &&
      field.roaming &&
      field.current().frame.center.distanceToSquared(field.frame.center) < 105 ** 2
    );
  }
  current = () => this.street;
  subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => {
      this.listeners.delete(notify);
    };
  };
  constructor(station: Concourse | null, field: BankWalk | null) {
    this.station = station;
    this.field = field;
    if (!station) return;
    this.deckPath.obstacles = station.obstacles;
    for (const route of stationRounds(station)) {
      if (station.surface && route.duty === 'watch' && !field?.port) continue;
      this.berth.push(new ResidentWalker(route, 0, this.hour));
    }
    if (!station.surface || station.site === 'rime')
      for (const route of stationRounds(station, true))
        this.interior.push(new ResidentWalker(route, 0, this.hour));
    this.deckPath.others = this.deck;
    for (const [i, p] of station.residents.entries()) {
      const porter = p.id === 'porter';
      this.staff.push(
        new ResidentContact(
          `${station.id}/${p.id}`,
          porter ? 'Bram' : (visitors[i - 1] ?? 'Sol'),
          porter ? 'porter' : 'visitor',
          p.body,
        ),
      );
    }
    if (station.wing)
      this.staff.push(
        new ResidentContact(
          `${station.id}/attendant`,
          'Mica',
          'attendant',
          station.wing.attendant.body,
        ),
      );
  }

  private neighbourhood(time: number, pilot: WalkingPose | undefined, speaker?: ResidentContact) {
    const { field, streetPath: path } = this;
    if (!field) return;
    const patch = field.current(),
      before = this.patch;
    if (before === patch && time >= this.refresh && time - this.refresh < 0.25 && pilot) return;
    this.refresh = time;
    if (before !== patch) {
      this.patch = patch;
      path.obstacles = patch.city ? streetObstacles(patch) : [];
      this.routes = patch.city ? streetRounds(field, patch, path.obstacles) : [];
      if (before) {
        const byId = new Map(this.routes.map((r) => [r.id, r]));
        for (const actor of this.street) {
          const route = byId.get(actor.route.id);
          if (route) actor.reframe(route, before.frame, patch.frame);
        }
      }
    }
    if (!this.street.length && (!pilot || !this.routes.length)) return;
    const current = new Map(this.street.map((a) => [a.route.id, a]));
    const wanted = pilot
      ? nearbyRounds(
          this.routes,
          time,
          this.sunlight,
          pilot.position,
          [],
          this.apronVisible ? 2 : 0,
          current,
          speaker?.route?.id,
          pilot.orbit,
        )
      : [];
    const next: ResidentWalker[] = [];
    path.others = next;
    // Keep existing occupants first, including the speaker, at a shift change.
    for (const route of wanted) {
      const actor = current.get(route.id);
      if (actor) next.push(actor);
    }
    for (const route of wanted) {
      if (current.has(route.id)) continue;
      const actor = new ResidentWalker(route, time, this.hour);
      // A replacement may enter from farther down the road, never appear
      // beside the pilot at the instant a new shift starts.
      if (current.size && pilot && actor.position.distanceToSquared(pilot.position) < 10 ** 2)
        continue;
      if (!path.clear(actor.position, actor.position)) continue;
      next.push(actor);
    }
    next.sort((a, b) => a.route.id.localeCompare(b.route.id));
    if (next.length === this.street.length && next.every((a, i) => a === this.street[i])) return;
    this.street = next;
    for (const notify of this.listeners) notify();
  }
  step(time: number, dt: number, pilot?: WalkingPose, speaker?: ResidentContact) {
    const { field, station, contacts } = this;
    if (!field && !station) return;
    const patch = field?.current();
    if (time < this.day || time - this.day >= 1 || patch !== this.patch) {
      this.day = time;
      this.hour = localHour(time, field?.world, field?.body, patch?.frame.up);
      const light =
        field?.world && patch ? daylightAt(field.world, field.body, patch.frame.up) : undefined;
      this.night = nightShift(time, light);
      this.sunlight = light ?? (this.night ? -1 : 1);
      // Use the body's existing weather clock. Hysteresis keeps a front
      // crossing a patch seam from repeatedly reversing a pedestrian.
      const severity =
        field && patch?.city?.streets.urban
          ? weatherAt(field.body, field.world?.time ?? time, patch.frame.up).intensity
          : 0;
      this.squall = severity > (this.squall ? 0.42 : 0.62);
    }
    contacts.length = 0;
    this.deckPath.player = field?.roaming ? undefined : pilot?.position;
    this.streetPath.player = pilot?.position;
    this.neighbourhood(time, pilot, speaker);
    // Switch the rig set well inside the connecting gallery. Hysteresis
    // keeps both the render subscription and the local traffic stable.
    const inside =
      !!pilot &&
      this.interior.length > 0 &&
      !field?.roaming &&
      (station?.site === 'eclipse'
        ? toHub(station.entrance, pilot.position).z > (this.onConcourse ? 9 : 15)
        : station?.mantaLifts
          ? pilot.position.y > 36
          : pilot.position.z < (this.onConcourse ? -26 : -32));
    if (inside !== this.onConcourse) {
      this.onConcourse = inside;
      this.deckPath.others = this.deck;
      for (const notify of this.listeners) notify();
    }
    if (!field?.roaming && station) {
      for (const actor of this.staff) {
        if (this.onConcourse && actor.job !== 'attendant') continue;
        if (actor.job === 'attendant' && !station.wing?.ready) continue;
        contacts.push(actor);
      }
    }

    for (const actor of this.deck) {
      if (field?.roaming && (!this.apronVisible || actor.route.duty === 'courier')) continue;
      actor.step(this.deckPath, dt, this.hour, this.night, actor.contact === speaker);
      if (!field?.roaming) contacts.push(actor.contact);
    }
    for (const actor of this.street) {
      actor.step(
        this.streetPath,
        dt,
        this.hour,
        this.night,
        actor.contact === speaker,
        this.squall,
      );
      const p = actor.position;
      const ground = patch?.sample(p.x, p.z, true, p.y);
      if (ground) {
        p.y = ground.height;
        actor.updateBody();
      }
      contacts.push(actor.contact);
    }
  }
}
