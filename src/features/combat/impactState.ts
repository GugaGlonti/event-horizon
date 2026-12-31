import { type Group, Quaternion, Raycaster, Vector3 } from 'three';
import { carrier, destroyer, isCapital } from '@/engine/combat/capital';
import type { CombatEvent, CombatShip, ImpactWeapon } from '@/engine/combat/combatTypes';
import { fittedGun } from '@/engine/combat/weapons';
import type { FlightSession } from '@/features/flight/FlightSession';
import { HullBreakup } from './hullBreakup';
import type { ImpactParticles } from './impactParticles';
import { impactSignature, signatures } from './weaponVisuals';

export const contactCapacity = 64;
const wreckKeys = ['local', 'first', 'second', 'third'] as const;

export class Contact {
  ship: CombatShip | null = null;
  world = false;
  readonly point = new Vector3();
  readonly normal = new Vector3();
  readonly radii = new Vector3();
  readonly wave = new Vector3();
  readonly outward = new Vector3();
  shield = false;
  waveGain = 1;
  collapse = false;
  scar = false;
  time = 0;
  id = 0;
  weapon: ImpactWeapon = 'pulse';
  color = signatures.pulse.color;
  hull = 0;
}

type Impact = Extract<CombatEvent, { kind: 'impact' }>;
export function weaponAtImpact(event: Impact, owner?: CombatShip): ImpactWeapon {
  if (event.armament) return event.armament;
  if (event.missile) return 'missile';
  if (isCapital(event.sourceId)) return 'battery';
  return fittedGun(owner?.config.fit);
}

export class ImpactState {
  readonly contacts = Array.from({ length: contactCapacity }, () => new Contact());
  readonly fragments = wreckKeys.map((key) => ({ key, body: new HullBreakup() }));
  private readonly previousShips = new Map<string, CombatShip>();
  private next = 0;
  private slot = 0;
  private last = -1;
  private version = -1;
  private time = -1;
  private readonly p = new Vector3();
  private readonly q = new Vector3();
  private readonly inverse = new Quaternion();
  private readonly ray = new Raycaster();

  // Use the surface in the previous mounted frame, even when its slot is about
  // to be recycled. Only the local point and normal survive the raycast.
  private locate(c: Contact, root: Group | undefined) {
    if (!root) return;
    const model = root.getObjectByName('LOD0') ?? root.children[0];
    if (!model) return;
    root.updateWorldMatrix(true, true);
    const toward = this.q.copy(c.outward).applyQuaternion(root.quaternion);
    this.ray.ray.origin.copy(root.position).addScaledVector(toward, 2 * c.radii.length());
    this.ray.ray.direction.copy(toward).negate();
    const hit = this.ray.intersectObject(model, true)[0];
    if (!hit?.face) return;
    c.normal
      .copy(hit.face.normal)
      .transformDirection(hit.object.matrixWorld)
      .applyQuaternion(this.inverse.copy(root.quaternion).invert());
    c.point.copy(root.worldToLocal(hit.point)).addScaledVector(c.normal, 0.022);
    c.scar = true;
  }

  private record(e: CombatEvent, impact: Impact | undefined, source: CombatShip | undefined) {
    const c = this.contacts[this.next++ % contactCapacity];
    if (!c) throw new Error('Empty contact pool');
    c.id = e.id;
    c.time = e.time;
    c.ship = null;
    c.world = false;
    c.scar = c.shield = c.collapse = false;
    c.weapon = impact ? weaponAtImpact(impact, source) : 'pulse';
    c.color = !impact
      ? signatures.turret.color
      : impactSignature(
          c.weapon,
          source?.team ?? (impact?.sourceId === destroyer ? 'hostile' : 'player'),
        ).color;
    return c;
  }

