import { Client, type Room } from '@colyseus/sdk';
import { expect, it, vi } from 'vitest';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import {
  PROTOCOL_VERSION,
  ROOM_NAME,
  snapshotSchema,
  type WorldSnapshot,
} from '@/engine/network/protocol';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { transitLine, transitPose } from '@/engine/planetary/urbanTransit';
import { MAIN_REALM_ID } from '@/engine/realms/realmDirectory';
import { serverConfig } from '../server/config';
import { createGameServer } from '../server/createServer';

it.each(['helios', 'haven', 'rime'] as const)(
  'resumes a moving %s passenger on two live connections',
  async (site) => {
    const game = await createGameServer(serverConfig({ SERVER_RECONNECT_SECONDS: '5' }), 0);
    const port = walkingPorts[site];
    const sockets = new Set<Room<unknown>>();
    const errors: string[] = [];
    async function connect(name: string, token?: string) {
      const sdk = new Client(`ws://127.0.0.1:${game.port}`);
      const client = token
        ? await sdk.reconnect<unknown>(token)
        : await sdk.joinOrCreate<unknown>(ROOM_NAME, {
            v: PROTOCOL_VERSION,
            name,
            walking: true,
            systemId: port.system,
            realmId: MAIN_REALM_ID,
            instanceId: 'public',
          });
      sockets.add(client);
      let latest: WorldSnapshot | undefined;
      client.onMessage('welcome', () => {});
      client.onMessage('error', ({ code }: { code: string }) => errors.push(code));
      client.onMessage<WorldSnapshot>('snapshot', (s) => {
        latest = s;
      });
      const snapshot = () => snapshotSchema.parse(latest);
      await vi.waitFor(() => expect(snapshot().playerId).toBeTruthy(), { timeout: 3000 });
      return { client, snapshot, id: snapshot().playerId };
    }
    try {
      const first = await connect('Walker');
      const second = await connect('Observer');
      const world = [...game.rooms].find((r) => r.roomId === first.client.roomId)?.world;
      if (!world) throw new Error('Missing authority');
      expect(first.client.roomId).toBe(second.client.roomId);
      const body = world.system.definition.bodies.find((b) => b.id === port.body);
      const city = body?.settlements?.find((c) => `${c.id}-spaceport` === port.station);
      const line = city && transitLine(city);
      if (!body || !city || !line) throw new Error('Missing city line');
      // The server fixture starts in cruise. No client can send a location,
      // choose a vehicle phase, or name its own berth.
      world.time = line.dwell + 4;
      world.system.update(world.time);
      const up = surfaceDirection(city.latitude, city.longitude);
      const center = up.clone().multiplyScalar(body.radius + city.elevation);
      const spin = tangentFrame(up);
      const car = transitPose(line, world.time);
      const radial = new Vector3(line.x, line.y, car.z)
        .applyQuaternion(spin)
        .add(center)
        .normalize();
      const heading = new Quaternion().setFromUnitVectors(up, radial).multiply(spin).normalize();
      for (const [client, i] of [
        [first, 0],
        [second, 1],
      ] as const) {
        expect(
          world.simulation.stations?.restorePadLanding(client.id, port.station, port.ports[i]),
        ).toBe(true);
        expect(world.pilotAction(client.id, { kind: 'suit', suit: 'flight' })).toBe(true);
        const visit = world.pilots.get(client.id)?.walk;
        expect(visit?.site.outdoors?.restoreGround(heading.toArray(), 0, 0)).toBe(true);
        expect(visit?.access.restore({ x: i - 0.5, z: 0, pitch: 0.25, orbit: 0, yaw: 0 })).toBe(
          true,
        );
      }
      const check = (snap: WorldSnapshot) => {
        for (const [client, i] of [
          [first, 0],
          [second, 1],
        ] as const) {
          const state = snap.ships.find((s) => s.id === client.id)?.walk;
          const actor = state?.actor;
          if (!actor) throw new Error('Missing passenger');
          expect(actor.grounded).toBe(true);
          expect(state.health).toBe(100);
          const p = new Vector3()
            .fromArray(actor.pose.position)
            .applyQuaternion(new Quaternion().fromArray(actor.rotation))
            .add(new Vector3().fromArray(actor.center))
            .sub(center)
            .applyQuaternion(spin.clone().invert());
          expect(p.x - line.x).toBeCloseTo(i - 0.5, 2);
          expect(p.z).toBeCloseTo(transitPose(line, snap.time).z, 2);
          expect(world.simulation.stations?.occupancy.get(`${port.station}/${port.ports[i]}`)).toBe(
            client.id,
          );
        }
      };
      await vi.waitFor(() => check(second.snapshot()), { timeout: 3000 });
      const before = second.snapshot().time;
      const token = first.client.reconnectionToken;
      first.client.reconnection.enabled = false;
      first.client.connection.close();
      sockets.delete(first.client);
      await vi.waitFor(
        () => {
          expect(world.pilots.get(first.id)?.connected).toBe(false);
          const snap = second.snapshot();
          expect(snap.time - before).toBeGreaterThan(0.8);
          check(snap);
        },
        { timeout: 3000 },
      );
      const resumed = await connect('Walker', token);
      expect(resumed.id).toBe(first.id);
      check(resumed.snapshot());
      expect(errors).toEqual([]);
    } finally {
      await Promise.all([...sockets].map((s) => s.leave()));
      await game.close();
    }
  },
  15000,
);
