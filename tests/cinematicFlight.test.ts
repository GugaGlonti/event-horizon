import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CombatShip } from '@/engine/combat/combatTypes';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { scenarioPose } from '@/engine/realms/scenarioPose';
import { SOLARA_STATION } from '@/engine/stations/stations';
import { FlightCamera } from '@/features/flight/camera/FlightCamera';
import { FlightSession } from '@/features/flight/FlightSession';

function flight() {
  const session = new FlightSession();
  const camera = new PerspectiveCamera(62, 16 / 9);
  const rig = new FlightCamera();
  const sim = session.combat.simulation;
  function sample(frames = 1) {
    sim.player.position.copy(session.position);
    session.origin.update(session.position);
    session.origin.toRender(session.position, session.renderPosition);
    for (let i = 0; i < frames; i++) rig.update(camera, session, 'cinematic', 1 / 16, false);
    return camera.position.clone().add(session.origin.position);
  }
  function surface(altitude: number) {
    const pose = scenarioPose(session.renderWorld, {
      kind: 'surface',
      body: 'pelagos',
      latitude: 0.034,
      longitude: 2.246,
      altitude,
    });
    session.position.fromArray(pose.position);
    session.orientation.fromArray(pose.orientation);
    sim.player.velocity.fromArray(pose.velocity);
  }
  return { session, camera, sim, sample, surface };
}

