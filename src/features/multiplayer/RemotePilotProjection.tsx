import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { Quaternion, Vector3 } from 'three';
import { validTarget } from '@/engine/combat/targeting';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useFlightStore } from '@/stores/flightStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { RemoteFrame } from './remoteFrame';

export function RemotePilotProjection({ session }: { session: FlightSession }) {
  const [frame] = useState(() => new RemoteFrame());
  const [pose] = useState(() => ({ position: new Vector3(), orientation: new Quaternion() }));
  const elapsed = useRef(0),
    point = useRef(new Vector3());
  useFrame(({ camera }, delta) => {
    elapsed.current += delta;
    if (elapsed.current < 0.1) return;
    elapsed.current %= 0.1;
    if (!session.multiplayer.enabled || session.exploration.jump.busy) {
      if (useMultiplayerStore.getState().markers.length)
        useMultiplayerStore.setState({ markers: [] });
      return;
    }
    const markers = [];
    const snapshot = session.multiplayer.network.latest;
    const combat = !session.visit?.access.away && useFlightStore.getState().flightMode === 'combat';
    const simulation = session.combat.simulation;
    for (const ship of simulation.ships.values()) {
      if (
        ship === session.combat.simulation.player ||
        ship.team !== 'player' ||
        ship.health.destroyed ||
        ship.transferring ||
        (combat && validTarget(ship, simulation.player, simulation.targetRange))
      )
        continue;
      const actor = snapshot?.ships.find((s) => s.id === ship.id)?.walk?.actor;
      const walking = !!actor && frame.set(session.renderWorld, actor);
      if (!walking) session.presentShip(ship, pose.position, pose.orientation);
      const location = walking ? frame.worldPoint : pose.position;
      const distance = location.distanceTo(session.viewerPosition);
      if (distance > 6000) continue;
      const p = point.current.copy(location).sub(session.origin.position);
      if (walking) p.addScaledVector(camera.up, 1.35);
      p.project(camera);
      const behind = p.z > 1;
      const x = behind ? -p.x : p.x,
        y = behind ? -p.y : p.y;
      const edge = behind || Math.abs(x) > 0.85 || Math.abs(y) > 0.65;
      const scale = Math.max(1, Math.abs(x) / 0.85, Math.abs(y) / 0.65);
      markers.push({
        id: ship.id,
        name: session.multiplayer.names.get(ship.id) ?? ship.config.name,
        x: 50 + (x / scale) * 50,
        y: 50 - (y / scale) * 50,
        distance,
        edge,
        walking,
      });
    }
    useMultiplayerStore.setState({
      markers: markers.sort((a, b) => a.distance - b.distance).slice(0, 10),
    });
  }, 0);
  return null;
}
