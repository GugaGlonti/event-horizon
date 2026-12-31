import { useFrame } from '@react-three/fiber';
import { type RefObject, useState } from 'react';
import { PerspectiveCamera } from 'three';
import { AI_CONFIG } from '@/engine/combat/config';
import { validTarget } from '@/engine/combat/targeting';
import { navigationContacts } from '@/engine/navigation/contacts';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import type { NavigationMarkerView } from '@/features/exploration/components/NavigationMarkers';
import {
  LAUNCH_WAYPOINT_MARKER_ID,
  type NavigationMarker,
  PlanetMarkerProjector,
} from '@/features/exploration/planetMarkers';
import { ContactReticle } from '@/features/flight/camera/ContactReticle';
import { GAME_CONFIG } from '@/features/flight/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

export function PlanetMarkersProjection({
  session,
  markersRef,
}: {
  session: FlightSession;
  markersRef: RefObject<NavigationMarkerView | null>;
}) {
  const [projector] = useState(() => new PlanetMarkerProjector(GAME_CONFIG.planetMarkers));
  const [reticle] = useState(() => new ContactReticle());
  const [catalogue] = useState(() => ({
    definition: null as StarSystemDefinition | null,
    contacts: [] as ReturnType<typeof navigationContacts>,
  }));
  const [markers] = useState<NavigationMarker[]>([]);
  const [beacons] = useState(() => {
    const plan = session.combat.plan;
    if (plan?.kind !== 'zones') return;
    return [
      ...plan.zones,
      { id: 'rally', name: 'Safe start', position: session.exploration.world.arrival().position },
    ];
  });
  useFrame(({ camera, size }) => {
    const view = markersRef.current;
    const exploration = useExplorationStore.getState();
    const flight = useFlightStore.getState();
    const world = session.renderWorld;
    const { navigation } = session.exploration;
    if (
      !view ||
      flight.phase !== 'flying' ||
      exploration.overlay ||
      session.exploration.jump.busy ||
      session.combat.simulation.player.health.destroyed ||
      session.inspection ||
      !(camera instanceof PerspectiveCamera)
    ) {
      view?.hide();
      reticle.reset();
      session.offerReticleTarget(null);
      return;
    }

    // FlightWorld has already updated the rendered camera and origin for this frame.
    // Keep a central bearing visible even if the side instruments extend above the sight.
    const inset = beacons
      ? Math.min(view.getInstrumentInset(), size.height / 2 - 60)
      : view.getInstrumentInset();
    const origin = session.origin.position;
    const { departure } = exploration;
    if (departure) {
      reticle.reset();
      session.offerReticleTarget(null);
      const autopiloted = session.autopilotDepartureId === departure.destinationId;
      const locked = session.exploration.departureLock?.id === departure.destinationId;
      const position = (autopiloted ? session.autopilotPath?.at(-1) : null) ?? departure.waypoint;
      if (!position || (departure.ready && !locked && !autopiloted)) {
        view.hide();
        return;
      }
      const role = locked || autopiloted ? 'selected' : 'suggested';
      const waypoint = projector.sample(world, session.position, camera, origin, size, {
        selectedId: null,
        suggestedId: null,
        showNearby: false,
        instrumentInset: inset,
        waypoint: { position, role },
      });
      view.present(
        waypoint,
        exploration.chart.bodies,
        size,
        autopiloted ? LAUNCH_WAYPOINT_MARKER_ID : null,
      );
      return;
    }

    const simulation = session.combat.simulation;
    reticle.begin(camera, origin);
    if (catalogue.definition !== world.definition) {
      reticle.reset();
      catalogue.definition = world.definition;
      catalogue.contacts = navigationContacts(world.definition);
    }
    for (const contact of catalogue.contacts) {
      const position = world.positions.get(contact.id);
      if (!position) continue;
      const distance = Math.max(0, session.position.distanceTo(position) - contact.radius);
      reticle.add(contact, position, world, camera, origin, size, inset, distance);
    }
    for (const ship of simulation.ships.values()) {
      if (!validTarget(ship, simulation.player, simulation.targetRange)) continue;
      const name = session.combat.targetNames?.get(ship.id) ?? ship.config.name;
      const distance = session.position.distanceTo(ship.position);
      reticle.add(
        { id: ship.id, name },
        ship.position,
        world,
        camera,
        origin,
        size,
        inset,
        distance,
      );
    }
    const locked =
      session.shipLock?.id ?? session.exploration.navigationLock ?? simulation.targetId;
    const projected = reticle.finish(size, locked);
    const canLock =
      !session.controller.flightLocked &&
      session.controller.surface.phase === 'flying' &&
      (simulation.stations?.state('player').phase ?? 'none') === 'none';
    const candidate = canLock ? projected.candidate : null;
    session.offerReticleTarget(
      candidate
        ? {
            id: candidate.id,
            name: candidate.name,
            mode: simulation.ships.get(candidate.id)?.team === 'hostile' ? 'combat' : 'travel',
          }
        : null,
    );
    markers.length = 0;
    if (candidate) markers.push(candidate);
    const id = navigation.targetId;
    const lead = id && id === session.storyPin?.site.station ? world.positions.get(id) : null;
    const occluded = lead && id && !reticle.visible(id, lead, world);
    markers.push(
      ...projector.sample(world, session.position, camera, origin, size, {
        beaconMinRange: AI_CONFIG.detectionRange,
        beacons: candidate || locked ? undefined : beacons,
        selectedId: occluded || candidate?.id === id ? null : id,
        suggestedId: null,
        showNearby: false,
        instrumentInset: inset,
      }),
    );
    view.present(markers, exploration.chart.bodies, size, session.autopilotContactId, {
      dots: projected.dots,
      candidate: !!candidate,
    });
  }, -1);
  return null;
}
