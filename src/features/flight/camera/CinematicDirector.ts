import { Matrix4, Quaternion, Vector3 } from 'three';
import { escort, isCapital } from '@/engine/combat/capital';
import type { CombatShip } from '@/engine/combat/combatTypes';
import { squadmates } from '@/engine/combat/targeting';
import { STARTER_MODEL, shipModel } from '@/engine/fleet/definitions';
import { Vector3 as Point, Quaternion as Spin } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { surfaceHeight } from '@/engine/planetary/terrain';
import { mantaBay } from '@/engine/stations/mantaHangar';
import { solaraId } from '@/engine/stations/solara';
import { portPose, stationPose } from '@/engine/stations/stationGeometry';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { sampleStarlight, stellarUniforms } from '@/features/planets/rendering/stellarLighting';

const origin = new Vector3();
const up = new Vector3(0, 1, 0);
type Slot = 'engines' | 'nose' | 'overtake' | 'overhead' | 'wide' | 'side' | 'flyby' | 'panorama';
type ContextShot =
  | 'approach'
  | 'entry'
  | 'ground'
  | 'station'
  | 'departure'
  | 'solar'
  | 'eclipse'
  | 'wake'
  | 'wing'
  | 'telephoto'
  | 'limb'
  | 'formation';

function available(ship: CombatShip) {
  return !ship.health.destroyed && !ship.transferring && ship.controller.surface.phase === 'flying';
}

/** Select at cuts, then keep the same subject even if another moves closer. */
export class CinematicDirector {
  shot: ContextShot | null = null;
  private readonly ground = new SurfaceSample();
  private readonly light = stellarUniforms();
  private readonly point = new Point();
  private readonly spin = new Spin();
  private readonly eye = new Vector3();
  private readonly axis = new Vector3();
  private readonly right = new Vector3();
  private readonly vertical = new Vector3();
  private readonly aim = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly view = new Matrix4();
  private body: CelestialDefinition | null = null;
  private partner: CombatShip | null = null;
  private star: CelestialDefinition | undefined;
  private visibility = 1;
  private lightClock = 0;
  private launching = false;
  private portal = false;

  reset(session: FlightSession) {
    this.shot = null;
    this.partner = null;
    this.launching = session.controller.surface.phase === 'taking-off';
    this.star = session.renderWorld.definition.bodies.find((body) => body.kind === 'star');
    this.sampleSun(session);
  }

  private sampleSun(session: FlightSession) {
    this.lightClock = 0;
    this.visibility = 1;
    if (!this.star) return;
    sampleStarlight(session.renderWorld, this.star, session.position, null, this.light);
    this.visibility = 1 - this.light.uLightData.value.z;
  }

  // Takeoff and first light can both be over before the next scheduled cut.
  event(session: FlightSession, dt: number) {
    if (dt <= 0) return null;
    const lifting = session.controller.surface.phase === 'taking-off';
    const launch = lifting && !this.launching;
    this.launching = lifting;
    if (launch && this.shot !== 'departure') return 'departure';
    this.lightClock += dt;
    if (this.star && this.lightClock >= 0.25) {
      const previous = this.visibility;
      this.sampleSun(session);
      if (previous <= 0.02 && this.visibility > 0.02 && this.shot !== 'eclipse') return 'eclipse';
    }
    return null;
  }

