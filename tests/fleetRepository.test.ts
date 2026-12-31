import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { FleetContext } from '@/engine/fleet/fleetOperations';
import { activeShip } from '@/engine/fleet/shipFit';
import { FleetRepository } from '../server/FleetRepository';

const docked: FleetContext = {
  dock: {
    site: { systemId: 'solara', stationId: 'solara-orbital' },
    clearance: [16, 8, 16],
    trade: 'orbital',
  },
};

it('migrates a new SQLite store, commits receipts, and restores exactly one deployment after restart', () => {
  const temp = mkdtempSync(join(tmpdir(), 'event-horizon-fleet-'));
  const location = join(temp, 'fleet.sqlite');
  const first = new FleetRepository(location);
  const a = first.open(randomUUID());
  const token = a.seat.token;
  if (!token) throw new Error('Missing issued fleet token.');
  const contender = new FleetRepository(location);
  try {
    expect(() => contender.open(randomUUID(), token)).toThrow('already deployed');
    const buy = {
      requestId: randomUUID(),
      revision: a.profile.revision,
      command: { kind: 'buy-ship', model: 'mule' },
    } as const;
    const apply = first.transact(a.seat, buy, docked, () => {});
    expect(apply.applied).toBe(true);
    const replay = first.transact(a.seat, buy, docked, () => {
      throw new Error('Repeated request sampled.');
    });
    expect(replay).toMatchObject({
      applied: false,
      sampled: false,
      reply: { ok: true, profile: apply.reply.profile },
    });
    const ship = apply.reply.profile.ships.find((entry) => entry.model === 'mule');
    if (!ship) throw new Error('Ship purchase missing from durable ledger.');
    const customize = first.transact(
      a.seat,
      {
        requestId: randomUUID(),
        revision: apply.reply.profile.revision,
        command: { kind: 'customize', ship: ship.id, name: 'Northwind', appearance: [4, 2, 0] },
      },
      docked,
      () => {},
    );
    expect(customize.applied).toBe(true);
    const retrieve = first.transact(
      a.seat,
      {
        requestId: randomUUID(),
        revision: customize.reply.profile.revision,
        command: { kind: 'retrieve', ship: ship.id },
      },
      docked,
      () => {},
    );
    expect(retrieve.applied).toBe(true);
    expect(
      first.transact(a.seat, { ...buy, requestId: randomUUID() }, docked, () => {}).reply.ok,
    ).toBe(false);
    first.release(a.seat);
    const resumed = contender.open(randomUUID(), token);
    expect(resumed.seat.token).toBeUndefined();
    expect(activeShip(resumed.profile)).toMatchObject({
      name: 'Northwind',
      appearance: [4, 2, 0],
      status: 'deployed',
    });
    expect(resumed.profile).toEqual(retrieve.reply.profile);
  } finally {
    first.close();
    contender.close();
    rmSync(temp, { recursive: true, force: true });
  }
});
