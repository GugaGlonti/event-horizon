import { Client, type Room } from '@colyseus/sdk';
import { expect, it, vi } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import {
  PROTOCOL_VERSION,
  ROOM_NAME,
  snapshotSchema,
  type WorldSnapshot,
} from '@/engine/network/protocol';
import { MAIN_REALM_ID } from '@/engine/realms/realmDirectory';
import { orbitalTraffic } from '@/engine/stations/orbitalTraffic';
import { stationPose } from '@/engine/stations/stationGeometry';
import { flightCollisionContacts } from '@/features/flight/flightCollisionContacts';
import { serverConfig } from '../server/config';
import { createGameServer } from '../server/createServer';

it('shares a held inbound lane through disconnect, reconnect and departure on two live connections', async () => {
  const game = await createGameServer(serverConfig({ SERVER_RECONNECT_SECONDS: '6' }), 0);
  const clients = new Set<Room<unknown>>();
  const errors: string[] = [];
  async function connect(name: string, token?: string) {
    const sdk = new Client(`ws://127.0.0.1:${game.port}`);
    const room = token
      ? await sdk.reconnect<unknown>(token)
      : await sdk.joinOrCreate<unknown>(ROOM_NAME, {
          v: PROTOCOL_VERSION,
          name,
          realmId: MAIN_REALM_ID,
          systemId: 'solara',
          instanceId: 'public',
          orbitalTraffic: true,
        });
    clients.add(room);
    let latest: WorldSnapshot | undefined;
    room.onMessage('welcome', () => {});
    room.onMessage('error', ({ code }: { code: string }) => errors.push(code));
    room.onMessage<WorldSnapshot>('snapshot', (s) => {
      latest = s;
    });
    const snapshot = () => snapshotSchema.parse(latest);
    await vi.waitFor(() => expect(snapshot().playerId).toBeTruthy(), { timeout: 4000 });
    return { room, snapshot, id: snapshot().playerId };
  }
  try {
    const first = await connect('Approach');
    const observer = await connect('Watch');
    const world = [...game.rooms].find((r) => r.roomId === first.room.roomId)?.world;
    const ship = world?.pilots.get(first.id)?.ship;
    const station = world?.system.definition.stations?.find((s) => s.id === 'solara-orbital');
    if (!world || !ship || !station) throw Error('Missing local room fixture');
    expect(first.room.roomId).toBe(observer.room.roomId);
    expect(observer.snapshot().gateClocks).toBeUndefined();
    // Only the room fixture moves the player. The clients send no poses,
    // service times or delay data.
    const now = world.time;
    const vessel = orbitalTraffic(station.id, now).find((v) => v.gateIndex === 1);
    if (!vessel) throw Error('Missing scheduled arrival');
    const pose = stationPose(world.system, station);
    const simulation = world.simulation;
    const original = new Vector3()
      .fromArray(vessel.position)
      .applyQuaternion(pose.orientation)
      .add(pose.position);
    const warning = (snap: WorldSnapshot) =>
      [...flightCollisionContacts(simulation, snap)].find((contact) => contact.id === vessel.id);
    const blocker = new Vector3().fromArray(vessel.position);
    blocker.z += vessel.size[2] / 2 + ship.radius + 1;
    blocker.applyQuaternion(pose.orientation).add(pose.position);
    ship.controller.relocate(blocker, pose.orientation, 0);
    ship.sync();
    function check(snap: WorldSnapshot) {
      const row = snap.gateClocks?.[0];
      if (!row) throw Error('No traffic clock');
      expect(row.held).toBe(2);
      expect(row.delays[1]).toBeGreaterThan(0);
      expect(snap.time - (row.delays[1] ?? 0)).toBeCloseTo(now, 6);
      expect(
        orbitalTraffic(row.stationId, snap.time, row.delays, row.held).find(
          (v) => v.gateIndex === 1,
        )?.position[2],
      ).toBeCloseTo(vessel?.position[2] ?? 0, 5);
      expect(snap.roster).toHaveLength(2);
      const contact = warning(snap);
      expect(contact?.position.distanceTo(original)).toBeCloseTo(0, 5);
      expect(contact?.velocity.length()).toBe(0);
    }
    await vi.waitFor(
      () => {
        check(first.snapshot());
        check(observer.snapshot());
      },
      { timeout: 4000 },
    );
    const token = first.room.reconnectionToken;
    const before = observer.snapshot().time;
    first.room.reconnection.enabled = false;
    first.room.connection.close();
    clients.delete(first.room);
    await vi.waitFor(
      () => {
        expect(world.pilots.get(first.id)?.connected).toBe(false);
        expect(observer.snapshot().time - before).toBeGreaterThan(0.45);
        check(observer.snapshot());
      },
      { timeout: 4000 },
    );
    const resumed = await connect('Approach', token);
    expect(resumed.id).toBe(first.id);
    check(resumed.snapshot());
    const delay = resumed.snapshot().gateClocks?.[0]?.delays[1];
    ship.controller.relocate(
      blocker.add(new Vector3(0, 200, 0).applyQuaternion(pose.orientation)),
      pose.orientation,
      0,
    );
    ship.sync();
    await vi.waitFor(
      () => {
        for (const client of [resumed, observer]) {
          const row = client.snapshot().gateClocks?.[0];
          expect(row?.held).toBe(0);
          expect(warning(client.snapshot())?.velocity.length()).toBeGreaterThan(0);
          expect(row?.delays[1]).toBeGreaterThanOrEqual(delay ?? 0);
        }
      },
      { timeout: 4000 },
    );
    expect(resumed.snapshot().gateClocks).toEqual(observer.snapshot().gateClocks);
    expect(errors).toEqual([]);
  } finally {
    await Promise.all([...clients].map((s) => s.leave()));
    await game.close();
  }
}, 20000);
