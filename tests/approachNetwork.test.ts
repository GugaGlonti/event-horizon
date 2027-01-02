import { Client, type Room } from '@colyseus/sdk';
import { expect, it, vi } from 'vitest';
import { neutralInput } from '@/engine/network/InputQueue';
import { PROTOCOL_VERSION, ROOM_NAME, type WorldSnapshot } from '@/engine/network/protocol';
import { MAIN_REALM_ID } from '@/engine/realms/realmDirectory';
import { placeBlindArrival } from '../scripts/planetaryFixtures';
import { serverConfig } from '../server/config';
import { createGameServer } from '../server/createServer';

it.each(['vesper', 'solara'])(
  'arbitrates competing clearances, control and reconnect in %s',
  async (systemId) => {
    const game = await createGameServer(serverConfig({ SERVER_RECONNECT_SECONDS: '6' }), 0);
    const clients = new Set<Room<unknown>>();
    const timers = new Set<ReturnType<typeof setInterval>>();
    async function join(name: string, token?: string) {
      const sdk = new Client(`ws://127.0.0.1:${game.port}`);
      const client = token
        ? await sdk.reconnect<unknown>(token)
        : await sdk.joinOrCreate<unknown>(ROOM_NAME, {
            v: PROTOCOL_VERSION,
            systemId,
            realmId: MAIN_REALM_ID,
            instanceId: 'public',
            name,
          });
      clients.add(client);
      const errors: string[] = [];
      let latest: WorldSnapshot | undefined;
      client.onMessage('welcome', () => {});
      client.onMessage('error', ({ message }: { message: string }) => errors.push(message));
      client.onMessage<WorldSnapshot>('snapshot', (s) => {
        latest = s;
      });
      await vi.waitFor(() => expect(latest).toBeDefined());
      if (!latest) throw Error('Missing snapshot');
      const id = latest.playerId;
      const read = () => latest?.ships.find((s) => s.id === id);
      let seq = latest.ack;
      const send = () => client.send('input', { ...neutralInput(++seq), paused: false });
      send();
      const timer = setInterval(send, 50);
      timers.add(timer);
      const drop = async () => {
        clearInterval(timer);
        clients.delete(client);
        const ticket = client.reconnectionToken;
        client.reconnection.enabled = false;
        client.connection.close();
        return ticket;
      };
      return { client, errors, read, drop, id };
    }
    try {
      let pilot = await join('Approach');
      const other = await join('Watch');
      const room = [...game.rooms].find((r) => r.roomId === pilot.client.roomId);
      const world = room?.world,
        ops = world?.simulation.stations;
      if (!world || !ops) throw Error('Missing authority');
      const id = pilot.id;
      const stationId = placeBlindArrival(
        world.simulation,
        id,
        systemId === 'solara' ? 'offset' : 'ridge',
      );
      const portId = ops.facility(stationId)?.ports[0]?.id;
      if (!portId) throw Error('No berth');
      const dock = { kind: 'dock', stationId, portId, manual: true };
      const key = `${stationId}/${portId}`;
      pilot.client.send('action', dock);
      await vi.waitFor(() => expect(pilot.read()?.docking.manual).toBe(true));
      other.client.send('action', dock);
      await vi.waitFor(() => expect(other.errors[0]).toMatch(/occupied/));
      expect(other.read()?.docking.portId).toBeNull();
      const lease = ops.leases.get(id);
      for (const manual of [false, true]) {
        pilot.client.send('action', { ...dock, kind: 'approach-control', manual });
        await vi.waitFor(() => expect(pilot.read()?.flight.flightLocked).toBe(!manual));
        expect(ops.leases.get(id)).toBe(lease);
        expect(ops.occupancy.get(key)).toBe(id);
      }
      const token = await pilot.drop();
      await vi.waitFor(() => expect(ops.occupancy.has(key)).toBe(false));
      pilot = await join('Approach', token);
      expect(pilot.id).toBe(id);
      expect(pilot.read()?.docking.stationId).toBeNull();
      pilot.client.send('action', { ...dock, kind: 'approach-control', manual: false });
      await vi.waitFor(() => expect(pilot.errors[0]).toMatch(/unavailable/));
      pilot.client.send('action', { kind: 'service', service: 'fuel' });
      await vi.waitFor(() => expect(pilot.errors[1]).toMatch(/reserved/));
      expect(ops.restorePadLanding(id, stationId, portId)).toBe(true);
      await vi.waitFor(() => expect(pilot.read()?.flight.surface.phase).toBe('landed'));
      const landed = await pilot.drop();
      await vi.waitFor(() => expect(world.pilots.get(id)?.connected).toBe(false));
      expect(ops.occupancy.get(key)).toBe(id);
      pilot = await join('Approach', landed);
      expect(pilot.id).toBe(id);
      expect(pilot.read()?.docking.portId).toBe(portId);
      expect(pilot.read()?.flight.surface.phase).toBe('landed');
      expect(pilot.read()?.docking.manual).toBeUndefined();
      expect(pilot.errors).toEqual([]);
    } finally {
      for (const timer of timers) clearInterval(timer);
      await Promise.all([...clients].map((c) => c.leave()));
      await game.close();
    }
  },
  20000,
);