  select(
    session: FlightSession,
    slot: Slot,
    alternate: boolean,
    seconds: number,
    event: 'departure' | 'eclipse' | null,
  ) {
    const previous = this.shot;
    this.partner = null;
    const surface = session.presentation.environment.sample(session.position, this.ground);
    this.body = surface.body;
    this.vertical.copy(surface.up);
    const player = session.combat.simulation.player;
    const velocity = this.axis.copy(player.velocity).sub(surface.velocity);
    const climb = velocity.dot(this.vertical);
    const speed = velocity.projectOnPlane(this.vertical).length();
    const altitude = surface.altitude;
    const phase = session.controller.surface.phase;
    const pad = session.stationReadout;
    const world = session.renderWorld;
    const station =
      pad.phase !== 'none'
        ? session.combat.simulation.stations?.facility(pad.stationId)
        : world.definition.stations?.find((site) => {
            const beacon = world.positions.get(site.id);
            return beacon && beacon.distanceTo(session.position) < 700;
          });
    this.shot = null;
    if (event === 'departure' || (phase === 'taking-off' && previous !== 'departure')) {
      this.shot = 'departure';
      this.vertical.copy(up).applyQuaternion(session.orientation);
      this.eye.set(19, 3, 10).applyQuaternion(session.orientation).add(session.position);
      if (altitude < 150 && this.body) this.anchor(false);
      else this.body = null;
    } else if (event === 'eclipse') {
      this.shot = 'eclipse';
    } else if (station && previous !== 'station' && phase !== 'landed') {
      const port = station.ports.find((p) => p.id === pad.portId) ?? station.ports[0];
      if (port) {
        const pose = portPose(session.renderWorld, station, port);
        this.shot = 'station';
        this.vertical.copy(pose.up);
        // Look out through the hangar from its far lip, then switch to the assigned apron.
        const distant = pose.position.distanceTo(session.position) > 140;
        this.portal = station.id === solaraId && distant;
        if (this.portal) {
          const frame = stationPose(session.renderWorld, station);
          this.eye
            .set(12, -8, mantaBay.rear + 10)
            .applyQuaternion(this.rotation.copy(frame.orientation))
            .add(frame.position);
        } else {
          this.eye
            .set(12, 6, 0)
            .applyQuaternion(this.rotation.copy(pose.orientation))
            .add(pose.position);
          if (distant) this.eye.lerp(pose.approach, 0.24);
        }
        if (station.surfaceAnchor && this.body) this.anchor(false);
        else this.body = null;
      }
    } else if (
      this.body?.terrain &&
      phase === 'flying' &&
      altitude < 270 &&
      altitude > 8 &&
      speed > 8 &&
      previous !== 'ground'
    ) {
      this.shot = 'ground';
      this.axis.normalize();
      this.right.crossVectors(this.axis, this.vertical).normalize();
      this.eye
        .copy(session.position)
        .addScaledVector(this.axis, Math.min(440, (speed * seconds) / 2))
        .addScaledVector(this.right, 25);
      this.anchor(true);
    } else if (
      slot !== 'flyby' &&
      this.body &&
      altitude > 270 &&
      altitude < this.body.radius &&
      climb < -6 &&
      phase === 'flying'
    ) {
      const entry = altitude < (this.body.atmosphere?.height ?? 0);
      const next = entry ? 'entry' : 'approach';
      if (previous !== next) this.shot = next;
    }
    if (
      !this.shot &&
      (slot === 'engines' || slot === 'side' || slot === 'panorama') &&
      previous !== 'formation' &&
      available(player)
    ) {
      this.partner = this.findPartner(session);
      if (this.partner) this.shot = 'formation';
    }
    if (!this.shot && phase === 'flying') {
      if (slot === 'engines' && player.velocity.length() > 40) this.shot = 'wake';
      if (!alternate && slot === 'nose' && this.star && this.visibility > 0.98 && altitude > 500)
        this.shot = 'solar';
      if (!alternate && slot === 'overtake') this.shot = 'wing';
      if (!alternate && slot === 'overhead' && altitude > 350) this.telephoto(session);
      if (alternate && slot === 'flyby' && player.velocity.length() <= 40) this.shot = 'wake';
    }
    this.orient(session);
  }

  private findPartner(session: FlightSession) {
    const player = session.combat.simulation.player;
    let partner: CombatShip | null = null;
    let nearest = 320;
    for (const ship of session.combat.simulation.ships.values()) {
      if (
        ship === player ||
        ship.team !== player.team ||
        !available(ship) ||
        isCapital(ship.id) ||
        !(escort(ship.id) || squadmates(player, ship)) ||
        ship.velocity.distanceTo(player.velocity) > 80
      )
        continue;
      const range = ship.position.distanceTo(player.position);
      if (range < 10 || range >= nearest) continue;
      nearest = range;
      partner = ship;
    }
    return partner;
  }

  private orient(session: FlightSession) {
    if (this.shot === 'solar' || this.shot === 'eclipse') {
      this.vertical.copy(up).applyQuaternion(session.orientation);
      this.axis.copy(this.light.uLight.value);
      if (Math.abs(this.vertical.dot(this.axis)) > 0.96)
        this.vertical.set(1, 0, 0).applyQuaternion(session.orientation);
    }
    if (this.shot === 'formation' || this.shot === 'entry') {
      this.axis.set(0, 0, 1).applyQuaternion(session.orientation);
      if (this.shot === 'formation' && this.partner) {
        this.vertical.copy(up).applyQuaternion(session.orientation);
        this.aim.copy(this.partner.position).sub(session.position).normalize();
        this.axis.projectOnPlane(this.aim);
        if (this.axis.lengthSq() < 0.04) this.axis.crossVectors(this.aim, this.vertical);
        this.axis.normalize();
      }
      this.right.crossVectors(this.vertical, this.axis);
      if (this.right.lengthSq() < 0.01)
        this.right.set(1, 0, 0).applyQuaternion(session.orientation);
      this.right.normalize();
    }
  }

  // Port and landscape observers stay attached to the rotating surface.
  private anchor(terrain: boolean) {
    const body = this.body;
    if (!body) return;
    this.rotation.copy(this.ground.rotation).invert();
    this.eye.sub(this.ground.center).applyQuaternion(this.rotation);
    if (terrain) {
      this.point.copy(this.eye).normalize();
      this.eye.setLength(body.radius + surfaceHeight(body, this.point) + 4);
    }
  }

