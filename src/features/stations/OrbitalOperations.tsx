import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  BoxGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
} from 'three';
import { eclipseRoom } from '@/engine/stations/eclipse';
import { foundryId, foundryRoom, oreSocket } from '@/engine/stations/foundry';
import { mantaBoard, mantaOrigin } from '@/engine/stations/mantaLounge';
import {
  foundryHoist,
  ORBITAL_TRAFFIC_RANGE,
  type OrbitalVessel,
  type OrbitalVesselType,
  orbitalBoard,
  orbitalBoxes,
  orbitalGates,
  orbitalTraffic,
} from '@/engine/stations/orbitalTraffic';
import { solaraId } from '@/engine/stations/solara';
import type { FlightSession } from '@/features/flight/FlightSession';
import { equipmentParts, vesselParts } from './civilianFleet';
import { yardFinish } from './foundryFinish';
import { boardingEquipment } from './mantaBoarding';
import { shuttleSystems } from './mantaThrusters';
import { oreHandling } from './oreHandling';
import { departureDisplay, TerminalSound } from './terminalOperations';

function apron(stationId: string) {
  const group = new Group(),
    moving = new Group(),
    gates = orbitalGates(stationId);
  group.name = 'lab:traffic';
  group.add(moving);
  const paint = new MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.28,
    roughness: 0.43,
    side: DoubleSide,
    emissive: '#0c0a08',
  });
  // Diffuse spill from a berth's strip lights. Tinted metal stays legible
  // under the wing and inside the shadowed excavation without point lights.
  paint.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
        vec3 faceLight = inverseTransformDirection(normal,viewMatrix);
        float wrap = max(0.,dot(faceLight,normalize(vec3(-.72,.8,.44))));
        outgoingLight = outgoingLight*.68 + diffuseColor.rgb *
          (vec3(.31,.28,.26) + vec3(.54,.42,.33)*wrap);
        #include <opaque_fragment>
      `,
    );
  };
  if (stationId === foundryId) paint.onBeforeCompile = yardFinish;
  const lamps = new MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: DoubleSide });
  const parts = equipmentParts(),
    models = new Map<OrbitalVesselType, ReturnType<typeof vesselParts>>();
  const sound = new TerminalSound();
  const eye = new Vector3(),
    room =
      stationId === solaraId
        ? new Vector3(...mantaOrigin)
        : stationId === foundryId
          ? new Vector3(foundryRoom.x, foundryRoom.y, foundryRoom.z)
          : new Vector3(...eclipseRoom);
  const board = stationId === solaraId ? departureDisplay() : null;
  const panel = board
    ? new Mesh(
        new PlaneGeometry(mantaBoard.width, mantaBoard.height),
        new MeshBasicMaterial({ map: board.texture, toneMapped: false }),
      )
    : null;
  if (panel) {
    panel.position.fromArray(mantaBoard.at).add(room);
    panel.rotation.y = mantaBoard.yaw;
    moving.add(panel);
  }
  const yard = stationId === foundryId ? oreHandling(parts.bin, paint, lamps) : null;
  if (yard) moving.add(yard.group);
  const lamp = new BoxGeometry(1, 1, 1);
  const terminal = stationId === solaraId ? boardingEquipment() : null;
  const systems = terminal ? shuttleSystems() : null;
  const lanes = gates.map((gate) => {
    // One fade per occupied lane. Shared gantries remain lit during handoff.
    const hullPaint = paint.clone(),
      windows = lamps.clone();
    hullPaint.onBeforeCompile = paint.onBeforeCompile;
    hullPaint.alphaHash = windows.alphaHash = true;
    const ship = new Group(),
      body = new Mesh(parts.bin, hullPaint),
      glass = new Mesh(parts.bin, windows),
      plumes = new Mesh(parts.jets, windows);
    ship.add(body, glass, plumes);
    const shuttle = systems?.create(hullPaint);
    if (shuttle) ship.add(shuttle.group);
    const boarding = terminal?.create(gate);
    if (boarding) moving.add(boarding.group);
    const passage = new Mesh(terminal?.frame ?? parts.passage, paint),
      trolley = new Mesh(parts.trolley, paint);
    const signal = new Mesh(lamp, new MeshBasicMaterial({ toneMapped: false }));
    signal.position.fromArray(gate.bridge);
    signal.position.y += 3.1;
    if (boarding) {
      signal.position.y = 2.78;
      signal.position.x = Math.sign(gate.bridge[0]) * 83.72;
      signal.scale.set(1.86, 0.19, 6.6);
    } else signal.scale.set(6, 0.9, 6);
    moving.add(ship, passage, trolley, signal);
    let attached = false;
    const cargo =
      yard && gate === gates[0]
        ? Array.from({ length: 8 }, () => {
            const bin = new Mesh(parts.bin, hullPaint);
            bin.scale.set(14, 10, 19);
            moving.add(bin);
            return bin;
          })
        : [];
    const beacon = new Mesh(lamp, new MeshBasicMaterial({ color: '#ff4021', toneMapped: false }));
    beacon.scale.set(0.045, 0.054, 0.018);
    // Foundry vessels share a forward bridge. Keep the beacon on its roof
    // and clear of the cargo hold, even when the freighter is empty.
    if (yard && gate === gates[0]) beacon.position.set(0, 0.477, -0.398);
    else if (stationId === foundryId) beacon.position.set(0, 0.331, -0.398);
    else beacon.position.set(0, 0.29, 0.12);
    if (shuttle) beacon.scale.set(0.018, 0.021, 0.008);
    ship.add(beacon);
    return {
      signal,
      boarding,
      shuttle,
      beacon,
      hullPaint,
      windows,
      update(v: OrbitalVessel | undefined, time: number) {
        const connected = !!v && v.bridge >= 0.999;
        const arrived = !attached && connected;
        attached = connected;
        signal.material.color.set(
          v?.held ? '#ff3030' : connected ? '#76ffce' : v ? '#ffab25' : '#64c1fd',
        );
        ship.visible = !!v;
        passage.visible = trolley.visible = false;
        const hoist = v ? foundryHoist(v) : null;
        for (const [i, bin] of cargo.entries()) {
          bin.visible = !!hoist && i < hoist.loaded;
        }
        if (!v) {
          boarding?.update(undefined, passage);
          return false;
        }
        const model = models.get(v.type) ?? vesselParts(v.type);
        models.set(v.type, model);
        body.geometry = model.body;
        glass.geometry = model.lamps;
        ship.position.fromArray(v.position);
        ship.quaternion.fromArray(v.orientation);
        ship.scale.fromArray(v.size);
        ship.name = v.id;
        const boundary = Math.abs(v.position[2] - gate.position[2]);
        // A pilot near the outer turn still needs to see every solid hull.
        hullPaint.opacity = windows.opacity = Math.max(
          1 - Math.min(1, eye.distanceTo(ship.position) / 1800),
          Math.min(1, (ORBITAL_TRAFFIC_RANGE + 500 - boundary) / 930),
        );

        for (const [i, bin] of cargo.entries()) {
          if (!bin.visible) continue;
          const socket = oreSocket(i);
          bin.quaternion.copy(ship.quaternion);
          bin.position
            .set(
              socket.x - gate.position[0],
              socket.y - gate.position[1],
              socket.z - gate.position[2],
            )
            .applyQuaternion(ship.quaternion)
            .add(ship.position);
        }
        beacon.visible = windows.opacity > 0.5 && (time + v.gateIndex * 0.41) % 1.28 < 0.25;
        const lift = shuttle?.update(v) ?? 0;
        if (shuttle) {
          beacon.position.y = 0.38;
        }
        plumes.visible = !shuttle && v.thrust > 0.05;
        plumes.scale.z = Math.max(0.08, v.thrust) * (v.phase === 'reverse' ? 0.26 : 1);
        plumes.position.z = 0.47 * (1 - plumes.scale.z);
        if (v.bridge > 0.001) {
          const [, b, cart] = orbitalBoxes(v);
          if (b) {
            passage.visible = true;
            passage.position.fromArray(b.center);
            if (boarding) passage.scale.set(b.size[0], 1, 1);
            else passage.scale.set(6, 5, b.size[2]);
          }
          if (cart && !hoist) {
            trolley.visible = true;
            trolley.position.fromArray(cart.center);
            trolley.scale.fromArray(cart.size);
          }
        }
        boarding?.update(v, passage, lift);
        return arrived;
      },
    };
  });
  let stamp = -Infinity,
    lastSample = -Infinity;
  return {
    group,
    update(session: FlightSession, camera: Vector3) {
      const time = session.renderWorld.time;
      if (!group.parent?.visible || !group.visible) {
        sound.stop();
        return;
      }

      eye.copy(camera);
      group.worldToLocal(eye);
      const distance = eye.distanceTo(room);
      moving.visible = distance < 17000;
      if (!moving.visible) {
        sound.stop();
        return;
      }
      const traffic = session.combat.simulation.stations?.traffic;
      const delays = traffic?.delays(stationId, time);
      const held = traffic?.heldMask(stationId);
      const vessels = orbitalTraffic(stationId, time, delays, held);
      let arrival = -1;
      for (const [i, lane] of lanes.entries()) {
        const v = vessels.find((v) => v.gateIndex === i);
        if (lane.update(v, time) && time - lastSample < 1 && time > lastSample && v && v.eta > -7)
          arrival = i;
        if (i === 0 && yard) yard.update(time - (delays?.[0] ?? 0), v ? foundryHoist(v) : null);
      }
      if (board && distance < 700 && Math.floor(time) !== stamp) {
        stamp = Math.floor(time);
        const rows = orbitalBoard(stationId, time, delays, held);
        board.draw(rows);
        for (const row of rows) lanes[row.gateIndex]?.boarding?.draw(row);
      }
      // Gate calls are audible at either gallery, as well as in the lounge.
      let listeningDistance = distance;
      if (terminal && Math.abs(eye.x) >= 84 && eye.y >= -2 && eye.y <= 6) {
        for (const {
          bridge: [x, y, z],
        } of gates)
          listeningDistance = Math.min(
            listeningDistance,
            Math.hypot(x - eye.x, y - eye.y, z - eye.z),
          );
      }
      sound.update(
        session,
        stationId,
        time,
        listeningDistance,
        arrival,
        vessels.some((v) => !v.held && v.phase === 'turnaround'),
      );
      lastSample = time;
    },
    dispose() {
      sound.stop();
      yard?.dispose();
      terminal?.dispose();
      systems?.dispose();
      paint.dispose();
      lamps.dispose();
      lamp.dispose();
      for (const lane of lanes) {
        lane.boarding?.dispose();
        lane.shuttle?.dispose();
        lane.hullPaint.dispose();
        lane.windows.dispose();
        lane.signal.material.dispose();
        lane.beacon.material.dispose();
      }
      for (const mesh of Object.values(parts)) mesh.dispose();
      for (const m of models.values()) {
        m.body.dispose();
        m.lamps.dispose();
      }
      panel?.geometry.dispose();
      panel?.material.dispose();
      board?.texture.dispose();
    },
  };
}

export function OrbitalOperations({
  session,
  stationId,
}: {
  session: FlightSession;
  stationId: string;
}) {
  const operations = useMemo(() => apron(stationId), [stationId]);
  useEffect(() => () => operations.dispose(), [operations]);
  useFrame(({ camera }) => operations.update(session, camera.position));
  return <primitive object={operations.group} />;
}