describe('contextual cinematic flight', () => {
  it('crosses the real solar disc, then holds a wing mount and cuts to a long lens', () => {
    const { session, camera, sample } = flight();
    const star = session.renderWorld.positions.get('solara-star');
    if (!star) throw new Error('Missing star');
    const bearing = new Vector3().copy(star).sub(session.position).normalize();
    sample(1 + 8 * 16);
    const start = session.renderPosition.clone().project(camera).x;
    sample(3 * 16);
    expect(camera.getWorldDirection(new Vector3()).dot(bearing)).toBeCloseTo(1);
    expect(session.renderPosition.clone().project(camera).x).toBeCloseTo(0);
    sample(2 * 16);
    expect(start * session.renderPosition.clone().project(camera).x).toBeLessThan(0);
    const wing = sample(12 * 16).sub(session.position);
    expect(wing.x).toBeGreaterThan(3);
    expect(wing.length()).toBeLessThan(6);
    session.orientation.setFromAxisAngle(new Vector3(0, 0, 1), 1.2);
    expect(
      sample(3 * 16)
        .sub(session.position)
        .distanceTo(wing.applyQuaternion(session.orientation)),
    ).toBeLessThan(1e-6);
    sample(15 * 16);
    expect(camera.fov).toBeLessThan(15);
    expect(sample(16).distanceTo(session.position)).toBeGreaterThan(180);
  });

  it('centres the long lens on an unobstructed moon with the ship in the foreground', () => {
    const { session, camera, sample } = flight();
    const moon = session.renderWorld.positions.get('lyra');
    if (!moon) throw new Error('Missing Lyra');
    session.position.copy(moon).add(new Vector3(450000, 0, 0));
    sample(1 + 44 * 16);
    const disc = new Vector3().copy(moon).sub(session.origin.position).project(camera);
    const hull = session.renderPosition.clone().project(camera);
    expect(camera.fov).toBeLessThan(15);
    expect(Math.abs(disc.x)).toBeLessThan(0.01);
    expect(Math.abs(hull.x)).toBeGreaterThan(0.2);
    expect(Math.abs(hull.x)).toBeLessThan(0.8);
    expect(hull.z).toBeLessThan(disc.z);
  });

  it('looks forward along the wake in fast level flight', () => {
    const { session, sim, sample, camera } = flight();
    sim.player.velocity.set(0, 100, 0);
    const start = sample().sub(session.position);
    const end = sample(6 * 16).sub(session.position);
    expect(start.z).toBeGreaterThan(end.z);
    expect(Math.abs(end.x)).toBeLessThan(1);
    expect(camera.getWorldDirection(new Vector3()).z).toBeLessThan(-0.99);
  });

  it('holds a surface observer on the rotating ground and cuts away after the pass', () => {
    const { session, sim, sample, surface, camera } = flight();
    surface(165);
    const along = new Vector3(0, 0, -1).applyQuaternion(session.orientation);
    sim.player.velocity.addScaledVector(along, 60);
    const eye = sample();
    const ground = new SurfaceSample();
    session.presentation.environment.sample(eye, ground);
    expect(ground.altitude).toBeCloseTo(4);
    const local = ground.local.clone();
    session.presentation.sample(session.renderWorld.time + 1);
    session.position.addScaledVector(along, 60);
    session.presentation.environment.sample(sample(), ground);
    expect(ground.local.distanceTo(local)).toBeLessThan(1e-8);
    session.position.addScaledVector(along, 1500);
    expect(sample().distanceTo(session.position)).toBeLessThan(30);
    expect(camera.fov).toBe(44);
  });

  it('pulls back in orbital descent and moves alongside the hull inside the atmosphere', () => {
    const { session, sim, sample, surface, camera } = flight();
    for (const altitude of [22000, 8500]) {
      surface(altitude);
      const down = new Vector3(0, -1, 0).applyQuaternion(session.orientation);
      sim.player.velocity.addScaledVector(down, 90);
      if (altitude === 22000) {
        const first = sample().distanceTo(session.position);
        expect(sample(7 * 16).distanceTo(session.position)).toBeGreaterThan(first * 2);
      } else {
        const first = sample(16).sub(session.position);
        expect(camera.fov).toBe(52);
        expect(first.dot(down)).toBeLessThan(0);
        expect(
          sample(5.5 * 16)
            .sub(session.position)
            .dot(down),
        ).toBeGreaterThan(0);
      }
    }
  });

  it('frames an inbound ship from inside the Solara hangar', () => {
    const { session, sample, camera } = flight();
    const station = session.renderWorld.positions.get(SOLARA_STATION.id);
    if (!station) throw new Error('Missing station');
    session.position.fromArray(
      scenarioPose(session.renderWorld, {
        kind: 'berth',
        station: SOLARA_STATION.id,
      }).position,
    );
    const eye = sample().sub(station);
    expect(eye.z).toBeLessThan(-50);
    expect(camera.getWorldDirection(new Vector3()).z).toBeGreaterThan(0.9);
  });

  it('leaves the observer at the launch site when takeoff starts between cuts', () => {
    const { session, sample, surface } = flight();
    surface(34);
    sample();
    session.controller.surface.phase = 'taking-off';
    const launch = sample();
    session.position.addScaledVector(new Vector3(0, 1, 0).applyQuaternion(session.orientation), 50);
    session.controller.surface.phase = 'flying';
    expect(sample(16).distanceTo(launch)).toBeLessThan(1e-6);
  });

  it('waits for real first light before revealing a ship leaving planetary shadow', () => {
    const { session, camera, sample } = flight();
    const world = session.renderWorld;
    const planet = world.positions.get('pelagos');
    const star = world.positions.get('solara-star');
    if (!planet || !star) throw new Error('Missing system');
    session.position.copy(planet);
    session.position.x += 280000;
    sample(1 + 8 * 16);
    expect(camera.fov).toBe(40);
    session.position.z += 320000;
    sample(4);
    expect(camera.fov).toBe(54);
    expect(
      camera
        .getWorldDirection(new Vector3())
        .dot(new Vector3().copy(star).sub(session.position).normalize()),
    ).toBeCloseTo(1);
  });

  it('keeps the player and escort in frame and releases a removed partner immediately', () => {
    const { session, camera, sample, sim } = flight();
    const wing = new CombatShip('wing-player', 'player', sim.player.config);
    wing.position.copy(session.position).add(new Vector3(44, 12, 48));
    wing.previous.copy(wing.position);
    sim.ships.set(wing.id, wing);
    sample();
    const player = session.renderPosition.clone().project(camera);
    const partner = new Vector3().copy(wing.position).sub(session.origin.position).project(camera);
    expect(Math.abs(player.x - partner.x)).toBeGreaterThan(0.3);
    for (const point of [player, partner]) {
      expect(Math.abs(point.x)).toBeLessThan(0.85);
      expect(Math.abs(point.y)).toBeLessThan(0.68);
    }
    sim.ships.delete(wing.id);
    expect(sample().distanceTo(session.position)).toBeLessThan(25);
    expect(camera.fov).toBe(44);
  });
});