  sample(
    session: FlightSession,
    hulls: Map<string, Group>,
    particles: ImpactParticles,
    reduced: boolean,
  ) {
    const sim = session.combat.simulation,
      events = sim.events;
    const latest = events.at(-1)?.id ?? -1,
      local = session.multiplayer.network.latest?.playerId;
    if (
      this.version !== session.resetVersion ||
      session.exploration.jump.busy ||
      latest < this.last ||
      this.time > sim.time
    ) {
      for (const c of this.contacts) {
        c.ship = null;
        c.world = false;
      }
      for (const f of this.fragments) f.body.count = 0;
      this.previousShips.clear();
      particles.clear();
      this.last = latest;
      this.version = session.resetVersion;
    }
    this.time = sim.time;
    if (latest !== this.last) {
      let index = events.length;
      while (index > 0 && (events[index - 1]?.id ?? 0) > this.last) index--;
      this.last = latest;
      for (; index < events.length; index++) {
        const e = events[index];
        if (!e || sim.time - e.time > 0.35) continue;
        const id = e.shipId === local ? sim.player.id : e.shipId;
        const root = hulls.get(id);
        if (e.kind === 'destroyed') {
          if (
            !root ||
            reduced ||
            this.p.fromArray(e.position).distanceToSquared(session.origin.position) >= 3000 ** 2
          )
            continue;
          const own = id === sim.player.id;
          const wreck = this.fragments[own ? 0 : 1 + (this.slot++ % (wreckKeys.length - 1))]?.body;
          if (!wreck) continue;
          const old = this.previousShips.get(id);
          const hit = events[index - 2];
          const strike =
            hit?.kind === 'impact' && hit.targetId === e.shipId && hit.time === e.time
              ? hit.position
              : undefined;
          wreck.capture(root, e.position, isCapital(id) ? 18 : 1, e.time, own, strike);
          if (old && !own) wreck.velocity.copy(old.velocity);
          continue;
        }
        const next = events[index + 1];
        if (e.kind === 'impact') {
          if (next?.kind === 'damage' && next.shipId === e.targetId && next.time === e.time)
            continue;
          // A shielded, invulnerable or non-ship obstacle may not emit damage.
          const source = sim.ships.get(id) ?? this.previousShips.get(id);
          const c = this.record(e, e, source);
          c.world = true;
          c.point.fromArray(e.position);
          if (source) c.normal.subVectors(source.position, c.point).normalize();
          else c.normal.set(0, 1, 0);
          if (c.normal.lengthSq() < 0.001) c.normal.set(0, 1, 0);
          if (!reduced) particles.replace(e, sim.time, sim.effects);
          continue;
        }
        if (e.kind !== 'damage') continue;
        const previous = events[index - 1];
        const impact =
          previous?.kind === 'impact' && previous.targetId === e.shipId && previous.time === e.time
            ? previous
            : undefined;
        const sourceId = e.sourceId === local ? sim.player.id : e.sourceId;
        const source = sourceId
          ? (sim.ships.get(sourceId) ?? this.previousShips.get(sourceId))
          : undefined;
        const ship = sim.ships.get(id);
        if (!ship || ship.health.destroyed) {
          if (impact) {
            const c = this.record(e, impact, source);
            c.world = true;
            c.point.fromArray(impact.position);
            c.normal.copy(c.point).sub(this.p.fromArray(e.position)).normalize();
            if (c.normal.lengthSq() < 0.001) c.normal.set(0, 1, 0);
            if (!reduced) particles.replace(impact, sim.time, sim.effects);
          }
          continue;
        }
        const c = this.record(e, impact, source);
        c.ship = ship;
        c.shield = e.shields > 0;
        c.collapse = !!e.shieldCollapsed;
        c.waveGain = 1;
        // A fresh hit drives the front. Under sustained fire let older waves
        // recede instead of summing a dozen full-screen additive layers.
        if (c.shield) {
          for (const other of this.contacts) {
            if (other !== c && other.ship === ship && other.shield && e.time - other.time < 1.04)
              other.waveGain *= c.collapse ? 0.15 : 0.57;
          }
        }
        c.hull = ship.health.hull;
        if (id === carrier) c.radii.set(87, 49, 121);
        else if (isCapital(id)) c.radii.set(70, 49, 94);
        else if (ship.config.footprint) {
          const [w, h, l] = ship.config.footprint;
          c.radii.set(0.7 * w, 1.12 * h, 0.72 * l);
        } else c.radii.setScalar(ship.radius * 1.14);
        if (impact) {
          c.outward.fromArray(impact.position).sub(this.p.fromArray(e.position));
          c.outward.applyQuaternion(this.inverse.copy(ship.orientation).invert());
          particles.replace(impact, sim.time, sim.effects);
        } else c.outward.set(0, 0, -1);
        if (c.outward.lengthSq() < 0.00001) c.outward.set(0, 0, -1);
        c.outward.normalize();
        c.normal.copy(c.outward);
        c.wave.copy(c.outward).divide(c.radii).normalize();
        c.point.copy(c.wave).multiply(c.radii);
        if (e.hull > 0) this.locate(c, root);
        particles.replace(e, sim.time, sim.effects);
      }
    }
    // Ship identity matters when a patrol is respawned into its previous slot.
    this.previousShips.clear();
    for (const [id, ship] of sim.ships) this.previousShips.set(id, ship);
  }
}