  private telephoto(session: FlightSession) {
    const world = session.renderWorld;
    let score = 0;
    for (const body of world.definition.bodies) {
      const center = world.positions.get(body.id);
      if (body.kind === 'star' || !center) continue;
      this.aim.copy(center).sub(session.position);
      const radius = body.radius / this.aim.length();
      if (radius < 0.006 || radius > 0.35) continue;
      const weight = body.kind === 'moon' ? 1 + radius : radius;
      if (weight <= score) continue;
      const blocked = world.definition.bodies.some((other) => {
        const p = world.positions.get(other.id);
        if (!p || body === other) return false;
        this.right.copy(p).sub(session.position);
        const t = this.right.dot(this.aim) / this.aim.lengthSq();
        return t > 0 && t < 1 && this.right.addScaledVector(this.aim, -t).length() < other.radius;
      });
      if (blocked) continue;
      score = weight;
      this.body = body;
      this.shot = 'telephoto';
    }
    if (this.shot === 'telephoto') this.vertical.copy(up).applyQuaternion(session.orientation);
    else if (this.body) this.shot = 'limb';
  }

  /** Write a ship-local pose, just like the normal arcs. Return null if a subject leaves. */
  sample(
    session: FlightSession,
    t: number,
    size: number,
    aspect: number,
    offset: Vector3,
    rotation: Quaternion,
  ): number | null {
    const shot = this.shot;
    let fov: number;
    this.aim.set(0, 0, 0);
    if (shot === 'wing') {
      const model = session.currentModel ?? shipModel(STARTER_MODEL);
      const [width, height, length] = model.dimensions;
      offset.set(width * 0.55, height * 0.56, length * 0.23);
      this.aim.fromArray(model.camera).multiplyScalar(0.65);
      rotation.setFromRotationMatrix(this.view.lookAt(offset, this.aim, up));
      return 68;
    }
    if (shot === 'wake') {
      offset.set(0.06 - 0.12 * t, 0.068, 1.65 - 0.64 * t).multiplyScalar(size);
      rotation.setFromRotationMatrix(this.view.lookAt(offset, origin, up));
      return 33;
    }
    if (shot === 'solar' || shot === 'eclipse' || shot === 'telephoto') {
      const target = shot === 'telephoto' ? this.body : this.star;
      const center = target && session.renderWorld.positions.get(target.id);
      if (!center) return null;
      this.axis.copy(center).sub(session.position).normalize();
      this.right.crossVectors(this.axis, this.vertical).normalize();
      if (shot === 'telephoto') {
        fov = 10;
        offset
          .copy(this.axis)
          .multiplyScalar(-size * 15)
          .addScaledVector(this.right, size * (0.95 - 0.45 * t));
      } else {
        fov = shot === 'solar' ? 48 : 54;
        const span = Math.min(0.33, aspect * 0.24);
        offset
          .copy(this.axis)
          .multiplyScalar(-1)
          .addScaledVector(this.right, shot === 'solar' ? span * (1 - 2 * t) : -0.17)
          .multiplyScalar(size * (shot === 'solar' ? 3.6 : 3.4 - 1.6 * t));
      }
      this.aim.copy(offset).add(this.axis);
    } else if (shot === 'formation') {
      const ship = this.partner;
      if (!ship || !available(ship) || session.combat.simulation.ships.get(ship.id) !== ship)
        return null;
      session.presentShip(ship, this.aim, this.rotation);
      this.aim.sub(session.position);
      const distance = this.aim.length();
      if (distance > 400 || distance < 5) return null;
      this.aim.multiplyScalar(0.5);
      offset
        .copy(this.axis)
        .addScaledVector(this.right, 0.75 - 1.5 * t)
        .addScaledVector(this.vertical, 0.45)
        .normalize()
        .multiplyScalar(Math.max(size * 2, (distance + 12) * 1.8))
        .add(this.aim);
      fov = 50;
    } else if (shot === 'entry') {
      offset
        .copy(this.right)
        .multiplyScalar(2.4 - t)
        .addScaledVector(this.vertical, 1.6 - 1.9 * t)
        .addScaledVector(this.axis, 0.65)
        .multiplyScalar(size);
      fov = 52;
    } else if (shot === 'ground' || shot === 'departure' || shot === 'station') {
      offset.copy(this.eye);
      if (this.body) {
        const center = session.renderWorld.positions.get(this.body.id);
        if (!center) return null;
        this.rotation.copy(bodyRotation(this.body, session.renderWorld.time, this.spin));
        offset.applyQuaternion(this.rotation).add(center);
        this.vertical.copy(offset).sub(center).normalize();
      }
      offset.sub(session.position);
      if (offset.lengthSq() < 10 ** 2 || offset.lengthSq() > 800 ** 2) return null;
      fov = shot === 'ground' ? 39 : shot === 'station' ? (this.portal ? 56 : 32) : 46;
    } else return null;
    rotation.setFromRotationMatrix(this.view.lookAt(offset, this.aim, this.vertical));
    this.rotation.copy(session.orientation).invert();
    offset.applyQuaternion(this.rotation);
    rotation.premultiply(this.rotation);
    return fov;
  }
}
