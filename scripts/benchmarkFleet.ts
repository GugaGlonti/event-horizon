import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FleetRepository } from '../server/FleetRepository';

function measure(count: number, run: (index: number) => void) {
  const ms: number[] = [];
  for (let i = 0; i < count + 32; i++) {
    const start = performance.now();
    run(i);
    if (i >= 32) ms.push(performance.now() - start);
  }
  ms.sort((a, b) => a - b);
  const at = (fraction: number) => Number(ms[Math.floor(count * fraction)]?.toFixed(4));
  return { count, median: at(0.5), p95: at(0.95), p99: at(0.99) };
}

// Always use disposable, file-backed SQLite. No server config, real pilots or transport.
const folder = mkdtempSync(join(tmpdir(), 'event-horizon-bench-'));
try {
  const repository = new FleetRepository(join(folder, 'benchmark.sqlite'));
  try {
    let deliveries = 0;
    const pilots = Array.from({ length: 16 }, () => {
      const { seat, profile } = repository.open(randomUUID());
      const id = repository.social.connect(seat.owner, profile.career, {
        scope: 'benchmark',
        system: 'solara',
        ship: seat.session,
        send: () => {
          deliveries++;
        },
      });
      return { seat, id };
    });
    const owner = pilots[0];
    if (!owner) throw new Error('Empty roster');
    const read = measure(1000, () => repository.snapshot(owner.seat));
    let revision = 0;
    const trade = measure(500, (i) => {
      const { applied, reply } = repository.transact(
        owner.seat,
        {
          requestId: randomUUID(),
          revision,
          command: {
            kind: 'trade',
            good: 'grain',
            side: i % 2 ? 'sell' : 'buy',
            units: 1,
          },
        },
        {
          dock: {
            clearance: [16, 8, 16],
            trade: 'orbital',
            site: { systemId: 'solara', stationId: 'solara-orbital' },
          },
        },
        () => {},
      );
      if (!applied) throw new Error(reply.message);
      revision = reply.profile.revision;
    });
    deliveries = 0;
    const directory = measure(200, () => repository.social.publish(owner.id));
    if (deliveries !== 232 * pilots.length) throw new Error('Incomplete directory fan-out');
    console.log(
      JSON.stringify({ units: 'ms', pilots: pilots.length, read, trade, directory }, null, 2),
    );
  } finally {
    repository.close();
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}
